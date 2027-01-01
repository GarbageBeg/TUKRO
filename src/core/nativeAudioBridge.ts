import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';

export interface NativeAudioPlaybackState {
  isPlaying: boolean;
  positionSec: number;
  durationSec: number;
  trackId?: string;
  index?: number;
}

export interface NativeAudioTrackChangedEvent {
  trackId: string;
  index: number;
  durationSec: number;
  positionSec: number;
  isPlaying: boolean;
  reason?: number;
}

export interface NativeAudioQueueItem {
  id: string;
  uri: string;
  title?: string;
  artist?: string;
  album?: string;
}

export interface NativeAudioLoadOptions {
  id?: string;
  uri: string;
  autoPlay?: boolean;
  volume?: number;
  startPositionSec?: number;
  title?: string;
  artist?: string;
  album?: string;
}

export interface DeviceMediaTrack {
  id: string;
  mediaStoreId: number;
  title: string;
  artist: string;
  album: string;
  folder: string;
  fileName: string;
  relativePath: string;
  mimeType: string;
  contentUri: string;
  artUrl: string;
  durationSec: number;
}

interface NotesAudioPluginContract {
  checkAudioPermission(): Promise<{ granted: boolean }>;
  requestAudioPermission(): Promise<{ granted: boolean }>;
  openAppSettings(): Promise<void>;
  scanDeviceMusic(): Promise<{ tracks: DeviceMediaTrack[] }>;
  setQueue(options: {
    items: NativeAudioQueueItem[];
    startIndex: number;
    startPositionSec?: number;
    autoPlay?: boolean;
    volume?: number;
  }): Promise<{ durationSec: number; index: number; trackId: string }>;
  playIndex(options: {
    index: number;
    startPositionSec?: number;
    autoPlay?: boolean;
  }): Promise<void>;
  next(): Promise<void>;
  previous(): Promise<void>;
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
    eventName: 'trackChanged',
    listenerFunc: (event: NativeAudioTrackChangedEvent) => void,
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

/** True when running inside Capacitor Android where the native Media3 NotesAudio plugin is bundled. */
export function isNativeAudioAvailable(): boolean {
  return (
    typeof window !== 'undefined' &&
    Capacitor.isNativePlatform() &&
    Capacitor.isPluginAvailable('NotesAudio')
  );
}

export async function nativeCheckAudioPermission(): Promise<boolean> {
  if (!isNativeAudioAvailable()) return false;
  try {
    const res = await NotesAudio.checkAudioPermission();
    return Boolean(res?.granted);
  } catch {
    return false;
  }
}

export async function nativeRequestAudioPermission(): Promise<boolean> {
  if (!isNativeAudioAvailable()) return false;
  try {
    const res = await NotesAudio.requestAudioPermission();
    return Boolean(res?.granted);
  } catch {
    return false;
  }
}

export async function nativeOpenAppSettings(): Promise<void> {
  if (!isNativeAudioAvailable()) return;
  await NotesAudio.openAppSettings().catch(() => {});
}

export async function nativeScanDeviceMusic(): Promise<DeviceMediaTrack[]> {
  const res = await NotesAudio.scanDeviceMusic();
  return Array.isArray(res?.tracks) ? res.tracks : [];
}

export async function nativeAudioSetQueue(options: {
  items: NativeAudioQueueItem[];
  startIndex: number;
  startPositionSec?: number;
  autoPlay?: boolean;
  volume?: number;
}): Promise<{ durationSec: number; index: number; trackId: string }> {
  const res = await NotesAudio.setQueue(options);
  return {
    durationSec: typeof res?.durationSec === 'number' ? res.durationSec : 0,
    index: typeof res?.index === 'number' ? res.index : options.startIndex,
    trackId: typeof res?.trackId === 'string' ? res.trackId : '',
  };
}

export async function nativeAudioPlayIndex(
  index: number,
  autoPlay = true,
  startPositionSec = 0,
): Promise<void> {
  await NotesAudio.playIndex({ index, autoPlay, startPositionSec });
}

export async function nativeAudioNext(): Promise<void> {
  await NotesAudio.next();
}

export async function nativeAudioPrevious(): Promise<void> {
  await NotesAudio.previous();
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
  onTrackChanged?: (event: NativeAudioTrackChangedEvent) => void;
  onEnded: () => void;
  onError: (message: string) => void;
}): () => void {
  let disposed = false;
  const handles: PluginListenerHandle[] = [];

  const setup = async () => {
    const h1 = await NotesAudio.addListener('playbackState', (st) => {
      if (!disposed) handlers.onState(st);
    });
    const h2 = await NotesAudio.addListener('trackChanged', (ev) => {
      if (!disposed) handlers.onTrackChanged?.(ev);
    });
    const h3 = await NotesAudio.addListener('ended', () => {
      if (!disposed) handlers.onEnded();
    });
    const h4 = await NotesAudio.addListener('error', (payload) => {
      if (!disposed) handlers.onError(payload?.message || 'Native playback failed.');
    });
    if (disposed) {
      await Promise.all([h1.remove(), h2.remove(), h3.remove(), h4.remove()]);
      return;
    }
    handles.push(h1, h2, h3, h4);
  };

  void setup();

  return () => {
    disposed = true;
    for (const h of handles) {
      h.remove().catch(() => {});
    }
  };
}
