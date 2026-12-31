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
  type MusicControlButtonId,
  type MusicPlayerSettings,
  type MusicPositionMode,
  type MusicTrack,
} from '../../types/music';
import { createId } from '../../core/dates';
import { formatAudioTime } from '../../core/lrcParser';
import {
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
  /** When true, renders embedded inline (for Settings -> Extensions Preview button). */
  preview?: boolean;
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

export const MusicPlayerBar: React.FC<MusicPlayerBarProps> = ({
  isInNote = true,
  preview = false,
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

  const barRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const sessionAudioFilesRef = useRef<Map<string, File>>(new Map());
  const sessionCoverFilesRef = useRef<Map<string, File>>(new Map());
  const activeAudioUrlRef = useRef<string | null>(null);
  const activeCoverUrlRef = useRef<string | null>(null);
  const pendingResumeTimeRef = useRef<number | null>(loadMusicPlayback().lastTimeSec || null);

  const { isKeyboardOpen, keyboardHeightPx } = useKeyboardViewport();

  const activeTrack = useMemo(
    () => tracks.find((t) => t.id === activeTrackId) ?? tracks[0] ?? null,
    [activeTrackId, tracks],
  );

  // Sync activeTrackId if first track is added or current track deleted
  useEffect(() => {
    if (tracks.length === 0) {
      if (activeTrackId !== null) setActiveTrackId(null);
      return;
    }
    if (!activeTrackId || !tracks.some((t) => t.id === activeTrackId)) {
      setActiveTrackId(tracks[0].id);
    }
  }, [activeTrackId, tracks]);

  // Persist settings, playlist, and playback state locally
  useEffect(() => {
    saveMusicSettings(settings);
  }, [settings]);

  useEffect(() => {
    saveMusicPlaylist(tracks);
  }, [tracks]);

  useEffect(() => {
    const id = activeTrack?.id ?? null;
    saveMusicPlayback({ lastTrackId: id, lastTimeSec: currentTimeSec });
  }, [activeTrack?.id, currentTimeSec]);

  // Keep audio element volume / mute synchronized
  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.volume = settings.muted ? 0 : settings.volume;
    el.muted = settings.muted;
  }, [settings.muted, settings.volume]);

  // Brief inline feedback message
  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((cur) => (cur === msg ? '' : cur));
    }, 3200);
  }, []);

  // Load audio source URL for active track (from session File, IndexedDB blob, or optional stream URL)
  useEffect(() => {
    let cancelled = false;

    const cleanupAudioUrl = () => {
      if (activeAudioUrlRef.current?.startsWith('blob:')) {
        URL.revokeObjectURL(activeAudioUrlRef.current);
      }
      activeAudioUrlRef.current = null;
    };

    const resolveAudio = async () => {
      if (!activeTrack) {
        cleanupAudioUrl();
        setAudioSrc(null);
        setIsPlaying(false);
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
  }, [activeTrack, settings.onlineEnabled]);

  // Load cover art URL for active track
  useEffect(() => {
    let cancelled = false;

    const cleanupCover = () => {
      if (activeCoverUrlRef.current?.startsWith('blob:')) {
        URL.revokeObjectURL(activeCoverUrlRef.current);
      }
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

  // Cleanup all object URLs on unmount
  useEffect(() => {
    return () => {
      if (activeAudioUrlRef.current?.startsWith('blob:')) URL.revokeObjectURL(activeAudioUrlRef.current);
      if (activeCoverUrlRef.current?.startsWith('blob:')) URL.revokeObjectURL(activeCoverUrlRef.current);
      document.documentElement.style.removeProperty('--nx-music-offset');
    };
  }, []);

  const isVisible = preview || settings.visibilityScope === 'always' || isInNote;

  // Measure docked bar height & publish CSS var so editors/notes reserve bottom scroll space
  useEffect(() => {
    if (preview) return;
    if (!isVisible) {
      document.documentElement.style.setProperty('--nx-music-offset', '0px');
      return;
    }
    const el = barRef.current;
    if (!el) return;

    const updateOffset = () => {
      const h = Math.ceil(el.getBoundingClientRect().height);
      const lift =
        settings.position === 'top-of-keyboard' || (settings.position === 'auto' && isKeyboardOpen)
          ? keyboardHeightPx
          : 0;
      document.documentElement.style.setProperty('--nx-music-offset', `${h + lift + 12}px`);
    };

    updateOffset();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateOffset) : null;
    ro?.observe(el);
    return () => {
      ro?.disconnect();
    };
  }, [isKeyboardOpen, isVisible, keyboardHeightPx, openDrawer, preview, settings.position, settings.size]);

  const handleTogglePlay = useCallback(async () => {
    const el = audioRef.current;
    if (!el || !audioSrc) {
      if (!activeTrack) setOpenDrawer('playlist');
      else showToast('Audio file not loaded. Open Playlist to re-select or add a track.');
      return;
    }
    if (el.paused) {
      try {
        await el.play();
      } catch {
        showToast('Could not start playback. Tap Play again or check the audio source.');
      }
    } else {
      el.pause();
    }
  }, [activeTrack, audioSrc, showToast]);

  const handleSeek = useCallback((timeSec: number) => {
    const el = audioRef.current;
    const clamped = Math.max(0, Math.min(durationSec || timeSec, timeSec));
    setCurrentTimeSec(clamped);
    if (el && Number.isFinite(clamped)) {
      el.currentTime = clamped;
    }
  }, [durationSec]);

  const handleStepTrack = useCallback((delta: -1 | 1) => {
    if (tracks.length === 0) return;
    const idx = Math.max(0, tracks.findIndex((t) => t.id === activeTrack?.id));
    const nextIdx = (idx + delta + tracks.length) % tracks.length;
    pendingResumeTimeRef.current = 0;
    setCurrentTimeSec(0);
    setActiveTrackId(tracks[nextIdx].id);
  }, [activeTrack?.id, tracks]);

  // Media Session API integration (lock screen & notification shade controls)
  useEffect(() => {
    if (preview || typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.metadata = activeTrack
        ? new MediaMetadata({
            title: activeTrack.title,
            artist: activeTrack.artist,
            album: activeTrack.album || 'NOTESxFAST',
            artwork: coverUrl ? [{ src: coverUrl, sizes: '256x256' }] : [],
          })
        : null;
      navigator.mediaSession.setActionHandler('play', () => void handleTogglePlay());
      navigator.mediaSession.setActionHandler('pause', () => audioRef.current?.pause());
      navigator.mediaSession.setActionHandler('previoustrack', () => handleStepTrack(-1));
      navigator.mediaSession.setActionHandler('nexttrack', () => handleStepTrack(1));
      navigator.mediaSession.setActionHandler('seekto', (details) => {
        if (typeof details.seekTime === 'number') handleSeek(details.seekTime);
      });
    } catch {
      // Ignore browsers with partial Media Session support
    }
  }, [activeTrack, coverUrl, handleSeek, handleStepTrack, handleTogglePlay, preview]);

  const handleAddLocalFiles = async (files: FileList) => {
    const added: MusicTrack[] = [];
    for (const file of Array.from(files)) {
      const id = createId('trk');
      const { title, artist } = cleanFileTitle(file.name);
      sessionAudioFilesRef.current.set(id, file);
      let audioBlobId: string | undefined;
      if (settings.persistLocalAudio) {
        audioBlobId = `music-audio-${id}`;
        await saveMusicMediaBlob(audioBlobId, file, file.type).catch(() => {
          audioBlobId = undefined;
        });
      }
      added.push({
        id,
        title,
        artist,
        sourceType: 'local',
        audioBlobId,
        addedAt: Date.now(),
      });
    }
    if (added.length > 0) {
      setTracks((prev) => [...prev, ...added]);
      if (!activeTrack) setActiveTrackId(added[0].id);
      showToast(`Added ${added.length} track${added.length === 1 ? '' : 's'}.`);
    }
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
    const track: MusicTrack = {
      id,
      title,
      artist,
      sourceType: 'stream',
      streamUrl: url,
      addedAt: Date.now(),
    };
    setTracks((prev) => [...prev, track]);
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
    setTracks((prev) => prev.map((t) => (t.id === trackId ? { ...t, lyrics } : t)));
  };

  const handleClearCachedAudio = async () => {
    const count = await clearAllMusicMediaBlobs().catch(() => 0);
    setTracks((prev) => prev.map((t) => ({ ...t, audioBlobId: undefined, artBlobId: undefined })));
    showToast(count > 0 ? `Cleared ${count} cached media file${count === 1 ? '' : 's'}.` : 'No cached media files found.');
  };

  const cyclePosition = () => {
    const idx = POSITION_CYCLE.indexOf(settings.position);
    const next = POSITION_CYCLE[(idx + 1) % POSITION_CYCLE.length];
    setSettings((prev) => ({ ...prev, position: next }));
    showToast(POSITION_TITLE[next]);
  };

  // Resolve visual palette from active theme mode
  const palette = useMemo(() => {
    if (settings.theme === 'light') {
      return {
        bg: '#f7f5f0',
        text: '#1f1e1b',
        accent: '#2c4a3e',
        progress: '#2c4a3e',
        border: '#ddd8cd',
        muted: '#66635b',
      };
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
    return {
      bg: '#1c1e23',
      text: '#eceae4',
      accent: '#7aa2f7',
      progress: '#7aa2f7',
      border: '#2e323c',
      muted: '#a09c93',
    };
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
    );
  }

  const artSize = settings.size === 'compact' ? 32 : settings.size === 'normal' ? 40 : 48;
  const barPadding = settings.size === 'compact' ? 'px-2.5 py-1.5' : settings.size === 'normal' ? 'px-3 py-2' : 'px-3.5 py-3';
  const dockAboveKeyboard =
    !preview &&
    (settings.position === 'top-of-keyboard' || (settings.position === 'auto' && isKeyboardOpen));
  const bottomStyle = preview
    ? undefined
    : dockAboveKeyboard && keyboardHeightPx > 0
      ? `${keyboardHeightPx + 6}px`
      : 'calc(env(safe-area-inset-bottom, 0px) + 6px)';

  const renderControlButton = (id: MusicControlButtonId) => {
    switch (id) {
      case 'prev':
        return (
          <button
            key={id}
            type="button"
            onClick={() => handleStepTrack(-1)}
            aria-label="Previous track"
            className="flex min-h-[34px] min-w-[32px] shrink-0 items-center justify-center rounded-md hover:bg-white/10 cursor-pointer"
            style={{ color: palette.text }}
          >
            <SkipBack className="h-4 w-4" aria-hidden="true" />
          </button>
        );
      case 'playPause':
        return (
          <button
            key={id}
            type="button"
            onClick={() => void handleTogglePlay()}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full shadow-sm cursor-pointer"
            style={{ backgroundColor: palette.accent, color: '#0f1117' }}
          >
            {isPlaying ? <Pause className="h-4 w-4" aria-hidden="true" /> : <Play className="h-4 w-4 ml-0.5" aria-hidden="true" />}
          </button>
        );
      case 'next':
        return (
          <button
            key={id}
            type="button"
            onClick={() => handleStepTrack(1)}
            aria-label="Next track"
            className="flex min-h-[34px] min-w-[32px] shrink-0 items-center justify-center rounded-md hover:bg-white/10 cursor-pointer"
            style={{ color: palette.text }}
          >
            <SkipForward className="h-4 w-4" aria-hidden="true" />
          </button>
        );
      case 'lyrics':
        if (!settings.showLyricsButton) return null;
        return (
          <button
            key={id}
            type="button"
            aria-pressed={openDrawer === 'lyrics'}
            aria-label="Toggle lyrics panel"
            onClick={() => setOpenDrawer((d) => (d === 'lyrics' ? 'none' : 'lyrics'))}
            className="flex min-h-[34px] min-w-[32px] shrink-0 items-center justify-center rounded-md hover:bg-white/10 cursor-pointer"
            style={{ color: openDrawer === 'lyrics' ? palette.accent : palette.muted }}
          >
            <FileText className="h-4 w-4" aria-hidden="true" />
          </button>
        );
      case 'playlist':
        return (
          <button
            key={id}
            type="button"
            aria-pressed={openDrawer === 'playlist'}
            aria-label="Toggle playlist drawer"
            onClick={() => setOpenDrawer((d) => (d === 'playlist' ? 'none' : 'playlist'))}
            className="flex min-h-[34px] min-w-[32px] shrink-0 items-center justify-center rounded-md hover:bg-white/10 cursor-pointer"
            style={{ color: openDrawer === 'playlist' ? palette.accent : palette.muted }}
          >
            <ListMusic className="h-4 w-4" aria-hidden="true" />
          </button>
        );
      case 'pin':
        return (
          <button
            key={id}
            type="button"
            onClick={cyclePosition}
            title={POSITION_TITLE[settings.position]}
            aria-label={`Position: ${settings.position}. Tap to cycle`}
            className="flex min-h-[34px] min-w-[32px] shrink-0 items-center justify-center rounded-md hover:bg-white/10 cursor-pointer"
            style={{ color: settings.position === 'auto' ? palette.muted : palette.accent }}
          >
            <Pin className="h-3.5 w-3.5" aria-hidden="true" />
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
        className={
          preview
            ? 'w-full overflow-hidden border shadow-md'
            : 'fixed inset-x-2 z-40 mx-auto max-w-2xl overflow-hidden border shadow-xl sm:inset-x-4'
        }
        style={{
          bottom: bottomStyle,
          borderRadius: `${settings.cornerRadius}px`,
          borderColor: palette.border,
          backgroundColor: `color-mix(in srgb, ${palette.bg} ${settings.opacity}%, transparent)`,
          color: palette.text,
          backdropFilter: 'blur(14px)',
          WebkitBackdropFilter: 'blur(14px)',
          transition: preview ? undefined : 'bottom 180ms cubic-bezier(0.22, 1, 0.36, 1)',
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
            onAddLocalFiles={(files) => void handleAddLocalFiles(files)}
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
            onUpdate={(patch) => setSettings((prev) => ({ ...prev, ...patch }))}
            onReset={() => setSettings({ ...DEFAULT_MUSIC_SETTINGS, buttonOrder: [...DEFAULT_MUSIC_SETTINGS.buttonOrder] })}
            onClearCachedAudio={() => void handleClearCachedAudio()}
            onClose={() => setOpenDrawer('none')}
          />
        )}

        {toastMsg && (
          <div
            role="status"
            className="border-b px-3 py-1 text-[11px]"
            style={{ borderColor: palette.border, color: palette.muted }}
          >
            {toastMsg}
          </div>
        )}

        {/* Main Compact Player Bar */}
        <div className={`${barPadding} space-y-1.5`}>
          <div className="flex min-w-0 items-center justify-between gap-2">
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
                  {coverUrl ? (
                    <img src={coverUrl} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <Music className="h-4 w-4" aria-hidden="true" />
                  )}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-semibold" style={{ color: palette.text }}>
                  {activeTrack ? activeTrack.title : 'Music & Lyrics'}
                </div>
                <div className="truncate text-[11px]" style={{ color: palette.muted }}>
                  {activeTrack ? activeTrack.artist : 'Tap to add audio tracks'}
                </div>
              </div>
            </button>

            {/* Reorderable Controls + Settings button */}
            <div className="flex shrink-0 items-center gap-0.5">
              {settings.buttonOrder.map(renderControlButton)}
              <button
                type="button"
                aria-pressed={openDrawer === 'settings'}
                aria-label="Customize music player"
                onClick={() => setOpenDrawer((d) => (d === 'settings' ? 'none' : 'settings'))}
                className="flex min-h-[34px] min-w-[32px] shrink-0 items-center justify-center rounded-md hover:bg-white/10 cursor-pointer"
                style={{ color: openDrawer === 'settings' ? palette.accent : palette.muted }}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Seekable Progress Bar + Time + Volume */}
          <div className="flex min-w-0 items-center gap-2">
            {settings.showTime && (
              <span className="shrink-0 font-mono text-[10px] tabular-nums" style={{ color: palette.muted }}>
                {formatAudioTime(currentTimeSec)}
              </span>
            )}
            <input
              type="range"
              min={0}
              max={durationSec > 0 ? durationSec : 1}
              step={0.1}
              value={Math.min(currentTimeSec, durationSec || 1)}
              onChange={(e) => handleSeek(Number(e.target.value))}
              aria-label="Playback progress"
              className="h-1.5 min-w-0 flex-1 cursor-pointer appearance-none rounded-full"
              style={{
                background: `linear-gradient(to right, ${palette.progress} ${
                  durationSec > 0 ? Math.min(100, (currentTimeSec / durationSec) * 100) : 0
                }%, ${palette.border} ${
                  durationSec > 0 ? Math.min(100, (currentTimeSec / durationSec) * 100) : 0
                }%)`,
                accentColor: palette.progress,
              }}
            />
            {settings.showTime && (
              <span className="shrink-0 font-mono text-[10px] tabular-nums" style={{ color: palette.muted }}>
                {formatAudioTime(durationSec)}
              </span>
            )}

            {settings.showVolume && (
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => setSettings((prev) => ({ ...prev, muted: !prev.muted }))}
                  aria-label={settings.muted ? 'Unmute' : 'Mute'}
                  className="flex h-6 w-6 items-center justify-center rounded cursor-pointer"
                  style={{ color: palette.muted }}
                >
                  {settings.muted || settings.volume === 0 ? (
                    <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.muted ? 0 : settings.volume}
                  onChange={(e) => setSettings((prev) => ({ ...prev, volume: Number(e.target.value), muted: false }))}
                  aria-label="Volume"
                  className="hidden h-1 w-14 cursor-pointer accent-[var(--nx-accent)] sm:block"
                />
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
};
