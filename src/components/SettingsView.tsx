import React, { useRef, useState } from 'react';
import {
  ArrowLeft,
  CalendarDays,
  Database,
  FilePenLine,
  Home,
  Palette,
  Quote,
  Sparkles,
  Trash2,
  Type,
  Upload,
  Wrench,
} from 'lucide-react';
import type {
  AddonRecord,
  AnimationEasing,
  AnimationSpeed,
  AppSettings,
  CustomFontRecord,
  HomeToolbarPosition,
  QuoteItem,
  ThemeDefinition,
  TitleAlign,
  ToolbarLayoutAddon,
} from '../types/settings';
import { SYSTEM_FONTS } from '../core/constants';
import { createId } from '../core/dates';
import { db, registerCustomFont } from '../core/db';
import { AddonsPanel } from './AddonsPanel';
import { BackupPanel } from './BackupPanel';
import { PWAInstallCard } from './PWAInstallButton';
import { QuoteManager } from './QuoteManager';
import { ThemeEditor } from './ThemeEditor';
import { ToolbarCustomizer } from './ToolbarCustomizer';

type SettingsSection =
  | 'appearance'
  | 'home'
  | 'editor'
  | 'daily'
  | 'toolbar'
  | 'quotes'
  | 'animations'
  | 'fonts'
  | 'data';

const SECTIONS: { id: SettingsSection; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'appearance', label: 'Appearance', icon: Palette },
  { id: 'home', label: 'Home screen', icon: Home },
  { id: 'editor', label: 'Editor', icon: FilePenLine },
  { id: 'daily', label: 'Daily notes', icon: CalendarDays },
  { id: 'toolbar', label: 'Toolbar', icon: Wrench },
  { id: 'quotes', label: 'Quotes', icon: Quote },
  { id: 'animations', label: 'Animations', icon: Sparkles },
  { id: 'fonts', label: 'Fonts', icon: Type },
  { id: 'data', label: 'Data', icon: Database },
];

