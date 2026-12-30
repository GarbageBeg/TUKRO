import React, { useRef, useState } from 'react';
import { Download, Plus, Trash2, Upload } from 'lucide-react';
import type { CustomFontRecord, ThemeDefinition } from '../types/settings';
import { useBackHandler } from '../core/backStack';
import { SYSTEM_FONTS } from '../core/constants';
import { createId } from '../core/dates';
import { triggerBlobDownload } from '../core/backup';
import { validateThemeJson } from '../core/extensionHost';

interface ThemeEditorProps {
  themes: ThemeDefinition[];
  activeThemeId: string;
  customFonts: CustomFontRecord[];
  onSelectTheme: (themeId: string) => void;
  onSaveTheme: (theme: ThemeDefinition) => Promise<void>;
  onDeleteTheme: (themeId: string) => Promise<void>;
}

const COLOR_FIELDS: { key: keyof ThemeDefinition['colors']; label: string }[] = [
  { key: 'background', label: 'Background' },
  { key: 'surface', label: 'Surface' },
  { key: 'surfaceAlt', label: 'Alt surface' },
  { key: 'text', label: 'Text' },
  { key: 'textMuted', label: 'Muted text' },
  { key: 'accent', label: 'Accent' },
  { key: 'accentContrast', label: 'Accent text' },
  { key: 'border', label: 'Border' },
];

