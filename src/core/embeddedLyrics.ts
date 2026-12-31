import { formatAudioTime } from './lrcParser';

/**
 * Lightweight, zero-dependency, offline embedded lyrics extractor.
 * Safely inspects bounded slices of local audio files for:
 * - MP3 ID3v2 tags: USLT (unsynchronized) & SYLT (synchronized -> formatted as LRC)
 * - MP4 / M4A atoms: ©lyr metadata box
 * - FLAC & OGG Vorbis comments: LYRICS / UNSYNCEDLYRICS fields
 */

const MAX_HEADER_BYTES = 1024 * 1024 * 2; // Cap scan at 2 MB for speed and low memory

function decodeText(bytes: Uint8Array, encoding: number): string {
  try {
    if (encoding === 1) {
      return new TextDecoder('utf-16').decode(bytes).replace(/\0/g, '').trim();
    }
    if (encoding === 2) {
      return new TextDecoder('utf-16be').decode(bytes).replace(/\0/g, '').trim();
    }
    if (encoding === 3) {
      return new TextDecoder('utf-8').decode(bytes).replace(/\0/g, '').trim();
    }
    return new TextDecoder('iso-8859-1').decode(bytes).replace(/\0/g, '').trim();
  } catch {
    return new TextDecoder('utf-8', { fatal: false }).decode(bytes).replace(/\0/g, '').trim();
  }
}

function readSynchsafe(view: DataView, offset: number): number {
  return (
    ((view.getUint8(offset) & 0x7f) << 21) |
    ((view.getUint8(offset + 1) & 0x7f) << 14) |
    ((view.getUint8(offset + 2) & 0x7f) << 7) |
    (view.getUint8(offset + 3) & 0x7f)
  );
}

function findNullTerminator(data: Uint8Array, start: number, encoding: number): number {
  if (encoding === 1 || encoding === 2) {
    for (let i = start; i + 1 < data.length; i += 2) {
      if (data[i] === 0 && data[i + 1] === 0) return i;
    }
    return data.length;
  }
  const idx = data.indexOf(0, start);
  return idx >= 0 ? idx : data.length;
}

function extractFromId3v2(data: Uint8Array): string | null {
  if (data.length < 10) return null;
  if (data[0] !== 0x49 || data[1] !== 0x44 || data[2] !== 0x33) return null; // "ID3"

  const version = data[3];
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const tagSize = Math.min(data.length, 10 + readSynchsafe(view, 6));
  let pos = 10;
  let unsynced: string | null = null;

  while (pos + 10 <= tagSize) {
    const id = String.fromCharCode(data[pos], data[pos + 1], data[pos + 2], data[pos + 3]);
    if (!/^[A-Z0-9]{4}$/.test(id)) break;

    const frameSize = version === 4 ? readSynchsafe(view, pos + 4) : view.getUint32(pos + 4, false);
    if (frameSize <= 0 || pos + 10 + frameSize > tagSize) break;

    const payload = data.subarray(pos + 10, pos + 10 + frameSize);

    if (id === 'USLT' && payload.length > 4) {
      const encoding = payload[0];
      // Skip 3-byte language + null-terminated content descriptor
      const descEnd = findNullTerminator(payload, 4, encoding);
      const textStart = descEnd + (encoding === 1 || encoding === 2 ? 2 : 1);
      if (textStart < payload.length) {
        const text = decodeText(payload.subarray(textStart), encoding);
        if (text) unsynced = text;
      }
    }

    if (id === 'SYLT' && payload.length > 6) {
      const encoding = payload[0];
      const tsFormat = payload[5]; // 2 = milliseconds
      const descEnd = findNullTerminator(payload, 6, encoding);
      let cursor = descEnd + (encoding === 1 || encoding === 2 ? 2 : 1);
      const lines: string[] = [];
      const pView = new DataView(payload.buffer, payload.byteOffset, payload.byteLength);

      while (cursor < payload.length) {
        const textEnd = findNullTerminator(payload, cursor, encoding);
        const lineText = decodeText(payload.subarray(cursor, textEnd), encoding);
        const tsOffset = textEnd + (encoding === 1 || encoding === 2 ? 2 : 1);
        if (tsOffset + 4 > payload.length) break;
        const rawTs = pView.getUint32(tsOffset, false);
        cursor = tsOffset + 4;
        if (tsFormat === 2) {
          const sec = rawTs / 1000;
          const mm = Math.floor(sec / 60).toString().padStart(2, '0');
          const ss = Math.floor(sec % 60).toString().padStart(2, '0');
          const cc = Math.floor((sec % 1) * 100).toString().padStart(2, '0');
          lines.push(`[${mm}:${ss}.${cc}] ${lineText || '♪'}`);
        } else {
          lines.push(lineText || formatAudioTime(0));
        }
      }
      if (lines.length > 0) return lines.join('\n');
    }

    pos += 10 + frameSize;
  }

  return unsynced;
}

function extractFromMp4OrVorbis(data: Uint8Array): string | null {
  // Scan for MP4 ©lyr atom: [0xA9, 'l', 'y', 'r'] followed by 'data' sub-atom
  const lyrMarker = [0xa9, 0x6c, 0x79, 0x72];
  for (let i = 4; i + 20 < data.length; i++) {
    if (
      data[i] === lyrMarker[0] &&
      data[i + 1] === lyrMarker[1] &&
      data[i + 2] === lyrMarker[2] &&
      data[i + 3] === lyrMarker[3]
    ) {
      const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
      const atomSize = view.getUint32(i - 4, false);
      const end = Math.min(data.length, i - 4 + atomSize);
      for (let j = i + 4; j + 12 < end; j++) {
        if (
          data[j] === 0x64 && // d
          data[j + 1] === 0x61 && // a
          data[j + 2] === 0x74 && // t
          data[j + 3] === 0x61 // a
        ) {
          const dataSize = view.getUint32(j - 4, false);
          const textStart = j + 12;
          const textEnd = Math.min(data.length, j - 4 + dataSize);
          if (textEnd > textStart) {
            const text = decodeText(data.subarray(textStart, textEnd), 3);
            if (text) return text;
          }
        }
      }
    }
  }

  // Scan Vorbis/FLAC UTF-8 comments for LYRICS= or UNSYNCEDLYRICS=
  const ascii = new TextDecoder('utf-8', { fatal: false });
  const keys = ['LYRICS=', 'UNSYNCEDLYRICS=', 'lyrics=', 'unsyncedlyrics='];
  for (const key of keys) {
    const keyBytes = Array.from(key).map((c) => c.charCodeAt(0));
    outer: for (let i = 4; i + keyBytes.length < data.length; i++) {
      for (let k = 0; k < keyBytes.length; k++) {
        if (data[i + k] !== keyBytes[k]) continue outer;
      }
      const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
      const len = view.getUint32(i - 4, true); // Vorbis comment length is little-endian
      if (len > keyBytes.length && len < 200_000 && i + len <= data.length) {
        const raw = ascii.decode(data.subarray(i + keyBytes.length, i + len)).trim();
        if (raw) return raw;
      }
    }
  }

  return null;
}

/** Attempts to extract embedded lyrics offline from MP3, M4A/MP4, FLAC, or OGG files. */
export async function extractEmbeddedLyrics(blob: Blob): Promise<string | null> {
  try {
    const slice = blob.slice(0, Math.min(blob.size, MAX_HEADER_BYTES));
    const buf = await slice.arrayBuffer();
    const data = new Uint8Array(buf);
    return extractFromId3v2(data) ?? extractFromMp4OrVorbis(data);
  } catch {
    return null;
  }
}
