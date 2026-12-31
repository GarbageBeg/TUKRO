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
import { extractEmbeddedLyrics } from '../../core/embeddedLyrics';
import { getExternalMediaBridge, type ExternalMediaSnapshot } from '../../core/externalMediaBridge';
import { formatAudioTime } from '../../core/lrcParser';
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
import { MusicPlaylistDrawer } from './MusicPlaylistDrawer';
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

function isAudioLikeFile(file: File): boolean {
  if (file.type.startsWith('audio/')) return true;
  return /\.(mp3|wav|flac|m4a|aac|ogg|opus|webm|wma|aiff|aif|alac|amr|mid|midi)$/i.test(file.name);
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
  const sessionCoverFilesRef = useRef<Map<string, File>>(new Map());
  const activeAudioUrlRef = useRef<string | null>(null);
  const activeCoverUrlRef = useRef<string | null>(null);
  const pendingResumeTimeRef = useRef<number | null>(loadMusicPlayback().lastTimeSec || null);
  const gestureStartRef = useRef<{ x: number; y: number; active: boolean; isFullBar: boolean }>({
    x: 0,
    y: 0,
    active: false,
    isFullBar: false,
  });

  const { isKeyboardOpen, keyboardHeightPx } = useKeyboardViewport();

  const activeTrack = useMemo(
    () => tracks.find((t) => t.id === activeTrackId) ?? tracks[0] ?? null,
    [activeTrackId, tracks],
  );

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
    saveMusicPlayback({ lastTrackId: activeTrack?.id ?? null, lastTimeSec: currentTimeSec });
  }, [activeTrack?.id, currentTimeSec]);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.volume = settings.muted ? 0 : settings.volume;
    el.muted = settings.muted;
  }, [settings.muted, settings.volume]);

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
    }, 2600);
  }, []);

  // Resolve active audio source URL
  useEffect(() => {
    let cancelled = false;
    const cleanupAudioUrl = () => {
      if (activeAudioUrlRef.current?.startsWith('blob:')) URL.revokeObjectURL(activeAudioUrlRef.current);
      activeAudioUrlRef.current = null;
    };

    const resolveAudio = async () => {
      if (!activeTrack || settings.mediaSource === 'external-android') {
        cleanupAudioUrl();
        setAudioSrc(null);
        if (!activeTrack) setIsPlaying(false);
        return;
      }
      if (activeTrack.sourceType === 'stream') {
        if (!settings.onlineEnabled || !activeTrack.streamUrl) {
          cleanupAudioUrl();
          setAudioSrc(null);
          return;
        }
        cleanupAudioUrl();
        activeAudioUrlRef.current = activeTrack.streamUrl;
        setAudioSrc(activeTrack.streamUrl);
        return;
      }
      const memFile = sessionAudioFilesRef.current.get(activeTrack.id);
      if (memFile) {
        const url = URL.createObjectURL(memFile);
        if (cancelled) {
          URL.revokeObjectURL(url);
          return;
        }
        cleanupAudioUrl();
        activeAudioUrlRef.current = url;
        setAudioSrc(url);
        return;
      }
      if (activeTrack.audioBlobId) {
        const blob = await getMusicMediaBlob(activeTrack.audioBlobId).catch(() => null);
        if (cancelled) return;
        if (blob) {
          const url = URL.createObjectURL(blob);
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
  }, [activeTrack, settings.mediaSource, settings.onlineEnabled]);

  // Resolve cover art URL
  useEffect(() => {
    let cancelled = false;
    const cleanupCover = () => {
      if (activeCoverUrlRef.current?.startsWith('blob:')) URL.revokeObjectURL(activeCoverUrlRef.current);
      activeCoverUrlRef.current = null;
    };
    const resolveCover = async () => {
      if (!activeTrack) {
        cleanupCover();
        setCoverUrl(null);
        return;
      }
      const memCover = sessionCoverFilesRef.current.get(activeTrack.id);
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
      if (activeTrack.artBlobId) {
        const blob = await getMusicMediaBlob(activeTrack.artBlobId).catch(() => null);
        if (cancelled) return;
        if (blob) {
          const url = URL.createObjectURL(blob);
          cleanupCover();
          activeCoverUrlRef.current = url;
          setCoverUrl(url);
          return;
        }
      }
      if (activeTrack.artUrl && settings.onlineEnabled) {
        cleanupCover();
        setCoverUrl(activeTrack.artUrl);
        return;
      }
      cleanupCover();
      setCoverUrl(null);
    };
    void resolveCover();
    return () => {
      cancelled = true;
    };
  }, [activeTrack, settings.onlineEnabled]);

  useEffect(() => {
    return () => {
      if (activeAudioUrlRef.current?.startsWith('blob:')) URL.revokeObjectURL(activeAudioUrlRef.current);
      if (activeCoverUrlRef.current?.startsWith('blob:')) URL.revokeObjectURL(activeCoverUrlRef.current);
      document.documentElement.style.removeProperty('--nx-music-offset');
    };
  }, []);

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
  }, [effectiveLiftPx, isVisible, openDrawer, settings.size]);

  const isExternalMode = settings.mediaSource === 'external-android';
  const extBridge = isExternalMode ? getExternalMediaBridge() : null;
  const displayedPlaying = isExternalMode ? Boolean(extSnapshot?.isPlaying) : isPlaying;
  const displayedTime = isExternalMode ? (extSnapshot?.positionSec ?? 0) : currentTimeSec;
  const displayedDuration = isExternalMode ? (extSnapshot?.durationSec ?? 0) : durationSec;
  const progressPct = displayedDuration > 0 ? Math.min(100, (displayedTime / displayedDuration) * 100) : 0;

  const handlePlay = useCallback(async () => {
    if (isExternalMode) {
      if (extBridge) await extBridge.play();
      else showToast('Android external media bridge is not available in this browser.');
      return;
    }
    const el = audioRef.current;
    if (!el || !audioSrc) {
      if (!activeTrack) setOpenDrawer('playlist');
      else showToast('Audio file unavailable. Open Playlist to re-add it.');
      return;
    }
    try {
      await el.play();
    } catch {
      showToast('Playback failed or codec unsupported in this browser.');
    }
  }, [activeTrack, audioSrc, extBridge, isExternalMode, showToast]);

  const handlePause = useCallback(async () => {
    if (isExternalMode) {
      if (extBridge) await extBridge.pause();
      return;
    }
    audioRef.current?.pause();
  }, [extBridge, isExternalMode]);

  const handleTogglePlay = useCallback(() => {
    if (displayedPlaying) void handlePause();
    else void handlePlay();
  }, [displayedPlaying, handlePause, handlePlay]);

  const handleSeek = useCallback((timeSec: number) => {
    if (isExternalMode) {
      void extBridge?.seekTo?.(timeSec);
      return;
    }
    const el = audioRef.current;
    const clamped = Math.max(0, Math.min(durationSec || timeSec, timeSec));
    setCurrentTimeSec(clamped);
    if (el && Number.isFinite(clamped)) el.currentTime = clamped;
  }, [durationSec, extBridge, isExternalMode]);

  const handleStepTrack = useCallback((delta: -1 | 1) => {
    if (isExternalMode) {
      if (delta > 0) void extBridge?.next();
      else void extBridge?.previous();
      return;
    }
    if (tracks.length === 0) return;
    const idx = Math.max(0, tracks.findIndex((t) => t.id === activeTrack?.id));
    const nextIdx = (idx + delta + tracks.length) % tracks.length;
    pendingResumeTimeRef.current = 0;
    setCurrentTimeSec(0);
    setActiveTrackId(tracks[nextIdx].id);
  }, [activeTrack?.id, extBridge, isExternalMode, tracks]);

  // Media Session API for in-app playback
  useEffect(() => {
    if (isExternalMode || typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.metadata = activeTrack
        ? new MediaMetadata({
            title: activeTrack.title,
            artist: activeTrack.artist,
            album: activeTrack.album || 'NOTESxFAST',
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

  const handleAddLocalFiles = async (files: FileList, fromFolder = false) => {
    const audioFiles = Array.from(files).filter(isAudioLikeFile);
    if (audioFiles.length === 0) {
      showToast('No supported audio files found in that selection.');
      return;
    }
    const added: MusicTrack[] = [];
    let embeddedCount = 0;
    for (const file of audioFiles) {
      const id = createId('trk');
      const { title, artist } = cleanFileTitle(file.name);
      const relPath = (file as File & { webkitRelativePath?: string }).webkitRelativePath;
      const folder = fromFolder && relPath ? relPath.split('/').slice(0, -1).join(' / ') : undefined;
      sessionAudioFilesRef.current.set(id, file);

      let audioBlobId: string | undefined;
      if (settings.persistLocalAudio) {
        audioBlobId = `music-audio-${id}`;
        await saveMusicMediaBlob(audioBlobId, file, file.type).catch(() => {
          audioBlobId = undefined;
        });
      }

      let lyrics: string | undefined;
      let lyricsSource: MusicTrack['lyricsSource'];
      if (settings.autoReadEmbeddedLyrics) {
        const extracted = await extractEmbeddedLyrics(file).catch(() => null);
        if (extracted) {
          lyrics = extracted;
          lyricsSource = 'embedded';
          embeddedCount += 1;
        }
      }

      added.push({
        id,
        title,
        artist,
        folder,
        sourceType: 'local',
        audioBlobId,
        lyrics,
        lyricsSource,
        addedAt: Date.now(),
      });
    }

    setTracks((prev) => [...prev, ...added]);
    if (!activeTrack) setActiveTrackId(added[0].id);
    showToast(
      `Added ${added.length} track${added.length === 1 ? '' : 's'}${
        embeddedCount > 0 ? ` (${embeddedCount} with embedded lyrics)` : ''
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

  const handleMoveTrack = (index: number, delta: -1 | 1) => {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= tracks.length) return;
    setTracks((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(nextIdx, 0, moved);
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
    const target = e.target as HTMLElement;
    if (target.closest('button, input, select, textarea, a, label')) return;
    gestureStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      active: true,
      isFullBar: settings.progressStyle === 'full-bar',
    };
  };

  const onBarPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = gestureStartRef.current;
    if (!st.active) return;
    st.active = false;
    const dx = e.clientX - st.x;
    const dy = e.clientY - st.y;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);
    const threshold = Math.round(44 * Math.max(0.4, Math.min(1.6, settings.gestures.sensitivity)));

    if (settings.gestures.enabled && (absX >= threshold || absY >= threshold)) {
      if (absX > absY) {
        runGestureAction(dx > 0 ? settings.gestures.swipeRight : settings.gestures.swipeLeft);
      } else {
        runGestureAction(dy > 0 ? settings.gestures.swipeDown : settings.gestures.swipeUp);
      }
      return;
    }

    // In full-bar progress mode, tapping the bar scrubs directly to that fraction
    if (st.isFullBar && absX < 10 && absY < 10 && displayedDuration > 0 && barRef.current) {
      const rect = barRef.current.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      handleSeek(ratio * displayedDuration);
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

  if (!isVisible) {
    return (
      <audio
        ref={audioRef}
        src={audioSrc ?? undefined}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => handleStepTrack(1)}
        onTimeUpdate={(e) => setCurrentTimeSec(e.currentTarget.currentTime)}
        className="hidden"
      />
    );
  }

  const artSize = settings.size === 'compact' ? 32 : settings.size === 'normal' ? 40 : 48;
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
          <button key={id} type="button" onClick={() => handleStepTrack(-1)} aria-label="Previous track" className="flex min-h-[34px] min-w-[30px] shrink-0 items-center justify-center rounded-md hover:bg-white/10 cursor-pointer" style={{ color: palette.text }}>
            <SkipBack className="h-4 w-4" aria-hidden="true" />
          </button>
        );
      case 'playPause':
        return (
          <button key={id} type="button" onClick={handleTogglePlay} aria-label={displayedPlaying ? 'Pause' : 'Play'} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full shadow-sm cursor-pointer" style={{ backgroundColor: palette.accent, color: '#0f1117' }}>
            {displayedPlaying ? <Pause className="h-4 w-4" aria-hidden="true" /> : <Play className="ml-0.5 h-4 w-4" aria-hidden="true" />}
          </button>
        );
      case 'next':
        return (
          <button key={id} type="button" onClick={() => handleStepTrack(1)} aria-label="Next track" className="flex min-h-[34px] min-w-[30px] shrink-0 items-center justify-center rounded-md hover:bg-white/10 cursor-pointer" style={{ color: palette.text }}>
            <SkipForward className="h-4 w-4" aria-hidden="true" />
          </button>
        );
      case 'lyrics':
        return (
          <button key={id} type="button" aria-pressed={openDrawer === 'lyrics'} aria-label="Toggle lyrics panel" onClick={() => setOpenDrawer((d) => (d === 'lyrics' ? 'none' : 'lyrics'))} className="flex min-h-[34px] min-w-[30px] shrink-0 items-center justify-center rounded-md hover:bg-white/10 cursor-pointer" style={{ color: openDrawer === 'lyrics' ? palette.accent : palette.muted }}>
            <FileText className="h-4 w-4" aria-hidden="true" />
          </button>
        );
      case 'playlist':
        return (
          <button key={id} type="button" aria-pressed={openDrawer === 'playlist'} aria-label="Toggle playlist drawer" onClick={() => setOpenDrawer((d) => (d === 'playlist' ? 'none' : 'playlist'))} className="flex min-h-[34px] min-w-[30px] shrink-0 items-center justify-center rounded-md hover:bg-white/10 cursor-pointer" style={{ color: openDrawer === 'playlist' ? palette.accent : palette.muted }}>
            <ListMusic className="h-4 w-4" aria-hidden="true" />
          </button>
        );
      case 'volume':
        return (
          <div key={id} className="flex shrink-0 items-center gap-1">
            <button type="button" onClick={() => updateSettings({ muted: !settings.muted })} aria-label={settings.muted ? 'Unmute' : 'Mute'} className="flex min-h-[34px] min-w-[28px] items-center justify-center rounded-md hover:bg-white/10 cursor-pointer" style={{ color: palette.muted }}>
              {settings.muted || settings.volume === 0 ? <VolumeX className="h-4 w-4" aria-hidden="true" /> : <Volume2 className="h-4 w-4" aria-hidden="true" />}
            </button>
            <input type="range" min={0} max={1} step={0.05} value={settings.muted ? 0 : settings.volume} onChange={(e) => updateSettings({ volume: Number(e.target.value), muted: false })} aria-label="Volume" className="hidden h-1 w-12 cursor-pointer accent-[var(--nx-accent)] sm:block" />
          </div>
        );
      case 'pin':
        return (
          <button key={id} type="button" onClick={cyclePosition} title={POSITION_TITLE[settings.position]} aria-label={`Position: ${settings.position}. Tap to cycle`} className="flex min-h-[34px] min-w-[30px] shrink-0 items-center justify-center rounded-md hover:bg-white/10 cursor-pointer" style={{ color: settings.position === 'auto' ? palette.muted : palette.accent }}>
            <Pin className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        );
      case 'settings':
        return (
          <button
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

  return (
    <>
      <audio
        ref={audioRef}
        src={audioSrc ?? undefined}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => handleStepTrack(1)}
        onError={() => {
          if (audioSrc) showToast('This audio format could not be decoded by your browser.');
        }}
        onTimeUpdate={(e) => setCurrentTimeSec(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => {
          const dur = e.currentTarget.duration;
          if (Number.isFinite(dur)) {
            setDurationSec(dur);
            if (activeTrack && (!activeTrack.durationSec || Math.abs(activeTrack.durationSec - dur) > 1)) {
              setTracks((prev) => prev.map((t) => (t.id === activeTrack.id ? { ...t, durationSec: dur } : t)));
            }
          }
          if (pendingResumeTimeRef.current && pendingResumeTimeRef.current > 0) {
            e.currentTarget.currentTime = Math.min(dur || pendingResumeTimeRef.current, pendingResumeTimeRef.current);
            pendingResumeTimeRef.current = null;
          }
        }}
        className="hidden"
      />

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
            settings={settings}
            palette={palette}
            onSelectTrack={(id) => {
              pendingResumeTimeRef.current = 0;
              setCurrentTimeSec(0);
              setActiveTrackId(id);
            }}
            onAddLocalFiles={(files, fromFolder) => void handleAddLocalFiles(files, fromFolder)}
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
            onReset={() => updateSettings({ ...DEFAULT_MUSIC_SETTINGS, buttonOrder: [...DEFAULT_MUSIC_SETTINGS.buttonOrder] })}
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
          onPointerUp={onBarPointerUp}
          onPointerCancel={() => {
            gestureStartRef.current.active = false;
          }}
          className={`relative ${barPadding} space-y-1.5 select-none`}
          style={{ touchAction: settings.gestures.enabled ? 'none' : 'manipulation' }}
        >
          {/* Full-Bar Progress Fill */}
          {settings.progressStyle === 'full-bar' && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 transition-[width] duration-150"
              style={{
                width: `${progressPct}%`,
                backgroundColor: `color-mix(in srgb, ${palette.progress} 24%, transparent)`,
              }}
            />
          )}

          {/* Top Hairline Progress */}
          {settings.progressStyle === 'top-hairline' && (
            <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[3px]" style={{ backgroundColor: palette.border }}>
              <div className="h-full transition-[width] duration-150" style={{ width: `${progressPct}%`, backgroundColor: palette.progress }} />
            </div>
          )}

          <div className="relative flex min-w-0 flex-wrap items-center justify-between gap-2">
            {/* Album art + Track info */}
            <button
              type="button"
              onClick={() => setOpenDrawer((d) => (d === 'playlist' ? 'none' : 'playlist'))}
              className="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer"
              aria-label="Open playlist"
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
                    <img src={coverUrl || extSnapshot?.artworkUrl} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <Music className="h-4 w-4" aria-hidden="true" />
                  )}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-semibold" style={{ color: palette.text }}>
                  {isExternalMode
                    ? extSnapshot?.title || (extBridge ? 'External Media Ready' : 'External Bridge Unavailable')
                    : activeTrack
                      ? activeTrack.title
                      : 'Music & Lyrics'}
                </div>
                <div className="truncate text-[11px]" style={{ color: palette.muted }}>
                  {isExternalMode
                    ? extSnapshot?.artist || (extBridge ? extSnapshot?.appName || 'Waiting for playback' : 'Requires Android native plugin')
                    : activeTrack
                      ? activeTrack.artist
                      : 'Tap to add files or folder'}
                </div>
              </div>
            </button>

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
                if (displayedDuration <= 0) return;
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

          {/* Bottom Hairline / Glow Edge Progress */}
          {(settings.progressStyle === 'bottom-hairline' || settings.progressStyle === 'glow-edge') && (
            <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px]" style={{ backgroundColor: palette.border }}>
              <div
                className="h-full transition-[width] duration-150"
                style={{
                  width: `${progressPct}%`,
                  backgroundColor: palette.progress,
                  boxShadow: settings.progressStyle === 'glow-edge' ? `0 0 8px ${palette.progress}` : undefined,
                }}
              />
            </div>
          )}
        </div>
      </div>
    </>
  );
};
