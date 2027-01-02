import React, { useRef, useState } from 'react';
import {
  Image as ImageIcon,
  Images,
  LayoutGrid,
  List,
  Pin,
  PinOff,
  X,
} from 'lucide-react';
import type { ReaderTypographyConfig } from '../types/document';
import type {
  AppSettings,
  BlurCustomOptions,
  CustomFontRecord,
  HomeCustomizationConfig,
  HomeFolderLayout,
  HomeLongPressMode,
  HomeSortBy,
  HomeToolbarPosition,
  HomeViewMode,
  LightboxGestureSensitivity,
  LightboxGesturesConfig,
  NoteOpenMode,
  ReadingGestureActionId,
  ReadingGesturesConfig,
  ScrollAnimationConfig,
  SurfaceStyleId,
  SwipeActionId,
  ThemeDefinition,
  TitleAlign,
  WallpaperAnimationId,
  WallpaperEffectsConfig,
} from '../types/settings';
import { READING_GESTURE_ACTION_META, SYSTEM_FONTS } from '../editor/syntax';
import {
  DEFAULT_HOME_CUSTOMIZATION,
  DEFAULT_LIGHTBOX_GESTURES,
  DEFAULT_READER_TYPOGRAPHY,
  DEFAULT_READING_GESTURES,
  DEFAULT_SCROLL_ANIMATION,
} from '../storage/defaults';
import { compressAndStoreImage, useMediaBlobUrl } from '../storage/backup';
import { WallpaperBackdrop } from '../animations/WallpaperBackdrop';
import {
  DEFAULT_WALLPAPER_EFFECTS,
  normalizeWallpaperEffects,
  WALLPAPER_ANIMATION_OPTIONS,
} from '../animations/wallpapers';
import { ThemeEditor } from './ThemeEditor';
import { SURFACE_STYLES, SWIPE_ACTION_META, blurOptionsFromPreset } from './surfaces';
import { triggerHaptic } from './utils';

const CARD_BG = 'nx-surface-card rounded-[var(--nx-radius)] p-4';

export interface PowerAppearanceSectionProps {
  settings: AppSettings;
  activeTheme: ThemeDefinition;
  themes: ThemeDefinition[];
  customFonts: CustomFontRecord[];
  stickyHeaderHeight: number;
  onUpdateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onSelectTheme: (themeId: string, extraPatch?: Partial<AppSettings>) => Promise<void>;
  onSaveTheme: (theme: ThemeDefinition) => Promise<void>;
  onDeleteTheme: (themeId: string) => Promise<void>;
}

