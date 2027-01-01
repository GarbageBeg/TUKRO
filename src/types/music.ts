/**
 * Data types, built-in presets, and default configuration for the built-in Music & Lyrics feature.
 *
 * Settings structure overview:
 * - enabled: master on/off switch controlled from Settings -> Music.
 * - theme: 'light' | 'dark' | 'custom' — switches between preset palettes or customColors.
 * - customColors: hex strings used when theme === 'custom'.
 * - size: 'compact' | 'normal' | 'expanded'.
 * - progressStyle: 'full-bar' | 'bottom-hairline' | 'top-hairline' | 'slider' | 'glow-edge' | 'segmented'.
 * - barLyricsMode: how lyrics render beside the album art directly inside the bar.
 * - opacity (40–100%) and cornerRadius (0–28px).
 * - buttonOrder & hiddenButtons & buttonAlign: full control over what button goes where.
 * - gestures: customizable swipe right/left/up/down actions, active zone, and sensitivity.
 * - customPresets: user-saved visual & layout presets.
 * - mediaSource: 'in-app' (HTML audio + Web Media Session) or 'external-android' (Capacitor native bridge).
 * - autoReadEmbeddedLyrics: automatically inspect ID3v2 / MP4 / FLAC / OGG tags on import.
 */

export type MusicThemeMode = 'light' | 'dark' | 'custom';
export type MusicBarSize = 'compact' | 'normal' | 'expanded';
export type MusicPositionMode = 'auto' | 'top-of-keyboard' | 'bottom';
export type MusicVisibilityScope = 'always' | 'notes-only';
export type LyricHighlightStyle = 'bold' | 'underline' | 'background';
export type MusicMediaSource = 'in-app' | 'external-android';

export type MusicBarLyricsMode =
  | 'off'
  | 'replace-artist'
  | 'together'
  | 'current-next'
  | 'lyrics-only-1line';

export type MusicGestureSurface =
  | 'non-slider'
  | 'everywhere'
  | 'text-and-empty';

export type MusicProgressStyle =
  | 'full-bar'
  | 'bottom-hairline'
  | 'top-hairline'
  | 'slider'
  | 'glow-edge'
  | 'segmented';

export type MusicButtonAlign = 'left' | 'center' | 'right' | 'split';

export type MusicControlButtonId =
  | 'prev'
  | 'playPause'
  | 'next'
  | 'lyrics'
  | 'playlist'
  | 'volume'
  | 'pin'
  | 'settings';

export type MusicGestureActionId =
  | 'none'
  | 'nextTrack'
  | 'prevTrack'
  | 'play'
  | 'pause'
  | 'togglePlay'
  | 'toggleLyrics'
  | 'togglePlaylist'
  | 'toggleMute';

export interface MusicGesturesConfig {
  enabled: boolean;
  gestureSurface: MusicGestureSurface;
  swipeRight: MusicGestureActionId;
  swipeLeft: MusicGestureActionId;
  swipeDown: MusicGestureActionId;
  swipeUp: MusicGestureActionId;
  /** 0.4 (gentle) to 1.6 (firm). */
  sensitivity: number;
}

export interface MusicCustomColors {
  background: string;
  text: string;
  accent: string;
  progress: string;
}

export interface MusicPresetSnapshot {
  theme: MusicThemeMode;
  customColors: MusicCustomColors;
  size: MusicBarSize;
  progressStyle: MusicProgressStyle;
  barLyricsMode: MusicBarLyricsMode;
  opacity: number;
  cornerRadius: number;
  showAlbumArt: boolean;
  showLyricsButton: boolean;
  showVolume: boolean;
  showTime: boolean;
  buttonOrder: MusicControlButtonId[];
  hiddenButtons: MusicControlButtonId[];
  buttonAlign: MusicButtonAlign;
  lyricFontSize: number;
  lyricHighlight: LyricHighlightStyle;
}

export interface MusicPreset {
  id: string;
  name: string;
  builtIn?: boolean;
  config: MusicPresetSnapshot;
}

export interface MusicPlayerSettings extends MusicPresetSnapshot {
  enabled: boolean;
  position: MusicPositionMode;
  visibilityScope: MusicVisibilityScope;
  persistLocalAudio: boolean;
  autoReadEmbeddedLyrics: boolean;
  onlineEnabled: boolean;
  lyricsApiEndpoint: string;
  mediaSource: MusicMediaSource;
  gestures: MusicGesturesConfig;
  customPresets: MusicPreset[];
  volume: number; // 0–1
  muted: boolean;
}

export interface MusicTrack {
  id: string;
  title: string;
  artist: string;
  album?: string;
  folder?: string;
  fileName?: string;
  mimeType?: string;
  codecHint?: string;
  durationSec?: number;
  sourceType: 'local' | 'stream';
  contentUri?: string;
  mediaStoreId?: number;
  relativePath?: string;
  audioBlobId?: string;
  artBlobId?: string;
  streamUrl?: string;
  artUrl?: string;
  lyrics?: string;
  lyricsSource?: 'embedded' | 'manual' | 'lrc-file' | 'provider';
  addedAt: number;
}

