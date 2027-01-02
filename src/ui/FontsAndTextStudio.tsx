import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  RotateCcw,
  Trash2,
  Type,
  Upload,
} from 'lucide-react';
import { SYSTEM_FONTS, resolveFontStack } from '../editor/syntax';
import { DEFAULT_READER_TYPOGRAPHY, DEFAULT_UI_TEXT } from '../storage/defaults';
import { db, registerCustomFont } from '../storage/db';
import { StudioSlider } from './StudioSlider';
import { createId, triggerHaptic } from './utils';
import type {
  AppSettings,
  CustomFontRecord,
  TitleAlign,
  UiTextConfig,
} from '../types/settings';

interface FontsAndTextStudioProps {
  settings: AppSettings;
  customFonts: CustomFontRecord[];
  showCustomFontImport?: boolean;
  compact?: boolean;
  onUpdateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onDataChanged?: () => Promise<void>;
}

type FontRoleKey = 'display' | 'noteTitle' | 'body' | 'titleBar';

const FONT_ROLE_META: {
  id: FontRoleKey;
  label: string;
  desc: string;
}[] = [
  {
    id: 'display',
    label: 'App Headings',
    desc: 'Section titles, headers & greeting',
  },
  {
    id: 'noteTitle',
    label: 'Note Titles',
    desc: 'Card titles & note editor heading',
  },
  {
    id: 'body',
    label: 'Note & Body Text',
    desc: 'Paragraphs, lists & everyday reading',
  },
  {
    id: 'titleBar',
    label: 'Home Title Bar',
    desc: 'Brand heading on the classic Home bar',
  },
];

