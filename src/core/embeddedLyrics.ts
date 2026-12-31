import { formatAudioTime } from './lrcParser';

/**
 * Offline zero-dependency audio MIME normalizer, error helper, and embedded tag extractor.
 *
 * Inspects bounded head (2 MB) and tail (1.5 MB) slices of local audio files so tags stored
 * at either end of MP3, MP4/M4A, FLAC, and OGG files are recovered quickly without reading
 * entire 40+ MB lossless files into memory.
 */

const MAX_HEAD_BYTES = 1024 * 1024 * 2;
const MAX_TAIL_BYTES = 1024 * 1024 * 1.5;

const EXT_TO_MIME: Record<string, string> = {
  m4a: 'audio/mp4',
  m4b: 'audio/mp4',
  mp4: 'audio/mp4',
  flac: 'audio/flac',
  mp3: 'audio/mpeg',
  aac: 'audio/aac',
  ogg: 'audio/ogg',
  oga: 'audio/ogg',
  opus: 'audio/opus',
  wav: 'audio/wav',
  webm: 'audio/webm',
  wma: 'audio/x-ms-wma',
  aiff: 'audio/aiff',
  aif: 'audio/aiff',
  amr: 'audio/amr',
  mid: 'audio/midi',
  midi: 'audio/midi',
};

const NON_STANDARD_MIMES = new Set([
  '',
  'application/octet-stream',
  'audio/x-m4a',
  'audio/m4a',
  'audio/mp4a-latm',
  'video/mp4',
  'audio/x-flac',
  'application/x-flac',
  'audio/vorbis',
]);

/** Normalizes non-standard or missing browser File/Blob MIME types (especially .m4a and .flac). */
export function normalizeAudioMimeType(fileName?: string, rawType?: string): string {
  const cleanRaw = (rawType ?? '').trim().toLowerCase().split(';')[0];
  const ext = fileName?.split('.').pop()?.trim().toLowerCase() ?? '';
  const mapped = EXT_TO_MIME[ext];
  if (mapped && (!cleanRaw || NON_STANDARD_MIMES.has(cleanRaw))) {
    return mapped;
  }
  if (cleanRaw === 'audio/x-m4a' || cleanRaw === 'audio/m4a') return 'audio/mp4';
  if (cleanRaw === 'audio/x-flac' || cleanRaw === 'application/x-flac') return 'audio/flac';
  if (cleanRaw) return cleanRaw;
  return mapped || 'audio/mpeg';
}

/** Re-wraps an audio Blob with a standard playable MIME type when the source Blob lacks one. */
export function ensurePlayableAudioBlob(
  blob: Blob,
  fileName?: string,
  rawType?: string,
): Blob {
  const normalized = normalizeAudioMimeType(fileName, rawType || blob.type);
  if (blob.type === normalized) return blob;
  return new Blob([blob], { type: normalized });
}

/** Produces a helpful offline error message when an audio element fails to decode a track. */
export function diagnoseAudioMediaError(
  err: MediaError | null,
  fileName?: string,
  codecHint?: string,
): string {
  const ext = fileName?.split('.').pop()?.toUpperCase();
  if (codecHint && /dolby|atmos|e-ac-3|ac-3|ac-4|alac/i.test(codecHint)) {
    return `${codecHint} cannot be decoded in a web browser — use the native Android app (Media3 ExoPlayer) for playback.`;
  }
  if (!err) {
    return ext
      ? `Browser could not play this ${ext} file.`
      : 'Browser could not play this audio file.';
  }
  switch (err.code) {
    case MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED:
      if (ext === 'M4A') {
        return 'This M4A codec (such as Dolby Atmos E-AC-3 or Apple Lossless ALAC) is unsupported in web browsers; Android native uses Media3.';
      }
      return ext
        ? `This ${ext} codec is not supported by your browser.`
        : 'Audio format or codec is not supported by your browser.';
    case MediaError.MEDIA_ERR_DECODE:
      return ext
        ? `Failed to decode ${ext} audio frames (file may be corrupted or uses an unsupported codec).`
        : 'Audio decode error in browser playback engine.';
    case MediaError.MEDIA_ERR_NETWORK:
      return 'Network error while loading audio stream.';
    default:
      return 'Audio playback failed.';
  }
}

export interface EmbeddedAudioMetadata {
  lyrics?: string;
  title?: string;
  artist?: string;
  album?: string;
  artworkBlob?: Blob;
  audioCodec?: string;
}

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