export interface MusicPlaybackState {
  lastTrackId: string | null;
  lastTimeSec: number;
  activeFolder?: string | null;
}

export interface LrcLine {
  timeSec: number;
  text: string;
}

export const MUSIC_ADDON_ID = 'music-lyrics-player';

export const MUSIC_AUDIO_ACCEPT =
  'audio/*,.mp3,.wav,.flac,.m4a,.m4b,.aac,.ogg,.oga,.opus,.webm,.wma,.aiff,.aif,.alac,.amr,.mid,.midi,.mp4,.lrc';

export const DEFAULT_MUSIC_BUTTON_ORDER: MusicControlButtonId[] = [
  'prev',
  'playPause',
  'next',
  'lyrics',
  'playlist',
  'volume',
  'pin',
  'settings',
];

export const MUSIC_BUTTON_LABELS: Record<MusicControlButtonId, string> = {
  prev: 'Previous track',
  playPause: 'Play / Pause',
  next: 'Next track',
  lyrics: 'Lyrics panel',
  playlist: 'Playlist drawer',
  volume: 'Volume / Mute',
  pin: 'Pin position',
  settings: 'Music settings',
};

export const MUSIC_BAR_LYRICS_MODE_META: {
  id: MusicBarLyricsMode;
  label: string;
  desc: string;
}[] = [
  { id: 'replace-artist', label: 'Replace artist', desc: 'Title + live lyric line' },
  { id: 'together', label: 'Title + lyric', desc: 'Title · artist & live lyric' },
  { id: 'current-next', label: '2-line lyrics', desc: 'Current & upcoming line' },
  { id: 'lyrics-only-1line', label: '1 line only', desc: 'No title; 1-line lyric only' },
  { id: 'off', label: 'Off', desc: 'Show title & artist only' },
];

export const MUSIC_GESTURE_SURFACE_META: {
  id: MusicGestureSurface;
  label: string;
  desc: string;
}[] = [
  { id: 'non-slider', label: 'Except sliders', desc: 'Works over art, text & buttons' },
  { id: 'everywhere', label: 'Anywhere on bar', desc: 'Swipe anywhere across the bar' },
  { id: 'text-and-empty', label: 'Art, text & space', desc: 'Leaves control buttons tap-only' },
];

export const MUSIC_PROGRESS_STYLE_META: {
  id: MusicProgressStyle;
  label: string;
  desc: string;
}[] = [
  { id: 'full-bar', label: 'Full-bar fill', desc: 'Whole bar is scrubbable progress' },
  { id: 'slider', label: 'Classic slider', desc: 'Dedicated range bar below title' },
  { id: 'bottom-hairline', label: 'Bottom hairline', desc: 'Sleek 3px bottom edge line' },
  { id: 'top-hairline', label: 'Top hairline', desc: 'Crisp 3px top edge line' },
  { id: 'glow-edge', label: 'Glow edge', desc: 'Luminous accent bar along bottom' },
  { id: 'segmented', label: 'Segmented', desc: 'Compact equalizer-style bars' },
];

export const MUSIC_GESTURE_ACTION_META: Record<MusicGestureActionId, string> = {
  none: 'Do nothing',
  nextTrack: 'Next track',
  prevTrack: 'Previous track',
  play: 'Play music',
  pause: 'Pause music',
  togglePlay: 'Play / Pause',
  toggleLyrics: 'Toggle lyrics panel',
  togglePlaylist: 'Toggle playlist',
  toggleMute: 'Toggle mute',
};

export const DEFAULT_MUSIC_GESTURES: MusicGesturesConfig = {
  enabled: true,
  gestureSurface: 'non-slider',
  swipeRight: 'nextTrack',
  swipeLeft: 'prevTrack',
  swipeDown: 'pause',
  swipeUp: 'play',
  sensitivity: 1,
};

export const DEFAULT_MUSIC_SETTINGS: MusicPlayerSettings = {
  enabled: false,
  theme: 'dark',
  customColors: {
    background: '#1c1e23',
    text: '#eceae4',
    accent: '#7aa2f7',
    progress: '#7aa2f7',
  },
  size: 'compact',
  progressStyle: 'slider',
  barLyricsMode: 'replace-artist',
  opacity: 96,
  cornerRadius: 14,
  showAlbumArt: true,
  showLyricsButton: true,
  showVolume: true,
  showTime: true,
  buttonOrder: [...DEFAULT_MUSIC_BUTTON_ORDER],
  hiddenButtons: [],
  buttonAlign: 'right',
  lyricFontSize: 14,
  lyricHighlight: 'background',
  position: 'auto',
  visibilityScope: 'always',
  persistLocalAudio: false,
  autoReadEmbeddedLyrics: true,
  onlineEnabled: false,
  lyricsApiEndpoint: 'https://lrclib.net/api/get',
  mediaSource: 'in-app',
  gestures: { ...DEFAULT_MUSIC_GESTURES },
  customPresets: [],
  volume: 0.8,
  muted: false,
};

