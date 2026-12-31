import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';

/**
 * External Android Media Bridge Contract.
 *
 * Browsers and standard PWAs are sandboxed by the OS and cannot directly read
 * or control playback from other apps (Spotify, YouTube, Apple Music, etc.).
 * When packaged inside our native Android Capacitor build, the bundled
 * `ExternalMedia` plugin reads active sessions via MediaSessionManager +
 * NotificationListenerService, while also respecting any custom `window.NOTESxFASTExternalMedia`.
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
  hasPermission?: () => Promise<boolean>;
  openSettings?: () => Promise<void>;
}

interface NativeExternalMediaPlugin {
  getState(): Promise<{ snapshot: ExternalMediaSnapshot | null }>;
  play(): Promise<void>;
  pause(): Promise<void>;
  next(): Promise<void>;
  previous(): Promise<void>;
  seekTo(options: { seconds: number }): Promise<void>;
  hasPermission(): Promise<{ granted: boolean }>;
  openSettings(): Promise<void>;
  addListener(
    eventName: 'mediaState',
    listenerFunc: (payload: { snapshot: ExternalMediaSnapshot | null }) => void,
  ): Promise<PluginListenerHandle>;
}

const NativeExternalMedia = registerPlugin<NativeExternalMediaPlugin>('ExternalMedia');

declare global {
  interface Window {
    NOTESxFASTExternalMedia?: ExternalMediaBridgeApi;
  }
}

let cachedNativeBridge: ExternalMediaBridgeApi | null = null;

function createNativeBridgeAdapter(): ExternalMediaBridgeApi {
  return {
    getState: async () => {
      try {
        const res = await NativeExternalMedia.getState();
        return res?.snapshot ?? null;
      } catch {
        return null;
      }
    },
    play: () => NativeExternalMedia.play(),
    pause: () => NativeExternalMedia.pause(),
    next: () => NativeExternalMedia.next(),
    previous: () => NativeExternalMedia.previous(),
    seekTo: (seconds: number) => NativeExternalMedia.seekTo({ seconds }),
    hasPermission: async () => {
      try {
        const res = await NativeExternalMedia.hasPermission();
        return Boolean(res?.granted);
      } catch {
        return false;
      }
    },
    openSettings: () => NativeExternalMedia.openSettings(),
    subscribe: (listener) => {
      let disposed = false;
      let handle: PluginListenerHandle | null = null;
      void NativeExternalMedia.addListener('mediaState', (payload) => {
        if (!disposed) listener(payload?.snapshot ?? null);
      }).then((h) => {
        if (disposed) {
          void h.remove();
        } else {
          handle = h;
        }
      });
      const poll = window.setInterval(() => {
        void NativeExternalMedia.getState()
          .then((res) => {
            if (!disposed) listener(res?.snapshot ?? null);
          })
          .catch(() => {});
      }, 1000);
      return () => {
        disposed = true;
        window.clearInterval(poll);
        handle?.remove().catch(() => {});
      };
    },
  };
}

export function getExternalMediaBridge(): ExternalMediaBridgeApi | null {
  if (typeof window === 'undefined') return null;
  if (window.NOTESxFASTExternalMedia) {
    return window.NOTESxFASTExternalMedia;
  }
  if (Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('ExternalMedia')) {
    if (!cachedNativeBridge) {
      cachedNativeBridge = createNativeBridgeAdapter();
    }
    return cachedNativeBridge;
  }
  return null;
}

export function isExternalMediaBridgeAvailable(): boolean {
  return Boolean(getExternalMediaBridge());
}