interface SettingsViewProps {
  settings: AppSettings;
  themes: ThemeDefinition[];
  quotes: QuoteItem[];
  customFonts: CustomFontRecord[];
  addons: AddonRecord[];
  toolbarLayouts: ToolbarLayoutAddon[];
  onBack: () => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onSelectTheme: (themeId: string) => Promise<void>;
  onSaveTheme: (theme: ThemeDefinition) => Promise<void>;
  onDeleteTheme: (themeId: string) => Promise<void>;
  onSaveQuote: (quote: QuoteItem) => Promise<void>;
  onDeleteQuote: (id: string) => Promise<void>;
  onToggleAddon: (addonId: string, enabled: boolean) => Promise<void>;
  onDataChanged: () => Promise<void>;
  onDailyOrderChange: (order: 'newest' | 'oldest') => Promise<void>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  themes,
  quotes,
  customFonts,
  addons,
  toolbarLayouts,
  onBack,
  onUpdateSettings,
  onSelectTheme,
  onSaveTheme,
  onDeleteTheme,
  onSaveQuote,
  onDeleteQuote,
  onToggleAddon,
  onDataChanged,
  onDailyOrderChange,
}) => {
  const [section, setSection] = useState<SettingsSection>('appearance');
  const [fontError, setFontError] = useState('');
  const [fontMessage, setFontMessage] = useState('');
  const fontInputRef = useRef<HTMLInputElement>(null);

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
      const displayName = file.name.replace(/\.(woff2|ttf)$/i, '').replace(/[_-]+/g, ' ').trim();
      const record: CustomFontRecord = {
        id: createId('font'),
        name: displayName || 'Custom Font',
        format,
        blob: file,
        createdAt: Date.now(),
      };
      await db.fontBlobs.put(record);
      await registerCustomFont(record);
      await onDataChanged();
      setFontMessage(`Loaded font “${record.name}”.`);
    } catch {
      setFontError('Could not load this font file.');
    }
  };

  const handleDeleteFont = async (id: string) => {
    await db.fontBlobs.delete(id);
    await onDataChanged();
  };

  const cardBg = 'rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-4';

  return (
    <div className="nx-view-enter mx-auto w-full max-w-6xl px-4 pb-20 pt-3 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="nx-sticky-bar -mx-4 flex items-center justify-between gap-4 border-b border-[var(--nx-border)] px-4 py-2.5 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--nx-radius)] px-3 py-2 text-sm font-medium text-[var(--nx-text)] hover:bg-[var(--nx-surface-alt)] whitespace-nowrap cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back
          </button>
          <h1
            className="text-lg font-semibold text-[var(--nx-text)]"
            style={{ fontFamily: 'var(--nx-font-display)' }}
          >
            Settings
          </h1>
        </div>
        <span className="text-xs text-[var(--nx-text-muted)] whitespace-nowrap">
          Saves automatically
        </span>
      </div>

      <div className="mt-6 flex flex-col gap-6 lg:flex-row lg:items-start">
        {/* Section Nav (horizontal scroll on mobile, sidebar on desktop) */}
        <nav
          aria-label="Settings sections"
          className="flex gap-1.5 overflow-x-auto pb-1 lg:sticky lg:top-20 lg:w-52 lg:shrink-0 lg:flex-col lg:overflow-visible"
        >
          {SECTIONS.map(({ id, label, icon: Icon }) => {
            const active = section === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setSection(id)}
                className={`nx-transition inline-flex min-h-[44px] items-center gap-2.5 rounded-[var(--nx-radius)] px-3.5 py-2 text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[var(--nx-surface)] text-[var(--nx-accent)] border border-[var(--nx-border)]'
                    : 'text-[var(--nx-text-muted)] border border-transparent hover:bg-[var(--nx-surface-alt)] hover:text-[var(--nx-text)]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                {label}
              </button>
            );
          })}
        </nav>

        {/* Active Section Body */}
        <main className="min-w-0 flex-1 space-y-6">
          {section === 'appearance' && (
            <section className="space-y-4">
              <h2 className="text-base font-semibold text-[var(--nx-text)]">Appearance & Themes</h2>
              <div className={cardBg}>
                <label className="flex min-h-[44px] items-center justify-between gap-4 cursor-pointer">
                  <div>
                    <div className="text-sm font-medium text-[var(--nx-text)]">Immersive mode</div>
                    <div className="text-xs text-[var(--nx-text-muted)]">
                      Hide the Android status bar and draw under it. Turn off to show the status bar and add safe top spacing.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.immersiveMode}
                    onChange={(e) => onUpdateSettings({ immersiveMode: e.target.checked })}
                    className="h-5 w-5 shrink-0 accent-[var(--nx-accent)] cursor-pointer"
                  />
                </label>
              </div>
              <ThemeEditor
                themes={themes}
                activeThemeId={settings.activeThemeId}
                customFonts={customFonts}
                onSelectTheme={onSelectTheme}
                onSaveTheme={onSaveTheme}
                onDeleteTheme={onDeleteTheme}
              />
            </section>
          )}

          {section === 'home' && (
            <section className="space-y-6">
              <h2 className="text-base font-semibold text-[var(--nx-text)]">Home screen</h2>

              {/* Home Buttons Position */}
              <div className={`${cardBg} space-y-3`}>
                <div>
                  <h3 className="text-sm font-semibold text-[var(--nx-text)]">Home buttons position</h3>
                  <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
                    Place New note, Daily, view switcher, Search, and Settings at the top, bottom, or along either side.
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {(
                    [
                      ['top', 'Top'],
                      ['bottom', 'Bottom'],
                      ['left', 'Left side'],
                      ['right', 'Right side'],
                    ] as [HomeToolbarPosition, string][]
                  ).map(([pos, label]) => {
                    const active = (settings.homeToolbarPosition ?? 'top') === pos;
                    return (
                      <button
                        key={pos}
                        type="button"
                        aria-pressed={active}
                        onClick={() => onUpdateSettings({ homeToolbarPosition: pos })}
                        className={`nx-press min-h-[44px] rounded-[var(--nx-radius)] border px-3 py-2 text-sm font-medium cursor-pointer ${
                          active
                            ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                            : 'border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)]'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Title Bar */}
              <div className={`${cardBg} space-y-4`}>
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-sm font-semibold text-[var(--nx-text)]">Title bar</h3>
                  <label className="inline-flex items-center gap-2 text-xs text-[var(--nx-text)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.titleBar.visible}
                      onChange={(e) =>
                        onUpdateSettings({
                          titleBar: { ...settings.titleBar, visible: e.target.checked },
                        })
                      }
                      className="h-4 w-4 accent-[var(--nx-accent)] cursor-pointer"
                    />
                    Show title bar
                  </label>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <label className="block">
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">Title text</span>
                    <input
                      type="text"
                      value={settings.titleBar.text}
                      onChange={(e) =>
                        onUpdateSettings({
                          titleBar: { ...settings.titleBar, text: e.target.value },
                        })
                      }
                      className="mt-1 w-full min-h-[44px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-sm text-[var(--nx-text)]"
                    />
                  </label>

                  <label className="block">
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">Font</span>
                    <select
                      value={settings.titleBar.font}
                      onChange={(e) =>
                        onUpdateSettings({
                          titleBar: { ...settings.titleBar, font: e.target.value },
                        })
                      }
                      className="mt-1 w-full min-h-[44px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)]"
                    >
                      {SYSTEM_FONTS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
                      {customFonts.map((f) => <option key={f.id} value={f.id}>{f.name} (Custom)</option>)}
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">Alignment</span>
                    <select
                      value={settings.titleBar.align}
                      onChange={(e) =>
                        onUpdateSettings({
                          titleBar: { ...settings.titleBar, align: e.target.value as TitleAlign },
                        })
                      }
                      className="mt-1 w-full min-h-[44px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)]"
                    >
                      <option value="left">Left</option>
                      <option value="center">Center</option>
                      <option value="right">Right</option>
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">Color</span>
                    <div className="mt-1 flex items-center gap-2">
                      <input
                        type="color"
                        value={settings.titleBar.color || '#1f1e1b'}
                        onChange={(e) =>
                          onUpdateSettings({
                            titleBar: { ...settings.titleBar, color: e.target.value },
                          })
                        }
                        className="h-11 w-12 rounded border border-[var(--nx-border)] bg-transparent p-0.5 cursor-pointer"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSettings({ titleBar: { ...settings.titleBar, color: '' } })
                        }
                        className="min-h-[44px] px-2 text-xs text-[var(--nx-text-muted)] hover:text-[var(--nx-text)] cursor-pointer"
                      >
                        Auto
                      </button>
                    </div>
                  </label>
                </div>
              </div>

              {/* Card View Customization */}
              <div className={`${cardBg} space-y-4`}>
                <h3 className="text-sm font-semibold text-[var(--nx-text)]">Cards view options</h3>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <label className="block">
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">Card size</span>
                    <select
                      value={settings.cards.size}
                      onChange={(e) =>
                        onUpdateSettings({
                          cards: {
                            ...settings.cards,
                            size: e.target.value as AppSettings['cards']['size'],
                          },
                        })
                      }
                      className="mt-1 w-full min-h-[44px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)]"
                    >
                      <option value="compact">Compact (4 col)</option>
                      <option value="medium">Medium (3 col)</option>
                      <option value="large">Large (2 col)</option>
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">Shadow</span>
                    <select
                      value={settings.cards.shadow}
                      onChange={(e) =>
                        onUpdateSettings({
                          cards: {
                            ...settings.cards,
                            shadow: e.target.value as AppSettings['cards']['shadow'],
                          },
                        })
                      }
                      className="mt-1 w-full min-h-[44px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)]"
                    >
                      <option value="none">None</option>
                      <option value="soft">Soft</option>
                      <option value="lifted">Lifted</option>
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                      Corner radius ({settings.cards.cornerRadius}px)
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={28}
                      value={settings.cards.cornerRadius}
                      onChange={(e) =>
                        onUpdateSettings({
                          cards: { ...settings.cards, cornerRadius: Number(e.target.value) },
                        })
                      }
                      className="mt-2.5 w-full accent-[var(--nx-accent)]"
                    />
                  </label>

                  <label className="block">
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                      Spacing ({settings.cards.spacing}px)
                    </span>
                    <input
                      type="range"
                      min={6}
                      max={32}
                      value={settings.cards.spacing}
                      onChange={(e) =>
                        onUpdateSettings({
                          cards: { ...settings.cards, spacing: Number(e.target.value) },
                        })
                      }
                      className="mt-2.5 w-full accent-[var(--nx-accent)]"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap gap-x-5 gap-y-2 pt-1 text-xs text-[var(--nx-text)]">
                  {(
                    [
                      ['showTitle', 'Show title'],
                      ['showDate', 'Show date'],
                      ['showPreview', 'Show preview'],
                      ['showThumbnail', 'Show thumbnail'],
                      ['useWallpaperBackground', 'Use note wallpaper'],
                    ] as const
                  ).map(([key, label]) => (
                    <label key={key} className="inline-flex min-h-[44px] items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={settings.cards[key]}
                        onChange={(e) =>
                          onUpdateSettings({
                            cards: { ...settings.cards, [key]: e.target.checked },
                          })
                        }
                        className="h-4 w-4 accent-[var(--nx-accent)] cursor-pointer"
                      />
                      {label}
                    </label>
                  ))}
                </div>
              </div>

              {/* List View Customization */}
              <div className={`${cardBg} space-y-4`}>
                <h3 className="text-sm font-semibold text-[var(--nx-text)]">List view options</h3>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <label className="block">
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">Row size</span>
                    <select
                      value={settings.list.rowDensity}
                      onChange={(e) =>
                        onUpdateSettings({
                          list: {
                            ...settings.list,
                            rowDensity: e.target.value as AppSettings['list']['rowDensity'],
                          },
                        })
                      }
                      className="mt-1 w-full min-h-[44px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)]"
                    >
                      <option value="compact">Compact</option>
                      <option value="comfortable">Comfortable</option>
                      <option value="spacious">Spacious</option>
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">Shadow</span>
                    <select
                      value={settings.list.shadow}
                      onChange={(e) =>
                        onUpdateSettings({
                          list: {
                            ...settings.list,
                            shadow: e.target.value as AppSettings['list']['shadow'],
                          },
                        })
                      }
                      className="mt-1 w-full min-h-[44px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)]"
                    >
                      <option value="none">None</option>
                      <option value="soft">Soft</option>
                      <option value="lifted">Lifted</option>
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                      Corner radius ({settings.list.cornerRadius}px)
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={24}
                      value={settings.list.cornerRadius}
                      onChange={(e) =>
                        onUpdateSettings({
                          list: { ...settings.list, cornerRadius: Number(e.target.value) },
                        })
                      }
                      className="mt-2.5 w-full accent-[var(--nx-accent)]"
                    />
                  </label>

                  <label className="block">
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                      Row spacing ({settings.list.spacing}px)
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={24}
                      value={settings.list.spacing}
                      onChange={(e) =>
                        onUpdateSettings({
                          list: { ...settings.list, spacing: Number(e.target.value) },
                        })
                      }
                      className="mt-2.5 w-full accent-[var(--nx-accent)]"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap gap-x-5 gap-y-2 pt-1 text-xs text-[var(--nx-text)]">
                  {(
                    [
                      ['showTitle', 'Show title'],
                      ['showDate', 'Show date'],
                      ['showPreview', 'Show preview'],
                      ['showThumbnail', 'Show thumbnail'],
                      ['useWallpaperBackground', 'Use note wallpaper'],
                    ] as const
                  ).map(([key, label]) => (
                    <label key={key} className="inline-flex min-h-[44px] items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={settings.list[key]}
                        onChange={(e) =>
                          onUpdateSettings({
                            list: { ...settings.list, [key]: e.target.checked },
                          })
                        }
                        className="h-4 w-4 accent-[var(--nx-accent)] cursor-pointer"
                      />
                      {label}
                    </label>
                  ))}
                </div>
              </div>

              {/* Gallery View Customization */}
              <div className={`${cardBg} space-y-4`}>
                <h3 className="text-sm font-semibold text-[var(--nx-text)]">Gallery view options</h3>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <label className="block">
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">Columns</span>
                    <select
                      value={settings.gallery.columns}
                      onChange={(e) =>
                        onUpdateSettings({
                          gallery: {
                            ...settings.gallery,
                            columns: e.target.value as AppSettings['gallery']['columns'],
                          },
                        })
                      }
                      className="mt-1 w-full min-h-[44px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)]"
                    >
                      <option value="auto">Auto (responsive)</option>
                      <option value="2">2 columns</option>
                      <option value="3">3 columns</option>
                      <option value="4">4 columns</option>
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">Tile shape</span>
                    <select
                      value={settings.gallery.aspectRatio}
                      onChange={(e) =>
                        onUpdateSettings({
                          gallery: {
                            ...settings.gallery,
                            aspectRatio: e.target.value as AppSettings['gallery']['aspectRatio'],
                          },
                        })
                      }
                      className="mt-1 w-full min-h-[44px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)]"
                    >
                      <option value="portrait">Portrait (3:4)</option>
                      <option value="tall">Tall (4:5)</option>
                      <option value="square">Square (1:1)</option>
                      <option value="landscape">Landscape (4:3)</option>
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">Image fit</span>
                    <select
                      value={settings.gallery.imageFit}
                      onChange={(e) =>
                        onUpdateSettings({
                          gallery: {
                            ...settings.gallery,
                            imageFit: e.target.value as AppSettings['gallery']['imageFit'],
                          },
                        })
                      }
                      className="mt-1 w-full min-h-[44px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)]"
                    >
                      <option value="cover">Fill tile (crop)</option>
                      <option value="contain">Fit whole image</option>
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">Caption style</span>
                    <select
                      value={settings.gallery.captionPlacement}
                      onChange={(e) =>
                        onUpdateSettings({
                          gallery: {
                            ...settings.gallery,
                            captionPlacement: e.target.value as AppSettings['gallery']['captionPlacement'],
                          },
                        })
                      }
                      className="mt-1 w-full min-h-[44px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)]"
                    >
                      <option value="overlay">Overlay on image</option>
                      <option value="below">Below tile</option>
                      <option value="none">Minimal (none)</option>
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">Shadow</span>
                    <select
                      value={settings.gallery.shadow}
                      onChange={(e) =>
                        onUpdateSettings({
                          gallery: {
                            ...settings.gallery,
                            shadow: e.target.value as AppSettings['gallery']['shadow'],
                          },
                        })
                      }
                      className="mt-1 w-full min-h-[44px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)]"
                    >
                      <option value="none">None</option>
                      <option value="soft">Soft</option>
                      <option value="lifted">Lifted</option>
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                      Corner radius ({settings.gallery.cornerRadius}px)
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={28}
                      value={settings.gallery.cornerRadius}
                      onChange={(e) =>
                        onUpdateSettings({
                          gallery: { ...settings.gallery, cornerRadius: Number(e.target.value) },
                        })
                      }
                      className="mt-2.5 w-full accent-[var(--nx-accent)]"
                    />
                  </label>

                  <label className="block sm:col-span-2">
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                      Spacing ({settings.gallery.spacing}px)
                    </span>
                    <input
                      type="range"
                      min={4}
                      max={28}
                      value={settings.gallery.spacing}
                      onChange={(e) =>
                        onUpdateSettings({
                          gallery: { ...settings.gallery, spacing: Number(e.target.value) },
                        })
                      }
                      className="mt-2.5 w-full accent-[var(--nx-accent)]"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap gap-x-5 gap-y-2 pt-1 text-xs text-[var(--nx-text)]">
                  {(
                    [
                      ['showDate', 'Show date'],
                      ['showPreview', 'Show preview'],
                      ['useWallpaperBackground', 'Use note wallpaper'],
                    ] as const
                  ).map(([key, label]) => (
                    <label key={key} className="inline-flex min-h-[44px] items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={settings.gallery[key]}
                        onChange={(e) =>
                          onUpdateSettings({
                            gallery: { ...settings.gallery, [key]: e.target.checked },
                          })
                        }
                        className="h-4 w-4 accent-[var(--nx-accent)] cursor-pointer"
                      />
                      {label}
                    </label>
                  ))}
                </div>
              </div>
            </section>
          )}

          {section === 'editor' && (
            <section className="space-y-4">
              <h2 className="text-base font-semibold text-[var(--nx-text)]">Editor</h2>
              <div className={`${cardBg} grid grid-cols-1 gap-4 sm:grid-cols-2`}>
                <label className="block">
                  <span className="text-xs font-medium text-[var(--nx-text-muted)]">Editor font</span>
                  <select
                    value={settings.editorFont}
                    onChange={(e) => onUpdateSettings({ editorFont: e.target.value })}
                    className="mt-1 w-full min-h-[44px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-sm text-[var(--nx-text)]"
                  >
                    {SYSTEM_FONTS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
                    {customFonts.map((f) => <option key={f.id} value={f.id}>{f.name} (Custom)</option>)}
                  </select>
                </label>

                <label className="block">
                  <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                    Text size ({settings.editorFontSize}px)
                  </span>
                  <input
                    type="range"
                    min={13}
                    max={24}
                    value={settings.editorFontSize}
                    onChange={(e) => onUpdateSettings({ editorFontSize: Number(e.target.value) })}
                    className="mt-3 w-full accent-[var(--nx-accent)]"
                  />
                </label>
              </div>
              <p className="text-xs text-[var(--nx-text-muted)] leading-relaxed">
                Notes autosave to IndexedDB ~500 ms after your last edit. Use Ctrl+Z and Ctrl+Y (or Ctrl+Shift+Z) for grouped undo and redo.
              </p>
            </section>
          )}

          {section === 'daily' && (
            <section className="space-y-4">
              <h2 className="text-base font-semibold text-[var(--nx-text)]">Daily notes</h2>
              <div className={`${cardBg} space-y-4`}>
                <div className="space-y-2">
                  <span className="text-xs font-medium text-[var(--nx-text-muted)]">Mode</span>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => onUpdateSettings({ dailyMode: 'box' })}
                      className={`rounded-[var(--nx-radius)] border p-3.5 text-left cursor-pointer nx-transition ${
                        settings.dailyMode === 'box'
                          ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)]'
                          : 'border-[var(--nx-border)] bg-[var(--nx-bg)]'
                      }`}
                    >
                      <div className="text-sm font-semibold text-[var(--nx-text)]">Daily box mode</div>
                      <div className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
                        One note called “Daily Log” with a new dated box each day.
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => onUpdateSettings({ dailyMode: 'note' })}
                      className={`rounded-[var(--nx-radius)] border p-3.5 text-left cursor-pointer nx-transition ${
                        settings.dailyMode === 'note'
                          ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)]'
                          : 'border-[var(--nx-border)] bg-[var(--nx-bg)]'
                      }`}
                    >
                      <div className="text-sm font-semibold text-[var(--nx-text)]">Daily note mode</div>
                      <div className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
                        Separate note per day, grouped by month on the home screen.
                      </div>
                    </button>
                  </div>
                </div>

                {settings.dailyMode === 'box' && (
                  <label className="block max-w-xs">
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                      Daily Log box order
                    </span>
                    <select
                      value={settings.dailyBoxOrder}
                      onChange={(e) => {
                        const order = e.target.value as 'newest' | 'oldest';
                        onDailyOrderChange(order);
                      }}
                      className="mt-1 w-full min-h-[44px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-sm text-[var(--nx-text)]"
                    >
                      <option value="newest">Newest day first</option>
                      <option value="oldest">Oldest day first</option>
                    </select>
                  </label>
                )}

                <label className="flex items-center justify-between gap-3 pt-1 cursor-pointer">
                  <div>
                    <div className="text-sm font-medium text-[var(--nx-text)]">
                      Create today’s entry automatically on launch
                    </div>
                    <div className="text-xs text-[var(--nx-text-muted)]">
                      When off, today’s entry is created when you tap Daily.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.dailyAutoCreate}
                    onChange={(e) => onUpdateSettings({ dailyAutoCreate: e.target.checked })}
                    className="h-5 w-5 accent-[var(--nx-accent)] cursor-pointer"
                  />
                </label>
              </div>
            </section>
          )}

          {section === 'toolbar' && (
            <section className="space-y-4">
              <h2 className="text-base font-semibold text-[var(--nx-text)]">Toolbar customization</h2>
              <ToolbarCustomizer
                homeConfig={settings.toolbarHome}
                editorConfig={settings.toolbarEditor}
                addonLayouts={toolbarLayouts}
                onChangeHome={(toolbarHome) => onUpdateSettings({ toolbarHome })}
                onChangeEditor={(toolbarEditor) => onUpdateSettings({ toolbarEditor })}
              />
            </section>
          )}

          {section === 'quotes' && (
            <section className="space-y-4">
              <h2 className="text-base font-semibold text-[var(--nx-text)]">Quotes</h2>
              <QuoteManager
                quotes={quotes}
                settings={settings.quotes}
                onUpdateSettings={(nextQuotes) => onUpdateSettings({ quotes: nextQuotes })}
                onSaveQuote={onSaveQuote}
                onDeleteQuote={onDeleteQuote}
              />
            </section>
          )}

          {section === 'animations' && (
            <section className="space-y-4">
              <h2 className="text-base font-semibold text-[var(--nx-text)]">Animations</h2>
              <div className={`${cardBg} grid grid-cols-1 gap-4 sm:grid-cols-2`}>
                <label className="block">
                  <span className="text-xs font-medium text-[var(--nx-text-muted)]">Speed</span>
                  <select
                    value={settings.animation.speed}
                    onChange={(e) =>
                      onUpdateSettings({
                        animation: {
                          ...settings.animation,
                          speed: e.target.value as AnimationSpeed,
                        },
                      })
                    }
                    className="mt-1 w-full min-h-[44px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-sm text-[var(--nx-text)]"
                  >
                    <option value="slow">Slow</option>
                    <option value="normal">Normal</option>
                    <option value="fast">Fast</option>
                    <option value="off">Off</option>
                  </select>
                </label>

                <label className="block">
                  <span className="text-xs font-medium text-[var(--nx-text-muted)]">Easing</span>
                  <select
                    value={settings.animation.easing}
                    onChange={(e) =>
                      onUpdateSettings({
                        animation: {
                          ...settings.animation,
                          easing: e.target.value as AnimationEasing,
                        },
                      })
                    }
                    className="mt-1 w-full min-h-[44px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-sm text-[var(--nx-text)]"
                  >
                    <option value="ease-out">Calm ease-out</option>
                    <option value="smooth">Smooth ease-in-out</option>
                    <option value="snappy">Snappy</option>
                    <option value="linear">Linear</option>
                  </select>
                </label>

                <label className="flex items-center justify-between gap-3 sm:col-span-2 cursor-pointer">
                  <div>
                    <div className="text-sm font-medium text-[var(--nx-text)]">
                      Respect system reduced-motion preference
                    </div>
                    <div className="text-xs text-[var(--nx-text-muted)]">
                      Disables motion automatically when your device prefers reduced motion.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.animation.respectReducedMotion}
                    onChange={(e) =>
                      onUpdateSettings({
                        animation: {
                          ...settings.animation,
                          respectReducedMotion: e.target.checked,
                        },
                      })
                    }
                    className="h-5 w-5 accent-[var(--nx-accent)] cursor-pointer"
                  />
                </label>
              </div>
            </section>
          )}

          {section === 'fonts' && (
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-[var(--nx-text)]">Custom fonts</h2>
                  <p className="text-xs text-[var(--nx-text-muted)]">
                    Import <code className="font-mono">.ttf</code> or <code className="font-mono">.woff2</code> files stored locally in IndexedDB and loaded via the FontFace API.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => fontInputRef.current?.click()}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--nx-radius)] bg-[var(--nx-accent)] px-4 py-2 text-sm font-medium text-[var(--nx-accent-contrast)] cursor-pointer"
                >
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  Import font
                </button>
                <input ref={fontInputRef} type="file" accept=".ttf,.woff2" className="hidden" onChange={handleFontUpload} />
              </div>

              {fontError && <p className="text-xs text-red-600" role="alert">{fontError}</p>}
              {fontMessage && <p className="text-xs text-[var(--nx-accent)]">{fontMessage}</p>}

              {customFonts.length === 0 ? (
                <div className="rounded-[var(--nx-radius)] border border-dashed border-[var(--nx-border)] p-8 text-center text-sm text-[var(--nx-text-muted)]">
                  No custom fonts imported yet. Local system fonts are active by default with zero network calls.
                </div>
              ) : (
                <ul className="divide-y divide-[var(--nx-border)] rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)]">
                  {customFonts.map((f) => (
                    <li key={f.id} className="flex items-center justify-between gap-3 p-4">
                      <div>
                        <div className="text-base text-[var(--nx-text)]" style={{ fontFamily: `"${f.id}"` }}>
                          {f.name}
                        </div>
                        <div className="text-xs text-[var(--nx-text-muted)]">
                          {f.format.toUpperCase()} · {Math.round(f.blob.size / 1024)} KB
                          {f.addonId ? ' · Addon' : ''}
                        </div>
                      </div>
                      {!f.addonId && (
                        <button
                          type="button"
                          onClick={() => handleDeleteFont(f.id)}
                          aria-label={`Delete ${f.name}`}
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-md text-[var(--nx-text-muted)] hover:bg-red-50 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {section === 'data' && (
            <section className="space-y-6">
              <h2 className="text-base font-semibold text-[var(--nx-text)]">Data, install, addons & backups</h2>
              <div className={cardBg}>
                <PWAInstallCard />
              </div>
              <div className={cardBg}>
                <BackupPanel onRestored={onDataChanged} />
              </div>
              <div className={cardBg}>
                <AddonsPanel
                  addons={addons}
                  onToggleAddon={onToggleAddon}
                  onAddonsChanged={onDataChanged}
                />
              </div>
            </section>
          )}
        </main>
      </div>
    </div>
  );
};

export default SettingsView;
