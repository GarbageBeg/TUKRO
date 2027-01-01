import React from 'react';
import { Check, Folder, Layers, Music, Play, Sparkles, Type } from 'lucide-react';
import { SYSTEM_FONTS } from '../core/constants';
import {
  DEFAULT_HOME_CUSTOMIZATION,
  DEFAULT_LIGHTBOX_GESTURES,
  DEFAULT_OPENING_ANIMATION,
  DEFAULT_READER_TYPOGRAPHY,
} from '../core/defaults';
import { triggerHaptic } from '../core/haptics';
import {
  ADVANCED_LAYOUT_PRESETS,
  ADVANCED_LOOK_PRESETS,
  ADVANCED_MOTION_PRESETS,
  ADVANCED_READING_PRESETS,
  detectActiveLayoutPresetId,
  detectActiveLookPresetId,
  detectActiveMotionPresetId,
  detectActiveReadingPresetId,
  NORMAL_DENSITY_PRESETS,
  NORMAL_THEME_PRESETS,
  type PresetOption,
} from '../core/userProfiles';
import type { MusicPlayerSettings } from '../types/music';
import type {
  AppSettings,
  HomeToolbarPosition,
  OpeningAnimationStyle,
  ThemeDefinition,
} from '../types/settings';

const CARD_CLASS = 'nx-surface-card rounded-[var(--nx-radius)] p-4';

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
  settings: AppSettings;
  musicSettings: MusicPlayerSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onSelectTheme: (themeId: string) => Promise<void>;
  onUpdateMusicSettings: (patch: Partial<MusicPlayerSettings>) => void;
}

export const NormalSectionPanel: React.FC<NormalSectionPanelProps> = ({
  section,
  settings,
  musicSettings,
  onUpdateSettings,
  onSelectTheme,
  onUpdateMusicSettings,
}) => {
  if (section === 'appearance') {
    const activeThemePreset =
      NORMAL_THEME_PRESETS.find((p) => p.patch.activeThemeId === settings.activeThemeId)?.id ??
      null;
    return (
      <section key="normal-appearance" className="nx-tab-enter space-y-4">
        <div>
          <h2 className="text-base font-semibold text-[var(--nx-text)]">Theme preset</h2>
          <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
            Choose one of four familiar color themes. Switch to Advanced or Power for surfaces and effects.
          </p>
        </div>
        <div className={CARD_CLASS}>
          <PresetCardGrid
            presets={NORMAL_THEME_PRESETS}
            activeId={activeThemePreset}
            onSelect={(preset) => {
              const { activeThemeId, ...rest } = preset.patch;
              if (activeThemeId) void onSelectTheme(activeThemeId);
              if (Object.keys(rest).length > 0) void onUpdateSettings(rest);
            }}
          />
        </div>
      </section>
    );
  }

  if (section === 'home') {
    const activeDensity = settings.homeView === 'list' ? 'normal-list' : 'normal-cards';
    return (
      <section key="normal-home" className="nx-tab-enter space-y-4">
        <div>
          <h2 className="text-base font-semibold text-[var(--nx-text)]">Home screen</h2>
          <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
            Keep your notes list clean and familiar.
          </p>
        </div>
        <div className={`${CARD_CLASS} space-y-4`}>
          <div>
            <p className="mb-2 text-xs font-medium text-[var(--nx-text-muted)]">Layout</p>
            <PresetCardGrid
              presets={NORMAL_DENSITY_PRESETS}
              activeId={activeDensity}
              onSelect={(preset) => void onUpdateSettings(preset.patch)}
            />
          </div>
          <div className="border-t border-[var(--nx-border)] pt-3">
            <label className="block max-w-xs">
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
          </div>
        </div>
      </section>
    );
  }

  if (section === 'reading') {
    const typo = settings.readerTypography ?? DEFAULT_READER_TYPOGRAPHY;
    const isCompact = typo.lineHeight <= 1.55;
    return (
      <section key="normal-reading" className="nx-tab-enter space-y-4">
        <div>
          <h2 className="text-base font-semibold text-[var(--nx-text)]">Reading size &amp; spacing</h2>
          <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
            Tune text size for comfortable everyday reading.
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
              min={14}
              max={20}
              step={1}
              value={Math.min(20, Math.max(14, settings.editorFontSize))}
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
        <div className={`${CARD_CLASS} grid grid-cols-1 gap-2.5 sm:grid-cols-3`}>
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
      </section>
    );
  }

  if (section === 'music') {
    return (
      <section key="normal-music" className="nx-tab-enter space-y-4">
        <div>
          <h2 className="text-base font-semibold text-[var(--nx-text)]">Music bar</h2>
          <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
            Show or hide the built-in offline music pill while writing.
          </p>
        </div>
        <label className={`${CARD_CLASS} flex min-h-[64px] cursor-pointer items-center justify-between gap-3`}>
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-[var(--nx-radius)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]">
              <Music size={18} />
            </div>
            <div>
              <div className="text-sm font-semibold text-[var(--nx-text)]">Show Music Bar</div>
              <div className="text-xs text-[var(--nx-text-muted)]">
                Switch to Advanced or Power for custom themes, gestures, and lyrics styles.
              </div>
            </div>
          </div>
          <input
            type="checkbox"
            checked={musicSettings.enabled}
            onChange={(e) => {
              triggerHaptic('tap');
              onUpdateMusicSettings({ enabled: e.target.checked });
            }}
            className="h-5 w-5 shrink-0 accent-[var(--nx-accent)] cursor-pointer"
          />
        </label>
      </section>
    );
  }

  return null;
};

