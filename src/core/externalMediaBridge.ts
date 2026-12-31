/**
 * External Android Media Bridge Contract.
 *
 * Browsers and standard PWAs are sandboxed by the OS and cannot directly read
 * or control playback from other apps (Spotify, YouTube, Apple Music, etc.).
 * When packaged inside an Android Capacitor shell with a native plugin backed by
 * NotificationListenerService + MediaSessionManager, it exposes
 * `window.NOTESxFASTExternalMedia` matching the interface below.
 */

export interface ExternalMediaSnapshot {
  appName?: string;
  title: string;
  artist: string;
  isPlaying: boolean;
  positionSec: number;
  durationSec: number;
  artworkUrl?: string;
}

export interface ExternalMediaBridgeApi {
  getState: () => Promise<ExternalMediaSnapshot | null>;
  play: () => Promise<void>;
  pause: () => Promise<void>;
  next: () => Promise<void>;
  previous: () => Promise<void>;
  seekTo?: (seconds: number) => Promise<void>;
  subscribe?: (listener: (state: ExternalMediaSnapshot | null) => void) => () => void;
}

declare global {
  interface Window {
    NOTESxFASTExternalMedia?: ExternalMediaBridgeApi;
  }
}

export function getExternalMediaBridge(): ExternalMediaBridgeApi | null {
  if (typeof window === 'undefined') return null;
  return window.NOTESxFASTExternalMedia ?? null;
}

export function isExternalMediaBridgeAvailable(): boolean {
  return Boolean(getExternalMediaBridge());
}