export const BUILTIN_MUSIC_PRESETS: MusicPreset[] = [
  {
    id: 'preset-full-bar',
    name: 'Full-Bar Progress',
    builtIn: true,
    config: {
      theme: 'dark',
      customColors: { background: '#17191f', text: '#f0eee8', accent: '#7aa2f7', progress: '#7aa2f7' },
      size: 'compact',
      progressStyle: 'full-bar',
      barLyricsMode: 'replace-artist',
      opacity: 95,
      cornerRadius: 14,
      showAlbumArt: true,
      showLyricsButton: true,
      showVolume: true,
      showTime: true,
      buttonOrder: ['prev', 'playPause', 'next', 'lyrics', 'playlist', 'volume', 'pin', 'settings'],
      hiddenButtons: [],
      buttonAlign: 'right',
      lyricFontSize: 14,
      lyricHighlight: 'background',
    },
  },
  {
    id: 'preset-minimal-pill',
    name: 'Minimal Pill',
    builtIn: true,
    config: {
      theme: 'dark',
      customColors: { background: '#181a20', text: '#eceae4', accent: '#73daca', progress: '#73daca' },
      size: 'compact',
      progressStyle: 'bottom-hairline',
      barLyricsMode: 'off',
      opacity: 90,
      cornerRadius: 24,
      showAlbumArt: true,
      showLyricsButton: false,
      showVolume: false,
      showTime: false,
      buttonOrder: ['playPause', 'next', 'playlist', 'settings', 'prev', 'lyrics', 'volume', 'pin'],
      hiddenButtons: ['prev', 'lyrics', 'volume', 'pin'],
      buttonAlign: 'right',
      lyricFontSize: 14,
      lyricHighlight: 'bold',
    },
  },
  {
    id: 'preset-lyrics-focus',
    name: 'Lyrics Focus',
    builtIn: true,
    config: {
      theme: 'dark',
      customColors: { background: '#14161b', text: '#f2f0ea', accent: '#e0af68', progress: '#e0af68' },
      size: 'normal',
      progressStyle: 'glow-edge',
      barLyricsMode: 'current-next',
      opacity: 96,
      cornerRadius: 16,
      showAlbumArt: true,
      showLyricsButton: true,
      showVolume: true,
      showTime: true,
      buttonOrder: ['lyrics', 'prev', 'playPause', 'next', 'playlist', 'volume', 'pin', 'settings'],
      hiddenButtons: [],
      buttonAlign: 'split',
      lyricFontSize: 17,
      lyricHighlight: 'underline',
    },
  },
  {
    id: 'preset-studio-expanded',
    name: 'Full Studio',
    builtIn: true,
    config: {
      theme: 'dark',
      customColors: { background: '#1c1e23', text: '#eceae4', accent: '#7aa2f7', progress: '#7aa2f7' },
      size: 'expanded',
      progressStyle: 'segmented',
      barLyricsMode: 'together',
      opacity: 98,
      cornerRadius: 16,
      showAlbumArt: true,
      showLyricsButton: true,
      showVolume: true,
      showTime: true,
      buttonOrder: [...DEFAULT_MUSIC_BUTTON_ORDER],
      hiddenButtons: [],
      buttonAlign: 'center',
      lyricFontSize: 15,
      lyricHighlight: 'background',
    },
  },
  {
    id: 'preset-paper-light',
    name: 'Editorial Paper',
    builtIn: true,
    config: {
      theme: 'light',
      customColors: { background: '#f7f5f0', text: '#1f1e1b', accent: '#2c4a3e', progress: '#2c4a3e' },
      size: 'normal',
      progressStyle: 'top-hairline',
      barLyricsMode: 'replace-artist',
      opacity: 97,
      cornerRadius: 12,
      showAlbumArt: true,
      showLyricsButton: true,
      showVolume: true,
      showTime: true,
      buttonOrder: [...DEFAULT_MUSIC_BUTTON_ORDER],
      hiddenButtons: [],
      buttonAlign: 'right',
      lyricFontSize: 15,
      lyricHighlight: 'underline',
    },
  },
];

export function extractPresetSnapshot(settings: MusicPlayerSettings): MusicPresetSnapshot {
  return {
    theme: settings.theme,
    customColors: { ...settings.customColors },
    size: settings.size,
    progressStyle: settings.progressStyle,
    barLyricsMode: settings.barLyricsMode,
    opacity: settings.opacity,
    cornerRadius: settings.cornerRadius,
    showAlbumArt: settings.showAlbumArt,
    showLyricsButton: settings.showLyricsButton,
    showVolume: settings.showVolume,
    showTime: settings.showTime,
    buttonOrder: [...settings.buttonOrder],
    hiddenButtons: [...settings.hiddenButtons],
    buttonAlign: settings.buttonAlign,
    lyricFontSize: settings.lyricFontSize,
    lyricHighlight: settings.lyricHighlight,
  };
}