export const FontsAndTextStudio: React.FC<FontsAndTextStudioProps> = ({
  settings,
  customFonts,
  showCustomFontImport = true,
  compact = false,
  onUpdateSettings,
  onDataChanged,
}) => {
  const [activeTab, setActiveTab] = useState<'fonts' | 'text' | 'imports'>('fonts');
  const [selectedRole, setSelectedRole] = useState<FontRoleKey>('display');
  const [fontError, setFontError] = useState('');
  const [fontMessage, setFontMessage] = useState('');
  const fontInputRef = useRef<HTMLInputElement>(null);

  const uiText: UiTextConfig = { ...DEFAULT_UI_TEXT, ...(settings.uiText ?? {}) };
  const typo = settings.readerTypography ?? DEFAULT_READER_TYPOGRAPHY;

  const allFonts = useMemo(
    () => [
      ...SYSTEM_FONTS.map((f) => ({
        id: f.id,
        label: f.label,
        stack: f.stack,
        isCustom: false,
      })),
      ...customFonts.map((f) => ({
        id: f.id,
        label: f.name,
        stack: `"${f.id}", ui-sans-serif, system-ui, sans-serif`,
        isCustom: true,
      })),
    ],
    [customFonts],
  );

  const getRoleValue = (role: FontRoleKey): string => {
    if (role === 'display') return settings.fontDisplay || 'editorial-serif';
    if (role === 'noteTitle') return settings.fontNoteTitle || settings.fontDisplay || 'editorial-serif';
    if (role === 'body') return settings.fontBody || settings.editorFont || 'system-sans';
    return settings.titleBar.font || 'editorial-serif';
  };

  const setRoleValue = (role: FontRoleKey, fontId: string) => {
    triggerHaptic('tick');
    if (role === 'display') {
      void onUpdateSettings({ fontDisplay: fontId });
    } else if (role === 'noteTitle') {
      void onUpdateSettings({ fontNoteTitle: fontId });
    } else if (role === 'body') {
      void onUpdateSettings({ fontBody: fontId, editorFont: fontId });
    } else {
      void onUpdateSettings({ titleBar: { ...settings.titleBar, font: fontId } });
    }
  };

  const updateUiText = (patch: Partial<UiTextConfig>) => {
    void onUpdateSettings({ uiText: { ...uiText, ...patch } });
  };

  const handleFontUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setFontError('');
    setFontMessage('');
    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.woff2') && !lower.endsWith('.ttf')) {
      setFontError('Please choose a .woff2 or .ttf font file.');
      return;
    }
    try {
      const format = lower.endsWith('.woff2') ? 'woff2' : 'ttf';
      const displayName = file.name
        .replace(/\.(woff2|ttf)$/i, '')
        .replace(/[_-]+/g, ' ')
        .trim();
      const record: CustomFontRecord = {
        id: createId('font'),
        name: displayName || 'Custom Font',
        format,
        blob: file,
        createdAt: Date.now(),
      };
      await db.fontBlobs.put(record);
      await registerCustomFont(record);
      await onDataChanged?.();
      setFontMessage(`Loaded font “${record.name}”. It is now available across all font pickers.`);
    } catch {
      setFontError('Could not load this font file.');
    }
  };

  const handleDeleteFont = async (id: string) => {
    await db.fontBlobs.delete(id);
    await onDataChanged?.();
  };

  const activeFontId = getRoleValue(selectedRole);
  const displayStack = resolveFontStack(getRoleValue('display'), customFonts);
  const titleStack = resolveFontStack(getRoleValue('noteTitle'), customFonts);
  const bodyStack = resolveFontStack(getRoleValue('body'), customFonts);
  const titleBarStack = resolveFontStack(getRoleValue('titleBar'), customFonts);

  return (
    <section className={compact ? 'space-y-3.5' : 'nx-tab-enter space-y-4'}>
      {!compact && (
        <>
          <div>
            <h2 className="text-base font-semibold text-[var(--nx-text)]">Fonts &amp; Custom Text</h2>
            <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
              Pick from all saved fonts for headings, titles, and body text—and customize every editable label.
            </p>
          </div>

          {/* Compact Live Typography Preview Strip */}
          <div className="nx-surface-card rounded-[var(--nx-radius)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--nx-border)] pb-2.5">
              <div
                className="truncate text-sm font-semibold"
                style={{
                  fontFamily: titleBarStack,
                  color: settings.titleBar.color || 'var(--nx-text)',
                }}
              >
                {settings.titleBar.text || 'TUKRO'}
              </div>
              <span className="text-[11px] font-medium text-[var(--nx-text-muted)] tabular-nums">
                {settings.editorFontSize}px · {typo.lineHeight.toFixed(2)} lh
              </span>
            </div>
            <div className="mt-3 space-y-1.5">
              <div
                className="text-base font-semibold leading-tight text-[var(--nx-text)]"
                style={{ fontFamily: displayStack }}
              >
                {uiText.greetingText.trim() || 'Good morning'}
              </div>
              <div
                className="text-sm font-semibold text-[var(--nx-text)]"
                style={{ fontFamily: titleStack }}
              >
                Weekend Reading Notes
              </div>
              <p
                className="text-[var(--nx-text-muted)]"
                style={{
                  fontFamily: bodyStack,
                  fontSize: `${Math.min(20, Math.max(13, settings.editorFontSize))}px`,
                  lineHeight: typo.lineHeight,
                  letterSpacing: `${typo.letterSpacing}em`,
                }}
              >
                Clear thoughts, calm spacing, and every font stored locally on your device.
              </p>
            </div>
          </div>
        </>
      )}

      {/* Segmented Sub-Tabs */}
      <div
        role="tablist"
        aria-label="Fonts and text sections"
        className="inline-flex w-full sm:w-auto items-center gap-1 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-1"
      >
        {(
          [
            { id: 'fonts', label: 'Fonts & Sizing' },
            { id: 'text', label: 'Customizable Text' },
            ...(showCustomFontImport ? ([{ id: 'imports', label: 'Import Fonts' }] as const) : []),
          ] as const
        ).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                triggerHaptic('tick');
                setActiveTab(tab.id);
              }}
              className={`nx-press flex-1 sm:flex-initial min-h-[38px] rounded-[calc(var(--nx-radius)-3px)] px-3.5 text-xs font-semibold whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)]'
                  : 'text-[var(--nx-text-muted)] hover:text-[var(--nx-text)]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {activeTab === 'fonts' && (
        <div role="tabpanel" className="nx-tab-enter space-y-4">
          {/* Role Selector Rows */}
          <div className="nx-surface-card overflow-hidden rounded-[var(--nx-radius)] divide-y divide-[var(--nx-border)]">
            {FONT_ROLE_META.map((role) => {
              const selected = selectedRole === role.id;
              const currentId = getRoleValue(role.id);
              const currentFont = allFonts.find((f) => f.id === currentId);
              return (
                <button
                  key={role.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => {
                    triggerHaptic('tick');
                    setSelectedRole(role.id);
                  }}
                  className={`nx-press flex min-h-[54px] w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors cursor-pointer ${
                    selected
                      ? 'bg-[var(--nx-surface-alt)]'
                      : 'hover:bg-[var(--nx-surface-alt)]/50'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                        selected
                          ? 'bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)]'
                          : 'bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                      }`}
                    >
                      <Type className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-[var(--nx-text)]">
                        {role.label}
                      </div>
                      <div className="truncate text-xs text-[var(--nx-text-muted)]">
                        {role.desc}
                      </div>
                    </div>
                  </div>
                  <span
                    className="shrink-0 max-w-[40%] truncate text-xs font-medium text-[var(--nx-accent)]"
                    style={{ fontFamily: currentFont?.stack }}
                  >
                    {currentFont?.label ?? 'Default'}
                  </span>
                </button>
              );
            })}
          </div>

          {/* All Pre-Saved + Custom Font Picker */}
          <div className="nx-surface-card space-y-3 rounded-[var(--nx-radius)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[var(--nx-text)]">
                Choose font for {FONT_ROLE_META.find((r) => r.id === selectedRole)?.label}
              </h3>
              <span className="text-xs text-[var(--nx-text-muted)] tabular-nums">
                {allFonts.length} available
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {allFonts.map((font) => {
                const active = activeFontId === font.id;
                return (
                  <button
                    key={font.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setRoleValue(selectedRole, font.id)}
                    className={`nx-press flex min-h-[54px] items-center justify-between gap-2 rounded-[var(--nx-radius)] border px-3 py-2 text-left cursor-pointer ${
                      active
                        ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] ring-1 ring-[var(--nx-accent)]'
                        : 'border-[var(--nx-border)] bg-[var(--nx-bg)] hover:border-[var(--nx-text-muted)]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div
                        className="truncate text-sm font-medium text-[var(--nx-text)]"
                        style={{ fontFamily: font.stack }}
                      >
                        {font.label}
                      </div>
                      <div className="text-[11px] text-[var(--nx-text-muted)]">
                        {font.isCustom ? 'Imported font' : 'Pre-saved'}
                      </div>
                    </div>
                    {active && <Check className="h-4 w-4 shrink-0 text-[var(--nx-accent)]" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Text Sizing & Rhythm */}
          <div className="nx-surface-card space-y-4 rounded-[var(--nx-radius)] p-4">
            <h3 className="text-sm font-semibold text-[var(--nx-text)]">Size &amp; spacing</h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span id="fts-size-label" className="font-medium text-[var(--nx-text-muted)]">Body text size</span>
                  <span className="font-semibold text-[var(--nx-text)] tabular-nums">
                    {settings.editorFontSize}px
                  </span>
                </div>
                <StudioSlider
                  ariaLabelledBy="fts-size-label"
                  min={13}
                  max={24}
                  step={1}
                  value={Math.min(24, Math.max(13, settings.editorFontSize))}
                  valueText={`${settings.editorFontSize}px`}
                  onChange={(editorFontSize) =>
                    void onUpdateSettings({ editorFontSize })
                  }
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span id="fts-lh-label" className="font-medium text-[var(--nx-text-muted)]">Line spacing</span>
                  <span className="font-semibold text-[var(--nx-text)] tabular-nums">
                    {typo.lineHeight.toFixed(2)}
                  </span>
                </div>
                <StudioSlider
                  ariaLabelledBy="fts-lh-label"
                  min={1.35}
                  max={2.0}
                  step={0.05}
                  value={typo.lineHeight}
                  valueText={typo.lineHeight.toFixed(2)}
                  onChange={(lineHeight) =>
                    void onUpdateSettings({
                      readerTypography: { ...typo, lineHeight },
                    })
                  }
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span id="fts-ls-label" className="font-medium text-[var(--nx-text-muted)]">Letter spacing</span>
                  <span className="font-semibold text-[var(--nx-text)] tabular-nums">
                    {typo.letterSpacing.toFixed(2)}em
                  </span>
                </div>
                <StudioSlider
                  ariaLabelledBy="fts-ls-label"
                  min={-0.02}
                  max={0.08}
                  step={0.01}
                  value={typo.letterSpacing}
                  valueText={`${typo.letterSpacing.toFixed(2)}em`}
                  onChange={(letterSpacing) =>
                    void onUpdateSettings({
                      readerTypography: { ...typo, letterSpacing },
                    })
                  }
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'text' && (
        <div role="tabpanel" className="nx-tab-enter space-y-4">
          <div className="nx-surface-card space-y-4 rounded-[var(--nx-radius)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[var(--nx-text)]">Home title bar</h3>
                <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
                  Shown on the classic docked toolbar and typography preview.
                </p>
              </div>
              <label className="inline-flex min-h-[40px] items-center gap-2 text-xs font-medium text-[var(--nx-text)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.titleBar.visible}
                  onChange={(e) =>
                    void onUpdateSettings({
                      titleBar: { ...settings.titleBar, visible: e.target.checked },
                    })
                  }
                  className="h-4 w-4 accent-[var(--nx-accent)] cursor-pointer"
                />
                <span>Visible</span>
              </label>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="block">
                <span className="text-xs font-medium text-[var(--nx-text-muted)]">Title text</span>
                <input
                  type="text"
                  value={settings.titleBar.text}
                  onChange={(e) =>
                    void onUpdateSettings({
                      titleBar: { ...settings.titleBar, text: e.target.value },
                    })
                  }
                  placeholder="TUKRO"
                  className="mt-1 min-h-[44px] w-full rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-sm text-[var(--nx-text)] focus:border-[var(--nx-accent)] focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="text-xs font-medium text-[var(--nx-text-muted)]">Alignment</span>
                <select
                  value={settings.titleBar.align}
                  onChange={(e) =>
                    void onUpdateSettings({
                      titleBar: { ...settings.titleBar, align: e.target.value as TitleAlign },
                    })
                  }
                  className="mt-1 min-h-[44px] w-full rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-sm text-[var(--nx-text)]"
                >
                  <option value="left">Left</option>
                  <option value="center">Center</option>
                  <option value="right">Right</option>
                </select>
              </label>

              <label className="block">
                <span className="text-xs font-medium text-[var(--nx-text-muted)]">Title color</span>
                <div className="mt-1 flex items-center gap-2">
                  <input
                    type="color"
                    value={settings.titleBar.color || '#1f1e1b'}
                    onChange={(e) =>
                      void onUpdateSettings({
                        titleBar: { ...settings.titleBar, color: e.target.value },
                      })
                    }
                    className="h-11 w-12 rounded border border-[var(--nx-border)] bg-transparent p-0.5 cursor-pointer"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      void onUpdateSettings({
                        titleBar: { ...settings.titleBar, color: '' },
                      })
                    }
                    className="min-h-[44px] rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-xs font-medium text-[var(--nx-text-muted)] hover:text-[var(--nx-text)] cursor-pointer"
                  >
                    Auto
                  </button>
                </div>
              </label>
            </div>
          </div>

          <div className="nx-surface-card space-y-4 rounded-[var(--nx-radius)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[var(--nx-text)]">Editable app labels</h3>
                <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
                  Personalize greetings, search bar hint, empty-state text, and button label.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('tap');
                  void onUpdateSettings({
                    titleBar: { ...settings.titleBar, text: 'TUKRO', color: '' },
                    uiText: DEFAULT_UI_TEXT,
                  });
                }}
                className="nx-press inline-flex min-h-[38px] items-center gap-1.5 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-xs font-medium text-[var(--nx-text)] hover:border-[var(--nx-accent)] cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Reset text</span>
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                  Greeting text (blank = automatic)
                </span>
                <input
                  type="text"
                  value={uiText.greetingText}
                  onChange={(e) => updateUiText({ greetingText: e.target.value })}
                  placeholder="Good morning / afternoon / evening"
                  className="mt-1 min-h-[44px] w-full rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-sm text-[var(--nx-text)] focus:border-[var(--nx-accent)] focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                  Search placeholder
                </span>
                <input
                  type="text"
                  value={uiText.searchPlaceholder}
                  onChange={(e) => updateUiText({ searchPlaceholder: e.target.value })}
                  placeholder="Search notes…"
                  className="mt-1 min-h-[44px] w-full rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-sm text-[var(--nx-text)] focus:border-[var(--nx-accent)] focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                  New note button label
                </span>
                <input
                  type="text"
                  value={uiText.newNoteLabel}
                  onChange={(e) => updateUiText({ newNoteLabel: e.target.value })}
                  placeholder="New note"
                  className="mt-1 min-h-[44px] w-full rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-sm text-[var(--nx-text)] focus:border-[var(--nx-accent)] focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                  Empty notes heading
                </span>
                <input
                  type="text"
                  value={uiText.emptyTitle}
                  onChange={(e) => updateUiText({ emptyTitle: e.target.value })}
                  placeholder="No notes yet"
                  className="mt-1 min-h-[44px] w-full rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-sm text-[var(--nx-text)] focus:border-[var(--nx-accent)] focus:outline-none"
                />
              </label>

              <label className="block sm:col-span-2">
                <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                  Empty notes subtitle
                </span>
                <input
                  type="text"
                  value={uiText.emptySubtitle}
                  onChange={(e) => updateUiText({ emptySubtitle: e.target.value })}
                  placeholder="Tap + to jot down your first thought."
                  className="mt-1 min-h-[44px] w-full rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-sm text-[var(--nx-text)] focus:border-[var(--nx-accent)] focus:outline-none"
                />
              </label>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'imports' && showCustomFontImport && (
        <div role="tabpanel" className="nx-tab-enter space-y-4">
          <div className="nx-surface-card flex flex-wrap items-center justify-between gap-3 rounded-[var(--nx-radius)] p-4">
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-[var(--nx-text)]">Import local fonts</h3>
              <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
                Add <code className="font-mono">.ttf</code> or <code className="font-mono">.woff2</code> files stored offline on this device.
              </p>
            </div>
            <button
              type="button"
              onClick={() => fontInputRef.current?.click()}
              className="nx-press inline-flex min-h-[44px] items-center gap-2 rounded-[var(--nx-radius)] bg-[var(--nx-accent)] px-4 text-xs font-semibold text-[var(--nx-accent-contrast)] cursor-pointer whitespace-nowrap"
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              Import font
            </button>
            <input
              ref={fontInputRef}
              type="file"
              accept=".ttf,.woff2"
              className="hidden"
              onChange={handleFontUpload}
            />
          </div>

          {fontError && (
            <p className="text-xs text-red-600" role="alert">
              {fontError}
            </p>
          )}
          {fontMessage && <p className="text-xs text-[var(--nx-accent)]">{fontMessage}</p>}

          {customFonts.length === 0 ? (
            <div className="rounded-[var(--nx-radius)] border border-dashed border-[var(--nx-border)] p-8 text-center text-sm text-[var(--nx-text-muted)]">
              No custom fonts imported yet. All pre-saved fonts above are ready to use offline.
            </div>
          ) : (
            <ul className="nx-surface-card divide-y divide-[var(--nx-border)] overflow-hidden rounded-[var(--nx-radius)]">
              {customFonts.map((f) => (
                <li key={f.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <div
                      className="truncate text-base text-[var(--nx-text)]"
                      style={{ fontFamily: `"${f.id}"` }}
                    >
                      {f.name}
                    </div>
                    <div className="text-xs text-[var(--nx-text-muted)] tabular-nums">
                      {f.format.toUpperCase()} · {Math.round(f.blob.size / 1024)} KB
                      {f.addonId ? ' · Addon' : ''}
                    </div>
                  </div>
                  {!f.addonId && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteFont(f.id)}
                      aria-label={`Delete ${f.name}`}
                      className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md text-[var(--nx-text-muted)] hover:bg-red-50 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
};
