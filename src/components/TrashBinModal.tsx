import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Lock, RotateCcw, Trash2, X } from 'lucide-react';
import type { NoteDocument } from '../types/document';
import { useBackHandler } from '../core/backStack';
import { formatShortDate } from '../core/dates';
import { extractNotePreview } from '../core/db';
import { triggerHaptic } from '../core/haptics';

interface TrashBinModalProps {
  trashedNotes: NoteDocument[];
  onClose: () => void;
  onRestore: (noteId: string) => Promise<void>;
  onDeleteForever: (noteId: string) => Promise<void>;
  onEmptyTrash: () => Promise<void>;
}

function daysRemainingBeforePurge(trashedAt?: number): number {
  if (!trashedAt) return 30;
  const elapsedDays = Math.floor((Date.now() - trashedAt) / (24 * 60 * 60 * 1000));
  return Math.max(0, 30 - elapsedDays);
}

export const TrashBinModal: React.FC<TrashBinModalProps> = ({
  trashedNotes,
  onClose,
  onRestore,
  onDeleteForever,
  onEmptyTrash,
}) => {
  const [confirmEmpty, setConfirmEmpty] = useState(false);

  useBackHandler(true, onClose);

  const sorted = [...trashedNotes].sort((a, b) => (b.trashedAt ?? 0) - (a.trashedAt ?? 0));

  const modalNode = (
    <div
      className="nx-backdrop-enter fixed inset-0 z-[75] flex items-end justify-center bg-black/50 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Trash bin"
      onClick={onClose}
    >
      <div
        className="nx-sheet-enter nx-surface-card flex max-h-[85dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-[calc(var(--nx-radius)+10px)] shadow-2xl sm:rounded-[calc(var(--nx-radius)+4px)]"
        style={{ paddingBottom: 'max(var(--safe-bottom), 12px)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-[var(--nx-border)] sm:hidden" aria-hidden="true" />

        <div className="flex items-center justify-between gap-2 border-b border-[var(--nx-border)] px-4 py-3 sm:px-5">
          <div>
            <h2 className="text-sm font-semibold text-[var(--nx-text)]">
              Trash Bin ({sorted.length})
            </h2>
            <p className="text-[11px] text-[var(--nx-text-muted)]">
              Deleted notes stay here offline for 30 days before auto-purge.
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {sorted.length > 0 && (
              confirmEmpty ? (
                <button
                  type="button"
                  onClick={async () => {
                    triggerHaptic('heavy');
                    await onEmptyTrash();
                    setConfirmEmpty(false);
                  }}
                  className="nx-press min-h-[38px] rounded-[var(--nx-radius)] bg-red-600 px-3 text-xs font-semibold text-white cursor-pointer"
                >
                  Confirm empty
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('warning');
                    setConfirmEmpty(true);
                  }}
                  className="nx-press min-h-[38px] rounded-[var(--nx-radius)] border border-[var(--nx-border)] px-3 text-xs font-medium text-red-600 hover:border-red-400 cursor-pointer"
                >
                  Empty trash
                </button>
              )
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close trash bin"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-md text-[var(--nx-text-muted)] hover:bg-[var(--nx-surface-alt)] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {sorted.length === 0 ? (
            <div className="rounded-[var(--nx-radius)] border border-dashed border-[var(--nx-border)] p-10 text-center">
              <Trash2 className="mx-auto h-7 w-7 text-[var(--nx-text-muted)]" aria-hidden="true" />
              <p className="mt-2.5 text-sm font-medium text-[var(--nx-text)]">Trash is empty</p>
              <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
                Notes moved to trash appear here so you can restore them anytime.
              </p>
            </div>
          ) : (
            <ul className="space-y-2.5">
              {sorted.map((note) => {
                const daysLeft = daysRemainingBeforePurge(note.trashedAt);
                const preview = note.locked
                  ? 'Locked note preview hidden'
                  : extractNotePreview(note, 110);
                return (
                  <li
                    key={note.id}
                    className="rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] p-3.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          {note.locked && (
                            <Lock className="h-3.5 w-3.5 shrink-0 text-[var(--nx-accent)]" aria-hidden="true" />
                          )}
                          <h3 className="truncate text-sm font-semibold text-[var(--nx-text)]">
                            {note.title || 'Untitled note'}
                          </h3>
                        </div>
                        {preview && (
                          <p className="mt-1 line-clamp-2 text-xs text-[var(--nx-text-muted)]">
                            {preview}
                          </p>
                        )}
                        <p className="mt-1.5 text-[11px] text-[var(--nx-text-muted)] tabular-nums">
                          {note.trashedAt ? `Deleted ${formatShortDate(note.trashedAt)}` : 'In trash'} ·{' '}
                          {daysLeft === 0 ? 'Purges soon' : `${daysLeft}d left`}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={async () => {
                            triggerHaptic('success');
                            await onRestore(note.id);
                          }}
                          className="nx-press inline-flex min-h-[40px] items-center gap-1.5 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] px-3 text-xs font-medium text-[var(--nx-text)] hover:border-[var(--nx-accent)] cursor-pointer"
                        >
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Restore</span>
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            triggerHaptic('heavy');
                            await onDeleteForever(note.id);
                          }}
                          aria-label={`Delete ${note.title || 'note'} permanently`}
                          title="Delete permanently"
                          className="nx-press min-h-[40px] min-w-[40px] flex items-center justify-center rounded-[var(--nx-radius)] text-[var(--nx-text-muted)] hover:bg-red-50 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode;
};
