import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { BookmarkPlus, History, RotateCcw, Trash2, X } from 'lucide-react';
import type { NoteDocument, NoteSnapshotRecord } from '../types/document';
import { useBackHandler } from '../core/backStack';
import { formatShortDate } from '../core/dates';
import { db, saveNoteSnapshot } from '../core/db';
import { triggerHaptic } from '../core/haptics';

interface NoteSnapshotModalProps {
  note: NoteDocument;
  onRestoreSnapshot: (snap: NoteSnapshotRecord) => void;
  onClose: () => void;
}

export const NoteSnapshotModal: React.FC<NoteSnapshotModalProps> = ({
  note,
  onRestoreSnapshot,
  onClose,
}) => {
  useBackHandler(true, onClose);
  const [snapshots, setSnapshots] = useState<NoteSnapshotRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadSnapshots = async () => {
    setLoading(true);
    try {
      const list = await db.snapshots.where('noteId').equals(note.id).sortBy('savedAt');
      setSnapshots(list.reverse());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadSnapshots();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [note.id]);

  const handleSaveManualCheckpoint = async () => {
    setSaving(true);
    try {
      await saveNoteSnapshot(note, 'Manual checkpoint');
      triggerHaptic('success');
      await loadSnapshots();
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSnapshot = async (id: string) => {
    await db.snapshots.delete(id);
    triggerHaptic('warning');
    setSnapshots((prev) => prev.filter((s) => s.id !== id));
  };

  const modal = (
    <div
      className="nx-backdrop-enter fixed inset-0 z-[75] flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Note version history"
      onClick={onClose}
    >
      <div
        className="nx-sheet-enter nx-surface-card flex max-h-[85dvh] w-full max-w-xl flex-col rounded-t-3xl sm:rounded-[var(--nx-radius)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-[var(--nx-border)] sm:hidden" />
        <header className="flex items-center justify-between gap-2 border-b border-[var(--nx-border)] px-4 py-3.5 sm:px-5">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-[var(--nx-accent)]" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-[var(--nx-text)]">
              Version History ({snapshots.length})
            </h2>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void handleSaveManualCheckpoint()}
              disabled={saving}
              className="nx-press inline-flex min-h-[38px] items-center gap-1.5 rounded-[var(--nx-radius)] bg-[var(--nx-accent)] px-3 text-xs font-semibold text-[var(--nx-accent-contrast)] disabled:opacity-50 cursor-pointer"
            >
              <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{saving ? 'Saving…' : 'Save checkpoint'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close version history"
              className="nx-press min-h-[40px] min-w-[40px] flex items-center justify-center rounded-[var(--nx-radius)] text-[var(--nx-text-muted)] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5 space-y-2.5">
          {loading ? (
            <p className="py-10 text-center text-xs text-[var(--nx-text-muted)]">
              Loading offline checkpoints…
            </p>
          ) : snapshots.length === 0 ? (
            <div className="rounded-[var(--nx-radius)] border border-dashed border-[var(--nx-border)] p-8 text-center">
              <p className="text-sm font-medium text-[var(--nx-text)]">No snapshots saved yet</p>
              <p className="mt-1 text-xs text-[var(--nx-text-muted)]">
                Tap Save checkpoint anytime before major edits, or checkpoints save when you leave an updated note.
              </p>
            </div>
          ) : (
            snapshots.map((snap) => (
              <div
                key={snap.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] p-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-semibold text-[var(--nx-text)]">
                    {snap.title || 'Untitled note'}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[var(--nx-text-muted)] tabular-nums">
                    {snap.label} · {formatShortDate(snap.savedAt)} · {snap.wordCount} words ·{' '}
                    {snap.blocks.length} blocks
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('snap');
                      onRestoreSnapshot(snap);
                    }}
                    className="nx-press inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-[var(--nx-border)] bg-[var(--nx-surface)] px-3 text-xs font-semibold text-[var(--nx-text)] hover:border-[var(--nx-accent)] cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Restore</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteSnapshot(snap.id)}
                    aria-label="Delete snapshot"
                    className="nx-press min-h-[38px] min-w-[38px] flex items-center justify-center rounded-md text-[var(--nx-text-muted)] hover:bg-red-50 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modal, document.body) : modal;
};
