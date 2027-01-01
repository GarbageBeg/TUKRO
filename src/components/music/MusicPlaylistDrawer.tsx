import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Folder,
  FolderPlus,
  HardDrive,
  ImagePlus,
  Link2,
  ListMusic,
  Music,
  Play,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { MUSIC_AUDIO_ACCEPT, type MusicPlayerSettings, type MusicTrack } from '../../types/music';
import { formatAudioTime } from '../../core/lrcParser';
import { isNativeAudioAvailable } from '../../core/nativeAudioBridge';

export interface ImportedFileEntry {
  file: File;
  folder?: string;
}

interface DirectoryHandleLike {
  name: string;
  kind: 'directory' | 'file';
  values?: () => AsyncIterable<DirectoryHandleLike | FileHandleLike>;
}

interface FileHandleLike {
  name: string;
  kind: 'file';
  getFile: () => Promise<File>;
}

async function collectDirectoryHandleFiles(
  dirHandle: DirectoryHandleLike,
  prefix = dirHandle.name,
): Promise<ImportedFileEntry[]> {
  const results: ImportedFileEntry[] = [];
  if (!dirHandle.values) return results;
  for await (const entry of dirHandle.values()) {
    if (entry.kind === 'file') {
      const file = await (entry as FileHandleLike).getFile();
      results.push({ file, folder: prefix });
    } else if (entry.kind === 'directory') {
      const sub = await collectDirectoryHandleFiles(entry as DirectoryHandleLike, prefix);
      results.push(...sub);
    }
  }
  return results;
}

interface FileSystemEntryLike {
  isFile: boolean;
  isDirectory: boolean;
  name: string;
  file?: (cb: (f: File) => void) => void;
  createReader?: () => { readEntries: (cb: (entries: FileSystemEntryLike[]) => void) => void };
}

async function collectDroppedEntry(
  entry: FileSystemEntryLike,
  folderName?: string,
): Promise<ImportedFileEntry[]> {
  if (entry.isFile && entry.file) {
    const file = await new Promise<File>((resolve) => entry.file!(resolve));
    return [{ file, folder: folderName }];
  }
  if (entry.isDirectory && entry.createReader) {
    const nextFolder = folderName || entry.name;
    const reader = entry.createReader();
    const out: ImportedFileEntry[] = [];
    // Directory readers return batches until empty array
    for (;;) {
      const batch = await new Promise<FileSystemEntryLike[]>((resolve) =>
        reader.readEntries(resolve),
      );
      if (batch.length === 0) break;
      for (const child of batch) {
        const sub = await collectDroppedEntry(child, nextFolder);
        out.push(...sub);
      }
    }
    return out;
  }
  return [];
}

interface MusicPlaylistDrawerProps {
  tracks: MusicTrack[];
  activeTrackId: string | null;
  activeFolder: string | null;
  settings: MusicPlayerSettings;
  palette: { bg: string; text: string; accent: string; progress: string; border: string; muted: string };
  onSelectFolder: (folder: string | null) => void;
  onPlayFolder: (folder: string) => void;
  onRemoveFolder: (folder: string) => void;
  onSelectTrack: (trackId: string) => void;
  onAddImportedFiles: (entries: ImportedFileEntry[], autoSelectFolder?: string) => void;
  onScanDeviceMusic?: () => void;
  isScanningDevice?: boolean;
  permissionDenied?: boolean;
  onOpenAppSettings?: () => void;
  onAttachCoverArt: (trackId: string, file: File) => void;
  onAddStreamUrl: (title: string, artist: string, url: string) => void;
  onMoveTrack: (trackId: string, delta: -1 | 1) => void;
  onRemoveTrack: (trackId: string) => void;
  onClose: () => void;
}

