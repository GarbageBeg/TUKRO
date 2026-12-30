import React, { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import type { QuoteItem, QuoteSettings } from '../types/settings';
import { createId } from '../core/dates';

interface QuoteManagerProps {
  quotes: QuoteItem[];
  settings: QuoteSettings;
  onUpdateSettings: (next: QuoteSettings) => void;
  onSaveQuote: (quote: QuoteItem) => Promise<void>;
  onDeleteQuote: (id: string) => Promise<void>;
}

export const QuoteManager: React.FC<QuoteManagerProps> = ({
  quotes,
  settings,
  onUpdateSettings,
  onSaveQuote,
  onDeleteQuote,
}) => {
  const [text, setText] = useState('');
  const [author, setAuthor] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = text.trim();
    if (!clean) {
      setError('Enter a quote first.');
      return;
    }
    setError('');
    await onSaveQuote({
      id: editingId ?? createId('quote'),
      text: clean,
      author: author.trim() || undefined,
      createdAt: editingId
        ? quotes.find((q) => q.id === editingId)?.createdAt ?? Date.now()
        : Date.now(),
    });
    setText('');
    setAuthor('');
    setEditingId(null);
  };

  const startEdit = (q: QuoteItem) => {
    setEditingId(q.id);
    setText(q.text);
    setAuthor(q.author ?? '');
    setError('');
  };

  return (
    <div className="space-y-6">
      {/* Quote display preferences */}
      <div className="grid grid-cols-1 gap-4 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-4 sm:grid-cols-2">
        <label className="flex items-center justify-between gap-3 cursor-pointer">
          <div>
            <div className="text-sm font-medium text-[var(--nx-text)]">Show quote on home screen</div>
            <div className="text-xs text-[var(--nx-text-muted)]">Displays one quote below the title bar.</div>
          </div>
          <input
            type="checkbox"
            checked={settings.enabled}
            onChange={(e) => onUpdateSettings({ ...settings, enabled: e.target.checked })}
            className="h-5 w-5 accent-[var(--nx-accent)] cursor-pointer"
          />
        </label>

        <label className="block">
          <span className="text-xs font-medium text-[var(--nx-text-muted)]">Change frequency</span>
          <select
            value={settings.frequency}
            onChange={(e) =>
              onUpdateSettings({
                ...settings,
                frequency: e.target.value as 'daily' | 'perOpen',
              })
            }
            className="mt-1 w-full min-h-[44px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-sm text-[var(--nx-text)]"
          >
            <option value="daily">Same quote all day (deterministic by date)</option>
            <option value="perOpen">Change each time app opens</option>
          </select>
        </label>
      </div>

      {/* Add / Edit Quote Form */}
      <form
        onSubmit={handleSubmit}
        className="space-y-3 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-4"
      >
        <h3 className="text-sm font-semibold text-[var(--nx-text)]">
          {editingId ? 'Edit quote' : 'Add a quote'}
        </h3>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={2}
          placeholder="Write a quote worth returning to…"
          className="w-full rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] p-3 text-sm text-[var(--nx-text)] focus:border-[var(--nx-accent)] focus:outline-none"
        />
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={author}
            onChange={(e) => setAuthor(e.target.value)}
            placeholder="Author (optional)"
            className="min-h-[44px] flex-1 min-w-[160px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-sm text-[var(--nx-text)] focus:border-[var(--nx-accent)] focus:outline-none"
          />
          {editingId && (
            <button
              type="button"
              onClick={() => {
                setEditingId(null);
                setText('');
                setAuthor('');
              }}
              className="min-h-[44px] rounded-[var(--nx-radius)] border border-[var(--nx-border)] px-4 text-sm text-[var(--nx-text)] cursor-pointer"
            >
              Cancel
            </button>
          )}
          <button
            type="submit"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--nx-radius)] bg-[var(--nx-accent)] px-4 text-sm font-medium text-[var(--nx-accent-contrast)] cursor-pointer"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {editingId ? 'Update' : 'Add quote'}
          </button>
        </div>
        {error && <p className="text-xs text-red-600" role="alert">{error}</p>}
      </form>

      {/* Quotes List */}
      {quotes.length === 0 ? (
        <div className="rounded-[var(--nx-radius)] border border-dashed border-[var(--nx-border)] p-8 text-center text-sm text-[var(--nx-text-muted)]">
          No quotes yet. Add your first quote above.
        </div>
      ) : (
        <ul className="divide-y divide-[var(--nx-border)] rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)]">
          {quotes.map((q) => (
            <li key={q.id} className="flex items-start justify-between gap-3 p-4">
              <div className="min-w-0 flex-1">
                <p
                  className="text-sm leading-relaxed text-[var(--nx-text)]"
                  style={{ fontFamily: 'var(--nx-font-display)' }}
                >
                  “{q.text}”
                </p>
                <p className="mt-1 text-xs text-[var(--nx-text-muted)]">
                  {q.author || 'Unknown'}
                  {q.addonId ? ' · From addon' : ''}
                </p>
              </div>
              {!q.addonId && (
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => startEdit(q)}
                    aria-label="Edit quote"
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-md text-[var(--nx-text-muted)] hover:bg-[var(--nx-surface-alt)] hover:text-[var(--nx-text)] cursor-pointer"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteQuote(q.id)}
                    aria-label="Delete quote"
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-md text-[var(--nx-text-muted)] hover:bg-red-50 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