export const PowerAppearanceSection: React.FC<PowerAppearanceSectionProps> = ({
  settings,
  activeTheme,
  themes,
  customFonts,
  stickyHeaderHeight,
  onUpdateSettings,
  onSelectTheme,
  onSaveTheme,
  onDeleteTheme,
}) => {
  const [pinnedPreview, setPinnedPreview] = useState(true);
  const [activeTab, setActiveTab] = useState<'themes' | 'wallpaper' | 'surfaces'>('themes');
  const [wallError, setWallError] = useState('');
  const homeWallpaperInputRef = useRef<HTMLInputElement>(null);
  const homeWallpaperUrl = useMediaBlobUrl(settings.homeWallpaper);

  const blurOptions: BlurCustomOptions =
    settings.blurOptions ?? blurOptionsFromPreset(settings.blurStyle);

  const updateBlurOptions = (patch: Partial<BlurCustomOptions>) => {
    void onUpdateSettings({ blurOptions: { ...blurOptions, ...patch } });
  };

  const wallpaperFx = normalizeWallpaperEffects(settings.wallpaperEffects);

  const updateWallpaperFx = (patch: Partial<WallpaperEffectsConfig>) => {
    void onUpdateSettings({ wallpaperEffects: { ...wallpaperFx, ...patch } });
  };

  const handleHomeWallpaperUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setWallError('');
    try {
      const record = await compressAndStoreImage(file, {
        maxWidth: 1920,
        maxHeight: 1920,
        quality: 0.82,
      });
      await onUpdateSettings({ homeWallpaper: record.id });
    } catch (err) {
      setWallError(err instanceof Error ? err.message : 'Could not load wallpaper image.');
    }
  };

  return (
    <section key="appearance" className="nx-tab-enter space-y-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-[var(--nx-text)]">Appearance &amp; Themes</h2>
        <button
          type="button"
          onClick={() => setPinnedPreview((v) => !v)}
          aria-pressed={pinnedPreview}
          className="nx-press inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-[var(--nx-border)] bg-[var(--nx-surface)] px-2.5 text-xs font-medium text-[var(--nx-text-muted)] hover:text-[var(--nx-text)] whitespace-nowrap cursor-pointer"
        >
          {pinnedPreview ? (
            <>
              <Pin className="h-3.5 w-3.5 text-[var(--nx-accent)]" aria-hidden="true" />
              <span>Preview pinned</span>
            </>
          ) : (
            <>
              <PinOff className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Pin preview</span>
            </>
          )}
        </button>
      </div>

      {/* Compact Live Surface & Wallpaper Preview Strip */}
      <div
        className={
          pinnedPreview
            ? 'sticky z-20 rounded-[calc(var(--nx-radius)+2px)] border border-[var(--nx-border)] bg-[var(--nx-bg)]/95 p-1.5 shadow-sm backdrop-blur-md'
            : ''
        }
        style={pinnedPreview ? { top: stickyHeaderHeight + 8 } : undefined}
      >
        <div className="relative flex min-h-[86px] items-center overflow-hidden rounded-[var(--nx-radius)] border border-[var(--nx-border)] px-3.5 py-2.5">
          <WallpaperBackdrop
            imageUrl={homeWallpaperUrl}
            fit={settings.homeWallpaperFit}
            scrimPct={settings.homeWallpaperScrim}
            isDark={activeTheme.isDark}
            accentColor={activeTheme.colors.accent}
            effects={wallpaperFx}
            contained={true}
            respectReducedMotion={settings.animation.respectReducedMotion}
          />
          <div className="nx-surface-card relative z-10 flex w-full flex-wrap items-center justify-between gap-2 rounded-[calc(var(--nx-radius)-2px)] px-3.5 py-2.5">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[var(--nx-text)]">
                {activeTheme.name} · {SURFACE_STYLES.find((s) => s.id === settings.appSurface)?.label ?? settings.appSurface}
              </div>
              <p className="truncate text-[11px] text-[var(--nx-text-muted)] tabular-nums">
                Notes: {SURFACE_STYLES.find((s) => s.id === settings.noteSurface)?.label ?? settings.noteSurface}
                {' · '}
                {wallpaperFx.animation === 'none'
                  ? 'No overlay FX'
                  : `${WALLPAPER_ANIMATION_OPTIONS.find((a) => a.id === wallpaperFx.animation)?.label ?? wallpaperFx.animation} FX`}
              </p>
            </div>
            <span className="shrink-0 text-[11px] font-medium text-[var(--nx-accent)] tabular-nums">
              {blurOptions.radius === 0 ? 'Solid' : `${blurOptions.radius}px blur`}
            </span>
          </div>
        </div>
      </div>

      {/* Sub-tab navigation */}
      <div
        role="tablist"
        aria-label="Appearance studio sections"
        className="nx-scroll-x flex items-center gap-1 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-1"
      >
        {(
          [
            { id: 'themes', label: 'Themes' },
            { id: 'wallpaper', label: 'Wallpaper & FX' },
            { id: 'surfaces', label: 'Surfaces & Blur' },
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
              className={`nx-press flex min-h-[40px] flex-1 shrink-0 items-center justify-center rounded-[calc(var(--nx-radius)-3px)] px-3 text-xs font-semibold whitespace-nowrap cursor-pointer ${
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

      {activeTab === 'themes' && (
        <div key="power-app-themes" role="tabpanel" className="nx-tab-enter space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-[var(--nx-text)]">Theme Studio</h3>
            <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
              Switch palettes, edit colors including borders, or import and export theme JSON files.
            </p>
          </div>
          <ThemeEditor
            themes={themes}
            activeThemeId={settings.activeThemeId}
            customFonts={customFonts}
            onSelectTheme={onSelectTheme}
            onSaveTheme={onSaveTheme}
            onDeleteTheme={onDeleteTheme}
          />
        </div>
      )}

      {activeTab === 'wallpaper' && (
        <div key="power-app-wallpaper" role="tabpanel" className="nx-tab-enter space-y-4">
          {/* Immersive mode */}
          <div className={CARD_BG}>
            <label className="flex min-h-[48px] items-center justify-between gap-4 cursor-pointer">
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

          {/* Custom Home Wallpaper */}
          <div className={`${CARD_BG} space-y-4`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[var(--nx-text)]">Home screen wallpaper</h3>
            <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
              Stored locally on your device. Pairs smoothly with frosted or crystal note surfaces and blur modes.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => homeWallpaperInputRef.current?.click()}
              className="nx-press inline-flex min-h-[44px] items-center gap-2 rounded-[var(--nx-radius)] bg-[var(--nx-accent)] px-4 text-xs font-medium text-[var(--nx-accent-contrast)] cursor-pointer"
            >
              <ImageIcon className="h-4 w-4" aria-hidden="true" />
              {homeWallpaperUrl ? 'Change wallpaper' : 'Choose wallpaper'}
            </button>
            {settings.homeWallpaper && (
              <button
                type="button"
                onClick={() => onUpdateSettings({ homeWallpaper: undefined })}
                className="nx-press inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--nx-radius)] border border-[var(--nx-border)] px-3.5 text-xs font-medium text-[var(--nx-text)] cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
                Remove
              </button>
            )}
            <input
              ref={homeWallpaperInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleHomeWallpaperUpload}
            />
          </div>
        </div>

        {wallError && (
          <p className="text-xs text-red-600" role="alert">{wallError}</p>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="text-xs font-medium text-[var(--nx-text-muted)]">
              Wallpaper scrim / tint ({settings.homeWallpaperScrim}%)
            </span>
            <input
              type="range"
              min={0}
              max={85}
              value={settings.homeWallpaperScrim}
              onChange={(e) =>
                onUpdateSettings({ homeWallpaperScrim: Number(e.target.value) })
              }
              className="mt-2.5 w-full accent-[var(--nx-accent)]"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-[var(--nx-text-muted)]">Image fit</span>
            <select
              value={settings.homeWallpaperFit}
              onChange={(e) =>
                onUpdateSettings({
                  homeWallpaperFit: e.target.value as 'cover' | 'contain',
                })
              }
              className="mt-1 w-full min-h-[44px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)]"
            >
              <option value="cover">Fill screen (cover)</option>
              <option value="contain">Fit whole image</option>
            </select>
          </label>
        </div>

        {/* Wallpaper Visual Effects */}
        <div className="space-y-3 border-t border-[var(--nx-border)] pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-xs font-semibold text-[var(--nx-text)]">
                Wallpaper visual effects
              </h4>
              <p className="text-[11px] text-[var(--nx-text-muted)]">
                Apply optical blur, tone filters, vignette, grain, and color tint to wallpapers.
              </p>
            </div>
            <button
              type="button"
              onClick={() => updateWallpaperFx({
                blur: DEFAULT_WALLPAPER_EFFECTS.blur,
                brightness: DEFAULT_WALLPAPER_EFFECTS.brightness,
                contrast: DEFAULT_WALLPAPER_EFFECTS.contrast,
                saturation: DEFAULT_WALLPAPER_EFFECTS.saturation,
                vignette: DEFAULT_WALLPAPER_EFFECTS.vignette,
                grain: DEFAULT_WALLPAPER_EFFECTS.grain,
                tintColor: DEFAULT_WALLPAPER_EFFECTS.tintColor,
                tintOpacity: DEFAULT_WALLPAPER_EFFECTS.tintOpacity,
              })}
              className="nx-press min-h-[34px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text-muted)] hover:text-[var(--nx-text)] cursor-pointer"
            >
              Reset effects
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="block">
              <span className="flex justify-between text-xs text-[var(--nx-text-muted)] tabular-nums">
                <span>Wallpaper blur</span>
                <span className="font-mono text-[var(--nx-text)]">{wallpaperFx.blur}px</span>
              </span>
              <input
                type="range"
                min={0}
                max={24}
                value={wallpaperFx.blur}
                onChange={(e) => updateWallpaperFx({ blur: Number(e.target.value) })}
                className="mt-1.5 w-full accent-[var(--nx-accent)]"
              />
            </label>

            <label className="block">
              <span className="flex justify-between text-xs text-[var(--nx-text-muted)] tabular-nums">
                <span>Brightness</span>
                <span className="font-mono text-[var(--nx-text)]">{wallpaperFx.brightness}%</span>
              </span>
              <input
                type="range"
                min={50}
                max={140}
                value={wallpaperFx.brightness}
                onChange={(e) => updateWallpaperFx({ brightness: Number(e.target.value) })}
                className="mt-1.5 w-full accent-[var(--nx-accent)]"
              />
            </label>

            <label className="block">
              <span className="flex justify-between text-xs text-[var(--nx-text-muted)] tabular-nums">
                <span>Contrast</span>
                <span className="font-mono text-[var(--nx-text)]">{wallpaperFx.contrast}%</span>
              </span>
              <input
                type="range"
                min={70}
                max={140}
                value={wallpaperFx.contrast}
                onChange={(e) => updateWallpaperFx({ contrast: Number(e.target.value) })}
                className="mt-1.5 w-full accent-[var(--nx-accent)]"
              />
            </label>

            <label className="block">
              <span className="flex justify-between text-xs text-[var(--nx-text-muted)] tabular-nums">
                <span>Saturation</span>
                <span className="font-mono text-[var(--nx-text)]">{wallpaperFx.saturation}%</span>
              </span>
              <input
                type="range"
                min={0}
                max={180}
                value={wallpaperFx.saturation}
                onChange={(e) => updateWallpaperFx({ saturation: Number(e.target.value) })}
                className="mt-1.5 w-full accent-[var(--nx-accent)]"
              />
            </label>

            <label className="block">
              <span className="flex justify-between text-xs text-[var(--nx-text-muted)] tabular-nums">
                <span>Vignette</span>
                <span className="font-mono text-[var(--nx-text)]">{wallpaperFx.vignette}%</span>
              </span>
              <input
                type="range"
                min={0}
                max={80}
                value={wallpaperFx.vignette}
                onChange={(e) => updateWallpaperFx({ vignette: Number(e.target.value) })}
                className="mt-1.5 w-full accent-[var(--nx-accent)]"
              />
            </label>

            <label className="block">
              <span className="flex justify-between text-xs text-[var(--nx-text-muted)] tabular-nums">
                <span>Film grain</span>
                <span className="font-mono text-[var(--nx-text)]">{wallpaperFx.grain}%</span>
              </span>
              <input
                type="range"
                min={0}
                max={40}
                value={wallpaperFx.grain}
                onChange={(e) => updateWallpaperFx({ grain: Number(e.target.value) })}
                className="mt-1.5 w-full accent-[var(--nx-accent)]"
              />
            </label>

            <label className="block">
              <span className="flex justify-between text-xs text-[var(--nx-text-muted)] tabular-nums">
                <span>Tint strength</span>
                <span className="font-mono text-[var(--nx-text)]">{wallpaperFx.tintOpacity}%</span>
              </span>
              <input
                type="range"
                min={0}
                max={65}
                value={wallpaperFx.tintOpacity}
                onChange={(e) =>
                  updateWallpaperFx({
                    tintOpacity: Number(e.target.value),
                    tintColor: wallpaperFx.tintColor || activeTheme.colors.accent,
                  })
                }
                className="mt-1.5 w-full accent-[var(--nx-accent)]"
              />
            </label>

            <label className="block">
              <span className="block text-xs text-[var(--nx-text-muted)]">Tint color</span>
              <div className="mt-1 flex items-center gap-1.5">
                <input
                  type="color"
                  value={
                    /^#[0-9a-fA-F]{6}$/.test(wallpaperFx.tintColor)
                      ? wallpaperFx.tintColor
                      : activeTheme.colors.accent
                  }
                  onChange={(e) =>
                    updateWallpaperFx({
                      tintColor: e.target.value,
                      tintOpacity: wallpaperFx.tintOpacity || 24,
                    })
                  }
                  className="h-9 flex-1 cursor-pointer rounded border border-[var(--nx-border)] bg-transparent p-0.5"
                />
                {wallpaperFx.tintColor && (
                  <button
                    type="button"
                    onClick={() => updateWallpaperFx({ tintColor: '', tintOpacity: 0 })}
                    aria-label="Clear tint"
                    className="min-h-[36px] rounded border border-[var(--nx-border)] px-2 text-[11px] text-[var(--nx-text-muted)] cursor-pointer"
                  >
                    Off
                  </button>
                )}
              </div>
            </label>
          </div>
        </div>

        {/* Top-Layer Wallpaper Animations */}
        <div className="space-y-3 border-t border-[var(--nx-border)] pt-4">
          <div>
            <h4 className="text-xs font-semibold text-[var(--nx-text)]">
              Top-layer wallpaper animations
            </h4>
            <p className="text-[11px] text-[var(--nx-text-muted)]">
              GPU-composited layers (Nebula Drift, Light Rays) plus half-res soft canvas effects (Embers, Constellations, Dust Motes, Ocean Ripples, Matrix Rain, Shooting Stars, Bokeh, Fireflies, Aurora, and more) that auto-pause while scrolling or typing.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
            {WALLPAPER_ANIMATION_OPTIONS.map((opt) => {
              const active = wallpaperFx.animation === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() =>
                    updateWallpaperFx({ animation: opt.id as WallpaperAnimationId })
                  }
                  className={`nx-press min-h-[48px] rounded-[var(--nx-radius)] border px-2.5 py-2 text-left cursor-pointer ${
                    active
                      ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                      : 'border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)]'
                  }`}
                >
                  <div className="text-xs font-semibold">{opt.label}</div>
                  <div className="mt-0.5 line-clamp-1 text-[10px] text-[var(--nx-text-muted)]">
                    {opt.desc}
                  </div>
                </button>
              );
            })}
          </div>

          {wallpaperFx.animation !== 'none' && (
            <div className="space-y-3 pt-1">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <label className="block">
                  <span className="flex justify-between text-xs text-[var(--nx-text-muted)] tabular-nums">
                    <span>Opacity</span>
                    <span className="font-mono text-[var(--nx-text)]">{wallpaperFx.animOpacity}%</span>
                  </span>
                  <input
                    type="range"
                    min={10}
                    max={100}
                    value={wallpaperFx.animOpacity}
                    onChange={(e) =>
                      updateWallpaperFx({ animOpacity: Number(e.target.value) })
                    }
                    className="mt-1.5 w-full accent-[var(--nx-accent)]"
                  />
                </label>

                <label className="block">
                  <span className="flex justify-between text-xs text-[var(--nx-text-muted)] tabular-nums">
                    <span>Speed</span>
                    <span className="font-mono text-[var(--nx-text)]">
                      {wallpaperFx.animSpeed.toFixed(1)}×
                    </span>
                  </span>
                  <input
                    type="range"
                    min={0.3}
                    max={2.5}
                    step={0.1}
                    value={wallpaperFx.animSpeed}
                    onChange={(e) =>
                      updateWallpaperFx({ animSpeed: Number(e.target.value) })
                    }
                    className="mt-1.5 w-full accent-[var(--nx-accent)]"
                  />
                </label>

                <label className="block">
                  <span className="flex justify-between text-xs text-[var(--nx-text-muted)] tabular-nums">
                    <span>Density</span>
                    <span className="font-mono text-[var(--nx-text)]">
                      {wallpaperFx.animDensity.toFixed(1)}×
                    </span>
                  </span>
                  <input
                    type="range"
                    min={0.3}
                    max={2.0}
                    step={0.1}
                    value={wallpaperFx.animDensity}
                    onChange={(e) =>
                      updateWallpaperFx({ animDensity: Number(e.target.value) })
                    }
                    className="mt-1.5 w-full accent-[var(--nx-accent)]"
                  />
                </label>

                <label className="block">
                  <span className="flex justify-between text-xs text-[var(--nx-text-muted)] tabular-nums">
                    <span>Overlay blur</span>
                    <span className="font-mono text-[var(--nx-text)]">{wallpaperFx.animBlur}px</span>
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={16}
                    value={wallpaperFx.animBlur}
                    onChange={(e) =>
                      updateWallpaperFx({ animBlur: Number(e.target.value) })
                    }
                    className="mt-1.5 w-full accent-[var(--nx-accent)]"
                  />
                </label>

                <label className="block">
                  <span className="block text-xs text-[var(--nx-text-muted)]">Color tint</span>
                  <div className="mt-1 flex items-center gap-1.5">
                    <input
                      type="color"
                      value={
                        /^#[0-9a-fA-F]{6}$/.test(wallpaperFx.animColor)
                          ? wallpaperFx.animColor
                          : activeTheme.colors.accent
                      }
                      onChange={(e) => updateWallpaperFx({ animColor: e.target.value })}
                      className="h-9 flex-1 cursor-pointer rounded border border-[var(--nx-border)] bg-transparent p-0.5"
                    />
                    {wallpaperFx.animColor && (
                      <button
                        type="button"
                        onClick={() => updateWallpaperFx({ animColor: '' })}
                        className="min-h-[36px] rounded border border-[var(--nx-border)] px-2 text-[11px] text-[var(--nx-text-muted)] cursor-pointer"
                      >
                        Auto
                      </button>
                    )}
                  </div>
                </label>
              </div>

              <label className="flex min-h-[40px] items-center justify-between gap-3 cursor-pointer">
                <span className="text-xs text-[var(--nx-text-muted)]">
                  Show wallpaper animation even without a custom wallpaper image
                </span>
                <input
                  type="checkbox"
                  checked={wallpaperFx.showAnimWithoutWallpaper !== false}
                  onChange={(e) =>
                    updateWallpaperFx({ showAnimWithoutWallpaper: e.target.checked })
                  }
                  className="h-4 w-4 accent-[var(--nx-accent)] cursor-pointer"
                />
              </label>
            </div>
          )}
        </div>
      </div>
        </div>
      )}

      {activeTab === 'surfaces' && (
        <div key="power-app-surfaces" role="tabpanel" className="nx-tab-enter space-y-4">
          {/* Customizable Blur Sliders */}
          <div className={`${CARD_BG} space-y-4`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-[var(--nx-text)]">
              Blur &amp; glass sliders
            </h3>
            <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
              Fine-tune backdrop blur radius, color saturation, brightness, and contrast.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                onUpdateSettings({
                  blurStyle: 'frost',
                  blurOptions: {
                    radius: 12,
                    saturation: 125,
                    brightness: 100,
                    contrast: 102,
                  },
                })
              }
              className="nx-press min-h-[38px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs font-medium text-[var(--nx-text)] hover:border-[var(--nx-accent)] cursor-pointer"
            >
              Soft frost
            </button>
            <button
              type="button"
              onClick={() =>
                onUpdateSettings({
                  blurStyle: 'none',
                  blurOptions: {
                    radius: 0,
                    saturation: 100,
                    brightness: 100,
                    contrast: 100,
                  },
                })
              }
              className="nx-press min-h-[38px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs font-medium text-[var(--nx-text-muted)] hover:text-[var(--nx-text)] cursor-pointer"
            >
              Reset (Off)
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="flex items-center justify-between text-xs font-medium text-[var(--nx-text-muted)] tabular-nums">
              <span>Blur radius</span>
              <span className="font-mono text-[var(--nx-text)]">
                {blurOptions.radius === 0 ? 'Off (0px)' : `${blurOptions.radius}px`}
              </span>
            </span>
            <input
              type="range"
              min={0}
              max={40}
              step={1}
              value={blurOptions.radius}
              onChange={(e) => updateBlurOptions({ radius: Number(e.target.value) })}
              aria-label="Blur radius in pixels"
              className="mt-2 w-full accent-[var(--nx-accent)]"
            />
          </label>

          <label className="block">
            <span className="flex items-center justify-between text-xs font-medium text-[var(--nx-text-muted)] tabular-nums">
              <span>Glass saturation</span>
              <span className="font-mono text-[var(--nx-text)]">
                {blurOptions.saturation}%
              </span>
            </span>
            <input
              type="range"
              min={80}
              max={200}
              step={2}
              value={blurOptions.saturation}
              onChange={(e) => updateBlurOptions({ saturation: Number(e.target.value) })}
              aria-label="Glass saturation percentage"
              className="mt-2 w-full accent-[var(--nx-accent)]"
            />
          </label>

          <label className="block">
            <span className="flex items-center justify-between text-xs font-medium text-[var(--nx-text-muted)] tabular-nums">
              <span>Glass brightness</span>
              <span className="font-mono text-[var(--nx-text)]">
                {blurOptions.brightness}%
              </span>
            </span>
            <input
              type="range"
              min={60}
              max={130}
              step={1}
              value={blurOptions.brightness}
              onChange={(e) => updateBlurOptions({ brightness: Number(e.target.value) })}
              aria-label="Glass brightness percentage"
              className="mt-2 w-full accent-[var(--nx-accent)]"
            />
          </label>

          <label className="block">
            <span className="flex items-center justify-between text-xs font-medium text-[var(--nx-text-muted)] tabular-nums">
              <span>Glass contrast</span>
              <span className="font-mono text-[var(--nx-text)]">
                {blurOptions.contrast}%
              </span>
            </span>
            <input
              type="range"
              min={80}
              max={130}
              step={1}
              value={blurOptions.contrast}
              onChange={(e) => updateBlurOptions({ contrast: Number(e.target.value) })}
              aria-label="Glass contrast percentage"
              className="mt-2 w-full accent-[var(--nx-accent)]"
            />
          </label>
        </div>
      </div>

      {/* Surface Styles */}
      <div className={`${CARD_BG} space-y-5`}>
        <div>
          <h3 className="text-sm font-semibold text-[var(--nx-text)]">
            App background surface
          </h3>
          <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
            Controls the overall background finish of TUKRO.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
            {SURFACE_STYLES.map((style) => {
              const active = settings.appSurface === style.id;
              return (
                <button
                  key={style.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    triggerHaptic('tick');
                    void onUpdateSettings({ appSurface: style.id as SurfaceStyleId });
                  }}
                  className={`nx-press min-h-[54px] rounded-[var(--nx-radius)] border px-3 py-2 text-left cursor-pointer ${
                    active
                      ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)] ring-1 ring-[var(--nx-accent)]'
                      : 'border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)] hover:border-[var(--nx-text-muted)]'
                  }`}
                >
                  <div className="text-xs font-semibold">{style.label}</div>
                  <div className="mt-0.5 line-clamp-1 text-[11px] text-[var(--nx-text-muted)]">
                    {style.description}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="border-t border-[var(--nx-border)] pt-5">
          <h3 className="text-sm font-semibold text-[var(--nx-text)]">
            Note &amp; card surface
          </h3>
          <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
            Applies to note cards, list rows, gallery tiles, popups, and settings cards.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
            {SURFACE_STYLES.map((style) => {
              const active = settings.noteSurface === style.id;
              return (
                <button
                  key={style.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    triggerHaptic('tick');
                    void onUpdateSettings({ noteSurface: style.id as SurfaceStyleId });
                  }}
                  className={`nx-press min-h-[54px] rounded-[var(--nx-radius)] border px-3 py-2 text-left cursor-pointer ${
                    active
                      ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)] ring-1 ring-[var(--nx-accent)]'
                      : 'border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)] hover:border-[var(--nx-text-muted)]'
                  }`}
                >
                  <div className="text-xs font-semibold">{style.label}</div>
                  <div className="mt-0.5 line-clamp-1 text-[11px] text-[var(--nx-text-muted)]">
                    {style.description}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
        </div>
      )}
    </section>
  );
};

export interface PowerHomeSectionProps {
  settings: AppSettings;
  customFonts: CustomFontRecord[];
  onUpdateSettings: (patch: Partial<AppSettings>) => Promise<void>;
}

export const PowerHomeSection: React.FC<PowerHomeSectionProps> = ({
  settings,
  customFonts,
  onUpdateSettings,
}) => {
  const hc: HomeCustomizationConfig =
    settings.homeCustomization ?? DEFAULT_HOME_CUSTOMIZATION;
  const updateHC = (patch: Partial<HomeCustomizationConfig>) =>
    onUpdateSettings({ homeCustomization: { ...hc, ...patch } });

  return (
    <section key="home" className="nx-tab-enter space-y-6">
      <h2 className="text-base font-semibold text-[var(--nx-text)]">Home screen</h2>

      <div className={`${CARD_BG} space-y-3`}>
        <div>
          <h3 className="text-sm font-semibold text-[var(--nx-text)]">Default home view</h3>
          <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
            Switch between Cards, List, and customizable Gallery view anytime.
          </p>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              { mode: 'cards', label: 'Cards', Icon: LayoutGrid },
              { mode: 'list', label: 'List', Icon: List },
              { mode: 'gallery', label: 'Gallery', Icon: Images },
            ] as { mode: HomeViewMode; label: string; Icon: React.ComponentType<{ className?: string }> }[]
          ).map(({ mode, label, Icon }) => {
            const active = settings.homeView === mode;
            return (
              <button
                key={mode}
                type="button"
                aria-pressed={active}
                onClick={() => onUpdateSettings({ homeView: mode })}
                className={`nx-press inline-flex min-h-[48px] items-center justify-center gap-2 rounded-[var(--nx-radius)] border px-3 py-2 text-sm font-medium cursor-pointer ${
                  active
                    ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                    : 'border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                {label}
              </button>
            );
          })}
        </div>
      </div>

      <div className={`${CARD_BG} space-y-2`}>
        <div>
          <h3 className="text-sm font-semibold text-[var(--nx-text)]">Home style &amp; optional features</h3>
          <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
            Keep the clean everyday Home with search bar &amp; + button, or enable the classic docked toolbar and extra banners.
          </p>
        </div>
        <div className="divide-y divide-[var(--nx-border)]">
          {(
            [
              {
                key: 'minimalFocus' as const,
                label: 'Minimal focus rows',
                desc: 'Hide previews, thumbnails, and metadata on note rows.',
              },
              {
                key: 'showQuickShortcuts' as const,
                label: 'Quick shortcuts row',
                desc: 'Pin Quick note, Daily, Templates & Trash below the search bar.',
              },
              {
                key: 'showGreeting' as const,
                label: 'Greeting & date',
                desc: 'Display a time-of-day greeting above your notes.',
              },
              {
                key: 'showContinueCard' as const,
                label: 'Continue writing card',
                desc: 'Show your most recently edited note at the top.',
              },
              {
                key: 'showQuoteOnHome' as const,
                label: 'Daily quote banner',
                desc: 'Display your inspiration quote on the clean Home screen.',
              },
              {
                key: 'showDailySetupPrompt' as const,
                label: 'Daily setup prompt',
                desc: 'Show setup card until a Daily notes mode is chosen.',
              },
              {
                key: 'useClassicToolbar' as const,
                label: 'Classic docked toolbar',
                desc: 'Replace the clean search bar & + button with the customizable docked toolbar.',
              },
            ] as const
          ).map((item) => (
            <label
              key={item.key}
              className="flex min-h-[46px] cursor-pointer items-center justify-between gap-3 py-2"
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
                  void updateHC({ [item.key]: e.target.checked });
                }}
                className="h-5 w-5 shrink-0 accent-[var(--nx-accent)] cursor-pointer"
              />
            </label>
          ))}
        </div>
      </div>

      <div className={`${CARD_BG} space-y-4`}>
        <div>
          <h3 className="text-sm font-semibold text-[var(--nx-text)]">
            Gestures &amp; opening behavior
          </h3>
          <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
            Customize left and right card swipes and whether notes open in Reading or Edit mode first.
          </p>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <label className="block">
            <span className="text-xs font-medium text-[var(--nx-text-muted)]">
              Open existing note in
            </span>
            <select
              value={settings.defaultNoteMode}
              onChange={(e) =>
                onUpdateSettings({ defaultNoteMode: e.target.value as NoteOpenMode })
              }
              className="mt-1 w-full min-h-[44px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)]"
            >
              <option value="read-non-empty">Reading mode when non-empty</option>
              <option value="always-edit">Always Edit mode</option>
            </select>
          </label>

          <label className="block">
            <span className="text-xs font-medium text-[var(--nx-text-muted)]">
              Swipe left action
            </span>
            <select
              value={settings.swipeLeftAction}
              onChange={(e) =>
                onUpdateSettings({ swipeLeftAction: e.target.value as SwipeActionId })
              }
              className="mt-1 w-full min-h-[44px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)]"
            >
              {(Object.keys(SWIPE_ACTION_META) as SwipeActionId[]).map((id) => (
                <option key={id} value={id}>
                  {SWIPE_ACTION_META[id].label}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="text-xs font-medium text-[var(--nx-text-muted)]">
              Swipe right action
            </span>
            <select
              value={settings.swipeRightAction}
              onChange={(e) =>
                onUpdateSettings({ swipeRightAction: e.target.value as SwipeActionId })
              }
              className="mt-1 w-full min-h-[44px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)]"
            >
              {(Object.keys(SWIPE_ACTION_META) as SwipeActionId[]).map((id) => (
                <option key={id} value={id}>
                  {SWIPE_ACTION_META[id].label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {/* Home Folders, Ordering & Long-press */}
      <div className={`${CARD_BG} space-y-4`}>
        <div>
          <h3 className="text-sm font-semibold text-[var(--nx-text)]">
            Home layout, folders &amp; long press
          </h3>
          <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
            Show folders on Home in five layouts, reverse note ordering or scrolling, and pick what holding a note card does.
          </p>
        </div>

        <div className="space-y-3 border-t border-[var(--nx-border)] pt-3">
          <label className="inline-flex min-h-[40px] items-center gap-2.5 text-sm font-medium text-[var(--nx-text)] cursor-pointer">
            <input
              type="checkbox"
              checked={hc.showFolders}
              onChange={(e) => updateHC({ showFolders: e.target.checked })}
              className="h-4 w-4 accent-[var(--nx-accent)] cursor-pointer"
            />
            <span>Show folders on Home screen</span>
          </label>

          {hc.showFolders && (
            <>
              <div>
                <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                  Folder display style
                </span>
                <div className="mt-1.5 grid grid-cols-2 gap-1.5 sm:grid-cols-5">
                  {(
                    [
                      ['bar', 'Bar'],
                      ['cards', 'Cards'],
                      ['grouped', 'Grouped'],
                      ['grid', 'In grid'],
                      ['index', 'Index'],
                    ] as [HomeFolderLayout, string][]
                  ).map(([layout, label]) => (
                    <button
                      key={layout}
                      type="button"
                      aria-pressed={hc.folderLayout === layout}
                      onClick={() => updateHC({ folderLayout: layout })}
                      className={`nx-press min-h-[40px] rounded-md border px-2 text-xs font-medium cursor-pointer ${
                        hc.folderLayout === layout
                          ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                          : 'border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap gap-x-6 gap-y-2">
                <label className="inline-flex min-h-[38px] items-center gap-2 text-xs text-[var(--nx-text)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hc.showFolderCounts}
                    onChange={(e) => updateHC({ showFolderCounts: e.target.checked })}
                    className="h-4 w-4 accent-[var(--nx-accent)] cursor-pointer"
                  />
                  <span>Show note counts</span>
                </label>
                <label className="inline-flex min-h-[38px] items-center gap-2 text-xs text-[var(--nx-text)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hc.showEmptyFolders}
                    onChange={(e) => updateHC({ showEmptyFolders: e.target.checked })}
                    className="h-4 w-4 accent-[var(--nx-accent)] cursor-pointer"
                  />
                  <span>Include empty folders</span>
                </label>
              </div>
            </>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 border-t border-[var(--nx-border)] pt-3 sm:grid-cols-3">
          <label className="block">
            <span className="text-xs font-medium text-[var(--nx-text-muted)]">
              Sort notes by
            </span>
            <select
              value={hc.sortBy}
              onChange={(e) => updateHC({ sortBy: e.target.value as HomeSortBy })}
              className="mt-1 w-full min-h-[44px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)]"
            >
              <option value="updated">Last edited</option>
              <option value="created">Date created</option>
              <option value="title">Title (A–Z)</option>
            </select>
          </label>

          <label className="block">
            <span className="text-xs font-medium text-[var(--nx-text-muted)]">
              Scroll direction
            </span>
            <select
              value={hc.scrollDirection}
              onChange={(e) =>
                updateHC({ scrollDirection: e.target.value as 'vertical' | 'horizontal' })
              }
              className="mt-1 w-full min-h-[44px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)]"
            >
              <option value="vertical">Vertical list/grid</option>
              <option value="horizontal">Horizontal shelf</option>
            </select>
          </label>

          <label className="block">
            <span className="text-xs font-medium text-[var(--nx-text-muted)]">
              Long-press on card
            </span>
            <select
              value={hc.longPressMode}
              onChange={(e) =>
                updateHC({ longPressMode: e.target.value as HomeLongPressMode })
              }
              className="mt-1 w-full min-h-[44px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)]"
            >
              <option value="menu">Quick action sheet</option>
              <option value="select">Multi-select batch mode</option>
              <option value="pin">Pin / Unpin note</option>
              <option value="folder">Move to folder</option>
              <option value="tags">Edit tags</option>
              <option value="edit">Open in Edit mode</option>
              <option value="delete">Move to trash</option>
              <option value="none">Do nothing</option>
            </select>
          </label>
        </div>

        <div className="flex flex-wrap gap-x-6 gap-y-2">
          <label className="inline-flex min-h-[38px] items-center gap-2 text-xs text-[var(--nx-text)] cursor-pointer">
            <input
              type="checkbox"
              checked={hc.reverseOrder}
              onChange={(e) => updateHC({ reverseOrder: e.target.checked })}
              className="h-4 w-4 accent-[var(--nx-accent)] cursor-pointer"
            />
            <span>Reverse note order</span>
          </label>
          <label className="inline-flex min-h-[38px] items-center gap-2 text-xs text-[var(--nx-text)] cursor-pointer">
            <input
              type="checkbox"
              checked={hc.pinnedFirst}
              onChange={(e) => updateHC({ pinnedFirst: e.target.checked })}
              className="h-4 w-4 accent-[var(--nx-accent)] cursor-pointer"
            />
            <span>Keep pinned notes first</span>
          </label>
          <label className="inline-flex min-h-[38px] items-center gap-2 text-xs text-[var(--nx-text)] cursor-pointer">
            <input
              type="checkbox"
              checked={hc.startAtEnd}
              onChange={(e) => updateHC({ startAtEnd: e.target.checked })}
              className="h-4 w-4 accent-[var(--nx-accent)] cursor-pointer"
            />
            <span>Start scrolled at end</span>
          </label>
        </div>
      </div>

      {/* Home Buttons Position */}
      <div className={`${CARD_BG} space-y-3`}>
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
      <div className={`${CARD_BG} space-y-4`}>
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

      {/* Cards, List & Gallery Customization */}
      <div className={`${CARD_BG} space-y-4`}>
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

      <div className={`${CARD_BG} space-y-4`}>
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

      <div className={`${CARD_BG} space-y-4`}>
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
  );
};

export interface PowerReadingSectionProps {
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => Promise<void>;
}

export const PowerReadingSection: React.FC<PowerReadingSectionProps> = ({
  settings,
  onUpdateSettings,
}) => {
  const rg: ReadingGesturesConfig = settings.readingGestures ?? DEFAULT_READING_GESTURES;
  const rt: ReaderTypographyConfig = settings.readerTypography ?? DEFAULT_READER_TYPOGRAPHY;
  const sa: ScrollAnimationConfig = settings.scrollAnimation ?? DEFAULT_SCROLL_ANIMATION;
  const lg: LightboxGesturesConfig = settings.lightboxGestures ?? DEFAULT_LIGHTBOX_GESTURES;

  const updateRG = (patch: Partial<ReadingGesturesConfig>) =>
    onUpdateSettings({ readingGestures: { ...rg, ...patch } });
  const updateRT = (patch: Partial<ReaderTypographyConfig>) =>
    onUpdateSettings({ readerTypography: { ...rt, ...patch } });
  const updateSA = (patch: Partial<ScrollAnimationConfig>) =>
    onUpdateSettings({ scrollAnimation: { ...sa, ...patch } });
  const updateLG = (patch: Partial<LightboxGesturesConfig>) =>
    onUpdateSettings({ lightboxGestures: { ...lg, ...patch } });

  const actionKeys = Object.keys(READING_GESTURE_ACTION_META) as ReadingGestureActionId[];
  const sensLabel =
    rg.sensitivity <= 0.7 ? 'Gentle' : rg.sensitivity >= 1.3 ? 'Firm' : 'Balanced';
  const previewFont =
    rt.fontOverride === 'serif'
      ? 'Georgia, "Iowan Old Style", serif'
      : rt.fontOverride === 'mono'
        ? 'ui-monospace, Menlo, monospace'
        : rt.fontOverride === 'sans'
          ? 'ui-sans-serif, system-ui, sans-serif'
          : 'var(--nx-font-body)';

  return (
    <section key="reading" className="nx-tab-enter space-y-5">
      <div>
        <h2 className="text-base font-semibold text-[var(--nx-text)]">Reading mode</h2>
        <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
          Customize reading typography, swipe &amp; pinch navigation gestures, and reading behavior in one place.
        </p>
      </div>

      <div className={`${CARD_BG} grid grid-cols-1 gap-4 sm:grid-cols-2`}>
        <label className="block">
          <span className="text-xs font-medium text-[var(--nx-text-muted)]">
            Default note opening mode
          </span>
          <select
            value={settings.defaultNoteMode}
            onChange={(e) =>
              onUpdateSettings({ defaultNoteMode: e.target.value as NoteOpenMode })
            }
            className="mt-1 w-full min-h-[44px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)]"
          >
            <option value="read-non-empty">Reading mode when non-empty</option>
            <option value="always-edit">Always Edit mode</option>
          </select>
        </label>

        <div className="flex flex-col justify-center gap-1">
          <label className="inline-flex min-h-[38px] items-center gap-2 text-xs text-[var(--nx-text)] cursor-pointer">
            <input
              type="checkbox"
              checked={sa.progressBar}
              onChange={(e) => updateSA({ progressBar: e.target.checked })}
              className="h-4 w-4 accent-[var(--nx-accent)] cursor-pointer"
            />
            <span>Show reading progress hairline along top edge</span>
          </label>
          <label className="inline-flex min-h-[38px] items-center gap-2 text-xs text-[var(--nx-text)] cursor-pointer">
            <input
              type="checkbox"
              checked={sa.smoothScroll}
              onChange={(e) => updateSA({ smoothScroll: e.target.checked })}
              className="h-4 w-4 accent-[var(--nx-accent)] cursor-pointer"
            />
            <span>Smooth scrolling inside notes</span>
          </label>
        </div>
      </div>

      <div className={`${CARD_BG} space-y-4`}>
        <div>
          <h3 className="text-sm font-semibold text-[var(--nx-text)]">
            Typography &amp; page measure
          </h3>
          <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
            Applies automatically whenever you read a note.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="flex items-center justify-between text-xs font-medium text-[var(--nx-text-muted)] tabular-nums">
              <span>Line height</span>
              <span className="font-mono text-[var(--nx-text)]">{rt.lineHeight.toFixed(2)}</span>
            </span>
            <input
              type="range"
              min={1.35}
              max={2.0}
              step={0.05}
              value={rt.lineHeight}
              onChange={(e) => updateRT({ lineHeight: Number(e.target.value) })}
              className="mt-2 w-full accent-[var(--nx-accent)]"
            />
          </label>

          <label className="block">
            <span className="flex items-center justify-between text-xs font-medium text-[var(--nx-text-muted)] tabular-nums">
              <span>Letter spacing</span>
              <span className="font-mono text-[var(--nx-text)]">
                {rt.letterSpacing.toFixed(2)}em
              </span>
            </span>
            <input
              type="range"
              min={-0.02}
              max={0.06}
              step={0.01}
              value={rt.letterSpacing}
              onChange={(e) => updateRT({ letterSpacing: Number(e.target.value) })}
              className="mt-2 w-full accent-[var(--nx-accent)]"
            />
          </label>

          <div>
            <span className="block text-xs font-medium text-[var(--nx-text-muted)]">
              Column width
            </span>
            <div className="mt-1.5 grid grid-cols-3 gap-1.5">
              {(['narrow', 'balanced', 'wide'] as const).map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => {
                    triggerHaptic('tap');
                    void updateRT({ pageWidth: w });
                  }}
                  aria-pressed={rt.pageWidth === w}
                  className={`nx-press min-h-[40px] rounded-md border text-xs font-medium capitalize cursor-pointer ${
                    rt.pageWidth === w
                      ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                      : 'border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)]'
                  }`}
                >
                  {w}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-[var(--nx-text-muted)]">
              Reader font face
            </span>
            <div className="mt-1.5 grid grid-cols-4 gap-1.5">
              {(['theme', 'sans', 'serif', 'mono'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => {
                    triggerHaptic('tap');
                    void updateRT({ fontOverride: f });
                  }}
                  aria-pressed={rt.fontOverride === f}
                  className={`nx-press min-h-[40px] rounded-md border text-xs font-medium capitalize cursor-pointer ${
                    rt.fontOverride === f
                      ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                      : 'border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)]'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)]/70 p-4">
          <div
            className="mx-auto text-sm text-[var(--nx-text)]"
            style={{
              fontFamily: previewFont,
              lineHeight: rt.lineHeight,
              letterSpacing: `${rt.letterSpacing}em`,
              maxWidth:
                rt.pageWidth === 'narrow'
                  ? '46ch'
                  : rt.pageWidth === 'wide'
                    ? '100%'
                    : '60ch',
            }}
          >
            A calm page lets ideas settle cleanly. Adjust spacing, width, and reader typeface above until long notes feel effortless on your eyes.
          </div>
        </div>
      </div>

      <div className={`${CARD_BG} space-y-4`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[var(--nx-text)]">Reading mode gestures</h3>
            <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
              Remap swipe left, swipe right, and two-finger pinch actions while reading notes.
            </p>
          </div>
          <label className="inline-flex min-h-[44px] shrink-0 items-center gap-2 text-xs font-medium text-[var(--nx-text)] cursor-pointer">
            <input
              type="checkbox"
              checked={rg.enabled}
              onChange={(e) => updateRG({ enabled: e.target.checked })}
              className="h-4 w-4 accent-[var(--nx-accent)] cursor-pointer"
            />
            <span>{rg.enabled ? 'Enabled' : 'Disabled'}</span>
          </label>
        </div>

        <div className={`space-y-3 ${rg.enabled ? '' : 'opacity-50 pointer-events-none'}`}>
          {(
            [
              { key: 'swipeLeft', title: 'Swipe left', hint: 'Drag across the note to the left', binding: rg.swipeLeft },
              { key: 'swipeRight', title: 'Swipe right', hint: 'Drag across the note to the right', binding: rg.swipeRight },
              { key: 'pinch', title: 'Two-finger pinch', hint: 'Pinch in or spread out with two fingers', binding: rg.pinch },
            ] as const
          ).map((row) => (
            <div
              key={row.key}
              className="flex flex-col gap-2 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)]/50 p-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[var(--nx-text)]">{row.title}</div>
                <div className="text-[11px] text-[var(--nx-text-muted)]">{row.hint}</div>
              </div>
              <div className="flex items-center gap-2.5 sm:shrink-0">
                <label className="inline-flex min-h-[38px] items-center gap-1.5 text-xs text-[var(--nx-text)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={row.binding.enabled}
                    onChange={(e) =>
                      updateRG({
                        [row.key]: { ...row.binding, enabled: e.target.checked },
                      })
                    }
                    className="h-4 w-4 accent-[var(--nx-accent)] cursor-pointer"
                  />
                  <span>On</span>
                </label>
                <select
                  aria-label={`${row.title} action`}
                  value={row.binding.action}
                  disabled={!row.binding.enabled}
                  onChange={(e) =>
                    updateRG({
                      [row.key]: {
                        ...row.binding,
                        action: e.target.value as ReadingGestureActionId,
                      },
                    })
                  }
                  className="min-h-[40px] min-w-[160px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-surface)] px-2.5 text-xs text-[var(--nx-text)] disabled:opacity-50"
                >
                  {actionKeys.map((aid) => (
                    <option key={aid} value={aid}>
                      {READING_GESTURE_ACTION_META[aid].label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ))}

          <div className="grid grid-cols-1 gap-4 pt-1 sm:grid-cols-2">
            <label className="block">
              <span className="flex items-center justify-between text-xs font-medium text-[var(--nx-text-muted)] tabular-nums">
                <span>Gesture sensitivity</span>
                <span className="font-mono text-[var(--nx-text)]">
                  {sensLabel} · {rg.sensitivity.toFixed(1)}×
                </span>
              </span>
              <input
                type="range"
                min={0.4}
                max={1.6}
                step={0.1}
                value={rg.sensitivity}
                onChange={(e) => updateRG({ sensitivity: Number(e.target.value) })}
                className="mt-2.5 w-full accent-[var(--nx-accent)]"
              />
              <div className="mt-1 flex justify-between text-[11px] text-[var(--nx-text-muted)]">
                <span>Easier trigger</span>
                <span>More deliberate</span>
              </div>
            </label>

            <label className="inline-flex min-h-[44px] items-center gap-2 self-center text-xs text-[var(--nx-text)] cursor-pointer">
              <input
                type="checkbox"
                checked={rg.showHints}
                onChange={(e) => updateRG({ showHints: e.target.checked })}
                className="h-4 w-4 accent-[var(--nx-accent)] cursor-pointer"
              />
              <span>Show swipe &amp; pinch edge indicator while gesturing</span>
            </label>
          </div>
        </div>
      </div>

      <div className={`${CARD_BG} space-y-4`}>
        <div>
          <h3 className="text-sm font-semibold text-[var(--nx-text)]">
            Full-screen box &amp; poster gestures
          </h3>
          <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
            Full-screen previews use clean gestures instead of arrow buttons. Pick which gestures stay active.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {(
            [
              ['swipeNavigate', 'Swipe left / right between items'],
              ['swipeDownClose', 'Swipe down to close full screen'],
              ['pinchDoubleTapZoom', 'Pinch & double-tap to zoom'],
              ['edgeTapNavigate', 'Tap left / right screen edges to step'],
            ] as [keyof Omit<LightboxGesturesConfig, 'sensitivity'>, string][]
          ).map(([key, label]) => (
            <label
              key={key}
              className="inline-flex min-h-[42px] items-center gap-2.5 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-xs font-medium text-[var(--nx-text)] cursor-pointer"
            >
              <input
                type="checkbox"
                checked={Boolean(lg[key])}
                onChange={(e) => updateLG({ [key]: e.target.checked })}
                className="h-4 w-4 accent-[var(--nx-accent)] cursor-pointer"
              />
              <span>{label}</span>
            </label>
          ))}
        </div>

        <div>
          <span className="text-xs font-medium text-[var(--nx-text-muted)]">Swipe sensitivity</span>
          <div className="mt-1.5 grid grid-cols-3 gap-1.5">
            {(
              [
                ['gentle', 'Gentle'],
                ['balanced', 'Balanced'],
                ['firm', 'Firm'],
              ] as [LightboxGestureSensitivity, string][]
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                aria-pressed={lg.sensitivity === val}
                onClick={() => updateLG({ sensitivity: val })}
                className={`nx-press min-h-[40px] rounded-md border text-xs font-medium cursor-pointer ${
                  lg.sensitivity === val
                    ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                    : 'border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};