export const MusicPlaylistDrawer: React.FC<MusicPlaylistDrawerProps> = ({
  tracks,
  activeTrackId,
  activeFolder,
  settings,
  palette,
  onSelectFolder,
  onPlayFolder,
  onRemoveFolder,
  onSelectTrack,
  onAddImportedFiles,
  onScanDeviceMusic,
  isScanningDevice = false,
  permissionDenied = false,
  onOpenAppSettings,
  onAttachCoverArt,
  onAddStreamUrl,
  onMoveTrack,
  onRemoveTrack,
  onClose,
}) => {
  const isNativeAudio = isNativeAudioAvailable();
  const audioInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);
  const [coverTargetId, setCoverTargetId] = useState<string | null>(null);
  const [showStreamForm, setShowStreamForm] = useState(false);
  const [streamTitle, setStreamTitle] = useState('');
  const [streamArtist, setStreamArtist] = useState('');
  const [streamUrl, setStreamUrl] = useState('');
  const [formErr, setFormErr] = useState('');
  const [dragOver, setDragOver] = useState(false);

  // Attach webkitdirectory & directory attributes without accept filter so mobile/desktop browsers allow folder picking
  useEffect(() => {
    const el = folderInputRef.current;
    if (!el) return;
    el.setAttribute('webkitdirectory', '');
    el.setAttribute('directory', '');
    el.setAttribute('mozdirectory', '');
  }, []);

  const folderGroups = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of tracks) {
      if (t.folder) {
        counts.set(t.folder, (counts.get(t.folder) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries()).map(([name, count]) => ({ name, count }));
  }, [tracks]);

  const visibleTracks = useMemo(() => {
    if (!activeFolder) return tracks;
    return tracks.filter((t) => t.folder === activeFolder);
  }, [activeFolder, tracks]);

  const handlePickFolder = async () => {
    const win = window as unknown as {
      showDirectoryPicker?: (opts?: { mode?: 'read' }) => Promise<DirectoryHandleLike>;
    };
    if (typeof win.showDirectoryPicker === 'function') {
      try {
        const dirHandle = await win.showDirectoryPicker({ mode: 'read' });
        const entries = await collectDirectoryHandleFiles(dirHandle);
        if (entries.length > 0) {
          onAddImportedFiles(entries, dirHandle.name);
        }
        return;
      } catch (err) {
        // User explicitly cancelled the picker -> stop cleanly
        if (err instanceof DOMException && err.name === 'AbortError') return;
        // Cross-origin iframe SecurityError or unsupported -> fall back to webkitdirectory input
      }
    }
    folderInputRef.current?.click();
  };

  const handleFolderInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (fileList && fileList.length > 0) {
      const files = Array.from(fileList);
      const entries: ImportedFileEntry[] = files.map((file) => {
        const rel = (file as File & { webkitRelativePath?: string }).webkitRelativePath;
        const rootFolder = rel ? rel.split('/').filter(Boolean)[0] : undefined;
        return { file, folder: rootFolder || 'Imported Folder' };
      });
      const firstFolder = entries.find((x) => x.folder)?.folder;
      onAddImportedFiles(entries, firstFolder);
    }
    e.target.value = '';
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    const items = e.dataTransfer?.items;
    if (items && items.length > 0) {
      const collected: ImportedFileEntry[] = [];
      let droppedFolder: string | undefined;
      for (const item of Array.from(items)) {
        const getEntry = (item as DataTransferItem & { webkitGetAsEntry?: () => FileSystemEntryLike | null }).webkitGetAsEntry;
        if (typeof getEntry === 'function') {
          const entry = getEntry.call(item);
          if (entry) {
            if (entry.isDirectory && !droppedFolder) droppedFolder = entry.name;
            const res = await collectDroppedEntry(entry, entry.isDirectory ? entry.name : undefined);
            collected.push(...res);
            continue;
          }
        }
        const f = item.getAsFile();
        if (f) collected.push({ file: f });
      }
      if (collected.length > 0) {
        onAddImportedFiles(collected, droppedFolder);
      }
      return;
    }
    if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
      onAddImportedFiles(Array.from(e.dataTransfer.files).map((file) => ({ file })));
    }
  };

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
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => void handleDrop(e)}
      className="flex max-h-80 w-full flex-col overflow-hidden border-b"
      style={{
        borderColor: palette.border,
        color: palette.text,
        outline: dragOver ? `2px dashed ${palette.accent}` : undefined,
        outlineOffset: '-4px',
      }}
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
          <span>
            Playlist ({visibleTracks.length}
            {activeFolder ? ` / ${tracks.length}` : ''})
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          {isNativeAudio && onScanDeviceMusic && (
            <button
              type="button"
              disabled={isScanningDevice}
              onClick={onScanDeviceMusic}
              aria-label="Scan music directly from device storage"
              className="inline-flex min-h-[30px] items-center gap-1 rounded-md border px-2 text-[11px] font-medium cursor-pointer disabled:opacity-60"
              style={{
                borderColor: palette.accent,
                color: palette.accent,
                backgroundColor: `color-mix(in srgb, ${palette.accent} 10%, transparent)`,
              }}
            >
              <HardDrive className="h-3 w-3" aria-hidden="true" />
              {isScanningDevice ? 'Scanning…' : 'Device'}
            </button>
          )}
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
            onClick={() => void handlePickFolder()}
            aria-label="Import full music folder from storage"
            className="inline-flex min-h-[30px] items-center gap-1 rounded-md border px-2 text-[11px] font-medium cursor-pointer"
            style={{ borderColor: palette.border, color: palette.accent }}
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
                onAddImportedFiles(Array.from(e.target.files).map((file) => ({ file })));
              }
              e.target.value = '';
            }}
          />
          <input
            ref={folderInputRef}
            type="file"
            multiple
            className="hidden"
            onChange={handleFolderInputChange}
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

      {/* Folder Sub-Playlists Switcher */}
      {folderGroups.length > 0 && (
        <div
          className="flex shrink-0 items-center justify-between gap-2 border-b px-3 py-1.5"
          style={{ borderColor: palette.border }}
        >
          <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => onSelectFolder(null)}
              aria-pressed={activeFolder === null}
              className="shrink-0 whitespace-nowrap rounded-md border px-2 py-1 text-[11px] font-medium cursor-pointer"
              style={{
                borderColor: activeFolder === null ? palette.accent : palette.border,
                color: activeFolder === null ? palette.accent : palette.muted,
                backgroundColor:
                  activeFolder === null
                    ? `color-mix(in srgb, ${palette.accent} 14%, transparent)`
                    : 'transparent',
              }}
            >
              All ({tracks.length})
            </button>
            {folderGroups.map((g) => {
              const selected = activeFolder === g.name;
              return (
                <button
                  key={g.name}
                  type="button"
                  onClick={() => onSelectFolder(g.name)}
                  aria-pressed={selected}
                  className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border px-2 py-1 text-[11px] font-medium cursor-pointer"
                  style={{
                    borderColor: selected ? palette.accent : palette.border,
                    color: selected ? palette.accent : palette.text,
                    backgroundColor: selected
                      ? `color-mix(in srgb, ${palette.accent} 14%, transparent)`
                      : 'transparent',
                  }}
                >
                  <Folder className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span className="max-w-[140px] truncate">{g.name}</span>
                  <span className="tabular-nums opacity-70">({g.count})</span>
                </button>
              );
            })}
          </div>

          {activeFolder && (
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => onPlayFolder(activeFolder)}
                aria-label={`Play folder ${activeFolder}`}
                className="inline-flex min-h-[26px] items-center gap-1 rounded-md px-2 text-[10px] font-semibold cursor-pointer"
                style={{ backgroundColor: palette.accent, color: '#0f1117' }}
              >
                <Play className="h-2.5 w-2.5" aria-hidden="true" />
                Play
              </button>
              <button
                type="button"
                onClick={() => onRemoveFolder(activeFolder)}
                aria-label={`Remove folder ${activeFolder}`}
                className="flex min-h-[26px] min-w-[26px] items-center justify-center rounded-md text-red-400/80 hover:text-red-400 cursor-pointer"
              >
                <Trash2 className="h-3 w-3" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      )}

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

      {/* Permission recovery banner on Android */}
      {isNativeAudio && permissionDenied && (
        <div
          className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b px-3 py-2 text-[11px]"
          style={{ borderColor: palette.border, color: palette.muted }}
        >
          <span>Storage permission is needed to play songs directly from your phone.</span>
          <div className="flex items-center gap-1.5">
            {onScanDeviceMusic && (
              <button
                type="button"
                onClick={onScanDeviceMusic}
                className="min-h-[28px] rounded-md border px-2 text-[11px] font-medium cursor-pointer"
                style={{ borderColor: palette.accent, color: palette.accent }}
              >
                Allow
              </button>
            )}
            {onOpenAppSettings && (
              <button
                type="button"
                onClick={onOpenAppSettings}
                className="min-h-[28px] rounded-md border px-2 text-[11px] font-medium cursor-pointer"
                style={{ borderColor: palette.border, color: palette.text }}
              >
                Settings
              </button>
            )}
          </div>
        </div>
      )}

      {/* Track list */}
      <div className="min-h-0 flex-1 overflow-y-auto">
        {visibleTracks.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-4 py-5 text-center">
            <Music className="h-5 w-5" style={{ color: palette.muted }} aria-hidden="true" />
            <p className="text-xs" style={{ color: palette.muted }}>
              {tracks.length === 0
                ? isNativeAudio
                  ? 'Tap Device to scan and play music directly from phone storage (no copies cached), or pick Files/Folder.'
                  : 'Tap Files or Folder (or drag & drop a music folder) to play MP3, M4A, FLAC, WAV, OGG, or OPUS tracks straight from disk.'
                : 'No tracks in this folder sub-playlist.'}
            </p>
          </div>
        ) : (
          <ul className="divide-y" style={{ borderColor: palette.border }}>
            {visibleTracks.map((track, idx) => {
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
                      {track.folder && !activeFolder ? ` · ${track.folder}` : ''}
                      {track.sourceType === 'stream' ? ' · Stream' : ''}
                      {track.lyricsSource === 'embedded'
                        ? ' · Embedded lyrics'
                        : track.lyricsSource === 'lrc-file'
                          ? ' · .lrc'
                          : ''}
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
                      onClick={() => onMoveTrack(track.id, -1)}
                      aria-label={`Move ${track.title} up`}
                      className="flex min-h-[28px] min-w-[28px] items-center justify-center rounded cursor-pointer disabled:opacity-30"
                      style={{ color: palette.muted }}
                    >
                      <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === visibleTracks.length - 1}
                      onClick={() => onMoveTrack(track.id, 1)}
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

      {!settings.persistLocalAudio &&
        tracks.some((t) => t.sourceType === 'local' && !t.contentUri) && (
          <div
            className="shrink-0 border-t px-3 py-1.5 text-[10px]"
            style={{ borderColor: palette.border, color: palette.muted }}
          >
            Direct storage mode: zero files copied into app cache. Re-pick browser files after a full reload.
          </div>
        )}
    </div>
  );
};
