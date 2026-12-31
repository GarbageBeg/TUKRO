import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Grid3x3, LayoutTemplate, Rows3, Trash2, X } from 'lucide-react';
import type { NoteTemplateRecord } from '../types/document';
import { useBackHandler } from '../core/backStack';
import { db } from '../core/db';
import { DEFAULT_NOTE_TEMPLATES } from '../core/defaults';
import { triggerHaptic } from '../core/haptics';

interface NoteTemplateModalProps {
  onClose: () => void;
  onUseTemplate: (template: NoteTemplateRecord) => Promise<void>;
}

export const NoteTemplateModal: React.FC<NoteTemplateModalProps> = ({
  onClose,
  onUseTemplate,
}) => {
  const [templates, setTemplates] = useState<NoteTemplateRecord[]>(DEFAULT_NOTE_TEMPLATES);
  const [busyId, setBusyId] = useState<string | null>(null);

  useBackHandler(true, onClose);

  useEffect(() => {
    let active = true;
    db.noteTemplates
      .orderBy('createdAt')
      .toArray()
      .then((rows) => {
        if (!active) return;
        setTemplates(rows.length > 0 ? rows : DEFAULT_NOTE_TEMPLATES);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleDeleteTemplate = async (id: string) => {
    triggerHaptic('warning');
    await db.noteTemplates.delete(id);
    setTemplates((prev) => prev.filter((t) => t.id !== id));
  };

  const modalNode = (
    <div
      className="nx-backdrop-enter fixed inset-0 z-[75] flex items-end justify-center bg-black/50 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Note templates"
      onClick={onClose}
    >
      <div
        className="nx-sheet-enter nx-surface-card flex max-h-[85dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-[calc(var(--nx-radius)+10px)] shadow-2xl sm:rounded-[calc(var(--nx-radius)+4px)]"
        style={{ paddingBottom: 'max(var(--safe-bottom), 14px)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-[var(--nx-border)] sm:hidden" aria-hidden="true" />

        <div className="flex items-center justify-between gap-2 border-b border-[var(--nx-border)] px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2">
            <LayoutTemplate className="h-4 w-4 text-[var(--nx-accent)]" aria-hidden="true" />
            <div>
              <h2 className="text-sm font-semibold text-[var(--nx-text)]">Note Templates</h2>
              <p className="text-[11px] text-[var(--nx-text-muted)]">
                Start structured boards, briefs, or reflections offline.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close templates"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-md text-[var(--nx-text-muted)] hover:bg-[var(--nx-surface-alt)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {templates.map((tpl) => {
              const isGrid = tpl.layoutMode === 'fixed';
              return (
                <div
                  key={tpl.id}
                  className="flex flex-col justify-between rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] p-3.5"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-semibold text-[var(--nx-text)]">{tpl.name}</h3>
                      {!tpl.builtIn && (
                        <button
                          type="button"
                          onClick={() => void handleDeleteTemplate(tpl.id)}
                          aria-label={`Delete template ${tpl.name}`}
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded text-[var(--nx-text-muted)] hover:bg-red-50 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--nx-text-muted)]">
                      {tpl.description}
                    </p>
                    <div className="mt-2 flex items-center gap-2 text-[11px] text-[var(--nx-text-muted)] tabular-nums">
                      {isGrid ? (
                        <Grid3x3 className="h-3.5 w-3.5 text-[var(--nx-accent)]" aria-hidden="true" />
                      ) : (
                        <Rows3 className="h-3.5 w-3.5 text-[var(--nx-accent)]" aria-hidden="true" />
                      )}
                      <span>
                        {isGrid
                          ? `Grid ${tpl.fixedGrid?.rows ?? 2}×${tpl.fixedGrid?.cols ?? 2}`
                          : 'Flow layout'}{' '}
                        · {tpl.blocks.length} {tpl.blocks.length === 1 ? 'block' : 'blocks'}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={busyId === tpl.id}
                    onClick={async () => {
                      setBusyId(tpl.id);
                      try {
                        triggerHaptic('success');
                        await onUseTemplate(tpl);
                      } finally {
                        setBusyId(null);
                      }
                    }}
                    className="nx-press mt-3 min-h-[40px] w-full rounded-[var(--nx-radius)] bg-[var(--nx-accent)] px-3 text-xs font-semibold text-[var(--nx-accent-contrast)] disabled:opacity-50 cursor-pointer"
                  >
                    Use template
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode;
};