interface AdvancedSectionPanelProps {
  section: string;
  settings: AppSettings;
  themes: ThemeDefinition[];
  musicSettings: MusicPlayerSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onSelectTheme: (themeId: string) => Promise<void>;
  onUpdateMusicSettings: (patch: Partial<MusicPlayerSettings>) => void;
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
  settings,
  themes,
  musicSettings,
  onUpdateSettings,
  onSelectTheme,
  onUpdateMusicSettings,
}) => {
  if (section === 'appearance') {
    const activeLook = detectActiveLookPresetId(settings, ADVANCED_LOOK_PRESETS);
    const builtInThemes = themes.filter((t) => t.builtIn);
    return (
      <section key="adv-appearance" className="nx-tab-enter space-y-5">
        <div>
          <h2 className="text-base font-semibold text-[var(--nx-text)]">Look presets</h2>
          <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
            Curated theme, surface, blur, and subtle effect combinations.
          </p>
        </div>
        <div className={CARD_CLASS}>
          <PresetCardGrid
            presets={ADVANCED_LOOK_PRESETS}
            activeId={activeLook}
            onSelect={(preset) => {
              const { activeThemeId, ...rest } = preset.patch;
              if (activeThemeId) void onSelectTheme(activeThemeId);
              if (Object.keys(rest).length > 0) void onUpdateSettings(rest);
            }}
          />
        </div>

        <div className={`${CARD_CLASS} space-y-3`}>
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--nx-text)]">
            <Layers size={16} className="text-[var(--nx-accent)]" />
            <span>Built-in themes</span>
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {builtInThemes.map((t) => {
              const active = settings.activeThemeId === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    triggerHaptic('tick');
                    void onSelectTheme(t.id);
                  }}
                  className={`nx-press rounded-[var(--nx-radius)] border p-2.5 text-left cursor-pointer ${
                    active
                      ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)]'
                      : 'border-[var(--nx-border)] bg-[var(--nx-bg)]'
                  }`}
                >
                  <div className="mb-2 flex gap-1" aria-hidden="true">
                    <span className="h-3.5 flex-1 rounded-sm" style={{ backgroundColor: t.colors.background }} />
                    <span className="h-3.5 flex-1 rounded-sm" style={{ backgroundColor: t.colors.accent }} />
                  </div>
                  <div className="truncate text-xs font-medium text-[var(--nx-text)]">{t.name}</div>
                </button>
              );
            })}
          </div>
        </div>
      </section>
    );
  }

  if (section === 'home') {
    const activeLayout = detectActiveLayoutPresetId(settings);
    const hc = settings.homeCustomization ?? DEFAULT_HOME_CUSTOMIZATION;
    return (
      <section key="adv-home" className="nx-tab-enter space-y-5">
        <div>
          <h2 className="text-base font-semibold text-[var(--nx-text)]">Home layout presets</h2>
          <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
            Pick a built-in layout and swipe actions for your Home screen.
          </p>
        </div>
        <div className={CARD_CLASS}>
          <PresetCardGrid
            presets={ADVANCED_LAYOUT_PRESETS}
            activeId={activeLayout}
            onSelect={(preset) => void onUpdateSettings(preset.patch)}
          />
        </div>

        <div className={`${CARD_CLASS} space-y-4`}>
          <label className="flex min-h-[44px] cursor-pointer items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Folder size={16} className="text-[var(--nx-accent)]" />
              <div>
                <div className="text-sm font-medium text-[var(--nx-text)]">Show folders on Home</div>
                <div className="text-xs text-[var(--nx-text-muted)]">Display folder navigation above your notes.</div>
              </div>
            </div>
            <input
              type="checkbox"
              checked={hc.showFolders}
              onChange={(e) =>
                void onUpdateSettings({
                  homeCustomization: { ...hc, showFolders: e.target.checked },
                })
              }
              className="h-5 w-5 accent-[var(--nx-accent)]"
            />
          </label>

          <div className="grid grid-cols-1 gap-3 border-t border-[var(--nx-border)] pt-3 sm:grid-cols-2">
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
      </section>
    );
  }

  if (section === 'editor') {
    return (
      <section key="adv-editor" className="nx-tab-enter space-y-4">
        <div>
          <h2 className="text-base font-semibold text-[var(--nx-text)]">Editor presets</h2>
          <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
            Choose from popular offline bundled fonts and comfortable sizing.
          </p>
        </div>
        <div className={`${CARD_CLASS} space-y-4`}>
          <label className="block max-w-sm">
            <span className="flex items-center gap-1.5 text-xs font-medium text-[var(--nx-text-muted)]">
              <Type size={14} /> Writing font
            </span>
            <select
              value={settings.editorFont}
              onChange={(e) => void onUpdateSettings({ editorFont: e.target.value })}
              className="mt-1 min-h-[44px] w-full rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-sm text-[var(--nx-text)]"
            >
              {SYSTEM_FONTS.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label}
                </option>
              ))}
            </select>
          </label>
          <div>
            <div className="mb-1 flex items-center justify-between text-xs">
              <span className="font-medium text-[var(--nx-text-muted)]">Font size</span>
              <span className="font-semibold text-[var(--nx-text)] tabular-nums">
                {settings.editorFontSize}px
              </span>
            </div>
            <input
              type="range"
              min={13}
              max={24}
              step={1}
              value={settings.editorFontSize}
              onChange={(e) => void onUpdateSettings({ editorFontSize: Number(e.target.value) })}
              className="w-full accent-[var(--nx-accent)]"
            />
          </div>
        </div>
      </section>
    );
  }

  if (section === 'reading') {
    const activeReading = detectActiveReadingPresetId(settings);
    const lb = settings.lightboxGestures ?? DEFAULT_LIGHTBOX_GESTURES;
    return (
      <section key="adv-reading" className="nx-tab-enter space-y-5">
        <div>
          <h2 className="text-base font-semibold text-[var(--nx-text)]">Reading presets</h2>
          <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
            Curated typography measures and arrow-free full-screen gestures.
          </p>
        </div>
        <div className={CARD_CLASS}>
          <PresetCardGrid
            presets={ADVANCED_READING_PRESETS}
            activeId={activeReading}
            onSelect={(preset) => void onUpdateSettings(preset.patch)}
          />
        </div>
        <div className={`${CARD_CLASS} space-y-2.5`}>
          <p className="text-sm font-semibold text-[var(--nx-text)]">Full-screen lightbox gestures</p>
          {(
            [
              { key: 'swipeNavigate', label: 'Swipe left / right to browse boxes & posters' },
              { key: 'swipeDownClose', label: 'Swipe down to dismiss full-screen view' },
              { key: 'pinchDoubleTapZoom', label: 'Pinch or double-tap to zoom' },
              { key: 'edgeTapNavigate', label: 'Tap left / right screen edges to navigate' },
            ] as const
          ).map((item) => (
            <label
              key={item.key}
              className="flex min-h-[44px] cursor-pointer items-center justify-between gap-3"
            >
              <span className="text-sm text-[var(--nx-text)]">{item.label}</span>
              <input
                type="checkbox"
                checked={lb[item.key]}
                onChange={(e) =>
                  void onUpdateSettings({
                    lightboxGestures: { ...lb, [item.key]: e.target.checked },
                  })
                }
                className="h-5 w-5 accent-[var(--nx-accent)]"
              />
            </label>
          ))}
        </div>
      </section>
    );
  }

  if (section === 'animations') {
    const activeMotion = detectActiveMotionPresetId(settings);
    const opening = settings.openingAnimation ?? DEFAULT_OPENING_ANIMATION;
    return (
      <section key="adv-animations" className="nx-tab-enter space-y-5">
        <div>
          <h2 className="text-base font-semibold text-[var(--nx-text)]">Motion presets</h2>
          <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
            Built-in morphing and spring feel presets. Switch to Power for custom curves and multipliers.
          </p>
        </div>
        <div className={CARD_CLASS}>
          <PresetCardGrid
            presets={ADVANCED_MOTION_PRESETS}
            activeId={activeMotion}
            onSelect={(preset) => void onUpdateSettings(preset.patch)}
          />
        </div>
        <div className={`${CARD_CLASS} space-y-3`}>
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--nx-text)]">
            <Play size={15} className="text-[var(--nx-accent)]" />
            <span>Opening animation style</span>
          </div>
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
                  className={`nx-press min-h-[58px] rounded-[var(--nx-radius)] border p-3 text-left cursor-pointer ${
                    active
                      ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)]'
                      : 'border-[var(--nx-border)] bg-[var(--nx-bg)]'
                  }`}
                >
                  <div className="text-sm font-semibold text-[var(--nx-text)]">{opt.label}</div>
                  <div className="text-xs text-[var(--nx-text-muted)]">{opt.desc}</div>
                </button>
              );
            })}
          </div>
        </div>
      </section>
    );
  }

  if (section === 'toolbar') {
    const pos = settings.homeToolbarPosition ?? 'top';
    return (
      <section key="adv-toolbar" className="nx-tab-enter space-y-4">
        <div>
          <h2 className="text-base font-semibold text-[var(--nx-text)]">Toolbar placement</h2>
          <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
            Dock the Home toolbar where your thumb reaches easiest.
          </p>
        </div>
        <div className={`${CARD_CLASS} grid grid-cols-2 gap-3 sm:grid-cols-4`}>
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
      </section>
    );
  }

  if (section === 'music') {
    return (
      <section key="adv-music" className="nx-tab-enter space-y-4">
        <div>
          <h2 className="text-base font-semibold text-[var(--nx-text)]">Music bar presets</h2>
          <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
            Toggle the offline music bar and pick a built-in size &amp; theme.
          </p>
        </div>
        <div className={`${CARD_CLASS} space-y-4`}>
          <label className="flex min-h-[48px] cursor-pointer items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Sparkles size={16} className="text-[var(--nx-accent)]" />
              <span className="text-sm font-semibold text-[var(--nx-text)]">Enable Music Bar</span>
            </div>
            <input
              type="checkbox"
              checked={musicSettings.enabled}
              onChange={(e) => onUpdateMusicSettings({ enabled: e.target.checked })}
              className="h-5 w-5 accent-[var(--nx-accent)]"
            />
          </label>
          <div className="grid grid-cols-1 gap-3 border-t border-[var(--nx-border)] pt-3 sm:grid-cols-2">
            <div>
              <p className="mb-1.5 text-xs font-medium text-[var(--nx-text-muted)]">Bar theme</p>
              <div className="grid grid-cols-2 gap-2">
                {(['light', 'dark'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    aria-pressed={musicSettings.theme === t}
                    onClick={() => onUpdateMusicSettings({ theme: t })}
                    className={`nx-press min-h-[44px] rounded-[var(--nx-radius)] border text-sm font-medium capitalize cursor-pointer ${
                      musicSettings.theme === t
                        ? 'border-[var(--nx-accent)] bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)]'
                        : 'border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)]'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className="mb-1.5 text-xs font-medium text-[var(--nx-text-muted)]">Bar size</p>
              <div className="grid grid-cols-3 gap-2">
                {(['compact', 'normal', 'expanded'] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={musicSettings.size === s}
                    onClick={() => onUpdateMusicSettings({ size: s })}
                    className={`nx-press min-h-[44px] rounded-[var(--nx-radius)] border text-xs font-medium capitalize cursor-pointer ${
                      musicSettings.size === s
                        ? 'border-[var(--nx-accent)] bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)]'
                        : 'border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)]'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>
    );
  }

  return null;
};
