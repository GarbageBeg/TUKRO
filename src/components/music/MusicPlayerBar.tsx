import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FileText,
  ListMusic,
  Music,
  Pause,
  Pin,
  Play,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  DEFAULT_MUSIC_SETTINGS,
  MUSIC_GESTURE_ACTION_META,
  type MusicControlButtonId,
  type MusicGestureActionId,
  type MusicPlayerSettings,
  type MusicPositionMode,
  type MusicTrack,
} from '../../types/music';
import { createId } from '../../core/dates';
import {
  diagnoseAudioMediaError,
  ensurePlayableAudioBlob,
  extractEmbeddedMetadata,
  normalizeAudioMimeType,
  type EmbeddedAudioMetadata,
} from '../../core/embeddedLyrics';
import { getExternalMediaBridge, type ExternalMediaSnapshot } from '../../core/externalMediaBridge';
import {
  isNativeAudioAvailable,
  nativeAudioLoad,
  nativeAudioPause,
  nativeAudioPlay,
  nativeAudioRelease,
  nativeAudioSeekTo,
  nativeAudioSetVolume,
  resolveNativeAudioUri,
  subscribeNativeAudioEvents,
} from '../../core/nativeAudioBridge';
import { findActiveLyricIndex, formatAudioTime, parseLyrics } from '../../core/lrcParser';
import {
  MUSIC_SETTINGS_EVENT,
  clearAllMusicMediaBlobs,
  deleteMusicMediaBlob,
  getMusicMediaBlob,
  loadMusicPlayback,
  loadMusicPlaylist,
  loadMusicSettings,
  saveMusicMediaBlob,
  saveMusicPlayback,
  saveMusicPlaylist,
  saveMusicSettings,
} from '../../core/musicStorage';
import { useKeyboardViewport } from '../../hooks/useKeyboardViewport';
import { MusicLyricsPanel } from './MusicLyricsPanel';
import { MusicPlaylistDrawer, type ImportedFileEntry } from './MusicPlaylistDrawer';
import { MusicSettingsPanel } from './MusicSettingsPanel';

interface MusicPlayerBarProps {
  /** True when the user is currently viewing/editing a note. */
  isInNote?: boolean;
  /** True when the user is on the Home screen (stacks above bottom Home dock). */
  isOnHome?: boolean;
  /** Optional shortcut to jump to Settings -> Music. */
  onOpenMusicSettings?: () => void;
}

const POSITION_CYCLE: MusicPositionMode[] = ['auto', 'top-of-keyboard', 'bottom'];
const POSITION_TITLE: Record<MusicPositionMode, string> = {
  auto: 'Auto (above keyboard when typing)',
  'top-of-keyboard': 'Pinned above keyboard',
  bottom: 'Pinned to bottom',
};

function cleanFileTitle(name: string): { title: string; artist: string } {
  const base = name.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim();
  const dashParts = base.split(' - ');
  if (dashParts.length >= 2) {
    return { artist: dashParts[0].trim(), title: dashParts.slice(1).join(' - ').trim() };
  }
  return { title: base || 'Untitled Track', artist: 'Local File' };
}

function fileStemLower(name: string): string {
  return name.replace(/\.[^.]+$/, '').trim().toLowerCase();
}

function isAudioLikeFile(file: File): boolean {
  if (file.type.startsWith('audio/')) return true;
  return /\.(mp3|wav|flac|m4a|m4b|aac|ogg|oga|opus|webm|wma|aiff|aif|alac|amr|mid|midi|mp4)$/i.test(
    file.name,
  );
}

function isLyricsLikeFile(file: File): boolean {
  return /\.(lrc|txt)$/i.test(file.name);
}