function parseId3v2Metadata(data: Uint8Array, out: EmbeddedAudioMetadata): boolean {
  if (data.length < 10) return false;
  if (data[0] !== 0x49 || data[1] !== 0x44 || data[2] !== 0x33) return false; // "ID3"

  const version = data[3];
  const flags = data[5];
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const tagSize = Math.min(data.length, 10 + readSynchsafe(view, 6));
  let pos = 10;

  // Skip optional ID3v2 extended header
  if ((flags & 0x40) !== 0 && pos + 4 <= tagSize) {
    const extSize = version === 4 ? readSynchsafe(view, pos) : view.getUint32(pos, false);
    pos += Math.max(4, extSize);
  }

  let unsynced: string | undefined;

  while (pos + 10 <= tagSize) {
    const id = String.fromCharCode(data[pos], data[pos + 1], data[pos + 2], data[pos + 3]);
    if (!/^[A-Z0-9]{4}$/.test(id)) break;

    const frameSize = version === 4 ? readSynchsafe(view, pos + 4) : view.getUint32(pos + 4, false);
    if (frameSize <= 0 || pos + 10 + frameSize > tagSize) break;

    const payload = data.subarray(pos + 10, pos + 10 + frameSize);

    if (id === 'TIT2' && payload.length > 1 && !out.title) {
      out.title = decodeText(payload.subarray(1), payload[0]) || undefined;
    } else if (id === 'TPE1' && payload.length > 1 && !out.artist) {
      out.artist = decodeText(payload.subarray(1), payload[0]) || undefined;
    } else if (id === 'TALB' && payload.length > 1 && !out.album) {
      out.album = decodeText(payload.subarray(1), payload[0]) || undefined;
    } else if (id === 'USLT' && payload.length > 4) {
      const encoding = payload[0];
      const descEnd = findNullTerminator(payload, 4, encoding);
      const textStart = descEnd + (encoding === 1 || encoding === 2 ? 2 : 1);
      if (textStart < payload.length) {
        const text = decodeText(payload.subarray(textStart), encoding);
        if (text) unsynced = text;
      }
    } else if (id === 'TXXX' && payload.length > 2 && !out.lyrics && !unsynced) {
      const encoding = payload[0];
      const descEnd = findNullTerminator(payload, 1, encoding);
      const desc = decodeText(payload.subarray(1, descEnd), encoding).toLowerCase();
      if (desc.includes('lyric')) {
        const textStart = descEnd + (encoding === 1 || encoding === 2 ? 2 : 1);
        if (textStart < payload.length) {
          const text = decodeText(payload.subarray(textStart), encoding);
          if (text) unsynced = text;
        }
      }
    } else if (id === 'SYLT' && payload.length > 6) {
      const encoding = payload[0];
      const tsFormat = payload[5];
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
          lines.push(lineText);
        }
      }
      if (lines.length > 0) {
        out.lyrics = lines.join('\n');
      }
    } else if (id === 'APIC' && payload.length > 4 && !out.artworkBlob) {
      const encoding = payload[0];
      const mimeEnd = payload.indexOf(0, 1);
      if (mimeEnd > 0) {
        const mime = decodeText(payload.subarray(1, mimeEnd), 0) || 'image/jpeg';
        const picTypeIdx = mimeEnd + 1;
        const descStart = picTypeIdx + 1;
        if (descStart < payload.length) {
          const descEnd = findNullTerminator(payload, descStart, encoding);
          const imgStart = descEnd + (encoding === 1 || encoding === 2 ? 2 : 1);
          if (imgStart < payload.length) {
            const imgSlice = payload.slice(imgStart);
            out.artworkBlob = new Blob([imgSlice], { type: mime });
          }
        }
      }
    }

    pos += 10 + frameSize;
  }

  if (!out.lyrics && unsynced) out.lyrics = unsynced;
  return Boolean(out.lyrics || out.title || out.artist || out.artworkBlob);
}

function readMp4AtomData(
  data: Uint8Array,
  view: DataView,
  marker: readonly [number, number, number, number],
  callback: (dataType: number, payload: Uint8Array) => boolean | void,
): void {
  for (let i = 4; i + 16 < data.length; i++) {
    if (
      data[i] === marker[0] &&
      data[i + 1] === marker[1] &&
      data[i + 2] === marker[2] &&
      data[i + 3] === marker[3]
    ) {
      const atomSize = view.getUint32(i - 4, false);
      if (atomSize < 20 || atomSize > 10_000_000) continue;
      const end = Math.min(data.length, i - 4 + atomSize);
      for (let j = i + 4; j + 12 < end; j++) {
        if (
          data[j] === 0x64 && // d
          data[j + 1] === 0x61 && // a
          data[j + 2] === 0x74 && // t
          data[j + 3] === 0x61 // a
        ) {
          const dataSize = view.getUint32(j - 4, false);
          if (dataSize < 16 || dataSize > atomSize) continue;
          const dataType = view.getUint32(j + 4, false) & 0xffffff;
          const payloadStart = j + 12;
          const payloadEnd = Math.min(end, j - 4 + dataSize);
          if (payloadEnd > payloadStart) {
            const stop = callback(dataType, data.subarray(payloadStart, payloadEnd));
            if (stop) return;
          }
        }
      }
    }
  }
}

