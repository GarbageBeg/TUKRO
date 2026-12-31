import React, { useState } from 'react';
import { Plus, Tag, X } from 'lucide-react';
import type { BoxBlock } from '../types/document';

interface BoxPopupProps {
  initial?: Partial<BoxBlock>;
  allTags?: string[];
  defaultBg: string;
  defaultBorder: string;
  defaultRadius: number;
  onSave: (value: Omit<BoxBlock, 'id' | 'type'>) => void;
  onCancel: () => void;
}

function normalizeTag(raw: string): string {
  return raw.trim().toLowerCase().replace(/^#+/, '').replace(/\s+/g, '-');
}

export const BoxPopup: React.FC<BoxPopupProps> = ({
  initial,
  allTags = [],
  defaultBg,
  defaultBorder,
  defaultRadius,
  onSave,
  onCancel,
}) => {
  const [title, setTitle] = useState(initial?.title ?? '');
  const [text, setText] = useState(initial?.text ?? '');
  const [tags, setTags] = useState<string[]>(initial?.tags ?? []);
  const [tagDraft, setTagDraft] = useState('');
  const [backgroundColor, setBackgroundColor] = useState(initial?.backgroundColor ?? defaultBg);
  const [borderColor, setBorderColor] = useState(initial?.borderColor ?? defaultBorder);
  const [borderRadius, setBorderRadius] = useState(initial?.borderRadius ?? defaultRadius);

  const addTag = (raw: string) => {
    const clean = normalizeTag(raw);
    if (!clean || tags.includes(clean)) return;
    setTags((prev) => [...prev, clean]);
    setTagDraft('');
  };

  const removeTag = (tag: string) => {
    setTags((prev) => prev.filter((t) => t !== tag));
  };

  const suggestions = allTags.filter((t) => !tags.includes(t)).slice(0, 10);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      title: title.trim() || undefined,
      date: initial?.date,
      tags: tags.length > 0 ? tags : undefined,
      backgroundColor,
      borderColor,
      borderRadius,
      text,
    });
  };

  return (
    <div
      className="nx-backdrop-enter fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={initial ? 'Edit box' : 'New box'}
      onClick={onCancel}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="nx-popover-enter max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-5 shadow-xl"
      >
        <div className="flex items-center justify-between pb-3 border-b border-[var(--nx-border)]">
          <h2 className="text-base font-semibold text-[var(--nx-text)]">
            {initial ? 'Edit box' : 'Create box'}
          </h2>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-md text-[var(--nx-text-muted)] hover:bg-[var(--nx-surface-alt)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          <label className="block">
            <span className="text-xs font-medium text-[var(--nx-text-muted)]">
              Header (optional)
            </span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Note title or date"
              className="mt-1 w-full min-h-[44px] rounded-[calc(var(--nx-radius)-2px)] border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-sm text-[var(--nx-text)] focus:border-[var(--nx-accent)] focus:outline-none"
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium text-[var(--nx-text-muted)]">Text</span>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={4}
              placeholder="Write inside this box…"
              autoFocus
              className="mt-1 w-full rounded-[calc(var(--nx-radius)-2px)] border border-[var(--nx-border)] bg-[var(--nx-bg)] p-3 text-sm leading-relaxed text-[var(--nx-text)] focus:border-[var(--nx-accent)] focus:outline-none"
            />
          </label>

          {/* Box Tags */}
          <div className="space-y-2">
            <span className="block text-xs font-medium text-[var(--nx-text-muted)]">
              Tags (optional)
            </span>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={tagDraft}
                onChange={(e) => setTagDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addTag(tagDraft);
                  }
                }}
                placeholder="Add box tag (e.g. ideas, summary)…"
                aria-label="New box tag"
                className="min-h-[40px] min-w-0 flex-1 rounded-[calc(var(--nx-radius)-2px)] border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-xs text-[var(--nx-text)] focus:border-[var(--nx-accent)] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => addTag(tagDraft)}
                disabled={!tagDraft.trim()}
                className="nx-press inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-[calc(var(--nx-radius)-2px)] border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-xs font-medium text-[var(--nx-text)] disabled:opacity-40 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add
              </button>
            </div>
            {tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {tags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => removeTag(tag)}
                    aria-label={`Remove tag ${tag}`}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-[var(--nx-border)] bg-[var(--nx-surface-alt)] px-2.5 text-xs text-[var(--nx-text)] cursor-pointer"
                  >
                    <Tag className="h-3 w-3 text-[var(--nx-text-muted)]" aria-hidden="true" />
                    #{tag}
                    <X className="h-3 w-3 text-[var(--nx-text-muted)]" aria-hidden="true" />
                  </button>
                ))}
              </div>
            )}
            {suggestions.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-[var(--nx-text-muted)]">Suggestions:</span>
                {suggestions.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => addTag(tag)}
                    className="min-h-[30px] rounded border border-[var(--nx-border)] px-2 text-[11px] text-[var(--nx-text-muted)] hover:text-[var(--nx-text)] cursor-pointer"
                  >
                    + {tag}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-3 gap-3">
            <label className="block">
              <span className="text-xs font-medium text-[var(--nx-text-muted)]">Background</span>
              <div className="mt-1 flex items-center gap-2 rounded-[calc(var(--nx-radius)-2px)] border border-[var(--nx-border)] bg-[var(--nx-bg)] p-1.5">
                <input
                  type="color"
                  value={backgroundColor}
                  onChange={(e) => setBackgroundColor(e.target.value)}
                  className="h-7 w-7 cursor-pointer rounded border-0 bg-transparent"
                />
                <span className="text-xs font-mono text-[var(--nx-text-muted)] truncate">
                  {backgroundColor}
                </span>
              </div>
            </label>

            <label className="block">
              <span className="text-xs font-medium text-[var(--nx-text-muted)]">Border</span>
              <div className="mt-1 flex items-center gap-2 rounded-[calc(var(--nx-radius)-2px)] border border-[var(--nx-border)] bg-[var(--nx-bg)] p-1.5">
                <input
                  type="color"
                  value={borderColor}
                  onChange={(e) => setBorderColor(e.target.value)}
                  className="h-7 w-7 cursor-pointer rounded border-0 bg-transparent"
                />
                <span className="text-xs font-mono text-[var(--nx-text-muted)] truncate">
                  {borderColor}
                </span>
              </div>
            </label>

            <label className="block">
              <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                Radius ({borderRadius}px)
              </span>
              <input
                type="range"
                min={0}
                max={28}
                value={borderRadius}
                onChange={(e) => setBorderRadius(Number(e.target.value))}
                className="mt-3 w-full accent-[var(--nx-accent)]"
              />
            </label>
          </div>

          {/* Live preview */}
          <div
            className="p-3 text-sm"
            style={{
              backgroundColor,
              border: `1px solid ${borderColor}`,
              borderRadius,
              color: '#1f1e1b',
            }}
          >
            {title && <div className="font-semibold text-xs mb-1">{title}</div>}
            <div className="opacity-85 whitespace-pre-wrap">{text || 'Box preview'}</div>
            {tags.length > 0 && (
              <div className="mt-2 text-[11px] opacity-75">
                {tags.map((t) => `#${t}`).join(' · ')}
              </div>
            )}
          </div>
        </div>

        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[44px] rounded-[var(--nx-radius)] border border-[var(--nx-border)] px-4 py-2 text-sm font-medium text-[var(--nx-text)] hover:bg-[var(--nx-surface-alt)] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="min-h-[44px] rounded-[var(--nx-radius)] bg-[var(--nx-accent)] px-4 py-2 text-sm font-medium text-[var(--nx-accent-contrast)] hover:opacity-92 cursor-pointer"
          >
            {initial ? 'Save box' : 'Insert box'}
          </button>
        </div>
      </form>
    </div>
  );
};