export const ThemeEditor: React.FC<ThemeEditorProps> = ({
  themes,
  activeThemeId,
  customFonts,
  onSelectTheme,
  onSaveTheme,
  onDeleteTheme,
}) => {
  const active = themes.find((t) => t.id === activeThemeId) ?? themes[0];
  const [editing, setEditing] = useState<ThemeDefinition | null>(null);
  const [namedColorKey, setNamedColorKey] = useState('');
  const [namedColorVal, setNamedColorVal] = useState('#2c4a3e');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const importRef = useRef<HTMLInputElement>(null);
  useBackHandler(Boolean(editing), () => setEditing(null));

  const handleDuplicate = (base: ThemeDefinition) => {
    setEditing({
      ...base,
      id: createId('theme'),
      name: `${base.name} Copy`,
      builtIn: false,
      addonId: undefined,
      colors: { ...base.colors },
      namedColors: { ...base.namedColors },
    });
    setMessage('');
    setError('');
  };

  const handleExport = (theme: ThemeDefinition) => {
    const blob = new Blob([JSON.stringify(theme, null, 2)], { type: 'application/json' });
    triggerBlobDownload(blob, `${theme.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.theme.json`);
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setMessage('');
    try {
      const parsed = JSON.parse(await file.text());
      const check = validateThemeJson(parsed);
      if (!check.ok) {
        setError(check.error);
        return;
      }
      const next: ThemeDefinition = {
        ...check.data,
        id: check.data.builtIn ? createId('theme') : check.data.id,
        builtIn: false,
      };
      await onSaveTheme(next);
      onSelectTheme(next.id);
      setMessage(`Imported theme “${next.name}”.`);
    } catch {
      setError('Could not read theme JSON file.');
    }
  };

  const saveEditing = async () => {
    if (!editing) return;
    if (!editing.name.trim()) {
      setError('Theme name is required.');
      return;
    }
    setError('');
    await onSaveTheme({ ...editing, name: editing.name.trim() });
    onSelectTheme(editing.id);
    setMessage(`Saved theme “${editing.name.trim()}”.`);
    setEditing(null);
  };

  return (
    <div className="space-y-6">
      {/* Theme Switcher Grid */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {themes.map((t) => {
          const isActive = t.id === activeThemeId;
          return (
            <div
              key={t.id}
              className={`rounded-[var(--nx-radius)] border p-3.5 nx-transition ${
                isActive
                  ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)]'
                  : 'border-[var(--nx-border)] bg-[var(--nx-surface)]'
              }`}
            >
              <button
                type="button"
                onClick={() => onSelectTheme(t.id)}
                className="flex w-full items-center justify-between gap-3 text-left cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold text-[var(--nx-text)]">
                    {t.name}
                  </div>
                  <div className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
                    {t.isDark ? 'Dark' : 'Light'}
                    {t.builtIn ? ' · Built-in' : t.addonId ? ' · Addon' : ' · Custom'}
                    {isActive ? ' · Active' : ''}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1" aria-hidden="true">
                  {[t.colors.background, t.colors.surface, t.colors.text, t.colors.accent].map(
                    (c, i) => (
                      <span
                        key={i}
                        className="h-5 w-5 rounded-full border border-black/15"
                        style={{ backgroundColor: c }}
                      />
                    ),
                  )}
                </div>
              </button>

              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[var(--nx-border)] pt-2.5 text-xs">
                <button
                  type="button"
                  onClick={() => (t.builtIn ? handleDuplicate(t) : setEditing({ ...t, colors: { ...t.colors }, namedColors: { ...t.namedColors } }))}
                  className="font-medium text-[var(--nx-accent)] hover:underline cursor-pointer"
                >
                  {t.builtIn ? 'Customize copy' : 'Edit'}
                </button>
                <button
                  type="button"
                  onClick={() => handleExport(t)}
                  className="inline-flex items-center gap-1 text-[var(--nx-text-muted)] hover:text-[var(--nx-text)] cursor-pointer"
                >
                  <Download className="h-3 w-3" /> Export JSON
                </button>
                {!t.builtIn && !t.addonId && (
                  <button
                    type="button"
                    onClick={() => onDeleteTheme(t.id)}
                    className="ml-auto inline-flex items-center gap-1 text-red-600 hover:underline cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" /> Delete
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Actions */}
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={() => handleDuplicate(active)}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--nx-radius)] bg-[var(--nx-accent)] px-4 py-2 text-sm font-medium text-[var(--nx-accent-contrast)] cursor-pointer"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          New custom theme
        </button>
        <button
          type="button"
          onClick={() => importRef.current?.click()}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] px-4 py-2 text-sm font-medium text-[var(--nx-text)] hover:border-[var(--nx-accent)] cursor-pointer"
        >
          <Upload className="h-4 w-4" aria-hidden="true" />
          Import theme JSON
        </button>
        <input ref={importRef} type="file" accept=".json,application/json" className="hidden" onChange={handleImport} />
      </div>

      {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
      {message && <p className="text-sm text-[var(--nx-accent)]">{message}</p>}

      {/* Custom Theme Editor Panel */}
      {editing && (
        <div className="nx-popover-enter space-y-5 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--nx-border)] pb-3">
            <h3 className="text-sm font-semibold text-[var(--nx-text)]">Edit theme</h3>
            <label className="inline-flex items-center gap-2 text-xs text-[var(--nx-text-muted)] cursor-pointer">
              <input
                type="checkbox"
                checked={editing.isDark}
                onChange={(e) => setEditing({ ...editing, isDark: e.target.checked })}
                className="accent-[var(--nx-accent)]"
              />
              Dark theme
            </label>
          </div>

          <label className="block">
            <span className="text-xs font-medium text-[var(--nx-text-muted)]">Theme name</span>
            <input
              type="text"
              value={editing.name}
              onChange={(e) => setEditing({ ...editing, name: e.target.value })}
              className="mt-1 w-full min-h-[44px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-sm text-[var(--nx-text)]"
            />
          </label>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {COLOR_FIELDS.map(({ key, label }) => (
              <label key={key} className="block">
                <span className="text-xs font-medium text-[var(--nx-text-muted)]">{label}</span>
                <div className="mt-1 flex items-center gap-2 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] p-1.5">
                  <input
                    type="color"
                    value={editing.colors[key]}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        colors: { ...editing.colors, [key]: e.target.value },
                      })
                    }
                    className="h-7 w-7 cursor-pointer rounded border-0 bg-transparent"
                  />
                  <span className="text-xs font-mono text-[var(--nx-text-muted)] truncate">
                    {editing.colors[key]}
                  </span>
                </div>
              </label>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="block">
              <span className="text-xs font-medium text-[var(--nx-text-muted)]">Body font</span>
              <select
                value={editing.fontBody}
                onChange={(e) => setEditing({ ...editing, fontBody: e.target.value })}
                className="mt-1 w-full min-h-[44px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)]"
              >
                {SYSTEM_FONTS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
                {customFonts.map((f) => <option key={f.id} value={f.id}>{f.name} (Custom)</option>)}
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-medium text-[var(--nx-text-muted)]">Display font</span>
              <select
                value={editing.fontDisplay}
                onChange={(e) => setEditing({ ...editing, fontDisplay: e.target.value })}
                className="mt-1 w-full min-h-[44px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)]"
              >
                {SYSTEM_FONTS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
                {customFonts.map((f) => <option key={f.id} value={f.id}>{f.name} (Custom)</option>)}
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                Corner radius ({editing.cornerRadius}px)
              </span>
              <input
                type="range"
                min={0}
                max={24}
                value={editing.cornerRadius}
                onChange={(e) => setEditing({ ...editing, cornerRadius: Number(e.target.value) })}
                className="mt-2.5 w-full accent-[var(--nx-accent)]"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                Spacing scale ({editing.spacingScale.toFixed(2)}x)
              </span>
              <input
                type="range"
                min={0.85}
                max={1.25}
                step={0.05}
                value={editing.spacingScale}
                onChange={(e) => setEditing({ ...editing, spacingScale: Number(e.target.value) })}
                className="mt-2.5 w-full accent-[var(--nx-accent)]"
              />
            </label>
          </div>

          {/* Named Editor Colors */}
          <div className="space-y-2 border-t border-[var(--nx-border)] pt-4">
            <h4 className="text-xs font-semibold text-[var(--nx-text)]">
              Named colors for editor syntax
            </h4>
            <div className="flex flex-wrap gap-2">
              {Object.entries(editing.namedColors).map(([k, v]) => (
                <span
                  key={k}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2 py-1 text-xs font-mono"
                >
                  <span className="h-3 w-3 rounded-full border border-black/15" style={{ backgroundColor: v }} />
                  {k}
                  <button
                    type="button"
                    aria-label={`Remove ${k}`}
                    onClick={() => {
                      const next = { ...editing.namedColors };
                      delete next[k];
                      setEditing({ ...editing, namedColors: next });
                    }}
                    className="-mr-1.5 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md text-[var(--nx-text-muted)] hover:text-red-600 cursor-pointer"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <input
                type="text"
                placeholder="Color name (e.g. sage)"
                value={namedColorKey}
                onChange={(e) => setNamedColorKey(e.target.value)}
                className="min-h-[44px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)]"
              />
              <input
                type="color"
                value={namedColorVal}
                onChange={(e) => setNamedColorVal(e.target.value)}
                className="h-11 w-11 rounded border border-[var(--nx-border)] bg-transparent p-0.5 cursor-pointer"
              />
              <button
                type="button"
                onClick={() => {
                  const key = namedColorKey.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
                  if (!key) return;
                  setEditing({
                    ...editing,
                    namedColors: { ...editing.namedColors, [key]: namedColorVal },
                  });
                  setNamedColorKey('');
                }}
                className="min-h-[44px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-surface-alt)] px-3 text-xs font-medium text-[var(--nx-text)] cursor-pointer"
              >
                Add color
              </button>
            </div>
          </div>

          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="min-h-[44px] rounded-[var(--nx-radius)] border border-[var(--nx-border)] px-4 text-sm text-[var(--nx-text)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={saveEditing}
              className="min-h-[44px] rounded-[var(--nx-radius)] bg-[var(--nx-accent)] px-4 text-sm font-medium text-[var(--nx-accent-contrast)] cursor-pointer"
            >
              Save theme
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
