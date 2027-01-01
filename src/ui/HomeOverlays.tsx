import React from 'react';
import {
  Check,
  Folder,
  FolderPlus,
  Images,
  LayoutGrid,
  LayoutTemplate,
  List,
  Lock,
  Pencil,
  Pin,
  Tag,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import type { FolderRecord, NoteDocument } from '../types/document';
import type { HomeViewMode } from '../types/settings';
import { FolderPickerModal, ManageFoldersModal, TagEditorModal } from './FolderTagModals';
import { triggerHaptic } from './utils';

export interface HomeOverlaysProps {
  notes: NoteDocument[];
  folders: FolderRecord[];
  allTags: string[];
  homeView: HomeViewMode;
  isBottom: boolean;
  pinnedCount: number;
  trashedCount: number;
  hasPinVault: boolean;
  isVaultUnlocked: boolean;
  viewMenuOpen: boolean;
  viewMenuPos: { top?: number; bottom?: number; left?: number; right?: number };
  setViewMenuOpen: (v: boolean) => void;
  onToggleView: (mode: HomeViewMode) => void;
  filtersMenuOpen: boolean;
  filtersMenuPos: { top?: number; bottom?: number; left?: number; right?: number };
  setFiltersMenuOpen: (v: boolean) => void;
  activeFolderFilter: string;
  setActiveFolderFilter: (v: string) => void;
  activeTagFilter: string | null;
  setActiveTagFilter: (v: string | null) => void;
  setManageFoldersOpen: (v: boolean) => void;
  undoToast: { note: NoteDocument; timer: number } | null;
  setUndoToast: (v: { note: NoteDocument; timer: number } | null) => void;
  onRestoreNote: (note: NoteDocument) => Promise<void>;
  quickActionNoteId: string | null;
  setQuickActionNoteId: (id: string | null) => void;
  onTogglePin: (noteId: string) => Promise<void>;
  onOpenNote: (noteId: string, initialMode?: 'read' | 'edit') => void;
  triggerDeleteWithUndo: (noteId: string) => void;
  selectMode: boolean;
  setSelectMode: (v: boolean) => void;
  selectedIds: Set<string>;
  setSelectedIds: (v: Set<string>) => void;
  batchFolderOpen: boolean;
  setBatchFolderOpen: (v: boolean) => void;
  batchTagOpen: boolean;
  setBatchTagOpen: (v: boolean) => void;
  batchTagDraft: string;
  setBatchTagDraft: (v: string) => void;
  onAssignFolder: (noteId: string, folderId: string | undefined) => Promise<void>;
  onSaveTags: (noteId: string, tags: string[]) => Promise<void>;
  onDeleteNote: (noteId: string) => void;
  folderModalNote: NoteDocument | undefined;
  setFolderModalNoteId: (id: string | null) => void;
  tagModalNote: NoteDocument | undefined;
  setTagModalNoteId: (id: string | null) => void;
  manageFoldersOpen: boolean;
  onCreateFolder: (name: string) => Promise<FolderRecord | null>;
  onDeleteFolder: (folderId: string) => Promise<void>;
  onOpenScratchpad?: () => void;
  onOpenTemplates?: () => void;
  onOpenTrash?: () => void;
  onLockVault?: () => void;
}

export const HomeOverlays: React.FC<HomeOverlaysProps> = ({
  notes,
  folders,
  allTags,
  homeView,
  isBottom,
  pinnedCount,
  trashedCount,
  hasPinVault,
  isVaultUnlocked,
  viewMenuOpen,
  viewMenuPos,
  setViewMenuOpen,
  onToggleView,
  filtersMenuOpen,
  filtersMenuPos,
  setFiltersMenuOpen,
  activeFolderFilter,
  setActiveFolderFilter,
  activeTagFilter,
  setActiveTagFilter,
  setManageFoldersOpen,
  undoToast,
  setUndoToast,
  onRestoreNote,
  quickActionNoteId,
  setQuickActionNoteId,
  onTogglePin,
  onOpenNote,
  triggerDeleteWithUndo,
  selectMode,
  setSelectMode,
  selectedIds,
  setSelectedIds,
  batchFolderOpen,
  setBatchFolderOpen,
  batchTagOpen,
  setBatchTagOpen,
  batchTagDraft,
  setBatchTagDraft,
  onAssignFolder,
  onSaveTags,
  onDeleteNote,
  folderModalNote,
  setFolderModalNoteId,
  tagModalNote,
  setTagModalNoteId,
  manageFoldersOpen,
  onCreateFolder,
  onDeleteFolder,
  onOpenScratchpad,
  onOpenTemplates,
  onOpenTrash,
  onLockVault,
}) => {
  return (
    <>
      {viewMenuOpen && (
        <>
          <div className="fixed inset-0 z-40" aria-hidden="true" onClick={() => setViewMenuOpen(false)} />
          <div
            role="menu"
            aria-label="Choose view mode"
            className="nx-popover-enter nx-surface-card fixed z-50 w-[168px] rounded-[var(--nx-radius)] p-1.5 shadow-xl"
            style={viewMenuPos}
          >
            {(
              [
                { mode: 'cards', label: 'Cards', Icon: LayoutGrid },
                { mode: 'list', label: 'List', Icon: List },
                { mode: 'gallery', label: 'Gallery', Icon: Images },
              ] as const
            ).map(({ mode, label, Icon }) => {
              const active = homeView === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  role="menuitemradio"
                  aria-checked={active}
                  onClick={() => {
                    onToggleView(mode);
                    setViewMenuOpen(false);
                  }}
                  className={`nx-press flex min-h-[44px] w-full items-center gap-2.5 rounded-[calc(var(--nx-radius)-4px)] px-3 py-2 text-sm font-medium cursor-pointer ${
                    active ? 'bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]' : 'text-[var(--nx-text)]'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="flex-1 text-left">{label}</span>
                  {active && <Check className="h-4 w-4 shrink-0" aria-hidden="true" />}
                </button>
              );
            })}
          </div>
        </>
      )}

      {filtersMenuOpen && (
        <>
          <div className="fixed inset-0 z-40" aria-hidden="true" onClick={() => setFiltersMenuOpen(false)} />
          <div
            role="menu"
            aria-label="Filter notes"
            className="nx-popover-enter nx-surface-card fixed z-50 w-[min(316px,calc(100vw-24px))] max-h-[min(78dvh,520px)] overflow-y-auto rounded-[var(--nx-radius)] border border-[var(--nx-border)] p-3 shadow-2xl space-y-3"
            style={filtersMenuPos}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--nx-text)]">Filters</span>
              <div className="flex items-center gap-2">
                {(activeFolderFilter !== '__all__' || Boolean(activeTagFilter)) && (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('tap');
                      setActiveFolderFilter('__all__');
                      setActiveTagFilter(null);
                    }}
                    className="text-[11px] font-medium text-[var(--nx-accent)] hover:underline cursor-pointer"
                  >
                    Reset
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setFiltersMenuOpen(false)}
                  aria-label="Close filters"
                  className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--nx-text-muted)] hover:bg-[var(--nx-surface-alt)] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('tap');
                  setActiveFolderFilter('__all__');
                  setFiltersMenuOpen(false);
                }}
                className={`nx-press flex min-h-[40px] items-center justify-between rounded-md border px-2.5 text-xs font-medium cursor-pointer ${
                  activeFolderFilter === '__all__'
                    ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                    : 'border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)]'
                }`}
              >
                <span>All notes</span>
                <span className="font-mono text-[11px] tabular-nums opacity-75">{notes.length}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('tap');
                  setActiveFolderFilter('__pinned__');
                  setFiltersMenuOpen(false);
                }}
                className={`nx-press flex min-h-[40px] items-center justify-between rounded-md border px-2.5 text-xs font-medium cursor-pointer ${
                  activeFolderFilter === '__pinned__'
                    ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                    : 'border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)]'
                }`}
              >
                <span className="inline-flex items-center gap-1">
                  <Pin className="h-3.5 w-3.5" aria-hidden="true" />
                  Pinned
                </span>
                <span className="font-mono text-[11px] tabular-nums opacity-75">{pinnedCount}</span>
              </button>
            </div>

            <div className="border-t border-[var(--nx-border)] pt-2.5">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-[11px] font-semibold text-[var(--nx-text-muted)]">Folders</span>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('tap');
                    setFiltersMenuOpen(false);
                    setManageFoldersOpen(true);
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--nx-accent)] hover:underline cursor-pointer"
                >
                  <FolderPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  Manage
                </button>
              </div>
              {folders.length === 0 ? (
                <p className="text-[11px] text-[var(--nx-text-muted)]">No folders yet.</p>
              ) : (
                <div className="grid grid-cols-1 gap-1">
                  {folders.map((folder) => {
                    const count = notes.filter((n) => n.folderId === folder.id).length;
                    const active = activeFolderFilter === folder.id;
                    return (
                      <button
                        key={folder.id}
                        type="button"
                        onClick={() => {
                          triggerHaptic('tap');
                          setActiveFolderFilter(active ? '__all__' : folder.id);
                          setFiltersMenuOpen(false);
                        }}
                        className={`nx-press flex min-h-[38px] items-center justify-between rounded-md px-2.5 text-xs font-medium cursor-pointer ${
                          active
                            ? 'bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                            : 'text-[var(--nx-text)] hover:bg-[var(--nx-surface-alt)]/60'
                        }`}
                      >
                        <span className="inline-flex min-w-0 items-center gap-1.5">
                          <Folder className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span className="truncate">{folder.name}</span>
                        </span>
                        <span className="font-mono text-[11px] tabular-nums opacity-70">{count}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {allTags.length > 0 && (
              <div className="border-t border-[var(--nx-border)] pt-2.5">
                <div className="mb-1.5 text-[11px] font-semibold text-[var(--nx-text-muted)]">Tags</div>
                <div className="flex flex-wrap gap-1.5">
                  {allTags.map((tag) => {
                    const active = activeTagFilter === tag;
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => {
                          triggerHaptic('tap');
                          setActiveTagFilter(active ? null : tag);
                          setFiltersMenuOpen(false);
                        }}
                        className={`nx-press inline-flex min-h-[34px] items-center gap-1 rounded-md border px-2 text-xs cursor-pointer ${
                          active
                            ? 'border-[var(--nx-accent)] bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)] font-medium'
                            : 'border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text-muted)] hover:text-[var(--nx-text)]'
                        }`}
                      >
                        <Tag className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span>{tag}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {(onOpenScratchpad || onOpenTemplates || onOpenTrash || (hasPinVault && isVaultUnlocked && onLockVault)) && (
              <div className="flex flex-wrap gap-1 border-t border-[var(--nx-border)] pt-2.5">
                {onOpenScratchpad && (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('tap');
                      setFiltersMenuOpen(false);
                      onOpenScratchpad();
                    }}
                    className="nx-press inline-flex min-h-[34px] items-center gap-1 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2 text-[11px] font-medium text-[var(--nx-text)] cursor-pointer"
                  >
                    <Zap className="h-3 w-3 text-[var(--nx-accent)]" aria-hidden="true" />
                    Quick
                  </button>
                )}
                {onOpenTemplates && (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('tap');
                      setFiltersMenuOpen(false);
                      onOpenTemplates();
                    }}
                    className="nx-press inline-flex min-h-[34px] items-center gap-1 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2 text-[11px] font-medium text-[var(--nx-text)] cursor-pointer"
                  >
                    <LayoutTemplate className="h-3 w-3" aria-hidden="true" />
                    Templates
                  </button>
                )}
                {onOpenTrash && (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('tap');
                      setFiltersMenuOpen(false);
                      onOpenTrash();
                    }}
                    className="nx-press inline-flex min-h-[34px] items-center gap-1 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2 text-[11px] font-medium text-[var(--nx-text)] tabular-nums cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" aria-hidden="true" />
                    {trashedCount > 0 ? `Trash (${trashedCount})` : 'Trash'}
                  </button>
                )}
                {hasPinVault && isVaultUnlocked && onLockVault && (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('snap');
                      setFiltersMenuOpen(false);
                      onLockVault();
                    }}
                    className="nx-press inline-flex min-h-[34px] items-center gap-1 rounded-md border border-[var(--nx-accent)]/40 bg-[var(--nx-surface-alt)] px-2 text-[11px] font-medium text-[var(--nx-accent)] cursor-pointer"
                  >
                    <Lock className="h-3 w-3" aria-hidden="true" />
                    Lock vault
                  </button>
                )}
              </div>
            )}
          </div>
        </>
      )}

      {undoToast && (
        <div
          role="status"
          className="nx-popover-enter nx-surface-card fixed left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-[var(--nx-radius)] px-4 py-2.5 text-sm shadow-xl"
          style={{ bottom: isBottom ? 88 : 24 }}
        >
          <span className="text-[var(--nx-text)] whitespace-nowrap">Moved to trash</span>
          <button
            type="button"
            onClick={async () => {
              window.clearTimeout(undoToast.timer);
              const restoreTarget = undoToast.note;
              setUndoToast(null);
              await onRestoreNote(restoreTarget);
            }}
            className="min-h-[36px] rounded px-2 font-semibold text-[var(--nx-accent)] cursor-pointer"
          >
            Undo
          </button>
        </div>
      )}

      {quickActionNoteId && (() => {
        const qaNote = notes.find((n) => n.id === quickActionNoteId);
        if (!qaNote) return null;
        return (
          <div
            className="nx-backdrop-enter fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-3 sm:items-center sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Quick note actions"
            onClick={() => setQuickActionNoteId(null)}
          >
            <div
              className="nx-popover-enter nx-surface-card w-full max-w-sm rounded-2xl border border-[var(--nx-border)] p-4 shadow-2xl space-y-2"
              style={{ paddingBottom: 'max(var(--safe-bottom), 16px)' }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-2 border-b border-[var(--nx-border)] pb-2.5">
                <h2 className="truncate text-sm font-semibold text-[var(--nx-text)]">
                  {qaNote.title.trim() || 'Untitled note'}
                </h2>
                <button
                  type="button"
                  onClick={() => setQuickActionNoteId(null)}
                  aria-label="Close quick actions"
                  className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-md text-[var(--nx-text-muted)] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <button
                type="button"
                onClick={async () => {
                  setQuickActionNoteId(null);
                  await onTogglePin(qaNote.id);
                }}
                className="nx-press flex min-h-[44px] w-full items-center gap-3 rounded-lg px-3 text-sm font-medium text-[var(--nx-text)] hover:bg-[var(--nx-surface-alt)] cursor-pointer"
              >
                <Pin className="h-4 w-4 text-[var(--nx-accent)]" />
                <span>{qaNote.pinned ? 'Unpin favorite' : 'Pin as favorite'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setQuickActionNoteId(null);
                  setFolderModalNoteId(qaNote.id);
                }}
                className="nx-press flex min-h-[44px] w-full items-center gap-3 rounded-lg px-3 text-sm font-medium text-[var(--nx-text)] hover:bg-[var(--nx-surface-alt)] cursor-pointer"
              >
                <Folder className="h-4 w-4 text-[var(--nx-text-muted)]" />
                <span>Move to folder</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setQuickActionNoteId(null);
                  setTagModalNoteId(qaNote.id);
                }}
                className="nx-press flex min-h-[44px] w-full items-center gap-3 rounded-lg px-3 text-sm font-medium text-[var(--nx-text)] hover:bg-[var(--nx-surface-alt)] cursor-pointer"
              >
                <Tag className="h-4 w-4 text-[var(--nx-text-muted)]" />
                <span>Edit tags</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setQuickActionNoteId(null);
                  onOpenNote(qaNote.id, 'edit');
                }}
                className="nx-press flex min-h-[44px] w-full items-center gap-3 rounded-lg px-3 text-sm font-medium text-[var(--nx-text)] hover:bg-[var(--nx-surface-alt)] cursor-pointer"
              >
                <Pencil className="h-4 w-4 text-[var(--nx-text-muted)]" />
                <span>Open in Edit mode</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setQuickActionNoteId(null);
                  triggerDeleteWithUndo(qaNote.id);
                }}
                className="nx-press flex min-h-[44px] w-full items-center gap-3 rounded-lg px-3 text-sm font-medium text-red-500 hover:bg-red-500/10 cursor-pointer"
              >
                <Trash2 className="h-4 w-4" />
                <span>Move to trash</span>
              </button>
            </div>
          </div>
        );
      })()}

      {selectMode && (
        <div
          role="region"
          aria-label="Selected notes actions"
          className="nx-dock-enter nx-blur-bar fixed inset-x-0 bottom-0 z-40 border-t border-[var(--nx-border)] bg-[var(--nx-surface)]/95 px-3 pt-2.5 shadow-2xl"
          style={{ paddingBottom: 'max(var(--safe-bottom), 12px)' }}
        >
          <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-[var(--nx-text)] tabular-nums">
                {selectedIds.size} selected
              </span>
              <button
                type="button"
                onClick={() => {
                  setSelectMode(false);
                  setSelectedIds(new Set());
                }}
                className="min-h-[38px] rounded-md px-2 text-xs font-medium text-[var(--nx-text-muted)] hover:text-[var(--nx-text)] cursor-pointer"
              >
                Done
              </button>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={selectedIds.size === 0}
                onClick={async () => {
                  for (const id of selectedIds) await onTogglePin(id);
                  triggerHaptic('success');
                  setSelectMode(false);
                  setSelectedIds(new Set());
                }}
                className="nx-press inline-flex min-h-[40px] items-center gap-1 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs font-medium text-[var(--nx-text)] disabled:opacity-40 cursor-pointer"
              >
                <Pin className="h-3.5 w-3.5" />
                <span>Pin</span>
              </button>
              <button
                type="button"
                disabled={selectedIds.size === 0}
                onClick={() => setBatchFolderOpen(true)}
                className="nx-press inline-flex min-h-[40px] items-center gap-1 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs font-medium text-[var(--nx-text)] disabled:opacity-40 cursor-pointer"
              >
                <Folder className="h-3.5 w-3.5" />
                <span>Move</span>
              </button>
              <button
                type="button"
                disabled={selectedIds.size === 0}
                onClick={() => setBatchTagOpen(true)}
                className="nx-press inline-flex min-h-[40px] items-center gap-1 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs font-medium text-[var(--nx-text)] disabled:opacity-40 cursor-pointer"
              >
                <Tag className="h-3.5 w-3.5" />
                <span>Tag</span>
              </button>
              <button
                type="button"
                disabled={selectedIds.size === 0}
                onClick={() => {
                  for (const id of selectedIds) onDeleteNote(id);
                  triggerHaptic('warning');
                  setSelectMode(false);
                  setSelectedIds(new Set());
                }}
                className="nx-press inline-flex min-h-[40px] items-center gap-1 rounded-md border border-red-500/40 bg-red-500/10 px-2.5 text-xs font-medium text-red-500 disabled:opacity-40 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {batchFolderOpen && (
        <div
          className="nx-backdrop-enter fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Move selected notes to folder"
          onClick={() => setBatchFolderOpen(false)}
        >
          <div
            className="nx-popover-enter nx-surface-card w-full max-w-sm rounded-[var(--nx-radius)] p-5 shadow-xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--nx-border)] pb-2.5">
              <h2 className="text-sm font-semibold text-[var(--nx-text)]">Move {selectedIds.size} notes</h2>
              <button
                type="button"
                onClick={() => setBatchFolderOpen(false)}
                aria-label="Close"
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-md text-[var(--nx-text-muted)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-60 space-y-1.5 overflow-y-auto">
              <button
                type="button"
                onClick={async () => {
                  for (const id of selectedIds) await onAssignFolder(id, undefined);
                  triggerHaptic('success');
                  setBatchFolderOpen(false);
                  setSelectMode(false);
                  setSelectedIds(new Set());
                }}
                className="nx-press flex min-h-[44px] w-full items-center gap-2.5 rounded-md border border-[var(--nx-border)] px-3 text-left text-sm text-[var(--nx-text)] cursor-pointer"
              >
                <Folder className="h-4 w-4" />
                <span>No folder</span>
              </button>
              {folders.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={async () => {
                    for (const id of selectedIds) await onAssignFolder(id, f.id);
                    triggerHaptic('success');
                    setBatchFolderOpen(false);
                    setSelectMode(false);
                    setSelectedIds(new Set());
                  }}
                  className="nx-press flex min-h-[44px] w-full items-center gap-2.5 rounded-md border border-[var(--nx-border)] px-3 text-left text-sm text-[var(--nx-text)] cursor-pointer"
                >
                  <Folder className="h-4 w-4 text-[var(--nx-accent)]" />
                  <span className="truncate">{f.name}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {batchTagOpen && (
        <div
          className="nx-backdrop-enter fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Add tag to selected notes"
          onClick={() => setBatchTagOpen(false)}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const clean = batchTagDraft.trim().toLowerCase().replace(/^#+/, '').replace(/\s+/g, '-');
              if (!clean) return;
              for (const id of selectedIds) {
                const n = notes.find((row) => row.id === id);
                if (!n) continue;
                const existing = n.tags ?? [];
                if (!existing.includes(clean)) {
                  await onSaveTags(id, [...existing, clean]);
                }
              }
              triggerHaptic('success');
              setBatchTagDraft('');
              setBatchTagOpen(false);
              setSelectMode(false);
              setSelectedIds(new Set());
            }}
            className="nx-popover-enter nx-surface-card w-full max-w-sm rounded-[var(--nx-radius)] p-5 shadow-xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--nx-border)] pb-2.5">
              <h2 className="text-sm font-semibold text-[var(--nx-text)]">Add tag to {selectedIds.size} notes</h2>
              <button
                type="button"
                onClick={() => setBatchTagOpen(false)}
                aria-label="Close"
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-md text-[var(--nx-text-muted)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <input
              type="text"
              value={batchTagDraft}
              onChange={(e) => setBatchTagDraft(e.target.value)}
              placeholder="Tag name (e.g. archive)…"
              autoFocus
              className="min-h-[44px] w-full rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-sm text-[var(--nx-text)] focus:border-[var(--nx-accent)] focus:outline-none"
            />
            <button
              type="submit"
              disabled={!batchTagDraft.trim()}
              className="nx-press min-h-[44px] w-full rounded-md bg-[var(--nx-accent)] text-sm font-semibold text-[var(--nx-accent-contrast)] disabled:opacity-40 cursor-pointer"
            >
              Apply tag
            </button>
          </form>
        </div>
      )}

      {folderModalNote && (
        <FolderPickerModal
          note={folderModalNote}
          folders={folders}
          onClose={() => setFolderModalNoteId(null)}
          onAssignFolder={onAssignFolder}
          onCreateFolder={onCreateFolder}
        />
      )}
      {tagModalNote && (
        <TagEditorModal
          note={tagModalNote}
          allTags={allTags}
          onClose={() => setTagModalNoteId(null)}
          onSaveTags={onSaveTags}
        />
      )}
      {manageFoldersOpen && (
        <ManageFoldersModal
          folders={folders}
          onClose={() => setManageFoldersOpen(false)}
          onCreateFolder={onCreateFolder}
          onDeleteFolder={async (fid) => {
            await onDeleteFolder(fid);
            if (activeFolderFilter === fid) setActiveFolderFilter('__all__');
          }}
        />
      )}
    </>
  );
};
