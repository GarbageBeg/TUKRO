import React, { useState } from 'react';
import { Folder, FolderPlus, Plus, Tag, Trash2, X } from 'lucide-react';
import type { FolderRecord, NoteDocument } from '../types/document';
import { useBackHandler } from '../core/backStack';

interface FolderPickerModalProps {
  note: NoteDocument;
  folders: FolderRecord[];
  onClose: () => void;
  onAssignFolder: (noteId: string, folderId: string | undefined) => Promise<void>;
  onCreateFolder: (name: string) => Promise<FolderRecord | null>;
}

export const FolderPickerModal: React.FC<FolderPickerModalProps> = ({
  note,
  folders,
  onClose,
  onAssignFolder,
  onCreateFolder,
}) => {
  const [newName, setNewName] = useState('');
  useBackHandler(true, onClose);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    const created = await onCreateFolder(trimmed);
    setNewName('');
    if (created) {
      await onAssignFolder(note.id, created.id);
      onClose();
    }
  };

  return (
    <div
      className="nx-backdrop-enter fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Move note to folder"
      onClick={onClose}
    >
      <div
        className="nx-popover-enter nx-surface-card w-full max-w-sm rounded-[var(--nx-radius)] p-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--nx-border)] pb-3">
          <h2 className="text-base font-semibold text-[var(--nx-text)]">Move to folder</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-md text-[var(--nx-text-muted)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-3 max-h-56 space-y-1.5 overflow-y-auto">
          <button
            type="button"
            onClick={async () => {
              await onAssignFolder(note.id, undefined);
              onClose();
            }}
            className={`nx-press flex min-h-[44px] w-full items-center gap-2.5 rounded-md border px-3 text-left text-sm cursor-pointer ${
              !note.folderId
                ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                : 'border-[var(--nx-border)] text-[var(--nx-text)]'
            }`}
          >
            <Folder className="h-4 w-4 shrink-0" aria-hidden="true" />
            No folder (All notes)
          </button>

          {folders.map((folder) => {
            const active = note.folderId === folder.id;
            return (
              <button
                key={folder.id}
                type="button"
                onClick={async () => {
                  await onAssignFolder(note.id, folder.id);
                  onClose();
                }}
                className={`nx-press flex min-h-[44px] w-full items-center gap-2.5 rounded-md border px-3 text-left text-sm cursor-pointer ${
                  active
                    ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                    : 'border-[var(--nx-border)] text-[var(--nx-text)]'
                }`}
              >
                <Folder className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{folder.name}</span>
              </button>
            );
          })}
        </div>

        <form onSubmit={handleCreate} className="mt-4 flex items-center gap-2 border-t border-[var(--nx-border)] pt-3">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="New folder name…"
            className="min-h-[44px] min-w-0 flex-1 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-sm text-[var(--nx-text)] focus:border-[var(--nx-accent)] focus:outline-none"
          />
          <button
            type="submit"
            disabled={!newName.trim()}
            className="nx-press inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-md bg-[var(--nx-accent)] px-3.5 text-xs font-medium text-[var(--nx-accent-contrast)] disabled:opacity-45 cursor-pointer"
          >
            <FolderPlus className="h-4 w-4" aria-hidden="true" />
            Add
          </button>
        </form>
      </div>
    </div>
  );
};

interface TagEditorModalProps {
  note: NoteDocument;
  allTags: string[];
  onClose: () => void;
  onSaveTags: (noteId: string, tags: string[]) => Promise<void>;
}