export const MusicPlayerBar: React.FC<MusicPlayerBarProps> = ({
  isInNote = true,
  isOnHome = false,
  onOpenMusicSettings,
}) => {
  const [settings, setSettings] = useState<MusicPlayerSettings>(() => loadMusicSettings());
  const [tracks, setTracks] = useState<MusicTrack[]>(() => loadMusicPlaylist());
  const [activeTrackId, setActiveTrackId] = useState<string | null>(
    () => loadMusicPlayback().lastTrackId,
  );
  const [activeFolder, setActiveFolder] = useState<string | null>(
    () => loadMusicPlayback().activeFolder ?? null,
  );
  const [openDrawer, setOpenDrawer] = useState<'none' | 'lyrics' | 'playlist' | 'settings'>('none');
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTimeSec, setCurrentTimeSec] = useState(() => loadMusicPlayback().lastTimeSec);
  const [durationSec, setDurationSec] = useState(0);
  const [audioSrc, setAudioSrc] = useState<string | null>(null);
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState('');
  const [extSnapshot, setExtSnapshot] = useState<ExternalMediaSnapshot | null>(null);
  const [homeDockHeight, setHomeDockHeight] = useState(0);

  const barRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const sessionAudioFilesRef = useRef<Map<string, File>>(new Map());
  const sessionCoverFilesRef = useRef<Map<string, Blob>>(new Map());
  const activeAudioUrlRef = useRef<string | null>(null);
  const activeCoverUrlRef = useRef<string | null>(null);
  const pendingResumeTimeRef = useRef<number | null>(loadMusicPlayback().lastTimeSec || null);
  const pendingAutoPlayRef = useRef(false);
  const suppressClickUntilRef = useRef(0);
  const useNativeAudio = isNativeAudioAvailable();
  const nativeLoadedTrackIdRef = useRef<string | null>(null);
  const nativeLastSyncRef = useRef<{ posSec: number; timestampMs: number; isPlaying: boolean }>({
    posSec: loadMusicPlayback().lastTimeSec || 0,
    timestampMs: Date.now(),
    isPlaying: false,
  });
  const gestureStartRef = useRef<{
    pointerId: number;
    x: number;
    y: number;
    active: boolean;
    moved: boolean;
    captured: boolean;
    isFullBar: boolean;
    startedOnRange: boolean;
    startedOnControl: boolean;
  }>({
    pointerId: -1,
    x: 0,
    y: 0,
    active: false,
    moved: false,
    captured: false,
    isFullBar: false,
    startedOnRange: false,
    startedOnControl: false,
  });

  const { isKeyboardOpen, keyboardHeightPx } = useKeyboardViewport();

  const queueTracks = useMemo(() => {
    if (!activeFolder) return tracks;
    const filtered = tracks.filter((t) => t.folder === activeFolder);
    return filtered.length > 0 ? filtered : tracks;
  }, [activeFolder, tracks]);

  const activeTrack = useMemo(
    () =>
      tracks.find((t) => t.id === activeTrackId) ??
      queueTracks[0] ??
      tracks[0] ??
      null,
    [activeTrackId, queueTracks, tracks],
  );

  // Clear stale folder filter if all tracks in that folder were removed
  useEffect(() => {
    if (activeFolder && !tracks.some((t) => t.folder === activeFolder)) {
      setActiveFolder(null);
    }
  }, [activeFolder, tracks]);

  // Sync settings updated from Settings -> Music tab in real time
  useEffect(() => {
    const onExternalSettings = (ev: Event) => {
      const detail = (ev as CustomEvent<MusicPlayerSettings>).detail;
      if (detail) setSettings(detail);
    };
    window.addEventListener(MUSIC_SETTINGS_EVENT, onExternalSettings);
    return () => window.removeEventListener(MUSIC_SETTINGS_EVENT, onExternalSettings);
  }, []);

  // Track Home bottom settings tray height so the music bar stacks cleanly above it
  useEffect(() => {
    if (!isOnHome) {
      setHomeDockHeight(0);
      return;
    }
    const readDock = () => {
      const raw = getComputedStyle(document.documentElement).getPropertyValue('--nx-home-bottom-dock');
      const parsed = parseFloat(raw);
      setHomeDockHeight(Number.isFinite(parsed) && parsed > 0 ? parsed : 0);
    };
    readDock();
    const timer = window.setInterval(readDock, 350);
    window.addEventListener('resize', readDock, { passive: true });
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('resize', readDock);
    };
  }, [isOnHome]);

  // Subscribe to optional native Android external media bridge when selected
  useEffect(() => {
    if (settings.mediaSource !== 'external-android') {
      setExtSnapshot(null);
      return;
    }
    const bridge = getExternalMediaBridge();
    if (!bridge) {
      setExtSnapshot(null);
      return;
    }
    let mounted = true;
    void bridge.getState().then((snap) => {
      if (mounted) setExtSnapshot(snap);
    });
    const unsub = bridge.subscribe?.((snap) => {
      if (mounted) setExtSnapshot(snap);
    });
    return () => {
      mounted = false;
      unsub?.();
    };
  }, [settings.mediaSource]);

  useEffect(() => {
    if (tracks.length === 0) {
      if (activeTrackId !== null) setActiveTrackId(null);
      return;
    }
    if (!activeTrackId || !tracks.some((t) => t.id === activeTrackId)) {
      setActiveTrackId(tracks[0].id);
    }
  }, [activeTrackId, tracks]);

  useEffect(() => {
    saveMusicPlaylist(tracks);
  }, [tracks]);

  useEffect(() => {
    saveMusicPlayback({
      lastTrackId: activeTrack?.id ?? null,
      lastTimeSec: currentTimeSec,
      activeFolder,
    });
  }, [activeFolder, activeTrack?.id, currentTimeSec]);

  useEffect(() => {
    const targetVolume = settings.muted ? 0 : settings.volume;
    if (useNativeAudio) {
      void nativeAudioSetVolume(targetVolume).catch(() => {});
    }
    const el = audioRef.current;
    if (!el) return;
    el.volume = targetVolume;
    el.muted = settings.muted;
  }, [settings.muted, settings.volume, useNativeAudio]);

  const updateSettings = useCallback((patch: Partial<MusicPlayerSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveMusicSettings(next, true);
      return next;
    });
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((cur) => (cur === msg ? '' : cur));
    }, 2800);
  }, []);

  // Stable key so updating lyrics, duration, or art NEVER destroys the active audio blob URL
  const activeAudioSourceKey = activeTrack
    ? `${activeTrack.id}|${activeTrack.sourceType}|${activeTrack.streamUrl ?? ''}|${activeTrack.audioBlobId ?? ''}|${activeTrack.fileName ?? ''}|${activeTrack.mimeType ?? ''}`
    : '';

  const activeTrackRef = useRef<MusicTrack | null>(activeTrack);
  activeTrackRef.current = activeTrack;

  // Resolve active audio source URL (or native Media3 ExoPlayer URI on Android)
  useEffect(() => {
    let cancelled = false;
    const track = activeTrackRef.current;
    const cleanupAudioUrl = () => {
      if (activeAudioUrlRef.current?.startsWith('blob:')) {
        URL.revokeObjectURL(activeAudioUrlRef.current);
      }
      activeAudioUrlRef.current = null;
    };

    const resolveAudio = async () => {
      if (!track || settings.mediaSource === 'external-android') {
        cleanupAudioUrl();
        setAudioSrc(null);
        nativeLoadedTrackIdRef.current = null;
        if (useNativeAudio) {
          void nativeAudioRelease().catch(() => {});
        }
        if (!track) setIsPlaying(false);
        return;
      }

      if (useNativeAudio) {
        cleanupAudioUrl();
        setAudioSrc(null);
        try {
          let nativeUri: string | null = null;
          if (track.sourceType === 'stream') {
            if (settings.onlineEnabled && track.streamUrl) {
              nativeUri = track.streamUrl;
            }
          } else {
            const memFile = sessionAudioFilesRef.current.get(track.id);
            const sourceBlob =
              memFile ??
              (track.audioBlobId
                ? await getMusicMediaBlob(track.audioBlobId).catch(() => null)
                : null);
            if (cancelled) return;
            if (sourceBlob) {
              const playable = ensurePlayableAudioBlob(
                sourceBlob,
                track.fileName,
                track.mimeType,
              );
              nativeUri = await resolveNativeAudioUri(track.id, playable, track.fileName);
            }
          }

          if (cancelled) return;
          if (!nativeUri) {
            nativeLoadedTrackIdRef.current = null;
            return;
          }

          const shouldAutoPlay = pendingAutoPlayRef.current;
          pendingAutoPlayRef.current = false;
          const startPos = pendingResumeTimeRef.current ?? 0;
          pendingResumeTimeRef.current = null;
          nativeLastSyncRef.current = {
            posSec: startPos,
            timestampMs: Date.now(),
            isPlaying: shouldAutoPlay,
          };

          const dur = await nativeAudioLoad({
            uri: nativeUri,
            autoPlay: shouldAutoPlay,
            volume: settings.muted ? 0 : settings.volume,
            startPositionSec: startPos,
            title: track.title,
            artist: track.artist,
            album: track.album || track.folder || 'NOTESxFAST',
          });
          if (cancelled) return;
          nativeLoadedTrackIdRef.current = track.id;
          if (dur > 0) {
            setDurationSec(dur);
            if (!track.durationSec || Math.abs(track.durationSec - dur) > 1) {
              setTracks((prev) =>
                prev.map((t) => (t.id === track.id ? { ...t, durationSec: dur } : t)),
              );
            }
          }
        } catch (err) {
          if (!cancelled) {
            nativeLoadedTrackIdRef.current = null;
            const msg = err instanceof Error ? err.message : 'Native playback error.';
            showToast(msg);
          }
        }
        return;
      }

      if (track.sourceType === 'stream') {
        if (!settings.onlineEnabled || !track.streamUrl) {
          cleanupAudioUrl();
          setAudioSrc(null);
          return;
        }
        cleanupAudioUrl();
        activeAudioUrlRef.current = track.streamUrl;
        setAudioSrc(track.streamUrl);
        return;
      }
      const memFile = sessionAudioFilesRef.current.get(track.id);
      if (memFile) {
        const playable = ensurePlayableAudioBlob(
          memFile,
          track.fileName || memFile.name,
          track.mimeType || memFile.type,
        );
        const url = URL.createObjectURL(playable);
        if (cancelled) {
          URL.revokeObjectURL(url);
          return;
        }
        cleanupAudioUrl();
        activeAudioUrlRef.current = url;
        setAudioSrc(url);
        return;
      }
      if (track.audioBlobId) {
        const blob = await getMusicMediaBlob(track.audioBlobId).catch(() => null);
        if (cancelled) return;
        if (blob) {
          const playable = ensurePlayableAudioBlob(blob, track.fileName, track.mimeType);
          const url = URL.createObjectURL(playable);
          cleanupAudioUrl();
          activeAudioUrlRef.current = url;
          setAudioSrc(url);
          return;
        }
      }
      cleanupAudioUrl();
      setAudioSrc(null);
    };

    void resolveAudio();
    return () => {
      cancelled = true;
    };
  }, [activeAudioSourceKey, settings.mediaSource, settings.onlineEnabled, useNativeAudio]);

  // Reload HTML audio element & trigger queued auto-play when audioSrc swaps (web/PWA path)
  useEffect(() => {
    if (useNativeAudio) return;
    const el = audioRef.current;
    if (!el || !audioSrc) return;
    el.load();
    if (pendingAutoPlayRef.current && el.readyState >= 2) {
      pendingAutoPlayRef.current = false;
      void el.play().catch(() => {
        showToast(
          diagnoseAudioMediaError(
            el.error,
            activeTrackRef.current?.fileName,
            activeTrackRef.current?.codecHint,
          ),
        );
      });
    }
  }, [audioSrc, showToast, useNativeAudio]);

  const activeCoverSourceKey = activeTrack
    ? `${activeTrack.id}|${activeTrack.artBlobId ?? ''}|${activeTrack.artUrl ?? ''}`
    : '';

  // Resolve cover art URL
  useEffect(() => {
    let cancelled = false;
    const track = activeTrackRef.current;
    const cleanupCover = () => {
      if (activeCoverUrlRef.current?.startsWith('blob:')) {
        URL.revokeObjectURL(activeCoverUrlRef.current);
      }
      activeCoverUrlRef.current = null;
    };
    const resolveCover = async () => {
      if (!track) {
        cleanupCover();
        setCoverUrl(null);
        return;
      }
      const memCover = sessionCoverFilesRef.current.get(track.id);
      if (memCover) {
        const url = URL.createObjectURL(memCover);
        if (cancelled) {
          URL.revokeObjectURL(url);
          return;
        }
        cleanupCover();
        activeCoverUrlRef.current = url;
        setCoverUrl(url);
        return;
      }
      if (track.artBlobId) {
        const blob = await getMusicMediaBlob(track.artBlobId).catch(() => null);
        if (cancelled) return;
        if (blob) {
          const url = URL.createObjectURL(blob);
          cleanupCover();
          activeCoverUrlRef.current = url;
          setCoverUrl(url);
          return;
        }
      }
      if (track.artUrl && settings.onlineEnabled) {
        cleanupCover();
        setCoverUrl(track.artUrl);
        return;
      }
      cleanupCover();
      setCoverUrl(null);
    };
    void resolveCover();
    return () => {
      cancelled = true;
    };
  }, [activeCoverSourceKey, settings.onlineEnabled]);

  useEffect(() => {
    return () => {
      if (activeAudioUrlRef.current?.startsWith('blob:')) URL.revokeObjectURL(activeAudioUrlRef.current);
      if (activeCoverUrlRef.current?.startsWith('blob:')) URL.revokeObjectURL(activeCoverUrlRef.current);
      if (useNativeAudio) {
        void nativeAudioRelease().catch(() => {});
      }
      document.documentElement.style.removeProperty('--nx-music-offset');
    };
  }, [useNativeAudio]);

  const isVisible = settings.enabled && (settings.visibilityScope === 'always' || isInNote);

  const dockAboveKeyboard =
    settings.position === 'top-of-keyboard' || (settings.position === 'auto' && isKeyboardOpen);
  const effectiveLiftPx =
    dockAboveKeyboard && keyboardHeightPx > 0
      ? keyboardHeightPx + 6
      : homeDockHeight > 0
        ? homeDockHeight + 8
        : 0;

  // Measure docked bar + lift and publish --nx-music-offset so content never sits underneath
  useEffect(() => {
    if (!isVisible) {
      document.documentElement.style.setProperty('--nx-music-offset', '0px');
      return;
    }
    const el = barRef.current;
    if (!el) return;
    const sync = () => {
      const h = Math.ceil(el.getBoundingClientRect().height);
      document.documentElement.style.setProperty('--nx-music-offset', `${h + effectiveLiftPx + 14}px`);
    };
    sync();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(sync) : null;
    ro?.observe(el);
    return () => {
      ro?.disconnect();
    };
  }, [effectiveLiftPx, isVisible, openDrawer, settings.barLyricsMode, settings.size]);

  const isExternalMode = settings.mediaSource === 'external-android';
  const extBridge = isExternalMode ? getExternalMediaBridge() : null;
  const displayedPlaying = isExternalMode ? Boolean(extSnapshot?.isPlaying) : isPlaying;
  const displayedTime = isExternalMode ? (extSnapshot?.positionSec ?? 0) : currentTimeSec;
  const displayedDuration = isExternalMode ? (extSnapshot?.durationSec ?? 0) : durationSec;
  const progressPct = displayedDuration > 0 ? Math.min(100, (displayedTime / displayedDuration) * 100) : 0;

  // Parse lyrics for live inline bar rendering beside album art
  const parsedBarLyrics = useMemo(
    () => parseLyrics(activeTrack?.lyrics),
    [activeTrack?.lyrics],
  );
  const inlineLyricLines = useMemo(() => {
    if (isExternalMode || settings.barLyricsMode === 'off') {
      return { current: '', next: '' };
    }
    if (parsedBarLyrics.isSynced && parsedBarLyrics.lines.length > 0) {
      const idx = findActiveLyricIndex(parsedBarLyrics.lines, displayedTime);
      if (idx < 0) {
        return {
          current: parsedBarLyrics.lines[0]?.text ?? '',
          next: parsedBarLyrics.lines[1]?.text ?? '',
        };
      }
      return {
        current: parsedBarLyrics.lines[idx]?.text ?? '',
        next: parsedBarLyrics.lines[idx + 1]?.text ?? '',
      };
    }
    if (parsedBarLyrics.plainLines.length > 0) {
      const plain = parsedBarLyrics.plainLines;
      const estIdx =
        displayedDuration > 0
          ? Math.min(plain.length - 1, Math.floor((displayedTime / displayedDuration) * plain.length))
          : 0;
      return {
        current: plain[estIdx] ?? plain[0] ?? '',
        next: plain[estIdx + 1] ?? '',
      };
    }
    return { current: '', next: '' };
  }, [
    displayedDuration,
    displayedTime,
    isExternalMode,
    parsedBarLyrics.isSynced,
    parsedBarLyrics.lines,
    parsedBarLyrics.plainLines,
    settings.barLyricsMode,
  ]);

  // Smooth 60fps progress ticker while playing so rounded pill fills never lag behind track end
  useEffect(() => {
    if (!isPlaying || isExternalMode) return;
    let rafId = 0;
    const tick = () => {
      if (useNativeAudio) {
        const snap = nativeLastSyncRef.current;
        if (snap.isPlaying) {
          const elapsed = Math.max(0, (Date.now() - snap.timestampMs) / 1000);
          const nextPos = durationSec > 0 ? Math.min(durationSec, snap.posSec + elapsed) : snap.posSec + elapsed;
          setCurrentTimeSec(nextPos);
        }
      } else if (audioRef.current) {
        setCurrentTimeSec(audioRef.current.currentTime);
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [durationSec, isExternalMode, isPlaying, useNativeAudio]);

  const handlePlay = useCallback(async () => {
    if (isExternalMode) {
      if (extBridge) await extBridge.play();
      else showToast('Android external media bridge is not available in this browser.');
      return;
    }
    if (useNativeAudio) {
      if (!activeTrack) {
        setOpenDrawer('playlist');
        return;
      }
      if (!nativeLoadedTrackIdRef.current) {
        pendingAutoPlayRef.current = true;
        showToast('Preparing track in Media3 engine...');
        return;
      }
      try {
        await nativeAudioPlay();
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Native playback failed.');
      }
      return;
    }
    const el = audioRef.current;
    if (!el || !audioSrc) {
      if (!activeTrack) setOpenDrawer('playlist');
      else {
        pendingAutoPlayRef.current = true;
        showToast('Loading track or open Playlist to re-add local files.');
      }
      return;
    }
    try {
      await el.play();
    } catch {
      showToast(diagnoseAudioMediaError(el.error, activeTrack?.fileName, activeTrack?.codecHint));
    }
  }, [activeTrack, audioSrc, extBridge, isExternalMode, showToast, useNativeAudio]);

  const handlePause = useCallback(async () => {
    pendingAutoPlayRef.current = false;
    if (isExternalMode) {
      if (extBridge) await extBridge.pause();
      return;
    }
    if (useNativeAudio) {
      await nativeAudioPause().catch(() => {});
      return;
    }
    audioRef.current?.pause();
  }, [extBridge, isExternalMode, useNativeAudio]);

  const handleTogglePlay = useCallback(() => {
    if (displayedPlaying) void handlePause();
    else void handlePlay();
  }, [displayedPlaying, handlePause, handlePlay]);

  const handleSeek = useCallback((timeSec: number) => {
    if (isExternalMode) {
      void extBridge?.seekTo?.(timeSec);
      return;
    }
    const clamped = Math.max(0, Math.min(durationSec || timeSec, timeSec));
    setCurrentTimeSec(clamped);
    if (useNativeAudio) {
      nativeLastSyncRef.current = {
        posSec: clamped,
        timestampMs: Date.now(),
        isPlaying: isPlaying,
      };
      void nativeAudioSeekTo(clamped).catch(() => {});
      return;
    }
    const el = audioRef.current;
    if (el && Number.isFinite(clamped)) el.currentTime = clamped;
  }, [durationSec, extBridge, isExternalMode, isPlaying, useNativeAudio]);

  const handleStepTrack = useCallback((delta: -1 | 1) => {
    if (isExternalMode) {
      if (delta > 0) void extBridge?.next();
      else void extBridge?.previous();
      return;
    }
    const pool = queueTracks.length > 0 ? queueTracks : tracks;
    if (pool.length === 0) return;
    const idx = Math.max(0, pool.findIndex((t) => t.id === activeTrack?.id));
    const nextIdx = (idx + delta + pool.length) % pool.length;
    const nextTrack = pool[nextIdx];
    pendingResumeTimeRef.current = 0;
    pendingAutoPlayRef.current = true;
    setCurrentTimeSec(0);
    if (nextTrack.id === activeTrack?.id) {
      if (useNativeAudio) {
        nativeLastSyncRef.current = { posSec: 0, timestampMs: Date.now(), isPlaying: true };
        void nativeAudioSeekTo(0).then(() => nativeAudioPlay()).catch(() => {});
        return;
      }
      const el = audioRef.current;
      if (el) {
        el.currentTime = 0;
        void el.play().catch(() => undefined);
      }
    } else {
      setDurationSec(0);
      setActiveTrackId(nextTrack.id);
    }
  }, [activeTrack?.id, extBridge, isExternalMode, queueTracks, tracks, useNativeAudio]);

  // Subscribe to native Android Media3 ExoPlayer events
  const handleStepTrackRef = useRef(handleStepTrack);
  handleStepTrackRef.current = handleStepTrack;
  useEffect(() => {
    if (!useNativeAudio) return;
    return subscribeNativeAudioEvents({
      onState: (st) => {
        setIsPlaying(st.isPlaying);
        setCurrentTimeSec(st.positionSec);
        if (st.durationSec > 0) setDurationSec(st.durationSec);
        nativeLastSyncRef.current = {
          posSec: st.positionSec,
          timestampMs: Date.now(),
          isPlaying: st.isPlaying,
        };
      },
      onEnded: () => {
        handleStepTrackRef.current(1);
      },
      onError: (msg) => {
        setIsPlaying(false);
        showToast(msg);
      },
    });
  }, [showToast, useNativeAudio]);

  // Media Session API for in-app playback
  useEffect(() => {
    if (isExternalMode || typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.metadata = activeTrack
        ? new MediaMetadata({
            title: activeTrack.title,
            artist: activeTrack.artist,
            album: activeTrack.album || activeTrack.folder || 'NOTESxFAST',
            artwork: coverUrl ? [{ src: coverUrl, sizes: '256x256' }] : [],
          })
        : null;
      navigator.mediaSession.setActionHandler('play', () => void handlePlay());
      navigator.mediaSession.setActionHandler('pause', () => void handlePause());
      navigator.mediaSession.setActionHandler('previoustrack', () => handleStepTrack(-1));
      navigator.mediaSession.setActionHandler('nexttrack', () => handleStepTrack(1));
      navigator.mediaSession.setActionHandler('seekto', (d) => {
        if (typeof d.seekTime === 'number') handleSeek(d.seekTime);
      });
    } catch {
      // Ignore partial Media Session support
    }
  }, [activeTrack, coverUrl, handlePause, handlePlay, handleSeek, handleStepTrack, isExternalMode]);

  const handleAddImportedFiles = async (
    entries: ImportedFileEntry[],
    autoSelectFolder?: string,
  ) => {
    const audioEntries = entries.filter((e) => isAudioLikeFile(e.file));
    if (audioEntries.length === 0) {
      showToast('No supported audio files found in that selection.');
      return;
    }

    // Collect companion .lrc / .txt lyric files by folder+stem and stem
    const lyricByFolderStem = new Map<string, string>();
    const lyricByStem = new Map<string, string>();
    for (const entry of entries) {
      if (!isLyricsLikeFile(entry.file)) continue;
      const text = await entry.file.text().catch(() => '');
      if (!text.trim()) continue;
      const stem = fileStemLower(entry.file.name);
      if (entry.folder) lyricByFolderStem.set(`${entry.folder}::${stem}`, text.trim());
      if (!lyricByStem.has(stem)) lyricByStem.set(stem, text.trim());
    }

    const added: MusicTrack[] = [];
    let embeddedLyricsCount = 0;
    let lrcMatchedCount = 0;

    for (const entry of audioEntries) {
      const file = entry.file;
      const id = createId('trk');
      const cleaned = cleanFileTitle(file.name);
      const mimeType = normalizeAudioMimeType(file.name, file.type);
      const relPath = (file as File & { webkitRelativePath?: string }).webkitRelativePath;
      const folder =
        entry.folder ||
        (relPath ? relPath.split('/').filter(Boolean)[0] : undefined) ||
        autoSelectFolder;

      sessionAudioFilesRef.current.set(id, file);

      let audioBlobId: string | undefined;
      if (settings.persistLocalAudio) {
        audioBlobId = `music-audio-${id}`;
        await saveMusicMediaBlob(audioBlobId, file, mimeType).catch(() => {
          audioBlobId = undefined;
        });
      }

      const stem = fileStemLower(file.name);
      const companionLyrics =
        (folder ? lyricByFolderStem.get(`${folder}::${stem}`) : undefined) ??
        lyricByStem.get(stem);

      const meta: EmbeddedAudioMetadata = settings.autoReadEmbeddedLyrics
        ? await extractEmbeddedMetadata(file).catch((): EmbeddedAudioMetadata => ({}))
        : {};

      let lyrics: string | undefined;
      let lyricsSource: MusicTrack['lyricsSource'];
      if (companionLyrics) {
        lyrics = companionLyrics;
        lyricsSource = 'lrc-file';
        lrcMatchedCount += 1;
      } else if (meta.lyrics) {
        lyrics = meta.lyrics;
        lyricsSource = 'embedded';
        embeddedLyricsCount += 1;
      }

      let artBlobId: string | undefined;
      if (meta.artworkBlob) {
        sessionCoverFilesRef.current.set(id, meta.artworkBlob);
        if (settings.persistLocalAudio) {
          artBlobId = `music-art-${id}`;
          await saveMusicMediaBlob(artBlobId, meta.artworkBlob, meta.artworkBlob.type).catch(() => {
            artBlobId = undefined;
          });
        }
      }

      added.push({
        id,
        title: meta.title || cleaned.title,
        artist: meta.artist || cleaned.artist,
        album: meta.album,
        folder,
        fileName: file.name,
        mimeType,
        codecHint: meta.audioCodec,
        sourceType: 'local',
        audioBlobId,
        artBlobId,
        lyrics,
        lyricsSource,
        addedAt: Date.now(),
      });
    }

    setTracks((prev) => [...prev, ...added]);
    const targetFolder = autoSelectFolder || added[0]?.folder;
    if (targetFolder) {
      setActiveFolder(targetFolder);
    }
    if (!activeTrack || targetFolder) {
      setActiveTrackId(added[0].id);
      pendingResumeTimeRef.current = 0;
      setCurrentTimeSec(0);
      setDurationSec(0);
      if (targetFolder) {
        pendingAutoPlayRef.current = true;
      }
    }

    const notes: string[] = [];
    if (embeddedLyricsCount > 0) notes.push(`${embeddedLyricsCount} embedded lyrics`);
    if (lrcMatchedCount > 0) notes.push(`${lrcMatchedCount} matched .lrc`);
    showToast(
      `Added ${added.length} track${added.length === 1 ? '' : 's'}${
        notes.length > 0 ? ` (${notes.join(', ')})` : ''
      }.`,
    );
  };

  const handleAttachCoverArt = async (trackId: string, file: File) => {
    sessionCoverFilesRef.current.set(trackId, file);
    let artBlobId: string | undefined;
    if (settings.persistLocalAudio) {
      artBlobId = `music-art-${trackId}`;
      await saveMusicMediaBlob(artBlobId, file, file.type).catch(() => {
        artBlobId = undefined;
      });
    }
    setTracks((prev) => prev.map((t) => (t.id === trackId ? { ...t, artBlobId } : t)));
    showToast('Updated cover art.');
  };

  const handleAddStreamUrl = (title: string, artist: string, url: string) => {
    const id = createId('trk');
    setTracks((prev) => [...prev, { id, title, artist, sourceType: 'stream', streamUrl: url, addedAt: Date.now() }]);
    if (!activeTrack) setActiveTrackId(id);
    showToast(`Added stream “${title}”.`);
  };

  const handleMoveTrack = (trackId: string, delta: -1 | 1) => {
    setTracks((prev) => {
      const visible = activeFolder ? prev.filter((t) => t.folder === activeFolder) : prev;
      const vIdx = visible.findIndex((t) => t.id === trackId);
      const nextVIdx = vIdx + delta;
      if (vIdx < 0 || nextVIdx < 0 || nextVIdx >= visible.length) return prev;
      const swapTargetId = visible[nextVIdx].id;
      const copy = [...prev];
      const a = copy.findIndex((t) => t.id === trackId);
      const b = copy.findIndex((t) => t.id === swapTargetId);
      if (a < 0 || b < 0) return prev;
      const tmp = copy[a];
      copy[a] = copy[b];
      copy[b] = tmp;
      return copy;
    });
  };

  const handleRemoveTrack = async (trackId: string) => {
    const target = tracks.find((t) => t.id === trackId);
    sessionAudioFilesRef.current.delete(trackId);
    sessionCoverFilesRef.current.delete(trackId);
    if (target?.audioBlobId) await deleteMusicMediaBlob(target.audioBlobId).catch(() => undefined);
    if (target?.artBlobId) await deleteMusicMediaBlob(target.artBlobId).catch(() => undefined);
    setTracks((prev) => prev.filter((t) => t.id !== trackId));
  };

  const handleRemoveFolder = async (folder: string) => {
    const targets = tracks.filter((t) => t.folder === folder);
    for (const target of targets) {
      sessionAudioFilesRef.current.delete(target.id);
      sessionCoverFilesRef.current.delete(target.id);
      if (target.audioBlobId) await deleteMusicMediaBlob(target.audioBlobId).catch(() => undefined);
      if (target.artBlobId) await deleteMusicMediaBlob(target.artBlobId).catch(() => undefined);
    }
    setTracks((prev) => prev.filter((t) => t.folder !== folder));
    if (activeFolder === folder) setActiveFolder(null);
    showToast(`Removed folder “${folder}”.`);
  };

  const handlePlayFolder = (folder: string) => {
    const first = tracks.find((t) => t.folder === folder);
    setActiveFolder(folder);
    if (!first) return;
    pendingResumeTimeRef.current = 0;
    pendingAutoPlayRef.current = true;
    setCurrentTimeSec(0);
    if (first.id === activeTrack?.id) {
      if (useNativeAudio) {
        nativeLastSyncRef.current = { posSec: 0, timestampMs: Date.now(), isPlaying: true };
        void nativeAudioSeekTo(0).then(() => nativeAudioPlay()).catch(() => {});
        return;
      }
      const el = audioRef.current;
      if (el) {
        el.currentTime = 0;
        void el.play().catch(() => undefined);
      }
    } else {
      setDurationSec(0);
      setActiveTrackId(first.id);
    }
  };

  const handleSaveLyrics = (trackId: string, lyrics: string) => {
    setTracks((prev) =>
      prev.map((t) => (t.id === trackId ? { ...t, lyrics, lyricsSource: 'manual' } : t)),
    );
  };

  const handleClearCachedAudio = async () => {
    const count = await clearAllMusicMediaBlobs().catch(() => 0);
    setTracks((prev) => prev.map((t) => ({ ...t, audioBlobId: undefined, artBlobId: undefined })));
    showToast(count > 0 ? `Cleared ${count} cached media file${count === 1 ? '' : 's'}.` : 'No cached media files found.');
  };

  const runGestureAction = (action: MusicGestureActionId) => {
    if (action === 'none') return;
    switch (action) {
      case 'nextTrack':
        handleStepTrack(1);
        break;
      case 'prevTrack':
        handleStepTrack(-1);
        break;
      case 'play':
        void handlePlay();
        break;
      case 'pause':
        void handlePause();
        break;
      case 'togglePlay':
        handleTogglePlay();
        break;
      case 'toggleLyrics':
        setOpenDrawer((d) => (d === 'lyrics' ? 'none' : 'lyrics'));
        break;
      case 'togglePlaylist':
        setOpenDrawer((d) => (d === 'playlist' ? 'none' : 'playlist'));
        break;
      case 'toggleMute':
        updateSettings({ muted: !settings.muted });
        break;
    }
    showToast(MUSIC_GESTURE_ACTION_META[action]);
  };

  const onBarPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const target = e.target as HTMLElement;
    const zone = settings.gestures.gestureSurface ?? 'non-slider';
    const isRangeOrInput = Boolean(target.closest('input, select, textarea'));
    const isControlBtn = Boolean(target.closest('[data-music-control="true"]'));

    if (isRangeOrInput && zone !== 'everywhere') return;
    if (isControlBtn && zone === 'text-and-empty') return;

    gestureStartRef.current = {
      pointerId: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      active: true,
      moved: false,
      captured: false,
      isFullBar: settings.progressStyle === 'full-bar',
      startedOnRange: isRangeOrInput,
      startedOnControl: isControlBtn,
    };
  };

  const onBarPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = gestureStartRef.current;
    if (!st.active || st.pointerId !== e.pointerId) return;
    const dx = e.clientX - st.x;
    const dy = e.clientY - st.y;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);

    // Avoid capturing horizontal range slider drags even in 'everywhere' zone
    if (st.startedOnRange && absX >= absY) return;

    if (!st.moved && (absX > 10 || absY > 10)) {
      st.moved = true;
      suppressClickUntilRef.current = Date.now() + 450;
      if (settings.gestures.enabled && !st.captured) {
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
          st.captured = true;
        } catch {
          // Ignore environments disallowing pointer capture
        }
      }
    }
  };

  const finishBarPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = gestureStartRef.current;
    if (!st.active || st.pointerId !== e.pointerId) return;
    st.active = false;
    if (st.captured) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
    }

    const dx = e.clientX - st.x;
    const dy = e.clientY - st.y;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);
    const threshold = Math.round(30 * Math.max(0.4, Math.min(1.6, settings.gestures.sensitivity)));

    const isHorizontalOnRange = st.startedOnRange && absX >= absY;
    if (settings.gestures.enabled && !isHorizontalOnRange && (absX >= threshold || absY >= threshold)) {
      suppressClickUntilRef.current = Date.now() + 450;
      if (absX >= absY) {
        runGestureAction(dx > 0 ? settings.gestures.swipeRight : settings.gestures.swipeLeft);
      } else {
        runGestureAction(dy > 0 ? settings.gestures.swipeDown : settings.gestures.swipeUp);
      }
      return;
    }

    // In full-bar progress mode, tapping the bar scrubs directly to that fraction
    if (
      st.isFullBar &&
      !st.moved &&
      !st.startedOnRange &&
      !st.startedOnControl &&
      displayedDuration > 0 &&
      barRef.current
    ) {
      const target = e.target as HTMLElement;
      if (!target.closest('[data-music-playlist-trigger="true"]')) {
        const rect = barRef.current.getBoundingClientRect();
        const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
        handleSeek(ratio * displayedDuration);
      }
    }
  };

  const cyclePosition = () => {
    const idx = POSITION_CYCLE.indexOf(settings.position);
    const next = POSITION_CYCLE[(idx + 1) % POSITION_CYCLE.length];
    updateSettings({ position: next });
    showToast(POSITION_TITLE[next]);
  };

  const palette = useMemo(() => {
    if (settings.theme === 'light') {
      return { bg: '#f7f5f0', text: '#1f1e1b', accent: '#2c4a3e', progress: '#2c4a3e', border: '#ddd8cd', muted: '#66635b' };
    }
    if (settings.theme === 'custom') {
      return {
        bg: settings.customColors.background,
        text: settings.customColors.text,
        accent: settings.customColors.accent,
        progress: settings.customColors.progress,
        border: `color-mix(in srgb, ${settings.customColors.text} 16%, transparent)`,
        muted: `color-mix(in srgb, ${settings.customColors.text} 62%, transparent)`,
      };
    }
    return { bg: '#1c1e23', text: '#eceae4', accent: '#7aa2f7', progress: '#7aa2f7', border: '#2e323c', muted: '#a09c93' };
  }, [settings.customColors, settings.theme]);

  const hiddenAudioElement = (
    <audio
      ref={audioRef}
      src={audioSrc ?? undefined}
      preload="auto"
      playsInline
      onPlay={() => setIsPlaying(true)}
      onPause={() => setIsPlaying(false)}
      onEnded={() => handleStepTrack(1)}
      onCanPlay={(e) => {
        if (pendingAutoPlayRef.current) {
          pendingAutoPlayRef.current = false;
          void e.currentTarget.play().catch(() => {
            showToast(
              diagnoseAudioMediaError(
                e.currentTarget.error,
                activeTrackRef.current?.fileName,
                activeTrackRef.current?.codecHint,
              ),
            );
          });
        }
      }}
      onError={(e) => {
        pendingAutoPlayRef.current = false;
        if (audioSrc) {
          showToast(
            diagnoseAudioMediaError(
              e.currentTarget.error,
              activeTrackRef.current?.fileName,
              activeTrackRef.current?.codecHint,
            ),
          );
        }
      }}
      onTimeUpdate={(e) => setCurrentTimeSec(e.currentTarget.currentTime)}
      onLoadedMetadata={(e) => {
        const dur = e.currentTarget.duration;
        if (Number.isFinite(dur)) {
          setDurationSec(dur);
          const cur = activeTrackRef.current;
          if (cur && (!cur.durationSec || Math.abs(cur.durationSec - dur) > 1)) {
            setTracks((prev) => prev.map((t) => (t.id === cur.id ? { ...t, durationSec: dur } : t)));
          }
        }
        if (pendingResumeTimeRef.current && pendingResumeTimeRef.current > 0) {
          e.currentTarget.currentTime = Math.min(
            dur || pendingResumeTimeRef.current,
            pendingResumeTimeRef.current,
          );
          pendingResumeTimeRef.current = null;
        }
      }}
      className="hidden"
    />
  );

  if (!isVisible) {
    return hiddenAudioElement;
  }

  const artSize = settings.size === 'compact' ? 34 : settings.size === 'normal' ? 42 : 50;
  const barPadding = settings.size === 'compact' ? 'px-2.5 py-1.5' : settings.size === 'normal' ? 'px-3 py-2' : 'px-3.5 py-3';
  const bottomStyle =
    effectiveLiftPx > 0
      ? `${effectiveLiftPx}px`
      : 'calc(env(safe-area-inset-bottom, 0px) + 6px)';

  const hiddenSet = new Set(settings.hiddenButtons);
  const visibleButtons = settings.buttonOrder.filter((id) => !hiddenSet.has(id));
  const alignClass =
    settings.buttonAlign === 'left'
      ? 'justify-start'
      : settings.buttonAlign === 'center'
        ? 'justify-center'
        : settings.buttonAlign === 'split'
          ? 'justify-between flex-1'
          : 'justify-end';

  const renderControlButton = (id: MusicControlButtonId) => {
    switch (id) {
      case 'prev':
        return (
          <button data-music-control="true" key={id} type="button" onClick={() => handleStepTrack(-1)} aria-label="Previous track" className="flex min-h-[34px] min-w-[30px] shrink-0 items-center justify-center rounded-md hover:bg-white/10 cursor-pointer" style={{ color: palette.text }}>
            <SkipBack className="h-4 w-4" aria-hidden="true" />
          </button>
        );
      case 'playPause':
        return (
          <button data-music-control="true" key={id} type="button" onClick={handleTogglePlay} aria-label={displayedPlaying ? 'Pause' : 'Play'} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full shadow-sm cursor-pointer" style={{ backgroundColor: palette.accent, color: '#0f1117' }}>
            {displayedPlaying ? <Pause className="h-4 w-4" aria-hidden="true" /> : <Play className="ml-0.5 h-4 w-4" aria-hidden="true" />}
          </button>
        );
      case 'next':
        return (
          <button data-music-control="true" key={id} type="button" onClick={() => handleStepTrack(1)} aria-label="Next track" className="flex min-h-[34px] min-w-[30px] shrink-0 items-center justify-center rounded-md hover:bg-white/10 cursor-pointer" style={{ color: palette.text }}>
            <SkipForward className="h-4 w-4" aria-hidden="true" />
          </button>
        );
      case 'lyrics':
        return (
          <button data-music-control="true" key={id} type="button" aria-pressed={openDrawer === 'lyrics'} aria-label="Toggle lyrics panel" onClick={() => setOpenDrawer((d) => (d === 'lyrics' ? 'none' : 'lyrics'))} className="flex min-h-[34px] min-w-[30px] shrink-0 items-center justify-center rounded-md hover:bg-white/10 cursor-pointer" style={{ color: openDrawer === 'lyrics' ? palette.accent : palette.muted }}>
            <FileText className="h-4 w-4" aria-hidden="true" />
          </button>
        );
      case 'playlist':
        return (
          <button data-music-control="true" key={id} type="button" aria-pressed={openDrawer === 'playlist'} aria-label="Toggle playlist drawer" onClick={() => setOpenDrawer((d) => (d === 'playlist' ? 'none' : 'playlist'))} className="flex min-h-[34px] min-w-[30px] shrink-0 items-center justify-center rounded-md hover:bg-white/10 cursor-pointer" style={{ color: openDrawer === 'playlist' ? palette.accent : palette.muted }}>
            <ListMusic className="h-4 w-4" aria-hidden="true" />
          </button>
        );
      case 'volume':
        return (
          <div data-music-control="true" key={id} className="flex shrink-0 items-center gap-1">
            <button data-music-control="true" type="button" onClick={() => updateSettings({ muted: !settings.muted })} aria-label={settings.muted ? 'Unmute' : 'Mute'} className="flex min-h-[34px] min-w-[28px] items-center justify-center rounded-md hover:bg-white/10 cursor-pointer" style={{ color: palette.muted }}>
              {settings.muted || settings.volume === 0 ? <VolumeX className="h-4 w-4" aria-hidden="true" /> : <Volume2 className="h-4 w-4" aria-hidden="true" />}
            </button>
            <input type="range" min={0} max={1} step={0.05} value={settings.muted ? 0 : settings.volume} onChange={(e) => updateSettings({ volume: Number(e.target.value), muted: false })} aria-label="Volume" className="hidden h-1 w-12 cursor-pointer accent-[var(--nx-accent)] sm:block" />
          </div>
        );
      case 'pin':
        return (
          <button data-music-control="true" key={id} type="button" onClick={cyclePosition} title={POSITION_TITLE[settings.position]} aria-label={`Position: ${settings.position}. Tap to cycle`} className="flex min-h-[34px] min-w-[30px] shrink-0 items-center justify-center rounded-md hover:bg-white/10 cursor-pointer" style={{ color: settings.position === 'auto' ? palette.muted : palette.accent }}>
            <Pin className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        );
      case 'settings':
        return (
          <button
            data-music-control="true"
            key={id}
            type="button"
            aria-pressed={openDrawer === 'settings'}
            aria-label="Music player settings"
            onClick={() => (onOpenMusicSettings ? onOpenMusicSettings() : setOpenDrawer((d) => (d === 'settings' ? 'none' : 'settings')))}
            className="flex min-h-[34px] min-w-[30px] shrink-0 items-center justify-center rounded-md hover:bg-white/10 cursor-pointer"
            style={{ color: openDrawer === 'settings' ? palette.accent : palette.muted }}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        );
      default:
        return null;
    }
  };

  const renderTrackInfoContent = () => {
    const titleStr = isExternalMode
      ? extSnapshot?.title || (extBridge ? 'External Media Ready' : 'External Bridge Unavailable')
      : activeTrack
        ? activeTrack.title
        : 'Music & Lyrics';
    const artistStr = isExternalMode
      ? extSnapshot?.artist || (extBridge ? extSnapshot?.appName || 'Waiting for playback' : 'Requires Android native plugin')
      : activeTrack
        ? activeTrack.artist
        : 'Tap to add files or folder';

    if (settings.barLyricsMode === 'lyrics-only-1line') {
      return (
        <div
          className="truncate text-xs font-medium"
          style={{ color: inlineLyricLines.current ? palette.accent : palette.text }}
        >
          {inlineLyricLines.current || titleStr}
        </div>
      );
    }

    if (settings.barLyricsMode === 'current-next' && inlineLyricLines.current) {
      return (
        <>
          <div className="truncate text-xs font-semibold" style={{ color: palette.accent }}>
            {inlineLyricLines.current}
          </div>
          <div className="truncate text-[11px]" style={{ color: palette.muted }}>
            {inlineLyricLines.next || `${titleStr} · ${artistStr}`}
          </div>
        </>
      );
    }

    if (settings.barLyricsMode === 'replace-artist' && inlineLyricLines.current) {
      return (
        <>
          <div className="truncate text-xs font-semibold" style={{ color: palette.text }}>
            {titleStr}
          </div>
          <div className="truncate text-[11px] font-medium" style={{ color: palette.accent }}>
            {inlineLyricLines.current}
          </div>
        </>
      );
    }

    if (settings.barLyricsMode === 'together' && inlineLyricLines.current) {
      return (
        <>
          <div className="truncate text-xs font-semibold" style={{ color: palette.text }}>
            {titleStr}{' '}
            <span className="font-normal text-[11px]" style={{ color: palette.muted }}>
              · {artistStr}
            </span>
          </div>
          <div className="truncate text-[11px] font-medium" style={{ color: palette.accent }}>
            {inlineLyricLines.current}
          </div>
        </>
      );
    }

    return (
      <>
        <div className="truncate text-xs font-semibold" style={{ color: palette.text }}>
          {titleStr}
        </div>
        <div className="truncate text-[11px]" style={{ color: palette.muted }}>
          {artistStr}
        </div>
      </>
    );
  };

  return (
    <>
      {hiddenAudioElement}

      <div
        ref={barRef}
        role="region"
        aria-label="Music and Lyrics player"
        className="fixed inset-x-2 z-40 mx-auto max-w-2xl overflow-hidden border shadow-xl sm:inset-x-4"
        style={{
          bottom: bottomStyle,
          borderRadius: `${settings.cornerRadius}px`,
          borderColor: palette.border,
          backgroundColor: `color-mix(in srgb, ${palette.bg} ${settings.opacity}%, transparent)`,
          color: palette.text,
          backdropFilter: 'blur(14px)',
          WebkitBackdropFilter: 'blur(14px)',
          transition: 'bottom 180ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        {/* Collapsible Drawers Above Controls */}
        {openDrawer === 'lyrics' && (
          <MusicLyricsPanel
            track={activeTrack}
            currentTimeSec={currentTimeSec}
            settings={settings}
            palette={palette}
            onSeek={handleSeek}
            onSaveLyrics={handleSaveLyrics}
            onClose={() => setOpenDrawer('none')}
          />
        )}
        {openDrawer === 'playlist' && (
          <MusicPlaylistDrawer
            tracks={tracks}
            activeTrackId={activeTrack?.id ?? null}
            activeFolder={activeFolder}
            settings={settings}
            palette={palette}
            onSelectFolder={setActiveFolder}
            onPlayFolder={handlePlayFolder}
            onRemoveFolder={(f) => void handleRemoveFolder(f)}
            onSelectTrack={(id) => {
              pendingResumeTimeRef.current = 0;
              pendingAutoPlayRef.current = true;
              setCurrentTimeSec(0);
              if (id === activeTrack?.id) {
                handleSeek(0);
                void handlePlay();
              } else {
                setDurationSec(0);
                setActiveTrackId(id);
              }
            }}
            onAddImportedFiles={(entries, autoSelectFolder) =>
              void handleAddImportedFiles(entries, autoSelectFolder)
            }
            onAttachCoverArt={(id, file) => void handleAttachCoverArt(id, file)}
            onAddStreamUrl={handleAddStreamUrl}
            onMoveTrack={handleMoveTrack}
            onRemoveTrack={(id) => void handleRemoveTrack(id)}
            onClose={() => setOpenDrawer('none')}
          />
        )}
        {openDrawer === 'settings' && (
          <MusicSettingsPanel
            settings={settings}
            palette={palette}
            onUpdate={updateSettings}
            onReset={() =>
              updateSettings({
                ...DEFAULT_MUSIC_SETTINGS,
                buttonOrder: [...DEFAULT_MUSIC_SETTINGS.buttonOrder],
                customPresets: settings.customPresets,
              })
            }
            onClearCachedAudio={() => void handleClearCachedAudio()}
            onClose={() => setOpenDrawer('none')}
          />
        )}

        {toastMsg && (
          <div role="status" className="border-b px-3 py-1 text-[11px]" style={{ borderColor: palette.border, color: palette.muted }}>
            {toastMsg}
          </div>
        )}

        {/* Gesture & Full-Bar Progress Surface */}
        <div
          onPointerDown={onBarPointerDown}
          onPointerMove={onBarPointerMove}
          onPointerUp={finishBarPointer}
          onPointerCancel={finishBarPointer}
          onClickCapture={(e) => {
            if (Date.now() < suppressClickUntilRef.current) {
              e.stopPropagation();
              e.preventDefault();
            }
          }}
          className="relative overflow-hidden select-none"
          style={{
            borderRadius: 'inherit',
            touchAction: settings.gestures.enabled ? 'none' : 'manipulation',
          }}
        >
          {/* Isolated edge-to-edge overlay layer so pill corners fill cleanly with zero gap */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden"
            style={{ borderRadius: 'inherit' }}
          >
            {settings.progressStyle === 'full-bar' && (
              <div
                className="absolute inset-y-0 left-0"
                style={{
                  width: `${progressPct}%`,
                  backgroundColor: `color-mix(in srgb, ${palette.progress} 24%, transparent)`,
                }}
              />
            )}

            {settings.progressStyle === 'top-hairline' && (
              <div
                className="absolute inset-x-0 top-0 h-[3px]"
                style={{ backgroundColor: palette.border }}
              >
                <div
                  className="h-full"
                  style={{ width: `${progressPct}%`, backgroundColor: palette.progress }}
                />
              </div>
            )}

            {(settings.progressStyle === 'bottom-hairline' ||
              settings.progressStyle === 'glow-edge') && (
              <div
                className="absolute inset-x-0 bottom-0 h-[3px]"
                style={{ backgroundColor: palette.border }}
              >
                <div
                  className="h-full"
                  style={{
                    width: `${progressPct}%`,
                    backgroundColor: palette.progress,
                    boxShadow:
                      settings.progressStyle === 'glow-edge'
                        ? `0 0 8px ${palette.progress}`
                        : undefined,
                  }}
                />
              </div>
            )}
          </div>

          <div className={`relative flex flex-col gap-1.5 ${barPadding}`}>
          <div className="relative flex min-w-0 flex-wrap items-center justify-between gap-2">
            {/* Album art + Track / Inline Lyrics info */}
            <div
              role="button"
              tabIndex={0}
              data-music-playlist-trigger="true"
              onClick={() => {
                if (Date.now() < suppressClickUntilRef.current) return;
                setOpenDrawer((d) => (d === 'playlist' ? 'none' : 'playlist'));
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setOpenDrawer((d) => (d === 'playlist' ? 'none' : 'playlist'));
                }
              }}
              className="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer"
              aria-label="Open playlist or swipe to control playback"
            >
              {settings.showAlbumArt && (
                <div
                  className="flex shrink-0 items-center justify-center overflow-hidden rounded-md"
                  style={{
                    width: artSize,
                    height: artSize,
                    backgroundColor: `color-mix(in srgb, ${palette.accent} 20%, transparent)`,
                    color: palette.accent,
                  }}
                >
                  {coverUrl || extSnapshot?.artworkUrl ? (
                    <img
                      src={coverUrl || extSnapshot?.artworkUrl}
                      alt=""
                      draggable={false}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <Music className="h-4 w-4" aria-hidden="true" />
                  )}
                </div>
              )}
              <div className="min-w-0 flex-1">{renderTrackInfoContent()}</div>
            </div>

            {/* Reorderable Controls */}
            <div className={`flex flex-wrap items-center gap-0.5 ${alignClass}`}>
              {visibleButtons.map(renderControlButton)}
            </div>
          </div>

          {/* Dedicated Slider Progress */}
          {settings.progressStyle === 'slider' && (
            <div className="relative flex min-w-0 items-center gap-2">
              {settings.showTime && (
                <span className="shrink-0 font-mono text-[10px] tabular-nums" style={{ color: palette.muted }}>
                  {formatAudioTime(displayedTime)}
                </span>
              )}
              <input
                type="range"
                min={0}
                max={displayedDuration > 0 ? displayedDuration : 1}
                step={0.1}
                value={Math.min(displayedTime, displayedDuration || 1)}
                onChange={(e) => handleSeek(Number(e.target.value))}
                aria-label="Playback progress"
                className="h-1.5 min-w-0 flex-1 cursor-pointer appearance-none rounded-full"
                style={{
                  background: `linear-gradient(to right, ${palette.progress} ${progressPct}%, ${palette.border} ${progressPct}%)`,
                  accentColor: palette.progress,
                }}
              />
              {settings.showTime && (
                <span className="shrink-0 font-mono text-[10px] tabular-nums" style={{ color: palette.muted }}>
                  {formatAudioTime(displayedDuration)}
                </span>
              )}
            </div>
          )}

          {/* Segmented Progress Bar */}
          {settings.progressStyle === 'segmented' && (
            <div
              className="relative flex cursor-pointer items-center gap-0.5 pt-0.5"
              onClick={(e) => {
                if (displayedDuration <= 0 || Date.now() < suppressClickUntilRef.current) return;
                const rect = e.currentTarget.getBoundingClientRect();
                const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                handleSeek(ratio * displayedDuration);
              }}
              role="slider"
              aria-label="Segmented playback progress"
              aria-valuemin={0}
              aria-valuemax={Math.round(displayedDuration)}
              aria-valuenow={Math.round(displayedTime)}
              tabIndex={0}
            >
              {Array.from({ length: 24 }).map((_, i) => {
                const filled = (i / 24) * 100 < progressPct;
                return (
                  <span
                    key={i}
                    className="h-1.5 flex-1 rounded-sm transition-colors"
                    style={{ backgroundColor: filled ? palette.progress : palette.border }}
                  />
                );
              })}
            </div>
          )}

          {/* Inline compact timestamps for non-slider styles */}
          {settings.progressStyle !== 'slider' && settings.showTime && displayedDuration > 0 && (
            <div className="relative flex justify-between font-mono text-[9px] tabular-nums" style={{ color: palette.muted }}>
              <span>{formatAudioTime(displayedTime)}</span>
              <span>{formatAudioTime(displayedDuration)}</span>
            </div>
          )}
          </div>
        </div>
      </div>
    </>
  );
};