function parseMp4Atoms(data: Uint8Array, out: EmbeddedAudioMetadata): void {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);

  if (!out.lyrics) {
    readMp4AtomData(data, view, [0xa9, 0x6c, 0x79, 0x72], (_type, payload) => {
      const text = decodeText(payload, 3);
      if (text) {
        out.lyrics = text;
        return true;
      }
    });
  }
  if (!out.title) {
    readMp4AtomData(data, view, [0xa9, 0x6e, 0x61, 0x6d], (_type, payload) => {
      const text = decodeText(payload, 3);
      if (text) {
        out.title = text;
        return true;
      }
    });
  }
  if (!out.artist) {
    readMp4AtomData(data, view, [0xa9, 0x41, 0x52, 0x54], (_type, payload) => {
      const text = decodeText(payload, 3);
      if (text) {
        out.artist = text;
        return true;
      }
    });
  }
  if (!out.album) {
    readMp4AtomData(data, view, [0xa9, 0x61, 0x6c, 0x62], (_type, payload) => {
      const text = decodeText(payload, 3);
      if (text) {
        out.album = text;
        return true;
      }
    });
  }
  if (!out.artworkBlob) {
    readMp4AtomData(data, view, [0x63, 0x6f, 0x76, 0x72], (dataType, payload) => {
      const mime = dataType === 14 ? 'image/png' : 'image/jpeg';
      out.artworkBlob = new Blob([payload.slice()], { type: mime });
      return true;
    });
  }

  // Inspect stsd sample entry FourCC for Dolby Atmos / AC-3 / ALAC / AAC detection
  if (!out.audioCodec) {
    for (let i = 4; i + 24 <= data.length; i++) {
      if (
        data[i] === 0x73 && // s
        data[i + 1] === 0x74 && // t
        data[i + 2] === 0x73 && // s
        data[i + 3] === 0x64 // d
      ) {
        const codecPos = i + 16;
        if (codecPos + 4 <= data.length) {
          const fourcc = String.fromCharCode(
            data[codecPos],
            data[codecPos + 1],
            data[codecPos + 2],
            data[codecPos + 3],
          );
          if (fourcc === 'ec-3') out.audioCodec = 'Dolby Digital Plus / Atmos (E-AC-3)';
          else if (fourcc === 'ac-3') out.audioCodec = 'Dolby Digital (AC-3)';
          else if (fourcc === 'ac-4') out.audioCodec = 'Dolby AC-4';
          else if (fourcc === 'mlpa') out.audioCodec = 'Dolby TrueHD / MLP';
          else if (fourcc === 'alac') out.audioCodec = 'Apple Lossless (ALAC)';
          else if (fourcc === 'mp4a') out.audioCodec = 'AAC (mp4a)';
          else if (fourcc === 'fLaC') out.audioCodec = 'FLAC in MP4';
          else if (fourcc === 'Opus' || fourcc === 'opus') out.audioCodec = 'Opus in MP4';
          if (out.audioCodec) break;
        }
      }
    }
  }
}

function parseFlacBlocks(data: Uint8Array, out: EmbeddedAudioMetadata): void {
  // Locate "fLaC" magic (allowing an optional leading ID3v2 header)
  let offset = -1;
  for (let i = 0; i + 4 <= Math.min(data.length, 65_536); i++) {
    if (
      data[i] === 0x66 && // f
      data[i + 1] === 0x4c && // L
      data[i + 2] === 0x61 && // a
      data[i + 3] === 0x43 // C
    ) {
      offset = i + 4;
      break;
    }
  }
  if (offset < 0) return;

  const utf8 = new TextDecoder('utf-8', { fatal: false });
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);

  while (offset + 4 <= data.length) {
    const header = data[offset];
    const isLast = (header & 0x80) !== 0;
    const blockType = header & 0x7f;
    const blockLength =
      (data[offset + 1] << 16) | (data[offset + 2] << 8) | data[offset + 3];
    const blockStart = offset + 4;
    const blockEnd = blockStart + blockLength;
    if (blockEnd > data.length) break;

    if (blockType === 4 && blockStart + 8 <= blockEnd) {
      // VORBIS_COMMENT
      let c = blockStart;
      const vendorLen = view.getUint32(c, true);
      c += 4 + vendorLen;
      if (c + 4 <= blockEnd) {
        const count = view.getUint32(c, true);
        c += 4;
        for (let k = 0; k < count && c + 4 <= blockEnd; k++) {
          const entryLen = view.getUint32(c, true);
          c += 4;
          if (entryLen > 0 && c + entryLen <= blockEnd) {
            const entry = utf8.decode(data.subarray(c, c + entryLen));
            const eq = entry.indexOf('=');
            if (eq > 0) {
              const key = entry.slice(0, eq).trim().toUpperCase();
              const val = entry.slice(eq + 1).trim();
              if (val) {
                if ((key === 'SYNCEDLYRICS' || key === 'LYRICS' || key === 'UNSYNCEDLYRICS') && !out.lyrics) {
                  out.lyrics = val;
                } else if (key === 'SYNCEDLYRICS') {
                  out.lyrics = val;
                } else if (key === 'TITLE' && !out.title) {
                  out.title = val;
                } else if (key === 'ARTIST' && !out.artist) {
                  out.artist = val;
                } else if (key === 'ALBUM' && !out.album) {
                  out.album = val;
                }
              }
            }
          }
          c += entryLen;
        }
      }
    } else if (blockType === 6 && !out.artworkBlob && blockStart + 32 <= blockEnd) {
      // FLAC PICTURE block
      let p = blockStart + 4; // skip picture type
      const mimeLen = view.getUint32(p, false);
      p += 4;
      if (p + mimeLen + 4 <= blockEnd) {
        const mime = utf8.decode(data.subarray(p, p + mimeLen)) || 'image/jpeg';
        p += mimeLen;
        const descLen = view.getUint32(p, false);
        p += 4 + descLen + 16; // skip width, height, depth, colors
        if (p + 4 <= blockEnd) {
          const imgLen = view.getUint32(p, false);
          p += 4;
          if (imgLen > 0 && p + imgLen <= blockEnd) {
            out.artworkBlob = new Blob([data.slice(p, p + imgLen)], { type: mime });
          }
        }
      }
    }

    offset = blockEnd;
    if (isLast) break;
  }
}

