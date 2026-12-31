import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  FolderPlus,
  ImagePlus,
  Link2,
  ListMusic,
  Music,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { MUSIC_AUDIO_ACCEPT, type MusicPlayerSettings, type MusicTrack } from '../../types/music';
import { formatAudioTime } from '../../core/lrcParser';

interface MusicPlaylistDrawerProps {
  tracks: MusicTrack[];
  activeTrackId: string | null;
  settings: MusicPlayerSettings;
  palette: { bg: string; text: string; accent: string; progress: string; border: string; muted: string };
  onSelectTrack: (trackId: string) => void;
  onAddLocalFiles: (files: FileList, fromFolder?: boolean) => void;
  onAttachCoverArt: (trackId: string, file: File) => void;
  onAddStreamUrl: (title: string, artist: string, url: string) => void;
  onMoveTrack: (index: number, delta: -1 | 1) => void;
  onRemoveTrack: (trackId: string) => void;
  onClose: () => void;
}

export const MusicPlaylistDrawer: React.FC<MusicPlaylistDrawerProps> = ({
  tracks,
  activeTrackId,
  settings,
  palette,
  onSelectTrack,
  onAddLocalFiles,
  onAttachCoverArt,
  onAddStreamUrl,
  onMoveTrack,
  onRemoveTrack,
  onClose,
}) => {
  const audioInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);
  const [coverTargetId, setCoverTargetId] = useState<string | null>(null);
  const [showStreamForm, setShowStreamForm] = useState(false);
  const [streamTitle, setStreamTitle] = useState('');
  const [streamArtist, setStreamArtist] = useState('');
  const [streamUrl, setStreamUrl] = useState('');
  const [formErr, setFormErr] = useState('');

  // Attach non-standard webkitdirectory attribute for folder picking cleanly
  useEffect(() => {
    const el = folderInputRef.current;
    if (!el) return;
    el.setAttribute('webkitdirectory', '');
    el.setAttribute('directory', '');
  }, []);

  const handleSubmitStream = (e: React.FormEvent) => {
    e.preventDefault();
    setFormErr('');
    const trimmed = streamUrl.trim();
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        setFormErr('URL must start with https:// or http://.');
        return;
      }
    } catch {
      setFormErr('Enter a valid audio stream URL.');
      return;
    }
    onAddStreamUrl(streamTitle.trim() || 'Streaming Track', streamArtist.trim() || 'Unknown Artist', trimmed);
    setStreamTitle('');
    setStreamArtist('');
    setStreamUrl('');
    setShowStreamForm(false);
  };

  return (
    <div
      className="flex max-h-72 w-full flex-col overflow-hidden border-b"
      style={{ borderColor: palette.border, color: palette.text }}
      role="region"
      aria-label="Playlist drawer"
    >
      {/* Header */}
      <div
        className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b px-3 py-2"
        style={{ borderColor: palette.border }}
      >
        <div className="flex items-center gap-1.5 text-xs font-semibold">
          <ListMusic className="h-3.5 w-3.5" style={{ color: palette.accent }} aria-hidden="true" />
          <span>Playlist ({tracks.length})</span>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => audioInputRef.current?.click()}
            className="inline-flex min-h-[30px] items-center gap-1 rounded-md border px-2 text-[11px] font-medium cursor-pointer"
            style={{ borderColor: palette.border, color: palette.text }}
          >
            <Upload className="h-3 w-3" aria-hidden="true" />
            Files
          </button>
          <button
            type="button"
            onClick={() => folderInputRef.current?.click()}
            aria-label="Add music folder from storage"
            className="inline-flex min-h-[30px] items-center gap-1 rounded-md border px-2 text-[11px] font-medium cursor-pointer"
            style={{ borderColor: palette.border, color: palette.text }}
          >
            <FolderPlus className="h-3 w-3" aria-hidden="true" />
            Folder
          </button>

          <input
            ref={audioInputRef}
            type="file"
            accept={MUSIC_AUDIO_ACCEPT}
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                onAddLocalFiles(e.target.files, false);
              }
              e.target.value = '';
            }}
          />
          <input
            ref={folderInputRef}
            type="file"
            accept={MUSIC_AUDIO_ACCEPT}
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                onAddLocalFiles(e.target.files, true);
              }
              e.target.value = '';
            }}
          />
          <input
            ref={coverInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f && coverTargetId) onAttachCoverArt(coverTargetId, f);
              e.target.value = '';
              setCoverTargetId(null);
            }}
          />

          {settings.onlineEnabled && (
            <button
              type="button"
              onClick={() => setShowStreamForm((v) => !v)}
              className="inline-flex min-h-[30px] items-center gap-1 rounded-md border px-2 text-[11px] font-medium cursor-pointer"
              style={{ borderColor: palette.border, color: palette.accent }}
            >
              <Link2 className="h-3 w-3" aria-hidden="true" />
              URL
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="Close playlist"
            className="flex min-h-[30px] min-w-[30px] items-center justify-center rounded-md cursor-pointer"
            style={{ color: palette.muted }}
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Optional streaming URL form */}
      {showStreamForm && settings.onlineEnabled && (
        <form
          onSubmit={handleSubmitStream}
          className="shrink-0 space-y-1.5 border-b p-2.5"
          style={{ borderColor: palette.border }}
        >
          <div className="grid grid-cols-2 gap-1.5">
            <input
              type="text"
              value={streamTitle}
              onChange={(e) => setStreamTitle(e.target.value)}
              placeholder="Track title"
              aria-label="Stream track title"
              className="min-h-[32px] rounded-md border px-2 text-xs outline-none"
              style={{ borderColor: palette.border, backgroundColor: 'rgba(128,128,128,0.08)', color: palette.text }}
            />
            <input
              type="text"
              value={streamArtist}
              onChange={(e) => setStreamArtist(e.target.value)}
              placeholder="Artist"
              aria-label="Stream track artist"
              className="min-h-[32px] rounded-md border px-2 text-xs outline-none"
              style={{ borderColor: palette.border, backgroundColor: 'rgba(128,128,128,0.08)', color: palette.text }}
            />
          </div>
          <div className="flex gap-1.5">
            <input
              type="url"
              value={streamUrl}
              onChange={(e) => setStreamUrl(e.target.value)}
              placeholder="https://example.com/audio.mp3"
              aria-label="Audio stream URL"
              className="min-h-[32px] min-w-0 flex-1 rounded-md border px-2 text-xs outline-none"
              style={{ borderColor: palette.border, backgroundColor: 'rgba(128,128,128,0.08)', color: palette.text }}
            />
            <button
              type="submit"
              className="min-h-[32px] shrink-0 rounded-md px-3 text-xs font-medium cursor-pointer"
              style={{ backgroundColor: palette.accent, color: '#0f1117' }}
            >
              Add
            </button>
          </div>
          {formErr && <p className="text-[11px] text-red-400">{formErr}</p>}
        </form>
      )}

      {/* Track list */}
      <div className="min-h-0 flex-1 overflow-y-auto">
        {tracks.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-4 py-5 text-center">
            <Music className="h-5 w-5" style={{ color: palette.muted }} aria-hidden="true" />
            <p className="text-xs" style={{ color: palette.muted }}>
              Add audio files or an entire music folder (MP3, FLAC, M4A, WAV, OGG, OPUS, WEBM, AIFF, WMA).
            </p>
          </div>
        ) : (
          <ul className="divide-y" style={{ borderColor: palette.border }}>
            {tracks.map((track, idx) => {
              const active = track.id === activeTrackId;
              return (
                <li
                  key={track.id}
                  className="flex items-center gap-2 px-3 py-1.5 text-xs"
                  style={{
                    borderColor: palette.border,
                    backgroundColor: active
                      ? `color-mix(in srgb, ${palette.accent} 14%, transparent)`
                      : 'transparent',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => onSelectTrack(track.id)}
                    className="min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <div className="truncate font-medium" style={{ color: active ? palette.accent : palette.text }}>
                      {track.title}
                    </div>
                    <div className="truncate text-[11px]" style={{ color: palette.muted }}>
                      {track.artist}
                      {track.folder ? ` · ${track.folder}` : ''}
                      {track.sourceType === 'stream' ? ' · Stream' : ''}
                      {track.lyricsSource === 'embedded' ? ' · Embedded lyrics' : ''}
                      {track.durationSec ? ` · ${formatAudioTime(track.durationSec)}` : ''}
                    </div>
                  </button>

                  <div className="flex shrink-0 items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setCoverTargetId(track.id);
                        coverInputRef.current?.click();
                      }}
                      aria-label={`Set cover art for ${track.title}`}
                      className="flex min-h-[28px] min-w-[28px] items-center justify-center rounded cursor-pointer"
                      style={{ color: palette.muted }}
                    >
                      <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => onMoveTrack(idx, -1)}
                      aria-label={`Move ${track.title} up`}
                      className="flex min-h-[28px] min-w-[28px] items-center justify-center rounded cursor-pointer disabled:opacity-30"
                      style={{ color: palette.muted }}
                    >
                      <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === tracks.length - 1}
                      onClick={() => onMoveTrack(idx, 1)}
                      aria-label={`Move ${track.title} down`}
                      className="flex min-h-[28px] min-w-[28px] items-center justify-center rounded cursor-pointer disabled:opacity-30"
                      style={{ color: palette.muted }}
                    >
                      <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveTrack(track.id)}
                      aria-label={`Remove ${track.title}`}
                      className="flex min-h-[28px] min-w-[28px] items-center justify-center rounded text-red-400/80 hover:text-red-400 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {!settings.persistLocalAudio && tracks.some((t) => t.sourceType === 'local') && (
        <div
          className="shrink-0 border-t px-3 py-1.5 text-[10px]"
          style={{ borderColor: palette.border, color: palette.muted }}
        >
          Metadata-only mode: re-pick local files or folders after reloading the app.
        </div>
      )}
    </div>
  );
};
