/**
 * Data types and default configuration for the Music & Lyrics extension.
 *
 * Settings structure overview:
 * - theme: 'light' | 'dark' | 'custom' — switches between preset palettes or customColors.
 * - customColors: hex strings used when theme === 'custom' (background, text, accent, progress).
 * - size: 'compact' | 'normal' | 'expanded' — controls bar padding, album art size, and control density.
 * - opacity: 40–100 (%) — controls bar surface translucency.
 * - cornerRadius: 0–28 (px) — controls rounding on the player bar and collapsible drawers.
 * - visibility toggles (showAlbumArt, showLyricsButton, showVolume, showTime) — hide/show bar sections.
 * - buttonOrder: ordered list of interactive control IDs rendered in the action strip.
 * - lyricFontSize: 12–22 (px) and lyricHighlight: 'bold' | 'underline' | 'background'.
 * - position: 'auto' | 'top-of-keyboard' | 'bottom' — controls keyboard-aware docking behavior.
 * - visibilityScope: 'always' | 'notes-only' — show bar across the whole app or only inside notes.
 * - persistLocalAudio: true stores uploaded audio blobs in IndexedDB so files survive reloads;
 *   false keeps lightweight metadata only in localStorage.
 * - onlineEnabled & lyricsApiEndpoint: opt-in only (OFF by default) for streaming URLs and LRCLIB lookup.
 */

export type MusicThemeMode = 'light' | 'dark' | 'custom';
export type MusicBarSize = 'compact' | 'normal' | 'expanded';
export type MusicPositionMode = 'auto' | 'top-of-keyboard' | 'bottom';
export type MusicVisibilityScope = 'always' | 'notes-only';
export type LyricHighlightStyle = 'bold' | 'underline' | 'background';

export type MusicControlButtonId =
  | 'prev'
  | 'playPause'
  | 'next'
  | 'lyrics'
  | 'playlist'
  | 'pin';

export interface MusicCustomColors {
  background: string;
  text: string;
  accent: string;
  progress: string;
}

export interface MusicPlayerSettings {
  theme: MusicThemeMode;
  customColors: MusicCustomColors;
  size: MusicBarSize;
  opacity: number; // 40–100 (%)
  cornerRadius: number; // 0–28 (px)
  showAlbumArt: boolean;
  showLyricsButton: boolean;
  showVolume: boolean;
  showTime: boolean;
  buttonOrder: MusicControlButtonId[];
  lyricFontSize: number; // 12–22 (px)
  lyricHighlight: LyricHighlightStyle;
  position: MusicPositionMode;
  visibilityScope: MusicVisibilityScope;
  persistLocalAudio: boolean;
  onlineEnabled: boolean;
  lyricsApiEndpoint: string;
  volume: number; // 0–1
  muted: boolean;
}

export interface MusicTrack {
  id: string;
  title: string;
  artist: string;
  album?: string;
  durationSec?: number;
  sourceType: 'local' | 'stream';
  /** Media blob ID inside IndexedDB `mediaBlobs` when persisted locally. */
  audioBlobId?: string;
  /** Optional cover art blob ID inside IndexedDB `mediaBlobs`. */
  artBlobId?: string;
  /** Optional streaming audio URL (used only when online features are enabled). */
  streamUrl?: string;
  /** Optional remote cover art URL. */
  artUrl?: string;
  /** Attached raw lyrics text (plain text or LRC timestamped lines). */
  lyrics?: string;
  addedAt: number;
}

export interface MusicPlaybackState {
  lastTrackId: string | null;
  lastTimeSec: number;
}

export interface LrcLine {
  timeSec: number;
  text: string;
}

export const MUSIC_ADDON_ID = 'music-lyrics-player';

export const DEFAULT_MUSIC_BUTTON_ORDER: MusicControlButtonId[] = [
  'prev',
  'playPause',
  'next',
  'lyrics',
  'playlist',
  'pin',
];

export const MUSIC_BUTTON_LABELS: Record<MusicControlButtonId, string> = {
  prev: 'Previous track',
  playPause: 'Play / Pause',
  next: 'Next track',
  lyrics: 'Lyrics panel',
  playlist: 'Playlist drawer',
  pin: 'Pin position',
};

export const DEFAULT_MUSIC_SETTINGS: MusicPlayerSettings = {
  theme: 'dark',
  customColors: {
    background: '#1c1e23',
    text: '#eceae4',
    accent: '#7aa2f7',
    progress: '#7aa2f7',
  },
  size: 'compact',
  opacity: 96,
  cornerRadius: 14,
  showAlbumArt: true,
  showLyricsButton: true,
  showVolume: true,
  showTime: true,
  buttonOrder: [...DEFAULT_MUSIC_BUTTON_ORDER],
  lyricFontSize: 14,
  lyricHighlight: 'background',
  position: 'auto',
  visibilityScope: 'always',
  persistLocalAudio: true,
  onlineEnabled: false,
  lyricsApiEndpoint: 'https://lrclib.net/api/get',
  volume: 0.8,
  muted: false,
};