export const TagEditorModal: React.FC<TagEditorModalProps> = ({
  note,
  allTags,
  onClose,
  onSaveTags,
}) => {
  const [tags, setTags] = useState<string[]>(note.tags ?? []);
  const [draft, setDraft] = useState('');
  useBackHandler(true, onClose);

  const addTag = (raw: string) => {
    const clean = raw.trim().toLowerCase().replace(/^#+/, '').replace(/\s+/g, '-');
    if (!clean || tags.includes(clean)) return;
    setTags((prev) => [...prev, clean]);
    setDraft('');
  };

  const removeTag = (tag: string) => {
    setTags((prev) => prev.filter((t) => t !== tag));
  };

  const suggestions = allTags.filter((t) => !tags.includes(t)).slice(0, 12);

  return (
    <div
      className="nx-backdrop-enter fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Manage tags"
      onClick={onClose}
    >
      <div
        className="nx-popover-enter nx-surface-card w-full max-w-sm rounded-[var(--nx-radius)] p-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--nx-border)] pb-3">
          <h2 className="text-base font-semibold text-[var(--nx-text)]">Tags</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-md text-[var(--nx-text-muted)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            addTag(draft);
          }}
          className="mt-3 flex items-center gap-2"
        >
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Add tag (e.g. work, ideas)…"
            className="min-h-[44px] min-w-0 flex-1 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-sm text-[var(--nx-text)] focus:border-[var(--nx-accent)] focus:outline-none"
          />
          <button
            type="submit"
            disabled={!draft.trim()}
            className="nx-press inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-md bg-[var(--nx-accent)] px-3.5 text-xs font-medium text-[var(--nx-accent-contrast)] disabled:opacity-45 cursor-pointer"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add
          </button>
        </form>

        <div className="mt-4">
          {tags.length === 0 ? (
            <p className="text-xs text-[var(--nx-text-muted)]">No tags on this note yet.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {tags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => removeTag(tag)}
                  className="nx-press inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-[var(--nx-border)] bg-[var(--nx-surface-alt)] px-3 text-xs font-medium text-[var(--nx-text)] cursor-pointer"
                  aria-label={`Remove tag ${tag}`}
                >
                  <Tag className="h-3 w-3 text-[var(--nx-text-muted)]" aria-hidden="true" />
                  {tag}
                  <X className="h-3.5 w-3.5 text-[var(--nx-text-muted)]" aria-hidden="true" />
                </button>
              ))}
            </div>
          )}
        </div>

        {suggestions.length > 0 && (
          <div className="mt-4 border-t border-[var(--nx-border)] pt-3">
            <p className="mb-2 text-xs text-[var(--nx-text-muted)]">Existing tags</p>
            <div className="flex flex-wrap gap-1.5">
              {suggestions.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => addTag(tag)}
                  className="nx-press min-h-[38px] rounded-md border border-[var(--nx-border)] px-2.5 text-xs text-[var(--nx-text)] cursor-pointer"
                >
                  + {tag}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-md border border-[var(--nx-border)] px-4 text-sm text-[var(--nx-text)] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={async () => {
              await onSaveTags(note.id, tags);
              onClose();
            }}
            className="nx-press min-h-[44px] rounded-md bg-[var(--nx-accent)] px-4 text-sm font-medium text-[var(--nx-accent-contrast)] cursor-pointer"
          >
            Save tags
          </button>
        </div>
      </div>
    </div>
  );
};

interface ManageFoldersModalProps {
  folders: FolderRecord[];
  onClose: () => void;
  onCreateFolder: (name: string) => Promise<FolderRecord | null>;
  onDeleteFolder: (folderId: string) => Promise<void>;
}

export const ManageFoldersModal: React.FC<ManageFoldersModalProps> = ({
  folders,
  onClose,
  onCreateFolder,
  onDeleteFolder,
}) => {
  const [name, setName] = useState('');
  useBackHandler(true, onClose);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    await onCreateFolder(trimmed);
    setName('');
  };

  return (
    <div
      className="nx-backdrop-enter fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Manage folders"
      onClick={onClose}
    >
      <div
        className="nx-popover-enter nx-surface-card w-full max-w-sm rounded-[var(--nx-radius)] p-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--nx-border)] pb-3">
          <h2 className="text-base font-semibold text-[var(--nx-text)]">Folders</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-md text-[var(--nx-text-muted)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleAdd} className="mt-3 flex items-center gap-2">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="New folder name…"
            className="min-h-[44px] min-w-0 flex-1 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-sm text-[var(--nx-text)] focus:border-[var(--nx-accent)] focus:outline-none"
          />
          <button
            type="submit"
            disabled={!name.trim()}
            className="nx-press min-h-[44px] shrink-0 rounded-md bg-[var(--nx-accent)] px-3.5 text-xs font-medium text-[var(--nx-accent-contrast)] disabled:opacity-45 cursor-pointer"
          >
            Create
          </button>
        </form>

        <ul className="mt-4 max-h-60 divide-y divide-[var(--nx-border)] overflow-y-auto">
          {folders.length === 0 ? (
            <li className="py-4 text-center text-xs text-[var(--nx-text-muted)]">
              No folders yet. Notes stay in All Notes until organized.
            </li>
          ) : (
            folders.map((f) => (
              <li key={f.id} className="flex items-center justify-between gap-2 py-2">
                <span className="inline-flex min-w-0 items-center gap-2 text-sm text-[var(--nx-text)]">
                  <Folder className="h-4 w-4 shrink-0 text-[var(--nx-text-muted)]" aria-hidden="true" />
                  <span className="truncate">{f.name}</span>
                </span>
                <button
                  type="button"
                  onClick={() => onDeleteFolder(f.id)}
                  aria-label={`Delete folder ${f.name}`}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-md text-[var(--nx-text-muted)] hover:text-red-600 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))
          )}
        </ul>
      </div>
    </div>
  );
};
