import type { LrcLine } from '../types/music';

const LRC_TIME_RE = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g;
const LRC_META_RE = /^\[(ti|ar|al|by|offset|length|re|ve):.*\]$/i;

export interface ParsedLyrics {
  isSynced: boolean;
  lines: LrcLine[];
  plainLines: string[];
}

/** Parses raw LRC timestamped lyrics or plain text lyrics into a structured view model. */
export function parseLyrics(raw?: string | null): ParsedLyrics {
  if (!raw || !raw.trim()) {
    return { isSynced: false, lines: [], plainLines: [] };
  }

  const rows = raw.split(/\r?\n/);
  const timed: LrcLine[] = [];
  const plain: string[] = [];

  for (const rawLine of rows) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    if (LRC_META_RE.test(trimmed)) continue;

    LRC_TIME_RE.lastIndex = 0;
    const matches = Array.from(trimmed.matchAll(LRC_TIME_RE));
    if (matches.length > 0) {
      const text = trimmed.replace(LRC_TIME_RE, '').trim();
      for (const m of matches) {
        const mins = Number(m[1]);
        const secs = Number(m[2]);
        const fracRaw = m[3] ?? '0';
        const frac = Number(fracRaw) / Math.pow(10, fracRaw.length);
        const timeSec = mins * 60 + secs + frac;
        if (Number.isFinite(timeSec)) {
          timed.push({ timeSec, text: text || '♪' });
        }
      }
    } else {
      plain.push(trimmed);
    }
  }

  if (timed.length > 0) {
    timed.sort((a, b) => a.timeSec - b.timeSec);
    return { isSynced: true, lines: timed, plainLines: timed.map((l) => l.text) };
  }

  return { isSynced: false, lines: [], plainLines: plain };
}

/** Returns the active synced lyric index for the current playback timestamp. */
export function findActiveLyricIndex(lines: LrcLine[], currentTimeSec: number): number {
  if (lines.length === 0) return -1;
  let active = -1;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].timeSec <= currentTimeSec + 0.15) {
      active = i;
    } else {
      break;
    }
  }
  return active;
}

/** Formats seconds into m:ss (e.g. 0:42, 3:09, 12:04). */
export function formatAudioTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export interface LyricsLookupResult {
  ok: true;
  lyrics: string;
  synced: boolean;
}

export interface LyricsLookupFailure {
  ok: false;
  message: string;
}

/**
 * Optional, strictly user-initiated lyrics fetch against a configurable JSON API (default: LRCLIB).
 * Validates endpoint URL protocol and returns clear plain-language errors when offline or unmatched.
 */
export async function fetchLyricsFromProvider(opts: {
  endpoint: string;
  title: string;
  artist: string;
  durationSec?: number;
}): Promise<LyricsLookupResult | LyricsLookupFailure> {
  const cleanEndpoint = opts.endpoint.trim();
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(cleanEndpoint);
  } catch {
    return { ok: false, message: 'Invalid lyrics provider URL. Check the endpoint in settings.' };
  }
  if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
    return { ok: false, message: 'Lyrics provider URL must start with https:// or http://.' };
  }

  const title = opts.title.trim();
  if (!title) {
    return { ok: false, message: 'Add a track title before searching for lyrics.' };
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { ok: false, message: 'You appear to be offline. Paste lyrics or import a .lrc file instead.' };
  }

  parsedUrl.searchParams.set('track_name', title);
  if (opts.artist.trim()) parsedUrl.searchParams.set('artist_name', opts.artist.trim());
  if (opts.durationSec && opts.durationSec > 0) {
    parsedUrl.searchParams.set('duration', String(Math.round(opts.durationSec)));
  }

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(parsedUrl.toString(), { signal: controller.signal });
    if (res.status === 404) {
      return { ok: false, message: 'No matching lyrics found for this track.' };
    }
    if (!res.ok) {
      return { ok: false, message: `Lyrics lookup failed (status ${res.status}).` };
    }
    const data = (await res.json()) as {
      syncedLyrics?: string | null;
      plainLyrics?: string | null;
      lyrics?: string | null;
    };
    if (data.syncedLyrics && data.syncedLyrics.trim()) {
      return { ok: true, lyrics: data.syncedLyrics.trim(), synced: true };
    }
    if (data.plainLyrics && data.plainLyrics.trim()) {
      return { ok: true, lyrics: data.plainLyrics.trim(), synced: false };
    }
    if (data.lyrics && data.lyrics.trim()) {
      return { ok: true, lyrics: data.lyrics.trim(), synced: parseLyrics(data.lyrics).isSynced };
    }
    return { ok: false, message: 'No lyrics returned for this track.' };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { ok: false, message: 'Lyrics lookup timed out. Check your connection or endpoint.' };
    }
    return {
      ok: false,
      message: 'Could not reach the lyrics provider (network or CSP blocked). You can paste or import a .lrc file instead.',
    };
  } finally {
    window.clearTimeout(timeout);
  }
}
