import React, { useState } from 'react';
import { Check, Folder, Palette, Play, Type } from 'lucide-react';
import { SYSTEM_FONTS } from '../editor/syntax';
import {
  DEFAULT_HOME_CUSTOMIZATION,
  DEFAULT_LIGHTBOX_GESTURES,
  DEFAULT_OPENING_ANIMATION,
  DEFAULT_READER_TYPOGRAPHY,
} from '../storage/defaults';
import { FontsAndTextStudio } from './FontsAndTextStudio';
import { ThemeEditor } from './ThemeEditor';
import { WidgetsManagerPanel } from './WidgetsSystem';
import { triggerHaptic } from './utils';
import {
  ADVANCED_LAYOUT_PRESETS,
  ADVANCED_MOTION_PRESETS,
  ADVANCED_READING_PRESETS,
  buildNormalHomeLayoutPatch,
  detectActiveLayoutPresetId,
  detectActiveMotionPresetId,
  detectActiveReadingPresetId,
  detectNormalHomeLayoutId,
  HOME_LAYOUT_PRESETS,
  NORMAL_THEME_PRESETS,
  type NormalHomeLayoutId,
  type PresetOption,
} from './userProfiles';
import type {
  AppSettings,
  CustomFontRecord,
  HomeToolbarPosition,
  OpeningAnimationStyle,
  ThemeDefinition,
} from '../types/settings';

const CARD_CLASS = 'nx-surface-card rounded-[var(--nx-radius)] p-4';

