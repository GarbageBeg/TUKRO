import {
  DEFAULT_MUSIC_BUTTON_ORDER,
  DEFAULT_MUSIC_GESTURES,
  DEFAULT_MUSIC_SETTINGS,
  MUSIC_ADDON_ID,
  type MusicControlButtonId,
  type MusicPlaybackState,
  type MusicPlayerSettings,
  type MusicTrack,
} from '../types/music';
import { db } from './db';

const SETTINGS_KEY = 'notesxfast.music.settings.v1';
const PLAYLIST_KEY = 'notesxfast.music.playlist.v1';
const PLAYBACK_KEY = 'notesxfast.music.playback.v1';
export const MUSIC_SETTINGS_EVENT = 'nx:music-settings-changed';

/** Loads customization settings from localStorage and merges cleanly with defaults. */
export function loadMusicSettings(): MusicPlayerSettings {
  if (typeof window === 'undefined') return DEFAULT_MUSIC_SETTINGS;
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_MUSIC_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<MusicPlayerSettings>;
    const validIds = new Set<MusicControlButtonId>(DEFAULT_MUSIC_BUTTON_ORDER);
    const savedOrder = Array.isArray(parsed.buttonOrder)
      ? parsed.buttonOrder.filter((id): id is MusicControlButtonId => validIds.has(id))
      : [];
    const missing = DEFAULT_MUSIC_BUTTON_ORDER.filter((id) => !savedOrder.includes(id));
    const hiddenButtons = Array.isArray(parsed.hiddenButtons)
      ? parsed.hiddenButtons.filter((id): id is MusicControlButtonId => validIds.has(id))
      : [];

    return {
      ...DEFAULT_MUSIC_SETTINGS,
      ...parsed,
      customColors: {
        ...DEFAULT_MUSIC_SETTINGS.customColors,
        ...(parsed.customColors ?? {}),
      },
      gestures: {
        ...DEFAULT_MUSIC_GESTURES,
        ...(parsed.gestures ?? {}),
      },
      barLyricsMode: parsed.barLyricsMode ?? DEFAULT_MUSIC_SETTINGS.barLyricsMode,
      customPresets: Array.isArray(parsed.customPresets) ? parsed.customPresets : [],
      buttonOrder: [...savedOrder, ...missing],
      hiddenButtons,
      opacity: clamp(parsed.opacity, 40, 100, DEFAULT_MUSIC_SETTINGS.opacity),
      cornerRadius: clamp(parsed.cornerRadius, 0, 28, DEFAULT_MUSIC_SETTINGS.cornerRadius),
      lyricFontSize: clamp(parsed.lyricFontSize, 12, 22, DEFAULT_MUSIC_SETTINGS.lyricFontSize),
      volume: clamp(parsed.volume, 0, 1, DEFAULT_MUSIC_SETTINGS.volume),
    };
  } catch {
    return DEFAULT_MUSIC_SETTINGS;
  }
}

export function saveMusicSettings(settings: MusicPlayerSettings, broadcast = true): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    if (broadcast) {
      window.dispatchEvent(new CustomEvent(MUSIC_SETTINGS_EVENT, { detail: settings }));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function loadMusicPlaylist(): MusicTrack[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(PLAYLIST_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as MusicTrack[]) : [];
  } catch {
    return [];
  }
}

export function saveMusicPlaylist(tracks: MusicTrack[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PLAYLIST_KEY, JSON.stringify(tracks));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadMusicPlayback(): MusicPlaybackState {
  if (typeof window === 'undefined') return { lastTrackId: null, lastTimeSec: 0, activeFolder: null };
  try {
    const raw = window.localStorage.getItem(PLAYBACK_KEY);
    if (!raw) return { lastTrackId: null, lastTimeSec: 0, activeFolder: null };
    const parsed = JSON.parse(raw) as Partial<MusicPlaybackState>;
    return {
      lastTrackId: typeof parsed.lastTrackId === 'string' ? parsed.lastTrackId : null,
      lastTimeSec:
        typeof parsed.lastTimeSec === 'number' && Number.isFinite(parsed.lastTimeSec)
          ? Math.max(0, parsed.lastTimeSec)
          : 0,
      activeFolder: typeof parsed.activeFolder === 'string' ? parsed.activeFolder : null,
    };
  } catch {
    return { lastTrackId: null, lastTimeSec: 0, activeFolder: null };
  }
}

export function saveMusicPlayback(state: MusicPlaybackState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PLAYBACK_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

/** Saves an uploaded local audio or cover-art blob in the existing IndexedDB mediaBlobs store. */
export async function saveMusicMediaBlob(id: string, blob: Blob, mimeType: string): Promise<void> {
  await db.mediaBlobs.put({
    id,
    blob,
    mimeType: mimeType || blob.type || 'application/octet-stream',
    addonId: MUSIC_ADDON_ID,
    createdAt: Date.now(),
  });
}

export async function getMusicMediaBlob(id: string): Promise<Blob | null> {
  const rec = await db.mediaBlobs.get(id);
  return rec?.blob ?? null;
}

export async function deleteMusicMediaBlob(id: string): Promise<void> {
  await db.mediaBlobs.delete(id);
}

export async function clearAllMusicMediaBlobs(): Promise<number> {
  const items = await db.mediaBlobs.where('addonId').equals(MUSIC_ADDON_ID).toArray();
  if (items.length === 0) return 0;
  await db.mediaBlobs.bulkDelete(items.map((x) => x.id));
  return items.length;
}

function clamp(val: unknown, min: number, max: number, fallback: number): number {
  if (typeof val !== 'number' || Number.isNaN(val)) return fallback;
  return Math.min(max, Math.max(min, val));
}