function parseGenericVorbisComments(data: Uint8Array, out: EmbeddedAudioMetadata): void {
  const utf8 = new TextDecoder('utf-8', { fatal: false });
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const fields: Array<{ keys: string[]; assign: (val: string) => void; filled: () => boolean }> = [
    {
      keys: ['SYNCEDLYRICS=', 'LYRICS=', 'UNSYNCEDLYRICS=', 'syncedlyrics=', 'lyrics=', 'unsyncedlyrics='],
      assign: (v) => {
        out.lyrics = v;
      },
      filled: () => Boolean(out.lyrics),
    },
    {
      keys: ['TITLE=', 'title='],
      assign: (v) => {
        out.title = v;
      },
      filled: () => Boolean(out.title),
    },
    {
      keys: ['ARTIST=', 'artist='],
      assign: (v) => {
        out.artist = v;
      },
      filled: () => Boolean(out.artist),
    },
  ];

  for (const field of fields) {
    if (field.filled()) continue;
    for (const key of field.keys) {
      if (field.filled()) break;
      const keyBytes = Array.from(key).map((c) => c.charCodeAt(0));
      outer: for (let i = 4; i + keyBytes.length < data.length; i++) {
        for (let k = 0; k < keyBytes.length; k++) {
          if (data[i + k] !== keyBytes[k]) continue outer;
        }
        const len = view.getUint32(i - 4, true);
        if (len > keyBytes.length && len < 200_000 && i + len <= data.length) {
          const val = utf8.decode(data.subarray(i + keyBytes.length, i + len)).trim();
          if (val) {
            field.assign(val);
            break;
          }
        }
      }
    }
  }
}

function inspectChunk(data: Uint8Array, out: EmbeddedAudioMetadata): void {
  parseId3v2Metadata(data, out);
  parseFlacBlocks(data, out);
  parseMp4Atoms(data, out);
  parseGenericVorbisComments(data, out);
}

/** Extracts embedded lyrics, title/artist/album tags, and cover artwork offline from audio files. */
export async function extractEmbeddedMetadata(blob: Blob): Promise<EmbeddedAudioMetadata> {
  const out: EmbeddedAudioMetadata = {};
  try {
    const headSize = Math.min(blob.size, MAX_HEAD_BYTES);
    const headBuf = await blob.slice(0, headSize).arrayBuffer();
    inspectChunk(new Uint8Array(headBuf), out);

    // M4A/MP4 files frequently write moov/udta/ilst metadata at the tail after audio frames
    if (blob.size > headSize && (!out.lyrics || !out.artworkBlob || !out.title)) {
      const tailStart = Math.max(headSize, blob.size - MAX_TAIL_BYTES);
      const tailBuf = await blob.slice(tailStart, blob.size).arrayBuffer();
      inspectChunk(new Uint8Array(tailBuf), out);
    }
  } catch {
    // Ignore malformed tags gracefully
  }
  return out;
}

/** Backwards-compatible wrapper returning only embedded lyrics text when found. */
export async function extractEmbeddedLyrics(blob: Blob): Promise<string | null> {
  const meta = await extractEmbeddedMetadata(blob);
  return meta.lyrics ?? null;
}
