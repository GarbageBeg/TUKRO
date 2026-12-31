import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FileText, Search, Upload, X } from 'lucide-react';
import type { MusicPlayerSettings, MusicTrack } from '../../types/music';
import {
  fetchLyricsFromProvider,
  findActiveLyricIndex,
  formatAudioTime,
  parseLyrics,
} from '../../core/lrcParser';

interface MusicLyricsPanelProps {
  track: MusicTrack | null;
  currentTimeSec: number;
  settings: MusicPlayerSettings;
  palette: { bg: string; text: string; accent: string; progress: string; border: string; muted: string };
  onSeek: (timeSec: number) => void;
  onSaveLyrics: (trackId: string, lyrics: string) => void;
  onClose: () => void;
}

export const MusicLyricsPanel: React.FC<MusicLyricsPanelProps> = ({
  track,
  currentTimeSec,
  settings,
  palette,
  onSeek,
  onSaveLyrics,
  onClose,
}) => {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [lookupBusy, setLookupBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const activeLineRef = useRef<HTMLButtonElement>(null);

  const parsed = useMemo(() => parseLyrics(track?.lyrics), [track?.lyrics]);
  const activeIdx = useMemo(
    () => (parsed.isSynced ? findActiveLyricIndex(parsed.lines, currentTimeSec) : -1),
    [currentTimeSec, parsed.isSynced, parsed.lines],
  );

  // Sync edit buffer when switching tracks
  useEffect(() => {
    setDraft(track?.lyrics ?? '');
    setStatusMsg('');
    setEditing(false);
  }, [track?.id, track?.lyrics]);

  // Gently keep active synced lyric line visible without stealing scroll on manual browsing
  useEffect(() => {
    if (!editing && activeLineRef.current) {
      activeLineRef.current.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }, [activeIdx, editing]);

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !track) return;
    try {
      const text = await file.text();
      onSaveLyrics(track.id, text);
      setDraft(text);
      setEditing(false);
      setStatusMsg(`Attached lyrics from “${file.name}”.`);
    } catch {
      setStatusMsg('Could not read the selected lyrics file.');
    }
  };

  const handleLookupOnline = async () => {
    if (!track) return;
    setLookupBusy(true);
    setStatusMsg('');
    const result = await fetchLyricsFromProvider({
      endpoint: settings.lyricsApiEndpoint,
      title: track.title,
      artist: track.artist,
      durationSec: track.durationSec,
    });
    setLookupBusy(false);
    if (result.ok) {
      onSaveLyrics(track.id, result.lyrics);
      setDraft(result.lyrics);
      setEditing(false);
      setStatusMsg(result.synced ? 'Loaded synced LRC lyrics.' : 'Loaded plain lyrics.');
    } else {
      setStatusMsg(result.message);
    }
  };

  const getHighlightStyle = (isActive: boolean): React.CSSProperties => {
    if (!isActive) {
      return { opacity: 0.62 };
    }
    if (settings.lyricHighlight === 'bold') {
      return { fontWeight: 700, color: palette.accent, opacity: 1 };
    }
    if (settings.lyricHighlight === 'underline') {
      return {
        fontWeight: 600,
        opacity: 1,
        textDecoration: 'underline',
        textDecorationColor: palette.accent,
        textUnderlineOffset: '4px',
        textDecorationThickness: '2px',
      };
    }
    return {
      fontWeight: 600,
      opacity: 1,
      backgroundColor: `color-mix(in srgb, ${palette.accent} 20%, transparent)`,
      color: palette.text,
    };
  };

  return (
    <div
      className="flex max-h-60 w-full flex-col overflow-hidden border-b"
      style={{
        borderColor: palette.border,
        color: palette.text,
      }}
      role="region"
      aria-label="Lyrics panel"
    >
      {/* Panel header */}
      <div
        className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b px-3 py-2"
        style={{ borderColor: palette.border }}
      >
        <div className="flex min-w-0 items-center gap-1.5 text-xs font-semibold">
          <FileText className="h-3.5 w-3.5 shrink-0" style={{ color: palette.accent }} aria-hidden="true" />
          <span className="truncate">
            {track ? `Lyrics · ${parsed.isSynced ? 'Synced LRC' : 'Plain'}` : 'Lyrics'}
          </span>
        </div>

        {track && (
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              aria-label="Import lyrics file (.lrc or .txt)"
              className="inline-flex min-h-[30px] items-center gap-1 rounded-md border px-2 text-[11px] font-medium cursor-pointer"
              style={{ borderColor: palette.border, color: palette.text }}
            >
              <Upload className="h-3 w-3" aria-hidden="true" />
              .lrc
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".lrc,.txt,text/plain"
              className="hidden"
              onChange={handleImportFile}
            />

            {settings.onlineEnabled && (
              <button
                type="button"
                disabled={lookupBusy}
                onClick={handleLookupOnline}
                aria-label="Fetch lyrics from configured provider"
                className="inline-flex min-h-[30px] items-center gap-1 rounded-md border px-2 text-[11px] font-medium cursor-pointer disabled:opacity-50"
                style={{ borderColor: palette.border, color: palette.accent }}
              >
                <Search className="h-3 w-3" aria-hidden="true" />
                {lookupBusy ? 'Finding…' : 'Fetch'}
              </button>
            )}

            <button
              type="button"
              onClick={() => setEditing((v) => !v)}
              className="inline-flex min-h-[30px] items-center rounded-md border px-2 text-[11px] font-medium cursor-pointer"
              style={{ borderColor: palette.border, color: palette.text }}
            >
              {editing ? 'Done' : 'Paste / Edit'}
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close lyrics panel"
              className="flex min-h-[30px] min-w-[30px] items-center justify-center rounded-md cursor-pointer"
              style={{ color: palette.muted }}
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {statusMsg && (
        <div
          className="shrink-0 border-b px-3 py-1.5 text-[11px]"
          style={{ borderColor: palette.border, color: palette.muted }}
          role="status"
        >
          {statusMsg}
        </div>
      )}

      {/* Body */}
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2.5">
        {!track ? (
          <p className="py-4 text-center text-xs" style={{ color: palette.muted }}>
            Add a track from the playlist to view or attach lyrics.
          </p>
        ) : editing ? (
          <div className="space-y-2">
            <textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              rows={5}
              placeholder={'Paste plain lyrics or LRC lines:\n[00:12.00] First line here\n[00:16.50] Second line here'}
              aria-label="Lyrics editor"
              className="w-full rounded-lg border p-2 text-xs leading-relaxed outline-none"
              style={{
                borderColor: palette.border,
                backgroundColor: 'rgba(128,128,128,0.08)',
                color: palette.text,
              }}
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setDraft(track.lyrics ?? '');
                  setEditing(false);
                }}
                className="min-h-[32px] rounded-md border px-2.5 text-xs cursor-pointer"
                style={{ borderColor: palette.border, color: palette.muted }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onSaveLyrics(track.id, draft);
                  setEditing(false);
                  setStatusMsg('Saved lyrics for this track.');
                }}
                className="min-h-[32px] rounded-md px-3 text-xs font-medium cursor-pointer"
                style={{ backgroundColor: palette.accent, color: '#0f1117' }}
              >
                Save lyrics
              </button>
            </div>
          </div>
        ) : parsed.isSynced ? (
          <div className="space-y-1">
            {parsed.lines.map((line, idx) => {
              const active = idx === activeIdx;
              return (
                <button
                  key={`${line.timeSec}-${idx}`}
                  ref={active ? activeLineRef : undefined}
                  type="button"
                  onClick={() => onSeek(line.timeSec)}
                  className="flex w-full items-baseline justify-between gap-2 rounded-md px-2 py-1 text-left transition-colors duration-150 cursor-pointer"
                  style={{
                    fontSize: `${settings.lyricFontSize}px`,
                    lineHeight: 1.45,
                    ...getHighlightStyle(active),
                  }}
                >
                  <span className="[overflow-wrap:anywhere]">{line.text}</span>
                  <span className="shrink-0 font-mono text-[10px] tabular-nums" style={{ color: palette.muted }}>
                    {formatAudioTime(line.timeSec)}
                  </span>
                </button>
              );
            })}
          </div>
        ) : parsed.plainLines.length > 0 ? (
          <div className="space-y-1.5" style={{ fontSize: `${settings.lyricFontSize}px`, lineHeight: 1.55 }}>
            {parsed.plainLines.map((line, idx) => (
              <p key={idx} className="[overflow-wrap:anywhere]" style={{ color: palette.text, opacity: 0.88 }}>
                {line}
              </p>
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2 py-4 text-center">
            <p className="text-xs" style={{ color: palette.muted }}>
              No lyrics attached to this track yet.
            </p>
            <div className="flex flex-wrap justify-center gap-1.5">
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="min-h-[32px] rounded-md border px-2.5 text-xs font-medium cursor-pointer"
                style={{ borderColor: palette.border, color: palette.text }}
              >
                Paste lyrics
              </button>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="min-h-[32px] rounded-md border px-2.5 text-xs font-medium cursor-pointer"
                style={{ borderColor: palette.border, color: palette.text }}
              >
                Import .lrc
              </button>
              {settings.onlineEnabled && (
                <button
                  type="button"
                  disabled={lookupBusy}
                  onClick={handleLookupOnline}
                  className="min-h-[32px] rounded-md border px-2.5 text-xs font-medium cursor-pointer disabled:opacity-50"
                  style={{ borderColor: palette.border, color: palette.accent }}
                >
                  {lookupBusy ? 'Finding…' : 'Fetch online'}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
