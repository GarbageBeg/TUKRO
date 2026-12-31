import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';

export interface NativeAudioPlaybackState {
  isPlaying: boolean;
  positionSec: number;
  durationSec: number;
}

export interface NativeAudioLoadOptions {
  uri: string;
  autoPlay?: boolean;
  volume?: number;
  startPositionSec?: number;
  title?: string;
  artist?: string;
  album?: string;
}

interface NotesAudioPluginContract {
  load(options: NativeAudioLoadOptions): Promise<{ durationSec: number }>;
  play(): Promise<void>;
  pause(): Promise<void>;
  seekTo(options: { positionSec: number }): Promise<void>;
  setVolume(options: { volume: number }): Promise<void>;
  release(): Promise<void>;
  getState(): Promise<NativeAudioPlaybackState>;
  addListener(
    eventName: 'playbackState',
    listenerFunc: (state: NativeAudioPlaybackState) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'ended',
    listenerFunc: () => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'error',
    listenerFunc: (payload: { message: string }) => void,
  ): Promise<PluginListenerHandle>;
}

const NotesAudio = registerPlugin<NotesAudioPluginContract>('NotesAudio');

// Must be a multiple of 3 bytes so appended base64 chunks decode seamlessly.
const CHUNK_BYTE_SIZE = 1_572_864;

function uint8ToBase64(bytes: Uint8Array): string {
  const CHUNK_STR = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += CHUNK_STR) {
    const slice = bytes.subarray(i, Math.min(bytes.length, i + CHUNK_STR));
    parts.push(String.fromCharCode(...slice));
  }
  return btoa(parts.join(''));
}

function getSafeCachePath(trackId: string, fileName?: string): string {
  const safeId = trackId.replace(/[^a-zA-Z0-9_-]/g, '_');
  const rawExt = fileName?.split('.').pop()?.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() || 'm4a';
  return `notesaudio/${safeId}.${rawExt}`;
}

/** True when running inside Capacitor Android where the native Media3 NotesAudio plugin is bundled. */
export function isNativeAudioAvailable(): boolean {
  return (
    typeof window !== 'undefined' &&
    Capacitor.isNativePlatform() &&
    Capacitor.isPluginAvailable('NotesAudio')
  );
}

/**
 * Persists or reuses an audio Blob inside the app's native Cache directory and returns
 * a `file://` URI that AndroidX Media3 ExoPlayer can stream with hardware/OS codecs
 * (including Dolby Atmos E-AC-3, AC-3, AC-4, ALAC, and high-res FLAC).
 */
export async function resolveNativeAudioUri(
  trackId: string,
  blob: Blob,
  fileName?: string,
): Promise<string> {
  const path = getSafeCachePath(trackId, fileName);

  try {
    const existing = await Filesystem.stat({ path, directory: Directory.Cache });
    if (existing.size === blob.size && existing.uri) {
      return existing.uri;
    }
  } catch {
    // Cache miss — proceed to write chunks
  }

  for (let offset = 0; offset < blob.size; offset += CHUNK_BYTE_SIZE) {
    const end = Math.min(blob.size, offset + CHUNK_BYTE_SIZE);
    const buffer = await blob.slice(offset, end).arrayBuffer();
    const base64 = uint8ToBase64(new Uint8Array(buffer));
    if (offset === 0) {
      await Filesystem.writeFile({
        path,
        data: base64,
        directory: Directory.Cache,
        recursive: true,
      });
    } else {
      await Filesystem.appendFile({
        path,
        data: base64,
        directory: Directory.Cache,
      });
    }
  }

  const { uri } = await Filesystem.getUri({
    path,
    directory: Directory.Cache,
  });
  return uri;
}

export async function nativeAudioLoad(options: NativeAudioLoadOptions): Promise<number> {
  const res = await NotesAudio.load(options);
  return typeof res?.durationSec === 'number' ? res.durationSec : 0;
}

export async function nativeAudioPlay(): Promise<void> {
  await NotesAudio.play();
}

export async function nativeAudioPause(): Promise<void> {
  await NotesAudio.pause();
}

export async function nativeAudioSeekTo(positionSec: number): Promise<void> {
  await NotesAudio.seekTo({ positionSec });
}

export async function nativeAudioSetVolume(volume: number): Promise<void> {
  await NotesAudio.setVolume({ volume });
}

export async function nativeAudioRelease(): Promise<void> {
  await NotesAudio.release();
}

export function subscribeNativeAudioEvents(handlers: {
  onState: (state: NativeAudioPlaybackState) => void;
  onEnded: () => void;
  onError: (message: string) => void;
}): () => void {
  let disposed = false;
  const handles: PluginListenerHandle[] = [];

  const setup = async () => {
    const h1 = await NotesAudio.addListener('playbackState', (st) => {
      if (!disposed) handlers.onState(st);
    });
    const h2 = await NotesAudio.addListener('ended', () => {
      if (!disposed) handlers.onEnded();
    });
    const h3 = await NotesAudio.addListener('error', (payload) => {
      if (!disposed) handlers.onError(payload?.message || 'Native playback failed.');
    });
    if (disposed) {
      await h1.remove();
      await h2.remove();
      await h3.remove();
      return;
    }
    handles.push(h1, h2, h3);
  };

  void setup();

  return () => {
    disposed = true;
    for (const h of handles) {
      h.remove().catch(() => {});
    }
  };
}