function HomeLayoutMiniPreview({ id }: { id: NormalHomeLayoutId }) {
  if (id === 'simple-cards') {
    return (
      <div className="grid grid-cols-2 gap-1.5" aria-hidden="true">
        {[1, 2, 3, 4].map((n) => (
          <div
            key={n}
            className="space-y-1 rounded border border-[var(--nx-border)] bg-[var(--nx-surface)] p-1.5"
          >
            <div className="h-1.5 w-2/3 rounded-full bg-[var(--nx-text)]/45" />
            <div className="h-1 w-full rounded-full bg-[var(--nx-text-muted)]/30" />
          </div>
        ))}
      </div>
    );
  }
  if (id === 'minimal-focus') {
    return (
      <div className="space-y-1.5" aria-hidden="true">
        {[1, 2, 3].map((n) => (
          <div
            key={n}
            className="flex items-center justify-between border-b border-[var(--nx-border)] pb-1"
          >
            <div className="h-1.5 w-1/2 rounded-full bg-[var(--nx-text)]/45" />
            <div className="h-1 w-6 rounded-full bg-[var(--nx-text-muted)]/30" />
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className="space-y-1.5" aria-hidden="true">
      {[1, 2, 3].map((n) => (
        <div
          key={n}
          className="space-y-1 rounded border border-[var(--nx-border)] bg-[var(--nx-surface)] px-2 py-1.5"
        >
          <div className="h-1.5 w-1/2 rounded-full bg-[var(--nx-text)]/45" />
          <div className="h-1 w-5/6 rounded-full bg-[var(--nx-text-muted)]/30" />
        </div>
      ))}
    </div>
  );
}

function PresetCardGrid({
  presets,
  activeId,
  onSelect,
  columns = 'sm:grid-cols-2',
}: {
  presets: PresetOption[];
  activeId: string | null;
  onSelect: (preset: PresetOption) => void;
  columns?: string;
}) {
  return (
    <div className={`grid grid-cols-1 gap-3 ${columns}`}>
      {presets.map((preset) => {
        const active = activeId === preset.id;
        return (
          <button
            key={preset.id}
            type="button"
            aria-pressed={active}
            onClick={() => {
              triggerHaptic('tap');
              onSelect(preset);
            }}
            className={`nx-press flex min-h-[78px] flex-col justify-between rounded-[var(--nx-radius)] border p-3.5 text-left transition-all cursor-pointer ${
              active
                ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] ring-1 ring-[var(--nx-accent)]'
                : 'border-[var(--nx-border)] bg-[var(--nx-bg)] hover:border-[var(--nx-text-muted)]'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-sm font-semibold text-[var(--nx-text)]">{preset.label}</div>
                <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">{preset.description}</p>
              </div>
              <span
                className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                  active
                    ? 'border-[var(--nx-accent)] bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)]'
                    : 'border-[var(--nx-border)]'
                }`}
                aria-hidden="true"
              >
                {active && <Check size={12} strokeWidth={2.6} />}
              </span>
            </div>
            {preset.previewColors && (
              <div className="mt-3 flex items-center gap-1.5" aria-hidden="true">
                {preset.previewColors.map((color, idx) => (
                  <span
                    key={`${preset.id}-${idx}`}
                    className="h-4 flex-1 rounded border border-black/10"
                    style={{ backgroundColor: color }}
                  />
                ))}
              </div>
            )}
          </button>
        );
      })}
    </div>
  );
}

interface NormalSectionPanelProps {
  section: string;
  initialSubTab?: string;
  settings: AppSettings;
  themes: ThemeDefinition[];
  customFonts?: CustomFontRecord[];
  onUpdateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onSelectTheme: (themeId: string, extraPatch?: Partial<AppSettings>) => Promise<void>;
}

export const NormalSectionPanel: React.FC<NormalSectionPanelProps> = ({
  section,
  initialSubTab,
  settings,
  themes,
  customFonts = [],
  onUpdateSettings,
  onSelectTheme,
}) => {
  const [toneFilter, setToneFilter] = React.useState<'all' | 'light' | 'dark'>('all');
  const [normalLookTab, setNormalLookTab] = React.useState<'themes' | 'fonts'>(
    initialSubTab === 'fonts' ? 'fonts' : 'themes',
  );
  const [normalHomeTab, setNormalHomeTab] = React.useState<'layout' | 'widgets'>(
    initialSubTab === 'widgets' ? 'widgets' : 'layout',
  );

  React.useEffect(() => {
    if (initialSubTab === 'fonts' || initialSubTab === 'themes') {
      setNormalLookTab(initialSubTab);
    }
    if (initialSubTab === 'widgets' || initialSubTab === 'layout') {
      setNormalHomeTab(initialSubTab);
    }
  }, [initialSubTab]);

  if (section === 'appearance') {
    const activeThemePreset =
      NORMAL_THEME_PRESETS.find((p) => p.patch.activeThemeId === settings.activeThemeId)?.id ??
      null;
    const filteredPresets = NORMAL_THEME_PRESETS.filter(
      (p) => toneFilter === 'all' || p.tone === toneFilter,
    );
    const opening = settings.openingAnimation ?? DEFAULT_OPENING_ANIMATION;
    const customThemes = themes.filter((t) => !t.builtIn);

    return (
      <section key="normal-appearance" className="nx-tab-enter space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[var(--nx-text)]">Look</h2>
            <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
              Choose a theme, customize fonts and text labels, and adjust feel.
            </p>
          </div>
          {normalLookTab === 'themes' && (
            <div
              role="group"
              aria-label="Filter themes by tone"
              className="inline-flex items-center rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-0.5"
            >
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'light', label: 'Light' },
                { id: 'dark', label: 'Dark' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={toneFilter === opt.id}
                onClick={() => {
                  triggerHaptic('tick');
                  setToneFilter(opt.id);
                }}
                className={`nx-press min-h-[34px] rounded-[calc(var(--nx-radius)-3px)] px-3 text-xs font-medium cursor-pointer ${
                  toneFilter === opt.id
                    ? 'bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)]'
                    : 'text-[var(--nx-text-muted)] hover:text-[var(--nx-text)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          )}
        </div>

        <div
          role="tablist"
          aria-label="Look sections"
          className="inline-flex w-full sm:w-auto items-center gap-1 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-1"
        >
          {(
            [
              { id: 'themes', label: 'Themes' },
              { id: 'fonts', label: 'Fonts & Text' },
            ] as const
          ).map((tab) => {
            const active = normalLookTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  triggerHaptic('tick');
                  setNormalLookTab(tab.id);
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

        {normalLookTab === 'fonts' ? (
          <FontsAndTextStudio
            settings={settings}
            customFonts={customFonts}
            showCustomFontImport={false}
            onUpdateSettings={onUpdateSettings}
          />
        ) : (
        <>
        <div className={CARD_CLASS}>
          <PresetCardGrid
            presets={filteredPresets}
            activeId={activeThemePreset}
            onSelect={(preset) => {
              const { activeThemeId, ...rest } = preset.patch;
              if (activeThemeId) {
                void onSelectTheme(activeThemeId, rest);
              } else if (Object.keys(rest).length > 0) {
                void onUpdateSettings(rest);
              }
            }}
          />

          {customThemes.length > 0 && (
            <div className="mt-4 border-t border-[var(--nx-border)] pt-3">
              <p className="mb-2 text-xs font-medium text-[var(--nx-text-muted)]">Saved custom themes</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {customThemes.map((t) => {
                  const active = settings.activeThemeId === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        triggerHaptic('tap');
                        void onSelectTheme(t.id, {
                          appSurface: 'solid-paper',
                          noteSurface: 'solid-paper',
                          blurStyle: 'none',
                        });
                      }}
                      className={`nx-press min-h-[54px] rounded-[var(--nx-radius)] border p-2.5 text-left cursor-pointer ${
                        active
                          ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] ring-1 ring-[var(--nx-accent)]'
                          : 'border-[var(--nx-border)] bg-[var(--nx-bg)]'
                      }`}
                    >
                      <div className="mb-1.5 flex gap-1" aria-hidden="true">
                        <span className="h-3 flex-1 rounded-sm" style={{ backgroundColor: t.colors.background }} />
                        <span className="h-3 flex-1 rounded-sm" style={{ backgroundColor: t.colors.accent }} />
                      </div>
                      <div className="truncate text-xs font-medium text-[var(--nx-text)]">{t.name}</div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className={`${CARD_CLASS} divide-y divide-[var(--nx-border)]`}>
          <label className="flex min-h-[52px] cursor-pointer items-center justify-between gap-3 pb-3">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]">
                <Play className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <div className="text-sm font-medium text-[var(--nx-text)]">Opening logo splash</div>
                <div className="text-xs text-[var(--nx-text-muted)]">
                  Play the animated TUKRO logo reveal on launch.
                </div>
              </div>
            </div>
            <input
              type="checkbox"
              checked={opening.style !== 'none'}
              onChange={(e) =>
                void onUpdateSettings({
                  openingAnimation: {
                    ...opening,
                    style: e.target.checked ? 'morph-icon' : 'none',
                  },
                })
              }
              className="h-5 w-5 shrink-0 accent-[var(--nx-accent)]"
            />
          </label>
          <label className="flex min-h-[52px] cursor-pointer items-center justify-between gap-3 pt-3">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]">
                <Palette className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <div className="text-sm font-medium text-[var(--nx-text)]">Tactile haptics</div>
                <div className="text-xs text-[var(--nx-text-muted)]">
                  Subtle vibration feedback when tapping buttons or toggles.
                </div>
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.hapticsEnabled ?? true}
              onChange={(e) => void onUpdateSettings({ hapticsEnabled: e.target.checked })}
              className="h-5 w-5 shrink-0 accent-[var(--nx-accent)]"
            />
          </label>
        </div>
        </>
        )}
      </section>
    );
  }

  if (section === 'fonts') {
    const activeFont = settings.editorFont || 'system-sans';
    const fontOptions = [
      ...SYSTEM_FONTS.map((f) => ({ id: f.id, label: f.label, stack: f.stack })),
      ...customFonts.map((f) => ({
        id: f.id,
        label: `${f.name} (Custom)`,
        stack: `"${f.id}", ui-sans-serif, system-ui, sans-serif`,
      })),
    ];
    const activeStack =
      fontOptions.find((f) => f.id === activeFont)?.stack ?? SYSTEM_FONTS[0].stack;

    return (
      <section key="normal-fonts" className="nx-tab-enter space-y-4">
        <div>
          <h2 className="text-base font-semibold text-[var(--nx-text)]">Fonts &amp; text size</h2>
          <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
            Pick a writing typeface and base size used across your notes.
          </p>
        </div>

        <div className={`${CARD_CLASS} space-y-4`}>
          <div className="rounded-[calc(var(--nx-radius)-2px)] border border-[var(--nx-border)] bg-[var(--nx-bg)] p-3.5">
            <p className="text-[11px] font-medium text-[var(--nx-text-muted)]">Preview</p>
            <p
              className="mt-1 leading-relaxed text-[var(--nx-text)]"
              style={{ fontFamily: activeStack, fontSize: `${settings.editorFontSize}px` }}
            >
              Quiet focus on clean thoughts—organized locally on your device.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {fontOptions.map((font) => {
              const active = activeFont === font.id;
              return (
                <button
                  key={font.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    triggerHaptic('tick');
                    void onUpdateSettings({ editorFont: font.id });
                  }}
                  className={`nx-press flex min-h-[54px] items-center justify-between gap-2 rounded-[var(--nx-radius)] border px-3 py-2 text-left cursor-pointer ${
                    active
                      ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] ring-1 ring-[var(--nx-accent)]'
                      : 'border-[var(--nx-border)] bg-[var(--nx-bg)] hover:border-[var(--nx-text-muted)]'
                  }`}
                >
                  <span
                    className="truncate text-sm font-medium text-[var(--nx-text)]"
                    style={{ fontFamily: font.stack }}
                  >
                    {font.label}
                  </span>
                  {active && <Check size={14} className="shrink-0 text-[var(--nx-accent)]" />}
                </button>
              );
            })}
          </div>

          <div className="border-t border-[var(--nx-border)] pt-3">
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className="font-medium text-[var(--nx-text-muted)]">Base note font size</span>
              <span className="font-semibold text-[var(--nx-text)] tabular-nums">
                {settings.editorFontSize}px
              </span>
            </div>
            <input
              type="range"
              min={13}
              max={22}
              step={1}
              value={Math.min(22, Math.max(13, settings.editorFontSize))}
              onChange={(e) => void onUpdateSettings({ editorFontSize: Number(e.target.value) })}
              className="w-full accent-[var(--nx-accent)]"
            />
          </div>
        </div>
      </section>
    );
  }

  if (section === 'home') {
    const activeLayoutId = detectNormalHomeLayoutId(settings);
    const hc = settings.homeCustomization ?? DEFAULT_HOME_CUSTOMIZATION;
    const isCardView = settings.homeView === 'cards';
    const currentViewOpts = isCardView ? settings.cards : settings.list;
    const updateHC = (patch: Partial<typeof hc>) =>
      void onUpdateSettings({ homeCustomization: { ...hc, ...patch } });

    return (
      <section key="normal-home" className="nx-tab-enter space-y-5">
        <div>
          <h2 className="text-base font-semibold text-[var(--nx-text)]">Home</h2>
          <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
            Choose how your notes appear and add optional Home screen widgets.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Home settings tabs"
          className="inline-flex w-full sm:w-auto items-center gap-1 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-1"
        >
          {(
            [
              { id: 'layout', label: 'Layout & Features' },
              { id: 'widgets', label: 'Widgets' },
            ] as const
          ).map((tab) => {
            const active = normalHomeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  triggerHaptic('tick');
                  setNormalHomeTab(tab.id);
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

        {normalHomeTab === 'widgets' ? (
          <WidgetsManagerPanel
            settings={settings}
            activeTheme={themes.find((t) => t.id === settings.activeThemeId)}
            onUpdateSettings={onUpdateSettings}
          />
        ) : (
        <>
        <div className={`${CARD_CLASS} grid grid-cols-1 gap-3 sm:grid-cols-3`}>
          {HOME_LAYOUT_PRESETS.map((preset) => {
            const active = activeLayoutId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  triggerHaptic('tap');
                  void onUpdateSettings(buildNormalHomeLayoutPatch(preset.id, hc));
                }}
                className={`nx-press flex flex-col justify-between gap-3 rounded-[var(--nx-radius)] border p-3.5 text-left transition-all cursor-pointer ${
                  active
                    ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] ring-1 ring-[var(--nx-accent)]'
                    : 'border-[var(--nx-border)] bg-[var(--nx-bg)] hover:border-[var(--nx-text-muted)]'
                }`}
              >
                <HomeLayoutMiniPreview id={preset.id} />
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[var(--nx-text)]">{preset.label}</div>
                    <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">{preset.description}</p>
                  </div>
                  <span
                    className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                      active
                        ? 'border-[var(--nx-accent)] bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)]'
                        : 'border-[var(--nx-border)]'
                    }`}
                    aria-hidden="true"
                  >
                    {active && <Check size={12} strokeWidth={2.6} />}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        <div className={`${CARD_CLASS} space-y-1`}>
          <div className="pb-2">
            <h3 className="text-sm font-semibold text-[var(--nx-text)]">Optional Home features</h3>
            <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
              Everything stays tucked in the ··· menu unless you turn it on here.
            </p>
          </div>
          <div className="divide-y divide-[var(--nx-border)]">
            <label className="flex min-h-[48px] cursor-pointer items-center justify-between gap-3 py-2.5">
              <div>
                <div className="text-sm font-medium text-[var(--nx-text)]">Quick shortcuts row</div>
                <div className="text-xs text-[var(--nx-text-muted)]">
                  Keep Quick note, Daily, Templates &amp; Filters under the search bar.
                </div>
              </div>
              <input
                type="checkbox"
                checked={Boolean(hc.showQuickShortcuts)}
                onChange={(e) => updateHC({ showQuickShortcuts: e.target.checked })}
                className="h-5 w-5 shrink-0 accent-[var(--nx-accent)]"
              />
            </label>

            <label className="flex min-h-[48px] cursor-pointer items-center justify-between gap-3 py-2.5">
              <div>
                <div className="text-sm font-medium text-[var(--nx-text)]">Show folders bar</div>
                <div className="text-xs text-[var(--nx-text-muted)]">Filter notes by folder right on Home.</div>
              </div>
              <input
                type="checkbox"
                checked={hc.showFolders}
                onChange={(e) => updateHC({ showFolders: e.target.checked })}
                className="h-5 w-5 shrink-0 accent-[var(--nx-accent)]"
              />
            </label>

            <label className="flex min-h-[48px] cursor-pointer items-center justify-between gap-3 py-2.5">
              <div>
                <div className="text-sm font-medium text-[var(--nx-text)]">Show note previews</div>
                <div className="text-xs text-[var(--nx-text-muted)]">Display a short snippet under each note title.</div>
              </div>
              <input
                type="checkbox"
                checked={!hc.minimalFocus && currentViewOpts.showPreview}
                onChange={(e) => {
                  const checked = e.target.checked;
                  void onUpdateSettings({
                    ...(isCardView
                      ? { cards: { ...settings.cards, showPreview: checked } }
                      : { list: { ...settings.list, showPreview: checked } }),
                    homeCustomization: {
                      ...hc,
                      minimalFocus: checked ? false : hc.minimalFocus,
                    },
                  });
                }}
                className="h-5 w-5 shrink-0 accent-[var(--nx-accent)]"
              />
            </label>

            <label className="flex min-h-[48px] cursor-pointer items-center justify-between gap-3 py-2.5">
              <div>
                <div className="text-sm font-medium text-[var(--nx-text)]">Show greeting &amp; date</div>
                <div className="text-xs text-[var(--nx-text-muted)]">Show a friendly greeting banner above your notes.</div>
              </div>
              <input
                type="checkbox"
                checked={Boolean(hc.showGreeting)}
                onChange={(e) => updateHC({ showGreeting: e.target.checked })}
                className="h-5 w-5 shrink-0 accent-[var(--nx-accent)]"
              />
            </label>

            <label className="flex min-h-[48px] cursor-pointer items-center justify-between gap-3 py-2.5">
              <div>
                <div className="text-sm font-medium text-[var(--nx-text)]">Show daily quote</div>
                <div className="text-xs text-[var(--nx-text-muted)]">Display a calm inspiration quote on Home.</div>
              </div>
              <input
                type="checkbox"
                checked={Boolean(hc.showQuoteOnHome)}
                onChange={(e) =>
                  void onUpdateSettings({
                    homeCustomization: { ...hc, showQuoteOnHome: e.target.checked },
                    quotes: { ...settings.quotes, enabled: e.target.checked || settings.quotes.enabled },
                  })
                }
                className="h-5 w-5 shrink-0 accent-[var(--nx-accent)]"
              />
            </label>

            <label className="flex min-h-[48px] cursor-pointer items-center justify-between gap-3 py-2.5">
              <div>
                <div className="text-sm font-medium text-[var(--nx-text)]">Continue writing card</div>
                <div className="text-xs text-[var(--nx-text-muted)]">Highlight your most recently edited note at the top.</div>
              </div>
              <input
                type="checkbox"
                checked={Boolean(hc.showContinueCard)}
                onChange={(e) => updateHC({ showContinueCard: e.target.checked })}
                className="h-5 w-5 shrink-0 accent-[var(--nx-accent)]"
              />
            </label>

            <label className="flex min-h-[48px] cursor-pointer items-center justify-between gap-3 py-2.5">
              <div>
                <div className="text-sm font-medium text-[var(--nx-text)]">Daily setup prompt</div>
                <div className="text-xs text-[var(--nx-text-muted)]">
                  Show the daily journaling mode banner until you pick one.
                </div>
              </div>
              <input
                type="checkbox"
                checked={Boolean(hc.showDailySetupPrompt)}
                onChange={(e) => updateHC({ showDailySetupPrompt: e.target.checked })}
                className="h-5 w-5 shrink-0 accent-[var(--nx-accent)]"
              />
            </label>
          </div>
        </div>

        <div className={`${CARD_CLASS} grid grid-cols-1 gap-4 sm:grid-cols-2`}>
          <label className="block">
            <span className="text-xs font-medium text-[var(--nx-text-muted)]">
              When opening a note
            </span>
            <select
              value={settings.defaultNoteMode}
              onChange={(e) =>
                void onUpdateSettings({
                  defaultNoteMode: e.target.value as AppSettings['defaultNoteMode'],
                })
              }
              className="mt-1 min-h-[44px] w-full rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-sm text-[var(--nx-text)]"
            >
              <option value="read-non-empty">Open in reading mode</option>
              <option value="always-edit">Open straight in edit mode</option>
            </select>
          </label>

          <label className="block">
            <span className="text-xs font-medium text-[var(--nx-text-muted)]">
              Daily notes mode
            </span>
            <select
              value={settings.dailyMode ?? 'off'}
              onChange={(e) =>
                void onUpdateSettings({
                  dailyMode:
                    e.target.value === 'off'
                      ? null
                      : (e.target.value as 'box' | 'note'),
                })
              }
              className="mt-1 min-h-[44px] w-full rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-sm text-[var(--nx-text)]"
            >
              <option value="off">Not set</option>
              <option value="box">Daily Log Box (one running journal)</option>
              <option value="note">Daily Note (fresh note each day)</option>
            </select>
          </label>
        </div>
        </>
        )}
      </section>
    );
  }

  if (section === 'reading') {
    const typo = settings.readerTypography ?? DEFAULT_READER_TYPOGRAPHY;
    const isCompact = typo.lineHeight <= 1.55;
    const scrollCfg = settings.scrollAnimation;
    return (
      <section key="normal-reading" className="nx-tab-enter space-y-4">
        <div>
          <h2 className="text-base font-semibold text-[var(--nx-text)]">Reading size &amp; spacing</h2>
          <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
            Tune text size, column measure, and comfortable spacing.
          </p>
        </div>
        <div className={`${CARD_CLASS} space-y-5`}>
          <div>
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className="font-medium text-[var(--nx-text-muted)]">Text size</span>
              <span className="font-semibold text-[var(--nx-text)] tabular-nums">
                {settings.editorFontSize}px
              </span>
            </div>
            <input
              type="range"
              min={13}
              max={22}
              step={1}
              value={Math.min(22, Math.max(13, settings.editorFontSize))}
              onChange={(e) => void onUpdateSettings({ editorFontSize: Number(e.target.value) })}
              className="w-full accent-[var(--nx-accent)]"
            />
          </div>

          <div>
            <p className="mb-2 text-xs font-medium text-[var(--nx-text-muted)]">Line spacing</p>
            <div className="grid grid-cols-2 gap-2.5">
              {[
                { label: 'Comfortable', active: !isCompact, lineHeight: 1.65 },
                { label: 'Compact', active: isCompact, lineHeight: 1.48 },
              ].map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  aria-pressed={opt.active}
                  onClick={() => {
                    triggerHaptic('tick');
                    void onUpdateSettings({
                      readerTypography: { ...typo, lineHeight: opt.lineHeight },
                    });
                  }}
                  className={`nx-press min-h-[44px] rounded-[var(--nx-radius)] border px-3 text-sm font-medium cursor-pointer ${
                    opt.active
                      ? 'border-[var(--nx-accent)] bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)]'
                      : 'border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="mb-2 text-xs font-medium text-[var(--nx-text-muted)]">Column width</p>
            <div className="grid grid-cols-3 gap-2">
              {(['narrow', 'balanced', 'wide'] as const).map((w) => {
                const active = (typo.pageWidth ?? 'balanced') === w;
                return (
                  <button
                    key={w}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      triggerHaptic('tick');
                      void onUpdateSettings({
                        readerTypography: { ...typo, pageWidth: w },
                      });
                    }}
                    className={`nx-press min-h-[44px] rounded-[var(--nx-radius)] border px-2 text-xs font-medium capitalize cursor-pointer ${
                      active
                        ? 'border-[var(--nx-accent)] bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)]'
                        : 'border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)]'
                    }`}
                  >
                    {w}
                  </button>
                );
              })}
            </div>
          </div>

          <label className="flex min-h-[46px] cursor-pointer items-center justify-between gap-3 border-t border-[var(--nx-border)] pt-3">
            <div>
              <div className="text-sm font-medium text-[var(--nx-text)]">Reading progress bar</div>
              <div className="text-xs text-[var(--nx-text-muted)]">Subtle hairline indicator while scrolling long notes.</div>
            </div>
            <input
              type="checkbox"
              checked={scrollCfg?.progressBar ?? true}
              onChange={(e) =>
                void onUpdateSettings({
                  scrollAnimation: {
                    style: scrollCfg?.style ?? 'fade-rise',
                    intensity: scrollCfg?.intensity ?? 0.65,
                    repeat: scrollCfg?.repeat ?? false,
                    smoothScroll: scrollCfg?.smoothScroll ?? true,
                    progressBar: e.target.checked,
                  },
                })
              }
              className="h-5 w-5 shrink-0 accent-[var(--nx-accent)]"
            />
          </label>
        </div>
      </section>
    );
  }

  if (section === 'toolbar') {
    const pos = settings.homeToolbarPosition ?? 'top';
    const th = settings.toolbarHome;
    return (
      <section key="normal-toolbar" className="nx-tab-enter space-y-4">
        <div>
          <h2 className="text-base font-semibold text-[var(--nx-text)]">Toolbar placement</h2>
          <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
            Dock the Home toolbar where your thumb reaches easiest.
          </p>
        </div>
        <div className={`${CARD_CLASS} space-y-4`}>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {(['top', 'bottom', 'left', 'right'] as HomeToolbarPosition[]).map((side) => {
              const active = pos === side;
              return (
                <button
                  key={side}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    triggerHaptic('tap');
                    void onUpdateSettings({ homeToolbarPosition: side });
                  }}
                  className={`nx-press min-h-[52px] rounded-[var(--nx-radius)] border text-sm font-semibold capitalize cursor-pointer ${
                    active
                      ? 'border-[var(--nx-accent)] bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)]'
                      : 'border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)]'
                  }`}
                >
                  {side}
                </button>
              );
            })}
          </div>
          <label className="flex min-h-[46px] cursor-pointer items-center justify-between gap-3 border-t border-[var(--nx-border)] pt-3">
            <div>
              <div className="text-sm font-medium text-[var(--nx-text)]">Show toolbar button labels</div>
              <div className="text-xs text-[var(--nx-text-muted)]">Display short text labels next to Home toolbar icons.</div>
            </div>
            <input
              type="checkbox"
              checked={th.showLabels ?? true}
              onChange={(e) =>
                void onUpdateSettings({
                  toolbarHome: { ...th, showLabels: e.target.checked },
                })
              }
              className="h-5 w-5 shrink-0 accent-[var(--nx-accent)]"
            />
          </label>
        </div>
      </section>
    );
  }

  if (section === 'daily') {
    const mode = settings.dailyMode;
    return (
      <section key="normal-daily" className="nx-tab-enter space-y-4">
        <div>
          <h2 className="text-base font-semibold text-[var(--nx-text)]">Daily notes</h2>
          <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
            Pick whether you want a quick daily entry shortcut.
          </p>
        </div>
        <div className={`${CARD_CLASS} space-y-4`}>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {(
              [
                { id: null, label: 'Off', desc: 'Hide daily setup prompt' },
                { id: 'box', label: 'Daily Log Box', desc: 'One running dated journal' },
                { id: 'note', label: 'Daily Note', desc: 'Fresh note for each day' },
              ] as { id: AppSettings['dailyMode']; label: string; desc: string }[]
            ).map((opt) => {
              const active = mode === opt.id;
              return (
                <button
                  key={String(opt.id)}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    triggerHaptic('tap');
                    void onUpdateSettings({ dailyMode: opt.id });
                  }}
                  className={`nx-press min-h-[68px] rounded-[var(--nx-radius)] border p-3.5 text-left cursor-pointer ${
                    active
                      ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)]'
                      : 'border-[var(--nx-border)] bg-[var(--nx-bg)]'
                  }`}
                >
                  <div className="text-sm font-semibold text-[var(--nx-text)]">{opt.label}</div>
                  <div className="mt-0.5 text-xs text-[var(--nx-text-muted)]">{opt.desc}</div>
                </button>
              );
            })}
          </div>
          {mode !== null && (
            <label className="flex min-h-[46px] cursor-pointer items-center justify-between gap-3 border-t border-[var(--nx-border)] pt-3">
              <div>
                <div className="text-sm font-medium text-[var(--nx-text)]">Auto-create today’s entry on launch</div>
                <div className="text-xs text-[var(--nx-text-muted)]">Prepare today’s journal before you tap Daily.</div>
              </div>
              <input
                type="checkbox"
                checked={settings.dailyAutoCreate}
                onChange={(e) => void onUpdateSettings({ dailyAutoCreate: e.target.checked })}
                className="h-5 w-5 shrink-0 accent-[var(--nx-accent)]"
              />
            </label>
          )}
        </div>
      </section>
    );
  }

  return null;
};

interface AdvancedSectionPanelProps {
  section: string;
  initialSubTab?: string;
  settings: AppSettings;
  themes: ThemeDefinition[];
  customFonts: CustomFontRecord[];
  onUpdateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onSelectTheme: (themeId: string, extraPatch?: Partial<AppSettings>) => Promise<void>;
  onSaveTheme: (theme: ThemeDefinition) => Promise<void>;
  onDeleteTheme: (themeId: string) => Promise<void>;
  onDailyOrderChange?: (order: 'newest' | 'oldest') => Promise<void>;
}

const OPENING_STYLE_OPTIONS: { id: OpeningAnimationStyle; label: string; desc: string }[] = [
  { id: 'morph-icon', label: 'Morph Mark', desc: 'Monogram scales cleanly into view' },
  { id: 'letter-bloom', label: 'Letter Bloom', desc: 'Gentle editorial wordmark reveal' },
  { id: 'glass-ripple', label: 'Glass Ripple', desc: 'Soft concentric frosted halo' },
  { id: 'zoom-wipe', label: 'Zoom Wipe', desc: 'Crisp full-screen reveal' },
  { id: 'none', label: 'Off', desc: 'Jump straight into your notes' },
];

export const AdvancedSectionPanel: React.FC<AdvancedSectionPanelProps> = ({
  section,
  initialSubTab,
  settings,
  themes,
  customFonts,
  onUpdateSettings,
  onSelectTheme,
  onSaveTheme,
  onDeleteTheme,
  onDailyOrderChange,
}) => {
  const [advLookTab, setAdvLookTab] = useState<'studio' | 'fonts'>(
    initialSubTab === 'fonts' ? 'fonts' : 'studio',
  );
  const [advHomeTab, setAdvHomeTab] = useState<'layout' | 'widgets' | 'controls'>(
    initialSubTab === 'widgets'
      ? 'widgets'
      : initialSubTab === 'controls'
        ? 'controls'
        : 'layout',
  );
  const [advReadTab, setAdvReadTab] = useState<'reading' | 'writing'>('reading');

  React.useEffect(() => {
    if (initialSubTab === 'fonts' || initialSubTab === 'studio') {
      setAdvLookTab(initialSubTab);
    }
    if (
      initialSubTab === 'widgets' ||
      initialSubTab === 'controls' ||
      initialSubTab === 'layout'
    ) {
      setAdvHomeTab(initialSubTab);
    }
  }, [initialSubTab]);

  if (section === 'appearance') {
    return (
      <section key="adv-appearance" className="nx-tab-enter space-y-4">
        <div>
          <h2 className="text-base font-semibold text-[var(--nx-text)]">Look &amp; Themes</h2>
          <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
            Customize themes and border colors in Theme Studio, or tailor fonts and editable text labels.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Look and themes tabs"
          className="inline-flex w-full sm:w-auto items-center gap-1 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-1"
        >
          {(
            [
              { id: 'studio', label: 'Theme Studio' },
              { id: 'fonts', label: 'Fonts & Text' },
            ] as const
          ).map((tab) => {
            const active = advLookTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  triggerHaptic('tick');
                  setAdvLookTab(tab.id);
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

        {advLookTab === 'studio' ? (
          <ThemeEditor
            themes={themes}
            activeThemeId={settings.activeThemeId}
            customFonts={customFonts}
            onSelectTheme={(id) => void onSelectTheme(id)}
            onSaveTheme={onSaveTheme}
            onDeleteTheme={onDeleteTheme}
          />
        ) : (
          <FontsAndTextStudio
            settings={settings}
            customFonts={customFonts}
            showCustomFontImport={false}
            onUpdateSettings={onUpdateSettings}
          />
        )}
      </section>
    );
  }

  if (section === 'home') {
    const activeLayout = detectActiveLayoutPresetId(settings);
    const activeSimpleLayout = detectNormalHomeLayoutId(settings);
    const hc = settings.homeCustomization ?? DEFAULT_HOME_CUSTOMIZATION;
    const pos = settings.homeToolbarPosition ?? 'top';
    const th = settings.toolbarHome;
    const updateHC = (patch: Partial<typeof hc>) =>
      void onUpdateSettings({ homeCustomization: { ...hc, ...patch } });

    return (
      <section key="adv-home" className="nx-tab-enter space-y-4">
        <div>
          <h2 className="text-base font-semibold text-[var(--nx-text)]">Home screen</h2>
          <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
            Keep the clean everyday Home or enable optional features, Daily notes, and the classic toolbar.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Home settings tabs"
          className="nx-scroll-x inline-flex w-full sm:w-auto items-center gap-1 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-1"
        >
          {(
            [
              { id: 'layout', label: 'Layout & Features' },
              { id: 'widgets', label: 'Widgets' },
              { id: 'controls', label: 'Daily & Controls' },
            ] as const
          ).map((tab) => {
            const active = advHomeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  triggerHaptic('tick');
                  setAdvHomeTab(tab.id);
                }}
                className={`nx-press flex-1 sm:flex-initial shrink-0 min-h-[38px] rounded-[calc(var(--nx-radius)-3px)] px-3.5 text-xs font-semibold whitespace-nowrap cursor-pointer ${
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

        {advHomeTab === 'widgets' ? (
          <WidgetsManagerPanel
            settings={settings}
            activeTheme={themes.find((t) => t.id === settings.activeThemeId)}
            onUpdateSettings={onUpdateSettings}
          />
        ) : advHomeTab === 'layout' ? (
          <div className="space-y-4">
            <div className={`${CARD_CLASS} space-y-3`}>
              <div>
                <h3 className="text-sm font-semibold text-[var(--nx-text)]">Simple layout presets</h3>
                <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
                  One-tap clean layouts matching the Home screen switcher.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {HOME_LAYOUT_PRESETS.map((preset) => {
                  const active = activeSimpleLayout === preset.id && settings.homeView !== 'gallery';
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        triggerHaptic('tap');
                        const patch = buildNormalHomeLayoutPatch(preset.id, hc);
                        void onUpdateSettings(patch);
                      }}
                      className={`nx-press flex flex-col justify-between gap-2.5 rounded-[var(--nx-radius)] border p-3.5 text-left cursor-pointer ${
                        active
                          ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] ring-1 ring-[var(--nx-accent)]'
                          : 'border-[var(--nx-border)] bg-[var(--nx-bg)] hover:border-[var(--nx-text-muted)]'
                      }`}
                    >
                      <HomeLayoutMiniPreview id={preset.id} />
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-[var(--nx-text)]">{preset.label}</div>
                          <div className="mt-0.5 text-xs text-[var(--nx-text-muted)]">{preset.description}</div>
                        </div>
                        {active && <Check size={14} className="mt-0.5 shrink-0 text-[var(--nx-accent)]" />}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="border-t border-[var(--nx-border)] pt-3">
                <p className="mb-2 text-xs font-medium text-[var(--nx-text-muted)]">Extra curated layouts</p>
                <PresetCardGrid
                  presets={ADVANCED_LAYOUT_PRESETS.filter((p) =>
                    ['adv-layout-gallery', 'adv-layout-folders', 'adv-layout-deck'].includes(p.id),
                  )}
                  activeId={activeLayout}
                  onSelect={(preset) =>
                    void onUpdateSettings({
                      ...preset.patch,
                      homeCustomization: {
                        ...hc,
                        ...(preset.patch.homeCustomization ?? {}),
                        useClassicToolbar:
                          preset.id === 'adv-layout-deck' ? true : Boolean(hc.useClassicToolbar),
                        minimalFocus: false,
                      },
                    })
                  }
                  columns="sm:grid-cols-3"
                />
              </div>
            </div>

            <div className={`${CARD_CLASS} space-y-2`}>
              <div>
                <h3 className="text-sm font-semibold text-[var(--nx-text)]">Optional Home features</h3>
                <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
                  Keep extras tucked in the ··· More menu, or pin the ones you use every day.
                </p>
              </div>
              <div className="divide-y divide-[var(--nx-border)]">
                {(
                  [
                    {
                      key: 'showFolders' as const,
                      label: 'Folders bar',
                      desc: 'Show folder filter tabs above your notes on Home.',
                    },
                    {
                      key: 'showQuickShortcuts' as const,
                      label: 'Quick shortcuts row',
                      desc: 'Pin Quick note, Daily, Templates & Trash below the search bar.',
                    },
                    {
                      key: 'showGreeting' as const,
                      label: 'Greeting & date',
                      desc: 'Display a gentle time-of-day greeting at the top.',
                    },
                    {
                      key: 'showContinueCard' as const,
                      label: 'Continue writing card',
                      desc: 'Surface your most recently edited note at the top.',
                    },
                    {
                      key: 'showQuoteOnHome' as const,
                      label: 'Daily quote banner',
                      desc: 'Show a calm inspiration quote on your Home screen.',
                    },
                    {
                      key: 'showDailySetupPrompt' as const,
                      label: 'Daily setup prompt',
                      desc: 'Prompt to choose a Daily mode if not yet configured.',
                    },
                    {
                      key: 'useClassicToolbar' as const,
                      label: 'Classic docked toolbar',
                      desc: 'Replace the clean search bar & + button with the full dockable toolbar.',
                    },
                  ] as const
                ).map((item) => (
                  <label
                    key={item.key}
                    className="flex min-h-[48px] cursor-pointer items-center justify-between gap-3 py-2"
                  >
                    <div>
                      <div className="text-sm font-medium text-[var(--nx-text)]">{item.label}</div>
                      <div className="text-xs text-[var(--nx-text-muted)]">{item.desc}</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={Boolean(hc[item.key])}
                      onChange={(e) => {
                        triggerHaptic('tick');
                        updateHC({ [item.key]: e.target.checked });
                      }}
                      className="h-5 w-5 shrink-0 accent-[var(--nx-accent)] cursor-pointer"
                    />
                  </label>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className={`${CARD_CLASS} space-y-4`}>
              <div>
                <h3 className="text-sm font-semibold text-[var(--nx-text)]">Note opening &amp; swipe gestures</h3>
                <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
                  Control how notes open and what swiping left or right does on Home.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <label className="block">
                  <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                    When opening a note
                  </span>
                  <select
                    value={settings.defaultNoteMode}
                    onChange={(e) =>
                      void onUpdateSettings({
                        defaultNoteMode: e.target.value as AppSettings['defaultNoteMode'],
                      })
                    }
                    className="mt-1 min-h-[44px] w-full rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-sm text-[var(--nx-text)]"
                  >
                    <option value="read-non-empty">Open in reading mode</option>
                    <option value="always-edit">Open straight in edit mode</option>
                  </select>
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-[var(--nx-text-muted)]">Swipe left action</span>
                  <select
                    value={settings.swipeLeftAction}
                    onChange={(e) =>
                      void onUpdateSettings({
                        swipeLeftAction: e.target.value as AppSettings['swipeLeftAction'],
                      })
                    }
                    className="mt-1 min-h-[44px] w-full rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-sm text-[var(--nx-text)]"
                  >
                    <option value="none">None</option>
                    <option value="delete">Move to Trash</option>
                    <option value="pin">Pin / Unpin</option>
                    <option value="folder">Move to Folder</option>
                    <option value="edit">Edit Note</option>
                  </select>
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-[var(--nx-text-muted)]">Swipe right action</span>
                  <select
                    value={settings.swipeRightAction}
                    onChange={(e) =>
                      void onUpdateSettings({
                        swipeRightAction: e.target.value as AppSettings['swipeRightAction'],
                      })
                    }
                    className="mt-1 min-h-[44px] w-full rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-sm text-[var(--nx-text)]"
                  >
                    <option value="none">None</option>
                    <option value="pin">Pin / Unpin</option>
                    <option value="folder">Move to Folder</option>
                    <option value="tags">Edit Tags</option>
                    <option value="edit">Edit Note</option>
                  </select>
                </label>
              </div>
            </div>

            <div className={`${CARD_CLASS} space-y-4`}>
              <div>
                <h3 className="text-sm font-semibold text-[var(--nx-text)]">Daily notes</h3>
                <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
                  Pick how the Daily shortcut behaves in your ··· More menu.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                {(
                  [
                    { id: null, label: 'Off', desc: 'Hide daily prompt' },
                    { id: 'box', label: 'Daily Log Box', desc: 'One running dated journal' },
                    { id: 'note', label: 'Daily Note', desc: 'Separate note each day' },
                  ] as { id: AppSettings['dailyMode']; label: string; desc: string }[]
                ).map((opt) => {
                  const active = settings.dailyMode === opt.id;
                  return (
                    <button
                      key={String(opt.id)}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        triggerHaptic('tap');
                        void onUpdateSettings({ dailyMode: opt.id });
                      }}
                      className={`nx-press min-h-[64px] rounded-[var(--nx-radius)] border p-3 text-left cursor-pointer ${
                        active
                          ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] ring-1 ring-[var(--nx-accent)]'
                          : 'border-[var(--nx-border)] bg-[var(--nx-bg)]'
                      }`}
                    >
                      <div className="text-sm font-semibold text-[var(--nx-text)]">{opt.label}</div>
                      <div className="mt-0.5 text-xs text-[var(--nx-text-muted)]">{opt.desc}</div>
                    </button>
                  );
                })}
              </div>

              {settings.dailyMode === 'box' && onDailyOrderChange && (
                <label className="block max-w-xs">
                  <span className="text-xs font-medium text-[var(--nx-text-muted)]">Daily Log box order</span>
                  <select
                    value={settings.dailyBoxOrder}
                    onChange={(e) => void onDailyOrderChange(e.target.value as 'newest' | 'oldest')}
                    className="mt-1 min-h-[44px] w-full rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-sm text-[var(--nx-text)]"
                  >
                    <option value="newest">Newest day first</option>
                    <option value="oldest">Oldest day first</option>
                  </select>
                </label>
              )}

              {settings.dailyMode !== null && (
                <label className="flex min-h-[46px] cursor-pointer items-center justify-between gap-3 border-t border-[var(--nx-border)] pt-3">
                  <div>
                    <div className="text-sm font-medium text-[var(--nx-text)]">Auto-create today’s entry</div>
                    <div className="text-xs text-[var(--nx-text-muted)]">
                      Create today’s entry on launch instead of waiting until you open Daily.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.dailyAutoCreate}
                    onChange={(e) => void onUpdateSettings({ dailyAutoCreate: e.target.checked })}
                    className="h-5 w-5 shrink-0 accent-[var(--nx-accent)] cursor-pointer"
                  />
                </label>
              )}
            </div>

            {hc.useClassicToolbar && (
              <div className={`${CARD_CLASS} space-y-4`}>
                <div>
                  <h3 className="text-sm font-semibold text-[var(--nx-text)]">Classic toolbar placement</h3>
                  <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
                    Dock the Home toolbar where your thumb reaches easiest.
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {(['top', 'bottom', 'left', 'right'] as HomeToolbarPosition[]).map((side) => {
                    const active = pos === side;
                    return (
                      <button
                        key={side}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          triggerHaptic('tap');
                          void onUpdateSettings({ homeToolbarPosition: side });
                        }}
                        className={`nx-press min-h-[46px] rounded-[var(--nx-radius)] border text-sm font-semibold capitalize cursor-pointer ${
                          active
                            ? 'border-[var(--nx-accent)] bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)]'
                            : 'border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)]'
                        }`}
                      >
                        {side}
                      </button>
                    );
                  })}
                </div>
                <label className="flex min-h-[46px] cursor-pointer items-center justify-between gap-3 border-t border-[var(--nx-border)] pt-3">
                  <div>
                    <div className="text-sm font-medium text-[var(--nx-text)]">Show toolbar button labels</div>
                    <div className="text-xs text-[var(--nx-text-muted)]">
                      Display short text labels next to Home toolbar icons.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={th.showLabels ?? true}
                    onChange={(e) =>
                      void onUpdateSettings({
                        toolbarHome: { ...th, showLabels: e.target.checked },
                      })
                    }
                    className="h-5 w-5 shrink-0 accent-[var(--nx-accent)] cursor-pointer"
                  />
                </label>
              </div>
            )}
          </div>
        )}
      </section>
    );
  }

  if (section === 'reading' || section === 'editor') {
    const activeReading = detectActiveReadingPresetId(settings);
    const lb = settings.lightboxGestures ?? DEFAULT_LIGHTBOX_GESTURES;
    const scrollCfg = settings.scrollAnimation;
    const activeFont = settings.editorFont || 'system-sans';
    const fontOptions = [
      ...SYSTEM_FONTS.map((f) => ({ id: f.id, label: f.label, stack: f.stack })),
      ...customFonts.map((f) => ({
        id: f.id,
        label: `${f.name} (Custom)`,
        stack: `"${f.id}", ui-sans-serif, system-ui, sans-serif`,
      })),
    ];
    const activeStack =
      fontOptions.find((f) => f.id === activeFont)?.stack ?? SYSTEM_FONTS[0].stack;

    return (
      <section key="adv-reading" className="nx-tab-enter space-y-4">
        <div>
          <h2 className="text-base font-semibold text-[var(--nx-text)]">Writing &amp; Reading</h2>
          <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
            Tune reading measure, full-screen gestures, writing typeface, and base text size.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Writing and reading tabs"
          className="inline-flex w-full sm:w-auto items-center gap-1 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-1"
        >
          {(
            [
              { id: 'reading', label: 'Reading & Gestures' },
              { id: 'writing', label: 'Font & Size' },
            ] as const
          ).map((tab) => {
            const active = advReadTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  triggerHaptic('tick');
                  setAdvReadTab(tab.id);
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

        {advReadTab === 'reading' ? (
          <div className={`${CARD_CLASS} space-y-4`}>
            <div>
              <p className="mb-2 text-xs font-medium text-[var(--nx-text-muted)]">Reading preset</p>
              <PresetCardGrid
                presets={ADVANCED_READING_PRESETS}
                activeId={activeReading}
                onSelect={(preset) => void onUpdateSettings(preset.patch)}
              />
            </div>

            <div className="divide-y divide-[var(--nx-border)] border-t border-[var(--nx-border)] pt-2">
              <label className="flex min-h-[48px] cursor-pointer items-center justify-between gap-3 py-2">
                <div>
                  <div className="text-sm font-medium text-[var(--nx-text)]">Reading progress bar</div>
                  <div className="text-xs text-[var(--nx-text-muted)]">
                    Subtle hairline indicator while scrolling long notes.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={scrollCfg?.progressBar ?? true}
                  onChange={(e) =>
                    void onUpdateSettings({
                      scrollAnimation: {
                        style: scrollCfg?.style ?? 'fade-rise',
                        intensity: scrollCfg?.intensity ?? 0.65,
                        repeat: scrollCfg?.repeat ?? false,
                        smoothScroll: scrollCfg?.smoothScroll ?? true,
                        progressBar: e.target.checked,
                      },
                    })
                  }
                  className="h-5 w-5 shrink-0 accent-[var(--nx-accent)] cursor-pointer"
                />
              </label>
              {(
                [
                  {
                    key: 'swipeNavigate',
                    label: 'Swipe left / right to browse',
                    desc: 'Flip between boxes and posters inside full-screen view.',
                  },
                  {
                    key: 'swipeDownClose',
                    label: 'Swipe down to dismiss',
                    desc: 'Pull downward gently to close full-screen view.',
                  },
                  {
                    key: 'pinchDoubleTapZoom',
                    label: 'Pinch or double-tap to zoom',
                    desc: 'Inspect images and posters up close.',
                  },
                  {
                    key: 'edgeTapNavigate',
                    label: 'Tap screen edges to navigate',
                    desc: 'Step forward or back by tapping the left or right edge.',
                  },
                ] as const
              ).map((item) => (
                <label
                  key={item.key}
                  className="flex min-h-[48px] cursor-pointer items-center justify-between gap-3 py-2"
                >
                  <div>
                    <div className="text-sm font-medium text-[var(--nx-text)]">{item.label}</div>
                    <div className="text-xs text-[var(--nx-text-muted)]">{item.desc}</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={lb[item.key]}
                    onChange={(e) =>
                      void onUpdateSettings({
                        lightboxGestures: { ...lb, [item.key]: e.target.checked },
                      })
                    }
                    className="h-5 w-5 shrink-0 accent-[var(--nx-accent)] cursor-pointer"
                  />
                </label>
              ))}
            </div>
          </div>
        ) : (
          <div className={`${CARD_CLASS} space-y-4`}>
            <div className="rounded-[calc(var(--nx-radius)-2px)] border border-[var(--nx-border)] bg-[var(--nx-bg)] p-3.5">
              <p className="text-[11px] font-medium text-[var(--nx-text-muted)]">Preview</p>
              <p
                className="mt-1 leading-relaxed text-[var(--nx-text)]"
                style={{ fontFamily: activeStack, fontSize: `${settings.editorFontSize}px` }}
              >
                Quiet focus on clean thoughts—organized locally on your device.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {fontOptions.map((font) => {
                const active = activeFont === font.id;
                return (
                  <button
                    key={font.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      triggerHaptic('tick');
                      void onUpdateSettings({ editorFont: font.id });
                    }}
                    className={`nx-press flex min-h-[54px] items-center justify-between gap-2 rounded-[var(--nx-radius)] border px-3 py-2 text-left cursor-pointer ${
                      active
                        ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] ring-1 ring-[var(--nx-accent)]'
                        : 'border-[var(--nx-border)] bg-[var(--nx-bg)] hover:border-[var(--nx-text-muted)]'
                    }`}
                  >
                    <span
                      className="truncate text-sm font-medium text-[var(--nx-text)]"
                      style={{ fontFamily: font.stack }}
                    >
                      {font.label}
                    </span>
                    {active && <Check size={14} className="shrink-0 text-[var(--nx-accent)]" />}
                  </button>
                );
              })}
            </div>

            <div className="border-t border-[var(--nx-border)] pt-3">
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <span className="font-medium text-[var(--nx-text-muted)]">Base note font size</span>
                <span className="font-semibold text-[var(--nx-text)] tabular-nums">
                  {settings.editorFontSize}px
                </span>
              </div>
              <input
                type="range"
                min={13}
                max={24}
                step={1}
                value={Math.min(24, Math.max(13, settings.editorFontSize))}
                onChange={(e) => void onUpdateSettings({ editorFontSize: Number(e.target.value) })}
                className="w-full accent-[var(--nx-accent)]"
              />
            </div>
          </div>
        )}
      </section>
    );
  }

  if (section === 'animations') {
    const activeMotion = detectActiveMotionPresetId(settings);
    const opening = settings.openingAnimation ?? DEFAULT_OPENING_ANIMATION;
    return (
      <section key="adv-animations" className="nx-tab-enter space-y-4">
        <div>
          <h2 className="text-base font-semibold text-[var(--nx-text)]">Motion &amp; opening</h2>
          <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
            Built-in morphing and spring feel presets. Switch to Power for custom curves and multipliers.
          </p>
        </div>
        <div className={`${CARD_CLASS} space-y-4`}>
          <div>
            <p className="mb-2 text-xs font-medium text-[var(--nx-text-muted)]">Motion preset</p>
            <PresetCardGrid
              presets={ADVANCED_MOTION_PRESETS}
              activeId={activeMotion}
              onSelect={(preset) => void onUpdateSettings(preset.patch)}
            />
          </div>

          <div className="border-t border-[var(--nx-border)] pt-3">
            <p className="mb-2 text-xs font-medium text-[var(--nx-text-muted)]">
              Opening animation style
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {OPENING_STYLE_OPTIONS.map((opt) => {
                const active = opening.style === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      triggerHaptic('tick');
                      void onUpdateSettings({
                        openingAnimation: { ...opening, style: opt.id },
                      });
                    }}
                    className={`nx-press flex min-h-[60px] items-start justify-between gap-2 rounded-[var(--nx-radius)] border p-3 text-left cursor-pointer ${
                      active
                        ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] ring-1 ring-[var(--nx-accent)]'
                        : 'border-[var(--nx-border)] bg-[var(--nx-bg)] hover:border-[var(--nx-text-muted)]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[var(--nx-text)]">{opt.label}</div>
                      <div className="mt-0.5 text-xs text-[var(--nx-text-muted)]">{opt.desc}</div>
                    </div>
                    {active && <Check size={14} className="mt-0.5 shrink-0 text-[var(--nx-accent)]" />}
                  </button>
                );
              })}
            </div>
          </div>

          <label className="flex min-h-[48px] cursor-pointer items-center justify-between gap-3 border-t border-[var(--nx-border)] pt-3">
            <div>
              <div className="text-sm font-medium text-[var(--nx-text)]">Tactile haptics</div>
              <div className="text-xs text-[var(--nx-text-muted)]">
                Subtle vibration feedback when tapping buttons or toggles.
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.hapticsEnabled ?? true}
              onChange={(e) => void onUpdateSettings({ hapticsEnabled: e.target.checked })}
              className="h-5 w-5 shrink-0 accent-[var(--nx-accent)]"
            />
          </label>
        </div>
      </section>
    );
  }

  if (section === 'toolbar') {
    const pos = settings.homeToolbarPosition ?? 'top';
    const th = settings.toolbarHome;
    return (
      <section key="adv-toolbar" className="nx-tab-enter space-y-4">
        <div>
          <h2 className="text-base font-semibold text-[var(--nx-text)]">Toolbar placement</h2>
          <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
            Dock the Home toolbar where your thumb reaches easiest.
          </p>
        </div>
        <div className={`${CARD_CLASS} space-y-4`}>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {(['top', 'bottom', 'left', 'right'] as HomeToolbarPosition[]).map((side) => {
              const active = pos === side;
              return (
                <button
                  key={side}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    triggerHaptic('tap');
                    void onUpdateSettings({ homeToolbarPosition: side });
                  }}
                  className={`nx-press min-h-[52px] rounded-[var(--nx-radius)] border text-sm font-semibold capitalize cursor-pointer ${
                    active
                      ? 'border-[var(--nx-accent)] bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)]'
                      : 'border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)]'
                  }`}
                >
                  {side}
                </button>
              );
            })}
          </div>
          <label className="flex min-h-[48px] cursor-pointer items-center justify-between gap-3 border-t border-[var(--nx-border)] pt-3">
            <div>
              <div className="text-sm font-medium text-[var(--nx-text)]">Show toolbar button labels</div>
              <div className="text-xs text-[var(--nx-text-muted)]">
                Display short text labels next to Home toolbar icons.
              </div>
            </div>
            <input
              type="checkbox"
              checked={th.showLabels ?? true}
              onChange={(e) =>
                void onUpdateSettings({
                  toolbarHome: { ...th, showLabels: e.target.checked },
                })
              }
              className="h-5 w-5 shrink-0 accent-[var(--nx-accent)]"
            />
          </label>
        </div>
      </section>
    );
  }

  return null;
};
