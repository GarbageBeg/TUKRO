import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarPlus, FilePlus2, X, Zap } from 'lucide-react';
import { useBackHandler } from '../core/backStack';
import { triggerHaptic } from '../core/haptics';

interface QuickScratchpadModalProps {
  onClose: () => void;
  onSaveAsNote: (payload: { title: string; text: string; tags: string[] }) => Promise<void>;
  onAppendToDaily: (payload: { text: string; tags: string[] }) => Promise<void>;
}

export const QuickScratchpadModal: React.FC<QuickScratchpadModalProps> = ({
  onClose,
  onSaveAsNote,
  onAppendToDaily,
}) => {
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [tagsRaw, setTagsRaw] = useState('');
  const [saving, setSaving] = useState(false);

  useBackHandler(true, onClose);

  const stats = useMemo(() => {
    const trimmed = text.trim();
    return {
      words: trimmed ? trimmed.split(/\s+/).filter(Boolean).length : 0,
      chars: text.length,
    };
  }, [text]);

  const parsedTags = useMemo(
    () =>
      Array.from(
        new Set(
          tagsRaw
            .split(/[\s,]+/)
            .map((t) => t.replace(/^#+/, '').trim())
            .filter(Boolean),
        ),
      ),
    [tagsRaw],
  );

  const canSubmit = text.trim().length > 0 || title.trim().length > 0;

  const modalNode = (
    <div
      className="nx-backdrop-enter fixed inset-0 z-[75] flex items-end justify-center bg-black/50 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Quick scratchpad capture"
      onClick={onClose}
    >
      <div
        className="nx-sheet-enter nx-surface-card w-full max-w-lg rounded-t-[calc(var(--nx-radius)+10px)] p-4 shadow-2xl sm:rounded-[calc(var(--nx-radius)+4px)] sm:p-5"
        style={{ paddingBottom: 'max(var(--safe-bottom), 18px)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[var(--nx-border)] sm:hidden" aria-hidden="true" />

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Zap className="h-4 w-4 text-[var(--nx-accent)]" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-[var(--nx-text)]">Quick Scratchpad</h2>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-mono text-[var(--nx-text-muted)] tabular-nums">
              {stats.words}w · {stats.chars}c
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close scratchpad"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-md text-[var(--nx-text-muted)] hover:bg-[var(--nx-surface-alt)] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="mt-3 space-y-2.5">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Optional title (used when saving new note)…"
            aria-label="Scratchpad title"
            className="w-full min-h-[42px] rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-sm font-medium text-[var(--nx-text)] placeholder:text-[var(--nx-text-muted)]/70 outline-none focus:border-[var(--nx-accent)]"
          />

          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Jot a thought, task, or quote instantly…"
            aria-label="Scratchpad text"
            rows={5}
            autoFocus
            className="w-full rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] p-3 text-sm leading-relaxed text-[var(--nx-text)] placeholder:text-[var(--nx-text-muted)]/70 outline-none focus:border-[var(--nx-accent)]"
          />

          <input
            type="text"
            value={tagsRaw}
            onChange={(e) => setTagsRaw(e.target.value)}
            placeholder="Tags (optional, e.g. idea, quick)…"
            aria-label="Scratchpad tags"
            className="w-full min-h-[40px] rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-xs text-[var(--nx-text)] placeholder:text-[var(--nx-text-muted)]/70 outline-none focus:border-[var(--nx-accent)]"
          />
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            disabled={saving || !text.trim()}
            onClick={async () => {
              setSaving(true);
              try {
                triggerHaptic('success');
                await onAppendToDaily({ text: text.trim(), tags: parsedTags });
              } finally {
                setSaving(false);
              }
            }}
            className="nx-press inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3.5 text-xs font-medium text-[var(--nx-text)] hover:border-[var(--nx-accent)] disabled:opacity-45 cursor-pointer"
          >
            <CalendarPlus className="h-4 w-4" aria-hidden="true" />
            <span>Append to Daily</span>
          </button>

          <button
            type="button"
            disabled={saving || !canSubmit}
            onClick={async () => {
              setSaving(true);
              try {
                triggerHaptic('success');
                await onSaveAsNote({
                  title: title.trim(),
                  text: text.trim(),
                  tags: parsedTags,
                });
              } finally {
                setSaving(false);
              }
            }}
            className="nx-press inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--nx-radius)] bg-[var(--nx-accent)] px-4 text-xs font-semibold text-[var(--nx-accent-contrast)] disabled:opacity-45 cursor-pointer"
          >
            <FilePlus2 className="h-4 w-4" aria-hidden="true" />
            <span>Save as Note</span>
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode;
};
