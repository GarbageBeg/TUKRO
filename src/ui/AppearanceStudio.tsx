import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  Image as ImageIcon,
  Layers,
  Palette,
  Pin,
  PinOff,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  AppSettings,
  BlurCustomOptions,
  BlurStyleId,
  CustomFontRecord,
  SurfaceStyleId,
  ThemeDefinition,
  WallpaperAnimationId,
  WallpaperEffectsConfig,
} from '../types/settings';
import { WallpaperBackdrop } from '../animations/WallpaperBackdrop';
import {
  DEFAULT_WALLPAPER_EFFECTS,
  WALLPAPER_ANIMATION_OPTIONS,
  normalizeWallpaperEffects,
} from '../animations/wallpapers';
import { resolveFontStack } from '../editor/syntax';
import { validateThemeJson } from '../extensions/extensionHost';
import { compressAndStoreImage, triggerBlobDownload, useMediaBlobUrl } from '../storage/backup';
import {
  DEFAULT_READER_TYPOGRAPHY,
  DEFAULT_THEMES,
  DEFAULT_UI_TEXT,
} from '../storage/defaults';
import { FontsAndTextStudio } from './FontsAndTextStudio';
import { StudioSlider, useStudioPinPreview } from './StudioSlider';
import {
  BLUR_STYLES,
  SURFACE_STYLES,
  blurOptionsFromPreset,
  computeBlurFilter,
} from './surfaces';
import { createId, triggerHaptic } from './utils';

export type AppearanceCategoryId =
  | 'themes'
  | 'colors'
  | 'surfaces'
  | 'blur'
  | 'wallpaper'
  | 'effects'
  | 'fonts';

interface AppearanceStudioProps {
  settings: AppSettings;
  activeTheme: ThemeDefinition;
  themes: ThemeDefinition[];
  customFonts: CustomFontRecord[];
  initialCategory?: AppearanceCategoryId;
  onUpdateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onSelectTheme: (themeId: string, extraPatch?: Partial<AppSettings>) => Promise<void>;
  onSaveTheme: (theme: ThemeDefinition) => Promise<void>;
  onDeleteTheme: (themeId: string) => Promise<void>;
  onDataChanged?: () => Promise<void>;
}

const APPEARANCE_CATEGORIES: {
  id: AppearanceCategoryId;
  label: string;
  desc: string;
}[] = [
  { id: 'themes', label: 'Themes', desc: 'Switch palettes, radius & spacing scale' },
  { id: 'colors', label: 'Colors', desc: 'Custom colors, borders & editor syntax tokens' },
  { id: 'surfaces', label: 'Surfaces', desc: 'Paper textures, glass panes & card finishes' },
  { id: 'blur', label: 'Blur', desc: 'Optical frost radius, saturation & contrast' },
  { id: 'wallpaper', label: 'Wallpaper', desc: 'Background image, scrim, vignette & grain' },
  { id: 'effects', label: 'Effects', desc: 'Top-layer ambient particles & motion glow' },
  { id: 'fonts', label: 'Fonts & Text', desc: 'Typefaces, text sizes, imports & app labels' },
];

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

const COLOR_MOOD_PRESETS: {
  id: string;
  label: string;
  isDark: boolean;
  colors: ThemeDefinition['colors'];
}[] = [
  {
    id: 'warm-paper',
    label: 'Warm Paper',
    isDark: false,
    colors: {
      background: '#f7f4ed',
      surface: '#ffffff',
      surfaceAlt: '#efece4',
      text: '#1f1e1b',
      textMuted: '#6a655c',
      accent: '#2c4a3e',
      accentContrast: '#ffffff',
      border: '#dfd9cc',
    },
  },
  {
    id: 'obsidian',
    label: 'Obsidian',
    isDark: true,
    colors: {
      background: '#111215',
      surface: '#1a1c21',
      surfaceAlt: '#24272f',
      text: '#eceae4',
      textMuted: '#999790',
      accent: '#e2e0d8',
      accentContrast: '#111215',
      border: '#2c303a',
    },
  },
  {
    id: 'forest-ink',
    label: 'Forest Ink',
    isDark: true,
    colors: {
      background: '#0f1714',
      surface: '#16221d',
      surfaceAlt: '#1e2f28',
      text: '#e7efe9',
      textMuted: '#93aba0',
      accent: '#6ec49c',
      accentContrast: '#0b1510',
      border: '#283d34',
    },
  },
  {
    id: 'nord-slate',
    label: 'Nord Slate',
    isDark: true,
    colors: {
      background: '#141820',
      surface: '#1c222d',
      surfaceAlt: '#242b39',
      text: '#e5e9f0',
      textMuted: '#97a3b6',
      accent: '#7aa2f7',
      accentContrast: '#0d1320',
      border: '#2d3546',
    },
  },
  {
    id: 'espresso',
    label: 'Espresso',
    isDark: true,
    colors: {
      background: '#161210',
      surface: '#211b18',
      surfaceAlt: '#2c2420',
      text: '#f2eae2',
      textMuted: '#ab9c90',
      accent: '#d99b66',
      accentContrast: '#1c120a',
      border: '#382e28',
    },
  },
  {
    id: 'sakura',
    label: 'Sakura',
    isDark: false,
    colors: {
      background: '#fcf6f7',
      surface: '#ffffff',
      surfaceAlt: '#f6eaed',
      text: '#291c20',
      textMuted: '#786168',
      accent: '#b84b68',
      accentContrast: '#ffffff',
      border: '#ebd8dd',
    },
  },
  {
    id: 'cobalt',
    label: 'Cobalt',
    isDark: false,
    colors: {
      background: '#f4f7fb',
      surface: '#ffffff',
      surfaceAlt: '#e7eef7',
      text: '#131d2e',
      textMuted: '#58677f',
      accent: '#2356c7',
      accentContrast: '#ffffff',
      border: '#d3deed',
    },
  },
  {
    id: 'sandstone',
    label: 'Sandstone',
    isDark: false,
    colors: {
      background: '#f4eee4',
      surface: '#fbf8f2',
      surfaceAlt: '#eae1d2',
      text: '#29221a',
      textMuted: '#726455',
      accent: '#a34a28',
      accentContrast: '#ffffff',
      border: '#ddd1bf',
    },
  },
];

const WALLPAPER_MOOD_PRESETS: {
  id: string;
  label: string;
  scrim: number;
  fx: Partial<WallpaperEffectsConfig>;
}[] = [
  {
    id: 'clean',
    label: 'Clean',
    scrim: 25,
    fx: { blur: 0, brightness: 100, contrast: 100, saturation: 100, vignette: 0, grain: 0, tintColor: '', tintOpacity: 0 },
  },
  {
    id: 'editorial',
    label: 'Editorial',
    scrim: 38,
    fx: { blur: 3, brightness: 96, contrast: 106, saturation: 85, vignette: 24, grain: 10, tintColor: '', tintOpacity: 0 },
  },
  {
    id: 'dreamy',
    label: 'Dreamy',
    scrim: 30,
    fx: { blur: 12, brightness: 108, contrast: 94, saturation: 120, vignette: 10, grain: 4, tintColor: '', tintOpacity: 0 },
  },
  {
    id: 'moody',
    label: 'Moody',
    scrim: 58,
    fx: { blur: 6, brightness: 76, contrast: 112, saturation: 80, vignette: 48, grain: 12, tintColor: '', tintOpacity: 0 },
  },
  {
    id: 'film',
    label: 'Film',
    scrim: 34,
    fx: { blur: 1, brightness: 98, contrast: 108, saturation: 90, vignette: 32, grain: 22, tintColor: '', tintOpacity: 0 },
  },
  {
    id: 'crisp',
    label: 'Crisp',
    scrim: 18,
    fx: { blur: 0, brightness: 104, contrast: 110, saturation: 115, vignette: 0, grain: 0, tintColor: '', tintOpacity: 0 },
  },
  {
    id: 'warm',
    label: 'Warm',
    scrim: 36,
    fx: { blur: 4, brightness: 102, contrast: 102, saturation: 110, vignette: 18, grain: 6, tintColor: '#a34a28', tintOpacity: 16 },
  },
  {
    id: 'velvet',
    label: 'Velvet',
    scrim: 48,
    fx: { blur: 16, brightness: 84, contrast: 105, saturation: 130, vignette: 38, grain: 8, tintColor: '', tintOpacity: 0 },
  },
];

const FONT_PAIRING_PRESETS: {
  id: string;
  label: string;
  display: string;
  noteTitle: string;
  body: string;
  fontSize: number;
  lineHeight: number;
}[] = [
  { id: 'editorial', label: 'Editorial', display: 'editorial-serif', noteTitle: 'editorial-serif', body: 'system-sans', fontSize: 16, lineHeight: 1.65 },
  { id: 'modern', label: 'Modern UI', display: 'system-sans', noteTitle: 'system-sans', body: 'system-sans', fontSize: 16, lineHeight: 1.6 },
  { id: 'classic', label: 'Classic', display: 'classic-serif', noteTitle: 'classic-serif', body: 'classic-serif', fontSize: 17, lineHeight: 1.75 },
  { id: 'mono', label: 'Studio Mono', display: 'system-mono', noteTitle: 'system-mono', body: 'system-mono', fontSize: 15, lineHeight: 1.6 },
  { id: 'humanist', label: 'Warm', display: 'editorial-serif', noteTitle: 'humanist-sans', body: 'humanist-sans', fontSize: 16, lineHeight: 1.7 },
  { id: 'rounded', label: 'Soft', display: 'rounded-sans', noteTitle: 'rounded-sans', body: 'system-sans', fontSize: 16, lineHeight: 1.65 },
  { id: 'compact', label: 'Compact', display: 'system-sans', noteTitle: 'system-sans', body: 'system-sans', fontSize: 14, lineHeight: 1.45 },
  { id: 'large', label: 'Reader', display: 'editorial-serif', noteTitle: 'editorial-serif', body: 'humanist-sans', fontSize: 19, lineHeight: 1.8 },
];

const BLUR_PRESET_TILES = BLUR_STYLES.slice(0, 8);

export const AppearanceStudio: React.FC<AppearanceStudioProps> = ({
  settings,
  activeTheme,
  themes,
  customFonts,
  initialCategory = 'themes',
  onUpdateSettings,
  onSelectTheme,
  onSaveTheme,
  onDeleteTheme,
  onDataChanged,
}) => {
  const [activeCategory, setActiveCategory] = useState<AppearanceCategoryId>(initialCategory);
  const [pulseActive, setPulseActive] = useState(true);
  const [pinPreview, togglePinPreview] = useStudioPinPreview();

  // Category sub-mode toggles (segmented pills inside the interactive left card)
  const [themeToneFilter, setThemeToneFilter] = useState<'all' | 'light' | 'dark'>('all');
  const [colorSubTab, setColorSubTab] = useState<'palette' | 'syntax'>('palette');
  const [surfaceTarget, setSurfaceTarget] = useState<'app' | 'note'>('note');
  const [blurSubTab, setBlurSubTab] = useState<'optics' | 'backdrop'>('optics');
  const [wallSubTab, setWallSubTab] = useState<'image' | 'tint'>('image');
  const [fxSubTab, setFxSubTab] = useState<'stage' | 'options'>('stage');

  // Theme editing & import/export state
  const [namedColorKey, setNamedColorKey] = useState('');
  const [namedColorVal, setNamedColorVal] = useState('#2c4a3e');
  const [themeStatus, setThemeStatus] = useState('');
  const [themeError, setThemeError] = useState('');
  const [wallError, setWallError] = useState('');
  const themeImportRef = useRef<HTMLInputElement>(null);
  const homeWallpaperInputRef = useRef<HTMLInputElement>(null);
  const pulseRafRef = useRef<number | null>(null);

  useEffect(() => {
    setActiveCategory(initialCategory);
  }, [initialCategory]);

  const triggerPulse = useCallback(() => {
    if (pulseRafRef.current !== null) cancelAnimationFrame(pulseRafRef.current);
    setPulseActive(false);
    pulseRafRef.current = requestAnimationFrame(() => {
      pulseRafRef.current = requestAnimationFrame(() => {
        setPulseActive(true);
        pulseRafRef.current = null;
      });
    });
  }, []);

  useEffect(() => {
    triggerPulse();
  }, [activeCategory, triggerPulse]);

  useEffect(() => {
    return () => {
      if (pulseRafRef.current !== null) cancelAnimationFrame(pulseRafRef.current);
    };
  }, []);

  const homeWallpaperUrl = useMediaBlobUrl(settings.homeWallpaper);
  const blurOptions: BlurCustomOptions =
    settings.blurOptions ?? blurOptionsFromPreset(settings.blurStyle);
  const computedBlur = useMemo(() => computeBlurFilter(blurOptions), [blurOptions]);
  const wallpaperFx = useMemo(
    () => normalizeWallpaperEffects(settings.wallpaperEffects),
    [settings.wallpaperEffects],
  );
  const typo = settings.readerTypography ?? DEFAULT_READER_TYPOGRAPHY;

  const updateBlurOptions = (patch: Partial<BlurCustomOptions>) => {
    void onUpdateSettings({
      blurOptions: { ...blurOptions, ...patch },
    });
  };

  const selectBlurPreset = (id: BlurStyleId) => {
    triggerHaptic('tap');
    const opts = blurOptionsFromPreset(id);
    void onUpdateSettings({ blurStyle: id, blurOptions: opts });
    triggerPulse();
  };

  const updateWallpaperFx = (patch: Partial<WallpaperEffectsConfig>) => {
    void onUpdateSettings({ wallpaperEffects: { ...wallpaperFx, ...patch } });
  };

  const ensureEditableTheme = async (
    transform: (draft: ThemeDefinition) => ThemeDefinition,
  ) => {
    if (!activeTheme.builtIn && !activeTheme.addonId) {
      await onSaveTheme(transform({
        ...activeTheme,
        colors: { ...activeTheme.colors },
        namedColors: { ...activeTheme.namedColors },
      }));
      return;
    }
    const baseCopy: ThemeDefinition = {
      ...activeTheme,
      id: createId('theme'),
      name: `${activeTheme.name} Custom`,
      builtIn: false,
      addonId: undefined,
      colors: { ...activeTheme.colors },
      namedColors: { ...activeTheme.namedColors },
    };
    const next = transform(baseCopy);
    await onSaveTheme(next);
    onSelectTheme(next.id);
    setThemeStatus(`Created editable theme “${next.name}”.`);
  };

  const handleDuplicateTheme = async (base: ThemeDefinition) => {
    triggerHaptic('tap');
    const copy: ThemeDefinition = {
      ...base,
      id: createId('theme'),
      name: `${base.name} Copy`,
      builtIn: false,
      addonId: undefined,
      colors: { ...base.colors },
      namedColors: { ...base.namedColors },
    };
    await onSaveTheme(copy);
    onSelectTheme(copy.id);
    setThemeStatus(`Created “${copy.name}”.`);
    triggerPulse();
  };

  const handleExportTheme = (theme: ThemeDefinition) => {
    const blob = new Blob([JSON.stringify(theme, null, 2)], { type: 'application/json' });
    triggerBlobDownload(
      blob,
      `${theme.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.theme.json`,
    );
  };

  const handleImportTheme = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setThemeError('');
    setThemeStatus('');
    try {
      const parsed = JSON.parse(await file.text());
      const check = validateThemeJson(parsed);
      if (!check.ok) {
        setThemeError(check.error);
        return;
      }
      const next: ThemeDefinition = {
        ...check.data,
        id: check.data.builtIn ? createId('theme') : check.data.id,
        builtIn: false,
      };
      await onSaveTheme(next);
      onSelectTheme(next.id);
      setThemeStatus(`Imported theme “${next.name}”.`);
      triggerPulse();
    } catch {
      setThemeError('Could not read theme JSON file.');
    }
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
      triggerPulse();
    } catch (err) {
      setWallError(err instanceof Error ? err.message : 'Could not load wallpaper image.');
    }
  };

  // Determine customized dots for each category pill
  const customizedMap = useMemo<Record<AppearanceCategoryId, boolean>>(() => {
    const defaultThemeId = DEFAULT_THEMES[0]?.id;
    return {
      themes:
        settings.activeThemeId !== defaultThemeId ||
        activeTheme.cornerRadius !== 12 ||
        Math.abs(activeTheme.spacingScale - 1) > 0.01,
      colors: !activeTheme.builtIn || Object.keys(activeTheme.namedColors).length > 5,
      surfaces:
        settings.appSurface !== 'solid-paper' ||
        settings.noteSurface !== 'solid-paper' ||
        !settings.immersiveMode,
      blur: computedBlur.active || settings.blurStyle !== 'none',
      wallpaper:
        Boolean(settings.homeWallpaper) ||
        settings.homeWallpaperScrim !== 25 ||
        wallpaperFx.blur > 0 ||
        wallpaperFx.vignette > 0 ||
        wallpaperFx.grain > 0,
      effects: wallpaperFx.animation !== 'none',
      fonts:
        Boolean(settings.fontDisplay) ||
        Boolean(settings.fontNoteTitle) ||
        Boolean(settings.fontBody) ||
        settings.editorFontSize !== 16 ||
        Math.abs(typo.lineHeight - DEFAULT_READER_TYPOGRAPHY.lineHeight) > 0.02 ||
        settings.titleBar.text !== 'TUKRO',
    };
  }, [activeTheme, computedBlur.active, settings, typo.lineHeight, wallpaperFx]);

  const customizedCount = Object.values(customizedMap).filter(Boolean).length;

  const resetCategory = (cat: AppearanceCategoryId) => {
    triggerHaptic('snap');
    if (cat === 'themes') {
      const def = DEFAULT_THEMES[0];
      if (def) void onSelectTheme(def.id);
    } else if (cat === 'colors') {
      const builtInMatch = DEFAULT_THEMES.find((t) => t.id === activeTheme.id);
      if (!builtInMatch && DEFAULT_THEMES[0]) {
        void onSelectTheme(DEFAULT_THEMES[0].id);
      }
    } else if (cat === 'surfaces') {
      void onUpdateSettings({
        appSurface: 'solid-paper',
        noteSurface: 'solid-paper',
        immersiveMode: true,
      });
    } else if (cat === 'blur') {
      void onUpdateSettings({
        blurStyle: 'none',
        blurOptions: blurOptionsFromPreset('none'),
      });
    } else if (cat === 'wallpaper') {
      void onUpdateSettings({
        homeWallpaper: undefined,
        homeWallpaperScrim: 25,
        homeWallpaperFit: 'cover',
        wallpaperEffects: {
          ...wallpaperFx,
          blur: DEFAULT_WALLPAPER_EFFECTS.blur,
          brightness: DEFAULT_WALLPAPER_EFFECTS.brightness,
          contrast: DEFAULT_WALLPAPER_EFFECTS.contrast,
          saturation: DEFAULT_WALLPAPER_EFFECTS.saturation,
          vignette: DEFAULT_WALLPAPER_EFFECTS.vignette,
          grain: DEFAULT_WALLPAPER_EFFECTS.grain,
          tintColor: DEFAULT_WALLPAPER_EFFECTS.tintColor,
          tintOpacity: DEFAULT_WALLPAPER_EFFECTS.tintOpacity,
        },
      });
    } else if (cat === 'effects') {
      void onUpdateSettings({
        wallpaperEffects: {
          ...wallpaperFx,
          animation: 'none',
          animOpacity: DEFAULT_WALLPAPER_EFFECTS.animOpacity,
          animSpeed: DEFAULT_WALLPAPER_EFFECTS.animSpeed,
          animDensity: DEFAULT_WALLPAPER_EFFECTS.animDensity,
          animBlur: DEFAULT_WALLPAPER_EFFECTS.animBlur,
          animColor: '',
        },
      });
    } else if (cat === 'fonts') {
      void onUpdateSettings({
        fontDisplay: '',
        fontNoteTitle: '',
        fontBody: '',
        editorFont: 'system-sans',
        editorFontSize: 16,
        readerTypography: DEFAULT_READER_TYPOGRAPHY,
        titleBar: { ...settings.titleBar, text: 'TUKRO', color: '', font: 'editorial-serif' },
        uiText: DEFAULT_UI_TEXT,
      });
    }
    triggerPulse();
  };

  const resetAllAppearance = () => {
    triggerHaptic('snap');
    const def = DEFAULT_THEMES[0];
    if (def) void onSelectTheme(def.id);
    void onUpdateSettings({
      appSurface: 'solid-paper',
      noteSurface: 'solid-paper',
      blurStyle: 'none',
      blurOptions: blurOptionsFromPreset('none'),
      homeWallpaper: undefined,
      homeWallpaperScrim: 25,
      homeWallpaperFit: 'cover',
      wallpaperEffects: DEFAULT_WALLPAPER_EFFECTS,
      immersiveMode: true,
      fontDisplay: '',
      fontNoteTitle: '',
      fontBody: '',
      editorFont: 'system-sans',
      editorFontSize: 16,
      readerTypography: DEFAULT_READER_TYPOGRAPHY,
      titleBar: { ...settings.titleBar, text: 'TUKRO', color: '', font: 'editorial-serif' },
      uiText: DEFAULT_UI_TEXT,
    });
    triggerPulse();
  };

  const activeCategoryMeta =
    APPEARANCE_CATEGORIES.find((c) => c.id === activeCategory) ?? APPEARANCE_CATEGORIES[0];

  const heroHeadline = useMemo(() => {
    switch (activeCategory) {
      case 'themes':
        return `${activeTheme.cornerRadius}px`;
      case 'colors':
        return activeTheme.colors.accent.toUpperCase();
      case 'surfaces':
        return (
          SURFACE_STYLES.find((s) => s.id === (surfaceTarget === 'app' ? settings.appSurface : settings.noteSurface))
            ?.label ?? 'Paper'
        );
      case 'blur':
        return blurOptions.radius === 0 ? 'Solid' : `${blurOptions.radius}px`;
      case 'wallpaper':
        return `${settings.homeWallpaperScrim}%`;
      case 'effects':
        return (
          WALLPAPER_ANIMATION_OPTIONS.find((a) => a.id === wallpaperFx.animation)?.label ?? 'Off'
        );
      case 'fonts':
        return `${settings.editorFontSize}px`;
    }
  }, [
    activeCategory,
    activeTheme.colors.accent,
    activeTheme.cornerRadius,
    blurOptions.radius,
    settings.appSurface,
    settings.editorFontSize,
    settings.homeWallpaperScrim,
    settings.noteSurface,
    surfaceTarget,
    wallpaperFx.animation,
  ]);

  const heroSubline = useMemo(() => {
    switch (activeCategory) {
      case 'themes':
        return `${activeTheme.name} · ${activeTheme.spacingScale.toFixed(2)}× spacing`;
      case 'colors':
        return `${activeTheme.isDark ? 'Dark' : 'Light'} palette · ${Object.keys(activeTheme.namedColors).length} tokens`;
      case 'surfaces':
        return `App: ${SURFACE_STYLES.find((s) => s.id === settings.appSurface)?.label} · Notes: ${SURFACE_STYLES.find((s) => s.id === settings.noteSurface)?.label}`;
      case 'blur':
        return `${blurOptions.saturation}% sat · ${blurOptions.brightness}% bright`;
      case 'wallpaper':
        return `${settings.homeWallpaper ? 'Custom image' : 'Theme backdrop'} · ${wallpaperFx.vignette}% vignette`;
      case 'effects':
        return wallpaperFx.animation === 'none'
          ? 'No top-layer particle effect active'
          : `${wallpaperFx.animOpacity}% opacity · ${wallpaperFx.animSpeed.toFixed(1)}× speed`;
      case 'fonts':
        return `Line height ${typo.lineHeight.toFixed(2)} · ${(settings.titleBar.text || 'TUKRO')}`;
    }
  }, [
    activeCategory,
    activeTheme.isDark,
    activeTheme.name,
    activeTheme.namedColors,
    activeTheme.spacingScale,
    blurOptions.brightness,
    blurOptions.saturation,
    settings.appSurface,
    settings.homeWallpaper,
    settings.noteSurface,
    settings.titleBar.text,
    typo.lineHeight,
    wallpaperFx.animOpacity,
    wallpaperFx.animSpeed,
    wallpaperFx.animation,
    wallpaperFx.vignette,
  ]);

  const filteredThemes = useMemo(
    () =>
      themes.filter((t) => {
        if (themeToneFilter === 'light') return !t.isDark;
        if (themeToneFilter === 'dark') return t.isDark;
        return true;
      }),
    [themeToneFilter, themes],
  );

  const displayStack = resolveFontStack(
    settings.fontDisplay || activeTheme.fontDisplay,
    customFonts,
  );
  const bodyStack = resolveFontStack(
    settings.fontBody || settings.editorFont || activeTheme.fontBody,
    customFonts,
  );

  return (
    <div className="space-y-4">
      {/* Editorial Header Row matching Animation curves */}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2
            style={{ fontFamily: 'var(--nx-font-display)' }}
            className="text-3xl font-bold tracking-tight text-[var(--nx-text)]"
          >
            Appearance
          </h2>
          {customizedCount > 0 && (
            <button
              type="button"
              onClick={resetAllAppearance}
              className="mt-1 text-xs font-medium text-[var(--nx-text-muted)] underline-offset-4 hover:text-[var(--nx-text)] hover:underline cursor-pointer"
            >
              Reset all ({customizedCount} customized)
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={() => resetCategory(activeCategory)}
          title={`Reset ${activeCategoryMeta.label} to default`}
          aria-label={`Reset ${activeCategoryMeta.label}`}
          className="nx-press flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[var(--nx-border)] bg-[var(--nx-surface)] text-[var(--nx-text)] hover:bg-[var(--nx-surface-alt)] cursor-pointer"
        >
          <RotateCcw className="h-4.5 w-4.5" />
        </button>
      </div>

      {/* Scrollable Category Pills matching Animation curves */}
      <div
        className="-mx-1 flex items-center gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        role="tablist"
        aria-label="Appearance categories"
      >
        {APPEARANCE_CATEGORIES.map((cat) => {
          const isActive = cat.id === activeCategory;
          const isCustom = customizedMap[cat.id];
          return (
            <button
              key={cat.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => {
                triggerHaptic('tap');
                setActiveCategory(cat.id);
              }}
              className={`nx-press inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-4 text-sm font-semibold transition-colors cursor-pointer ${
                isActive
                  ? 'bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)] shadow-sm'
                  : 'border border-[var(--nx-border)] bg-[var(--nx-surface)] text-[var(--nx-text-muted)] hover:text-[var(--nx-text)]'
              }`}
            >
              <span>{cat.label}</span>
              {isCustom && (
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    isActive
                      ? 'bg-[var(--nx-accent-contrast)]'
                      : 'bg-[var(--nx-text-muted)]'
                  }`}
                  aria-label="Customized"
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Responsive 2-column desktop / single-column mobile layout */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.04fr)_minmax(0,0.96fr)] lg:items-stretch">
        {/* LEFT COLUMN wrapper uses display:contents on mobile so pinned preview stays sticky across all cards */}
        <div className="contents lg:flex lg:flex-col lg:gap-4">
          {/* Hero Live Preview Card */}
          <div
            className={`flex min-h-[164px] items-stretch justify-between gap-3 rounded-[28px] border border-[var(--nx-border)] bg-[var(--nx-surface)]/95 p-4 backdrop-blur-md transition-colors hover:border-[var(--nx-text-muted)]/40 sm:p-5 ${
              pinPreview
                ? 'sticky top-[calc(var(--nx-settings-bar-h,76px)+6px)] z-20 shadow-[0_12px_28px_-14px_rgba(0,0,0,0.45)]'
                : ''
            }`}
          >
            <div className="flex min-w-0 flex-1 flex-col justify-between">
              <div className="flex items-center justify-between gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('tap');
                    triggerPulse();
                  }}
                  aria-label={`Refresh ${activeCategoryMeta.label} preview`}
                  className="group inline-flex min-h-[40px] min-w-0 items-center gap-1.5 rounded-full pr-1 text-left cursor-pointer"
                >
                  <span className="truncate text-base font-semibold text-[var(--nx-text)]">
                    {activeCategoryMeta.label}
                  </span>
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--nx-text-muted)] transition-transform group-hover:rotate-[-25deg] group-hover:text-[var(--nx-text)]">
                    <RotateCcw className="h-3.5 w-3.5" />
                  </span>
                </button>

                <button
                  type="button"
                  aria-pressed={pinPreview}
                  onClick={togglePinPreview}
                  title={pinPreview ? 'Unpin preview card' : 'Keep preview card always visible'}
                  aria-label={pinPreview ? 'Unpin preview card' : 'Always show preview card'}
                  className={`nx-press inline-flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center gap-1 rounded-full px-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                    pinPreview
                      ? 'bg-[var(--nx-accent)]/15 text-[var(--nx-accent)]'
                      : 'text-[var(--nx-text-muted)] hover:bg-[var(--nx-surface-alt)] hover:text-[var(--nx-text)]'
                  }`}
                >
                  {pinPreview ? (
                    <Pin className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <PinOff className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span className="hidden sm:inline whitespace-nowrap">
                    {pinPreview ? 'Pinned' : 'Pin'}
                  </span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  triggerHaptic('tap');
                  triggerPulse();
                }}
                aria-label={`Refresh ${activeCategoryMeta.label} summary`}
                className="text-left cursor-pointer"
              >
                <p
                  style={{ fontFamily: 'var(--nx-font-display)' }}
                  className="truncate text-3xl font-bold leading-none tracking-tight text-[var(--nx-text)] tabular-nums sm:text-[38px]"
                >
                  {heroHeadline}
                </p>
                <p className="mt-1.5 truncate text-xs text-[var(--nx-text-muted)]">
                  {heroSubline}
                </p>
              </button>
            </div>

            {/* Live Mini Workspace Preview */}
            <button
              type="button"
              onClick={() => {
                triggerHaptic('tap');
                triggerPulse();
              }}
              aria-label={`Refresh ${activeCategoryMeta.label} mini workspace`}
              className="relative h-[132px] w-[124px] shrink-0 overflow-hidden rounded-[22px] border border-[var(--nx-border)] bg-[var(--nx-bg)] text-left cursor-pointer"
            >
              <WallpaperBackdrop
                imageUrl={homeWallpaperUrl}
                fit={settings.homeWallpaperFit}
                scrimPct={settings.homeWallpaperScrim}
                isDark={activeTheme.isDark}
                accentColor={activeTheme.colors.accent}
                effects={wallpaperFx}
                contained={true}
                respectReducedMotion={settings.animation.respectReducedMotion}
                performanceMode={Boolean(settings.performanceMode)}
              />
              <div
                style={{
                  transform: pulseActive ? 'scale(1)' : 'scale(0.95)',
                  opacity: pulseActive ? 1 : 0.7,
                  transition: 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease',
                }}
                className="relative z-10 flex h-full w-full flex-col justify-between p-2.5"
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className="truncate text-[10px] font-bold"
                    style={{ fontFamily: displayStack, color: 'var(--nx-text)' }}
                  >
                    {settings.titleBar.text || 'TUKRO'}
                  </span>
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: activeTheme.colors.accent }}
                  />
                </div>

                <div
                  className="nx-surface-card space-y-1.5 p-2 shadow-sm"
                  style={{ borderRadius: `${Math.min(16, activeTheme.cornerRadius)}px` }}
                >
                  <div
                    className="truncate text-[10px] font-semibold text-[var(--nx-text)]"
                    style={{ fontFamily: displayStack }}
                  >
                    Field Notes
                  </div>
                  <div
                    className="line-clamp-2 text-[9px] leading-snug text-[var(--nx-text-muted)]"
                    style={{ fontFamily: bodyStack }}
                  >
                    Clean calm offline pages.
                  </div>
                  <div
                    className="h-1.5 w-8 rounded-full"
                    style={{ backgroundColor: activeTheme.colors.accent }}
                  />
                </div>
              </div>
            </button>
          </div>

          {/* Interactive Category Stage Card */}
          <div className="rounded-[28px] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-4">
            {/* THEMES INTERACTIVE CARD */}
            {activeCategory === 'themes' && (
              <div className="space-y-3.5">
                <div className="grid grid-cols-3 rounded-full bg-[var(--nx-surface-alt)] p-1">
                  {(['all', 'light', 'dark'] as const).map((tone) => {
                    const selected = themeToneFilter === tone;
                    return (
                      <button
                        key={tone}
                        type="button"
                        onClick={() => {
                          triggerHaptic('tap');
                          setThemeToneFilter(tone);
                        }}
                        className={`nx-press min-h-[38px] rounded-full text-xs font-semibold capitalize transition-colors cursor-pointer ${
                          selected
                            ? 'bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)] shadow-sm'
                            : 'text-[var(--nx-text-muted)] hover:text-[var(--nx-text)]'
                        }`}
                      >
                        {tone}
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleDuplicateTheme(activeTheme)}
                    className="nx-press inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[var(--nx-accent)] px-3.5 text-xs font-semibold text-[var(--nx-accent-contrast)] cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    New theme
                  </button>
                  <button
                    type="button"
                    onClick={() => themeImportRef.current?.click()}
                    className="nx-press inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[var(--nx-border)] bg-[var(--nx-surface-alt)] px-3.5 text-xs font-medium text-[var(--nx-text)] cursor-pointer"
                  >
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    Import
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportTheme(activeTheme)}
                    className="nx-press inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[var(--nx-border)] bg-[var(--nx-surface-alt)] px-3.5 text-xs font-medium text-[var(--nx-text)] cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Export
                  </button>
                  <input
                    ref={themeImportRef}
                    type="file"
                    accept=".json,application/json"
                    className="hidden"
                    onChange={handleImportTheme}
                  />
                </div>

                {themeError && <p className="text-xs text-red-500" role="alert">{themeError}</p>}
                {themeStatus && <p className="text-xs text-[var(--nx-accent)]">{themeStatus}</p>}

                <div className="max-h-[310px] space-y-2 overflow-y-auto pr-1">
                  {filteredThemes.map((t) => {
                    const active = t.id === settings.activeThemeId;
                    return (
                      <div
                        key={t.id}
                        className={`flex items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 transition-colors ${
                          active
                            ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)]'
                            : 'border-[var(--nx-border)] bg-[var(--nx-bg)]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            triggerHaptic('tap');
                            void onSelectTheme(t.id);
                            triggerPulse();
                          }}
                          className="flex min-w-0 flex-1 items-center gap-3 text-left cursor-pointer"
                        >
                          <div className="flex shrink-0 -space-x-1" aria-hidden="true">
                            {[t.colors.background, t.colors.surface, t.colors.accent].map((c, idx) => (
                              <span
                                key={idx}
                                className="h-5 w-5 rounded-full border border-black/20"
                                style={{ backgroundColor: c }}
                              />
                            ))}
                          </div>
                          <div className="min-w-0">
                            <div className="truncate text-sm font-semibold text-[var(--nx-text)]">
                              {t.name}
                            </div>
                            <div className="text-[11px] text-[var(--nx-text-muted)]">
                              {t.isDark ? 'Dark' : 'Light'} · {t.builtIn ? 'Built-in' : 'Custom'}
                            </div>
                          </div>
                        </button>
                        {!t.builtIn && !t.addonId && (
                          <button
                            type="button"
                            onClick={() => void onDeleteTheme(t.id)}
                            aria-label={`Delete ${t.name}`}
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--nx-text-muted)] hover:text-red-500 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* COLORS INTERACTIVE CARD */}
            {activeCategory === 'colors' && (
              <div className="space-y-3.5">
                <div className="grid grid-cols-2 rounded-full bg-[var(--nx-surface-alt)] p-1">
                  {(
                    [
                      { id: 'palette', label: 'Theme Palette' },
                      { id: 'syntax', label: 'Editor Syntax' },
                    ] as const
                  ).map((tab) => {
                    const selected = colorSubTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => {
                          triggerHaptic('tap');
                          setColorSubTab(tab.id);
                        }}
                        className={`nx-press min-h-[40px] rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                          selected
                            ? 'bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)] shadow-sm'
                            : 'text-[var(--nx-text-muted)] hover:text-[var(--nx-text)]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                {colorSubTab === 'palette' ? (
                  <div className="space-y-3">
                    {!activeTheme.builtIn && (
                      <label className="block">
                        <span className="text-[11px] font-medium text-[var(--nx-text-muted)]">
                          Custom theme name
                        </span>
                        <input
                          type="text"
                          value={activeTheme.name}
                          onChange={(e) => {
                            const val = e.target.value;
                            void onSaveTheme({ ...activeTheme, name: val || 'Custom Theme' });
                          }}
                          className="mt-1 min-h-[40px] w-full rounded-xl border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-xs font-medium text-[var(--nx-text)] outline-none focus:border-[var(--nx-accent)]"
                        />
                      </label>
                    )}

                    <div className="grid grid-cols-2 gap-2.5">
                      {COLOR_FIELDS.map(({ key, label }) => (
                        <div
                          key={key}
                          className="flex min-h-[48px] items-center gap-2 rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 py-1.5"
                        >
                          <input
                            type="color"
                            aria-label={`${label} color picker`}
                            value={/^#[0-9a-fA-F]{6}$/.test(activeTheme.colors[key]) ? activeTheme.colors[key] : '#000000'}
                            onChange={(e) => {
                              const nextColor = e.target.value;
                              void ensureEditableTheme((draft) => ({
                                ...draft,
                                colors: { ...draft.colors, [key]: nextColor },
                              }));
                            }}
                            className="h-7 w-7 shrink-0 cursor-pointer rounded-lg border border-black/15 bg-transparent p-0"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-[10px] font-medium text-[var(--nx-text-muted)]">
                              {label}
                            </div>
                            <input
                              type="text"
                              aria-label={`${label} hex`}
                              value={activeTheme.colors[key]}
                              onChange={(e) => {
                                const val = e.target.value;
                                void ensureEditableTheme((draft) => ({
                                  ...draft,
                                  colors: { ...draft.colors, [key]: val },
                                }));
                              }}
                              className="w-full bg-transparent font-mono text-[11px] font-semibold text-[var(--nx-text)] tabular-nums outline-none"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <p className="text-xs text-[var(--nx-text-muted)]">
                      Type <code className="font-mono text-[var(--nx-text)]">colorname(text)</code> inside notes to tint words inline.
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {Object.entries(activeTheme.namedColors).map(([k, v]) => (
                        <span
                          key={k}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--nx-border)] bg-[var(--nx-bg)] py-1 pl-2.5 pr-1.5 font-mono text-xs text-[var(--nx-text)]"
                        >
                          <span className="h-3 w-3 rounded-full border border-black/15" style={{ backgroundColor: v }} />
                          <span>{k}</span>
                          <button
                            type="button"
                            aria-label={`Remove ${k}`}
                            onClick={() =>
                              void ensureEditableTheme((draft) => {
                                const nextNamed = { ...draft.namedColors };
                                delete nextNamed[k];
                                return { ...draft, namedColors: nextNamed };
                              })
                            }
                            className="flex h-6 w-6 items-center justify-center rounded-full text-[var(--nx-text-muted)] hover:text-red-500 cursor-pointer"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      <input
                        type="text"
                        placeholder="e.g. sage"
                        value={namedColorKey}
                        onChange={(e) => setNamedColorKey(e.target.value)}
                        className="min-h-[42px] min-w-0 flex-1 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-xs text-[var(--nx-text)] outline-none focus:border-[var(--nx-accent)]"
                      />
                      <input
                        type="color"
                        value={namedColorVal}
                        onChange={(e) => setNamedColorVal(e.target.value)}
                        className="h-10 w-10 shrink-0 cursor-pointer rounded-xl border border-[var(--nx-border)] bg-transparent p-0.5"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const key = namedColorKey.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
                          if (!key) return;
                          triggerHaptic('tap');
                          void ensureEditableTheme((draft) => ({
                            ...draft,
                            namedColors: { ...draft.namedColors, [key]: namedColorVal },
                          }));
                          setNamedColorKey('');
                        }}
                        className="nx-press min-h-[42px] rounded-full bg-[var(--nx-accent)] px-4 text-xs font-semibold text-[var(--nx-accent-contrast)] cursor-pointer"
                      >
                        Add
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* SURFACES INTERACTIVE CARD */}
            {activeCategory === 'surfaces' && (
              <div className="space-y-3.5">
                <div className="grid grid-cols-2 rounded-full bg-[var(--nx-surface-alt)] p-1">
                  {(
                    [
                      { id: 'note', label: 'Note Cards' },
                      { id: 'app', label: 'App Backdrop' },
                    ] as const
                  ).map((target) => {
                    const selected = surfaceTarget === target.id;
                    return (
                      <button
                        key={target.id}
                        type="button"
                        onClick={() => {
                          triggerHaptic('tap');
                          setSurfaceTarget(target.id);
                        }}
                        className={`nx-press min-h-[40px] rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                          selected
                            ? 'bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)] shadow-sm'
                            : 'text-[var(--nx-text-muted)] hover:text-[var(--nx-text)]'
                        }`}
                      >
                        {target.label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-col justify-between gap-3 rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-bg)] p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--nx-text)]">
                      {surfaceTarget === 'note' ? 'Card & panel finish' : 'Workspace shell finish'}
                    </span>
                    <Layers className="h-4 w-4 text-[var(--nx-accent)]" aria-hidden="true" />
                  </div>
                  <p className="text-xs text-[var(--nx-text-muted)]">
                    {SURFACE_STYLES.find(
                      (s) =>
                        s.id ===
                        (surfaceTarget === 'app' ? settings.appSurface : settings.noteSurface),
                    )?.description ?? ''}
                  </p>
                </div>

                <label className="flex min-h-[48px] cursor-pointer items-center justify-between gap-3 rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-bg)] px-4 py-2.5">
                  <div>
                    <div className="text-xs font-semibold text-[var(--nx-text)]">Immersive mode</div>
                    <div className="text-[11px] text-[var(--nx-text-muted)]">
                      Draw edge-to-edge under Android system bars.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.immersiveMode}
                    onChange={(e) => void onUpdateSettings({ immersiveMode: e.target.checked })}
                    className="h-5 w-5 shrink-0 accent-[var(--nx-accent)] cursor-pointer"
                  />
                </label>
              </div>
            )}

            {/* BLUR INTERACTIVE CARD */}
            {activeCategory === 'blur' && (
              <div className="space-y-3.5">
                <div className="grid grid-cols-2 rounded-full bg-[var(--nx-surface-alt)] p-1">
                  {(
                    [
                      { id: 'optics', label: 'Optical Pane' },
                      { id: 'backdrop', label: 'Glass Readout' },
                    ] as const
                  ).map((tab) => {
                    const selected = blurSubTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => {
                          triggerHaptic('tap');
                          setBlurSubTab(tab.id);
                        }}
                        className={`nx-press min-h-[40px] rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                          selected
                            ? 'bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)] shadow-sm'
                            : 'text-[var(--nx-text-muted)] hover:text-[var(--nx-text)]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                <div className="relative flex h-[156px] items-center justify-center overflow-hidden rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-bg)] p-4">
                  {/* Pattern behind glass pane so blur & saturation changes are immediately obvious */}
                  <div className="absolute inset-0 flex items-center justify-around opacity-85" aria-hidden="true">
                    <div
                      className="h-24 w-24 rounded-full"
                      style={{ backgroundColor: activeTheme.colors.accent }}
                    />
                    <div
                      className="h-20 w-20 rotate-12 rounded-2xl border-2 border-[var(--nx-text)]/30"
                      style={{ backgroundColor: activeTheme.colors.surfaceAlt }}
                    />
                  </div>
                  <div
                    className="relative z-10 w-full max-w-[260px] rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-surface)]/55 p-4 text-center shadow-sm"
                    style={{
                      backdropFilter: computedBlur.filter,
                      WebkitBackdropFilter: computedBlur.filter,
                    }}
                  >
                    <div className="text-xs font-semibold text-[var(--nx-text)]">
                      {blurSubTab === 'optics'
                        ? blurOptions.radius === 0
                          ? 'Sharp solid card'
                          : `${blurOptions.radius}px optical frost`
                        : computedBlur.filter}
                    </div>
                    <div className="mt-1 font-mono text-[11px] text-[var(--nx-text-muted)] tabular-nums">
                      Sat {blurOptions.saturation}% · Bri {blurOptions.brightness}% · Con {blurOptions.contrast}%
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* WALLPAPER INTERACTIVE CARD */}
            {activeCategory === 'wallpaper' && (
              <div className="space-y-3.5">
                <div className="grid grid-cols-2 rounded-full bg-[var(--nx-surface-alt)] p-1">
                  {(
                    [
                      { id: 'image', label: 'Image & Fit' },
                      { id: 'tint', label: 'Color Tint' },
                    ] as const
                  ).map((tab) => {
                    const selected = wallSubTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => {
                          triggerHaptic('tap');
                          setWallSubTab(tab.id);
                        }}
                        className={`nx-press min-h-[40px] rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                          selected
                            ? 'bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)] shadow-sm'
                            : 'text-[var(--nx-text-muted)] hover:text-[var(--nx-text)]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                {wallSubTab === 'image' ? (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => homeWallpaperInputRef.current?.click()}
                        className="nx-press inline-flex min-h-[42px] items-center gap-2 rounded-full bg-[var(--nx-accent)] px-4 text-xs font-semibold text-[var(--nx-accent-contrast)] cursor-pointer"
                      >
                        <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
                        {homeWallpaperUrl ? 'Change image' : 'Choose image'}
                      </button>
                      {settings.homeWallpaper && (
                        <button
                          type="button"
                          onClick={() => void onUpdateSettings({ homeWallpaper: undefined })}
                          className="nx-press inline-flex min-h-[42px] items-center gap-1.5 rounded-full border border-[var(--nx-border)] bg-[var(--nx-surface-alt)] px-3.5 text-xs font-medium text-[var(--nx-text)] cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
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
                    {wallError && <p className="text-xs text-red-500" role="alert">{wallError}</p>}

                    <div className="grid grid-cols-2 gap-2">
                      {(
                        [
                          { id: 'cover', label: 'Fill screen' },
                          { id: 'contain', label: 'Fit whole image' },
                        ] as const
                      ).map((fitOpt) => {
                        const selected = settings.homeWallpaperFit === fitOpt.id;
                        return (
                          <button
                            key={fitOpt.id}
                            type="button"
                            onClick={() => void onUpdateSettings({ homeWallpaperFit: fitOpt.id })}
                            className={`nx-press min-h-[40px] rounded-xl border text-xs font-medium cursor-pointer ${
                              selected
                                ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                                : 'border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text-muted)]'
                            }`}
                          >
                            {fitOpt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-bg)] p-3">
                      <div>
                        <div className="text-xs font-semibold text-[var(--nx-text)]">Tint color</div>
                        <div className="font-mono text-[11px] text-[var(--nx-text-muted)]">
                          {wallpaperFx.tintColor || 'None'} · {wallpaperFx.tintOpacity}%
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          aria-label="Wallpaper tint color"
                          value={
                            /^#[0-9a-fA-F]{6}$/.test(wallpaperFx.tintColor)
                              ? wallpaperFx.tintColor
                              : activeTheme.colors.accent
                          }
                          onChange={(e) =>
                            updateWallpaperFx({
                              tintColor: e.target.value,
                              tintOpacity: wallpaperFx.tintOpacity || 22,
                            })
                          }
                          className="h-10 w-10 cursor-pointer rounded-xl border border-[var(--nx-border)] bg-transparent p-0.5"
                        />
                        {wallpaperFx.tintColor && (
                          <button
                            type="button"
                            onClick={() => updateWallpaperFx({ tintColor: '', tintOpacity: 0 })}
                            className="min-h-[38px] rounded-full border border-[var(--nx-border)] px-3 text-xs text-[var(--nx-text-muted)] cursor-pointer"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* EFFECTS INTERACTIVE CARD */}
            {activeCategory === 'effects' && (
              <div className="space-y-3.5">
                <div className="grid grid-cols-2 rounded-full bg-[var(--nx-surface-alt)] p-1">
                  {(
                    [
                      { id: 'stage', label: 'Layer Stage' },
                      { id: 'options', label: 'Effect Options' },
                    ] as const
                  ).map((tab) => {
                    const selected = fxSubTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => {
                          triggerHaptic('tap');
                          setFxSubTab(tab.id);
                        }}
                        className={`nx-press min-h-[40px] rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                          selected
                            ? 'bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)] shadow-sm'
                            : 'text-[var(--nx-text-muted)] hover:text-[var(--nx-text)]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                {fxSubTab === 'stage' ? (
                  <div className="relative flex h-[156px] items-end overflow-hidden rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-bg)] p-3.5">
                    <WallpaperBackdrop
                      imageUrl={homeWallpaperUrl}
                      fit={settings.homeWallpaperFit}
                      scrimPct={settings.homeWallpaperScrim}
                      isDark={activeTheme.isDark}
                      accentColor={activeTheme.colors.accent}
                      effects={wallpaperFx}
                      contained={true}
                      respectReducedMotion={settings.animation.respectReducedMotion}
                      performanceMode={Boolean(settings.performanceMode)}
                    />
                    <div className="relative z-10 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)]/80 px-3 py-2 backdrop-blur-sm">
                      <div className="text-xs font-semibold text-[var(--nx-text)]">
                        {WALLPAPER_ANIMATION_OPTIONS.find((o) => o.id === wallpaperFx.animation)?.label}
                      </div>
                      <div className="text-[11px] text-[var(--nx-text-muted)]">
                        {WALLPAPER_ANIMATION_OPTIONS.find((o) => o.id === wallpaperFx.animation)?.desc}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <label className="flex min-h-[48px] cursor-pointer items-center justify-between gap-3 rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-bg)] px-4 py-2.5">
                      <span className="text-xs font-medium text-[var(--nx-text)]">
                        Show effect even without wallpaper image
                      </span>
                      <input
                        type="checkbox"
                        checked={wallpaperFx.showAnimWithoutWallpaper !== false}
                        onChange={(e) =>
                          updateWallpaperFx({ showAnimWithoutWallpaper: e.target.checked })
                        }
                        className="h-5 w-5 shrink-0 accent-[var(--nx-accent)] cursor-pointer"
                      />
                    </label>

                    <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-bg)] px-4 py-2.5">
                      <span className="text-xs font-medium text-[var(--nx-text)]">Effect tint</span>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          aria-label="Effect color tint"
                          value={
                            /^#[0-9a-fA-F]{6}$/.test(wallpaperFx.animColor)
                              ? wallpaperFx.animColor
                              : activeTheme.colors.accent
                          }
                          onChange={(e) => updateWallpaperFx({ animColor: e.target.value })}
                          className="h-9 w-9 cursor-pointer rounded-lg border border-[var(--nx-border)] bg-transparent p-0.5"
                        />
                        {wallpaperFx.animColor && (
                          <button
                            type="button"
                            onClick={() => updateWallpaperFx({ animColor: '' })}
                            className="min-h-[36px] rounded-full border border-[var(--nx-border)] px-3 text-xs text-[var(--nx-text-muted)] cursor-pointer"
                          >
                            Auto
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* FONTS & TEXT INTERACTIVE CARD */}
            {activeCategory === 'fonts' && (
              <FontsAndTextStudio
                settings={settings}
                customFonts={customFonts}
                showCustomFontImport={true}
                compact={true}
                onUpdateSettings={onUpdateSettings}
                onDataChanged={onDataChanged}
              />
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: Rounded Slider Cards + 4-column Preset Tiles */}
        <div className="space-y-3.5">
          {/* THEMES SLIDERS + 4x2 THEME PRESET TILES */}
          {activeCategory === 'themes' && (
            <>
              <div className="rounded-[26px] border border-[var(--nx-border)] bg-[var(--nx-surface)] px-5 py-4">
                <div className="flex items-center justify-between gap-2">
                  <span id="app-radius-label" className="text-base font-semibold text-[var(--nx-text)]">
                    Corner radius
                  </span>
                  <span className="text-sm font-semibold text-[var(--nx-text)] tabular-nums">
                    {activeTheme.cornerRadius}px
                  </span>
                </div>
                <StudioSlider
                  id="app-radius-slider"
                  ariaLabelledBy="app-radius-label"
                  min={0}
                  max={24}
                  step={1}
                  value={activeTheme.cornerRadius}
                  valueText={`${activeTheme.cornerRadius}px`}
                  onChange={(radius) =>
                    void ensureEditableTheme((draft) => ({ ...draft, cornerRadius: radius }))
                  }
                  className="mt-1.5"
                />
                <div className="mt-1 flex items-center justify-between text-xs text-[var(--nx-text-muted)]">
                  <span>sharp</span>
                  <span>rounded</span>
                </div>
              </div>

              <div className="rounded-[26px] border border-[var(--nx-border)] bg-[var(--nx-surface)] px-5 py-4">
                <div className="flex items-center justify-between gap-2">
                  <span id="app-spacing-label" className="text-base font-semibold text-[var(--nx-text)]">
                    Spacing scale
                  </span>
                  <span className="text-sm font-semibold text-[var(--nx-text)] tabular-nums">
                    {activeTheme.spacingScale.toFixed(2)}×
                  </span>
                </div>
                <StudioSlider
                  id="app-spacing-slider"
                  ariaLabelledBy="app-spacing-label"
                  min={0.85}
                  max={1.25}
                  step={0.05}
                  value={activeTheme.spacingScale}
                  valueText={`${activeTheme.spacingScale.toFixed(2)}×`}
                  onChange={(scale) =>
                    void ensureEditableTheme((draft) => ({ ...draft, spacingScale: scale }))
                  }
                  className="mt-1.5"
                />
                <div className="mt-1 flex items-center justify-between text-xs text-[var(--nx-text-muted)]">
                  <span>compact</span>
                  <span>airy</span>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-2.5 pt-0.5">
                {themes.slice(0, 8).map((t) => {
                  const selected = t.id === settings.activeThemeId;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        triggerHaptic('tap');
                        void onSelectTheme(t.id);
                        triggerPulse();
                      }}
                      className={`nx-press flex min-h-[84px] flex-col items-center justify-center gap-2 rounded-[22px] px-1.5 py-2.5 transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)] shadow-sm'
                          : 'border border-[var(--nx-border)] bg-[var(--nx-surface)] text-[var(--nx-text)] hover:bg-[var(--nx-surface-alt)]'
                      }`}
                    >
                      <div className="flex h-7 w-11 overflow-hidden rounded-lg border border-black/15" aria-hidden="true">
                        <span className="flex-1" style={{ backgroundColor: t.colors.background }} />
                        <span className="flex-1" style={{ backgroundColor: t.colors.surface }} />
                        <span className="w-3" style={{ backgroundColor: t.colors.accent }} />
                      </div>
                      <span className="max-w-full truncate px-1 text-[11px] font-semibold">
                        {t.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {/* COLORS SLIDERS + 4x2 COLOR MOOD PRESET TILES */}
          {activeCategory === 'colors' && (
            <>
              <div className="rounded-[26px] border border-[var(--nx-border)] bg-[var(--nx-surface)] px-5 py-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-base font-semibold text-[var(--nx-text)]">
                    Color mode
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      void ensureEditableTheme((draft) => ({
                        ...draft,
                        isDark: !draft.isDark,
                      }))
                    }
                    className="nx-press min-h-[34px] rounded-full bg-[var(--nx-surface-alt)] px-3.5 text-xs font-semibold text-[var(--nx-text)] cursor-pointer"
                  >
                    {activeTheme.isDark ? 'Dark palette' : 'Light palette'}
                  </button>
                </div>
                <p className="mt-2 text-xs text-[var(--nx-text-muted)]">
                  Tap any swatch on the left to customize directly, or pick a curated mood below.
                </p>
              </div>

              <div className="grid grid-cols-4 gap-2.5 pt-0.5">
                {COLOR_MOOD_PRESETS.map((mood) => {
                  const selected =
                    activeTheme.colors.background.toLowerCase() === mood.colors.background.toLowerCase() &&
                    activeTheme.colors.accent.toLowerCase() === mood.colors.accent.toLowerCase();
                  return (
                    <button
                      key={mood.id}
                      type="button"
                      onClick={() => {
                        triggerHaptic('tap');
                        void ensureEditableTheme((draft) => ({
                          ...draft,
                          isDark: mood.isDark,
                          colors: { ...mood.colors },
                        }));
                        triggerPulse();
                      }}
                      className={`nx-press flex min-h-[84px] flex-col items-center justify-center gap-2 rounded-[22px] px-1.5 py-2.5 transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)] shadow-sm'
                          : 'border border-[var(--nx-border)] bg-[var(--nx-surface)] text-[var(--nx-text)] hover:bg-[var(--nx-surface-alt)]'
                      }`}
                    >
                      <span
                        className="flex h-7 w-7 items-center justify-center rounded-full border border-black/15"
                        style={{ backgroundColor: mood.colors.background }}
                        aria-hidden="true"
                      >
                        <span
                          className="h-3.5 w-3.5 rounded-full"
                          style={{ backgroundColor: mood.colors.accent }}
                        />
                      </span>
                      <span className="max-w-full truncate px-1 text-[11px] font-semibold">
                        {mood.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {/* SURFACES 4-COLUMN FINISH TILE GRID */}
          {activeCategory === 'surfaces' && (
            <>
              <div className="rounded-[26px] border border-[var(--nx-border)] bg-[var(--nx-surface)] px-5 py-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-base font-semibold text-[var(--nx-text)]">
                    Active {surfaceTarget === 'note' ? 'note surface' : 'app backdrop'}
                  </span>
                  <span className="text-xs font-semibold text-[var(--nx-accent)]">
                    {SURFACE_STYLES.find(
                      (s) =>
                        s.id ===
                        (surfaceTarget === 'app' ? settings.appSurface : settings.noteSurface),
                    )?.label}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[var(--nx-text-muted)]">
                  Switch between Note Cards and App Backdrop on the left, then pick a finish.
                </p>
              </div>

              <div className="grid grid-cols-4 gap-2.5 pt-0.5">
                {SURFACE_STYLES.map((style) => {
                  const currentId =
                    surfaceTarget === 'app' ? settings.appSurface : settings.noteSurface;
                  const selected = currentId === style.id;
                  return (
                    <button
                      key={style.id}
                      type="button"
                      onClick={() => {
                        triggerHaptic('tap');
                        if (surfaceTarget === 'app') {
                          void onUpdateSettings({ appSurface: style.id as SurfaceStyleId });
                        } else {
                          void onUpdateSettings({ noteSurface: style.id as SurfaceStyleId });
                        }
                        triggerPulse();
                      }}
                      className={`nx-press flex min-h-[82px] flex-col items-center justify-center gap-1.5 rounded-[22px] px-1.5 py-2.5 transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)] shadow-sm'
                          : 'border border-[var(--nx-border)] bg-[var(--nx-surface)] text-[var(--nx-text)] hover:bg-[var(--nx-surface-alt)]'
                      }`}
                    >
                      <Palette className="h-4 w-4 opacity-80" aria-hidden="true" />
                      <span className="line-clamp-2 max-w-full text-center text-[11px] font-semibold leading-tight">
                        {style.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {/* BLUR SLIDER CARDS + 4x2 BLUR PRESET TILES */}
          {activeCategory === 'blur' && (
            <>
              <div className="rounded-[26px] border border-[var(--nx-border)] bg-[var(--nx-surface)] px-5 py-4">
                <div className="flex items-center justify-between gap-2">
                  <span id="blur-radius-label" className="text-base font-semibold text-[var(--nx-text)]">
                    Blur radius
                  </span>
                  <span className="text-sm font-semibold text-[var(--nx-text)] tabular-nums">
                    {blurOptions.radius === 0 ? 'Off (0px)' : `${blurOptions.radius}px`}
                  </span>
                </div>
                <StudioSlider
                  id="blur-radius-slider"
                  ariaLabelledBy="blur-radius-label"
                  min={0}
                  max={40}
                  step={1}
                  value={blurOptions.radius}
                  valueText={`${blurOptions.radius}px`}
                  onChange={(radius) => updateBlurOptions({ radius })}
                  className="mt-1.5"
                />
                <div className="mt-1 flex items-center justify-between text-xs text-[var(--nx-text-muted)]">
                  <span>sharp</span>
                  <span>cloud</span>
                </div>
              </div>

              <div className="rounded-[26px] border border-[var(--nx-border)] bg-[var(--nx-surface)] px-5 py-4">
                <div className="flex items-center justify-between gap-2">
                  <span id="blur-sat-label" className="text-base font-semibold text-[var(--nx-text)]">
                    Saturation
                  </span>
                  <span className="text-sm font-semibold text-[var(--nx-text)] tabular-nums">
                    {blurOptions.saturation}%
                  </span>
                </div>
                <StudioSlider
                  id="blur-sat-slider"
                  ariaLabelledBy="blur-sat-label"
                  min={80}
                  max={200}
                  step={2}
                  value={blurOptions.saturation}
                  valueText={`${blurOptions.saturation}%`}
                  onChange={(saturation) => updateBlurOptions({ saturation })}
                  className="mt-1.5"
                />
                <div className="mt-1 flex items-center justify-between text-xs text-[var(--nx-text-muted)]">
                  <span>muted</span>
                  <span>vibrant</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-[26px] border border-[var(--nx-border)] bg-[var(--nx-surface)] px-4 py-3.5">
                  <div className="flex items-center justify-between text-xs">
                    <span id="blur-bri-label" className="font-semibold text-[var(--nx-text)]">Brightness</span>
                    <span className="font-semibold text-[var(--nx-text)] tabular-nums">{blurOptions.brightness}%</span>
                  </div>
                  <StudioSlider
                    ariaLabelledBy="blur-bri-label"
                    min={60}
                    max={130}
                    step={1}
                    value={blurOptions.brightness}
                    valueText={`${blurOptions.brightness}%`}
                    onChange={(brightness) => updateBlurOptions({ brightness })}
                    className="mt-1"
                  />
                </div>
                <div className="rounded-[26px] border border-[var(--nx-border)] bg-[var(--nx-surface)] px-4 py-3.5">
                  <div className="flex items-center justify-between text-xs">
                    <span id="blur-con-label" className="font-semibold text-[var(--nx-text)]">Contrast</span>
                    <span className="font-semibold text-[var(--nx-text)] tabular-nums">{blurOptions.contrast}%</span>
                  </div>
                  <StudioSlider
                    ariaLabelledBy="blur-con-label"
                    min={80}
                    max={130}
                    step={1}
                    value={blurOptions.contrast}
                    valueText={`${blurOptions.contrast}%`}
                    onChange={(contrast) => updateBlurOptions({ contrast })}
                    className="mt-1"
                  />
                </div>
              </div>

              <div className="grid grid-cols-4 gap-2.5 pt-0.5">
                {BLUR_PRESET_TILES.map((preset) => {
                  const selected = settings.blurStyle === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => selectBlurPreset(preset.id)}
                      className={`nx-press flex min-h-[80px] flex-col items-center justify-center gap-1.5 rounded-[22px] px-1.5 py-2.5 transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)] shadow-sm'
                          : 'border border-[var(--nx-border)] bg-[var(--nx-surface)] text-[var(--nx-text)] hover:bg-[var(--nx-surface-alt)]'
                      }`}
                    >
                      <span
                        className="h-5 w-8 rounded-full border border-current/30 opacity-80"
                        style={{ filter: preset.id === 'none' ? 'none' : 'blur(1px)' }}
                        aria-hidden="true"
                      />
                      <span className="max-w-full truncate px-1 text-[11px] font-semibold">
                        {preset.label.split(' ')[0]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {/* WALLPAPER SLIDERS + 4x2 MOOD TILES */}
          {activeCategory === 'wallpaper' && (
            <>
              <div className="rounded-[26px] border border-[var(--nx-border)] bg-[var(--nx-surface)] px-5 py-4">
                <div className="flex items-center justify-between gap-2">
                  <span id="wall-scrim-label" className="text-base font-semibold text-[var(--nx-text)]">
                    Scrim
                  </span>
                  <span className="text-sm font-semibold text-[var(--nx-text)] tabular-nums">
                    {settings.homeWallpaperScrim}%
                  </span>
                </div>
                <StudioSlider
                  id="wall-scrim-slider"
                  ariaLabelledBy="wall-scrim-label"
                  min={0}
                  max={85}
                  step={1}
                  value={settings.homeWallpaperScrim}
                  valueText={`${settings.homeWallpaperScrim}%`}
                  onChange={(homeWallpaperScrim) => void onUpdateSettings({ homeWallpaperScrim })}
                  className="mt-1.5"
                />
                <div className="mt-1 flex items-center justify-between text-xs text-[var(--nx-text-muted)]">
                  <span>clear</span>
                  <span>dimmed</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-[26px] border border-[var(--nx-border)] bg-[var(--nx-surface)] px-4 py-3.5">
                  <div className="flex items-center justify-between text-xs">
                    <span id="wall-blur-label" className="font-semibold text-[var(--nx-text)]">Blur</span>
                    <span className="font-semibold text-[var(--nx-text)] tabular-nums">{wallpaperFx.blur}px</span>
                  </div>
                  <StudioSlider
                    ariaLabelledBy="wall-blur-label"
                    min={0}
                    max={24}
                    step={1}
                    value={wallpaperFx.blur}
                    valueText={`${wallpaperFx.blur}px`}
                    onChange={(blur) => updateWallpaperFx({ blur })}
                    className="mt-1"
                  />
                </div>
                <div className="rounded-[26px] border border-[var(--nx-border)] bg-[var(--nx-surface)] px-4 py-3.5">
                  <div className="flex items-center justify-between text-xs">
                    <span id="wall-vignette-label" className="font-semibold text-[var(--nx-text)]">Vignette</span>
                    <span className="font-semibold text-[var(--nx-text)] tabular-nums">{wallpaperFx.vignette}%</span>
                  </div>
                  <StudioSlider
                    ariaLabelledBy="wall-vignette-label"
                    min={0}
                    max={80}
                    step={1}
                    value={wallpaperFx.vignette}
                    valueText={`${wallpaperFx.vignette}%`}
                    onChange={(vignette) => updateWallpaperFx({ vignette })}
                    className="mt-1"
                  />
                </div>
                <div className="rounded-[26px] border border-[var(--nx-border)] bg-[var(--nx-surface)] px-4 py-3.5">
                  <div className="flex items-center justify-between text-xs">
                    <span id="wall-bri-label" className="font-semibold text-[var(--nx-text)]">Brightness</span>
                    <span className="font-semibold text-[var(--nx-text)] tabular-nums">{wallpaperFx.brightness}%</span>
                  </div>
                  <StudioSlider
                    ariaLabelledBy="wall-bri-label"
                    min={50}
                    max={140}
                    step={1}
                    value={wallpaperFx.brightness}
                    valueText={`${wallpaperFx.brightness}%`}
                    onChange={(brightness) => updateWallpaperFx({ brightness })}
                    className="mt-1"
                  />
                </div>
                <div className="rounded-[26px] border border-[var(--nx-border)] bg-[var(--nx-surface)] px-4 py-3.5">
                  <div className="flex items-center justify-between text-xs">
                    <span id="wall-grain-label" className="font-semibold text-[var(--nx-text)]">Film grain</span>
                    <span className="font-semibold text-[var(--nx-text)] tabular-nums">{wallpaperFx.grain}%</span>
                  </div>
                  <StudioSlider
                    ariaLabelledBy="wall-grain-label"
                    min={0}
                    max={40}
                    step={1}
                    value={wallpaperFx.grain}
                    valueText={`${wallpaperFx.grain}%`}
                    onChange={(grain) => updateWallpaperFx({ grain })}
                    className="mt-1"
                  />
                </div>
              </div>

              <div className="grid grid-cols-4 gap-2.5 pt-0.5">
                {WALLPAPER_MOOD_PRESETS.map((mood) => {
                  const selected =
                    settings.homeWallpaperScrim === mood.scrim &&
                    wallpaperFx.blur === (mood.fx.blur ?? wallpaperFx.blur);
                  return (
                    <button
                      key={mood.id}
                      type="button"
                      onClick={() => {
                        triggerHaptic('tap');
                        void onUpdateSettings({
                          homeWallpaperScrim: mood.scrim,
                          wallpaperEffects: { ...wallpaperFx, ...mood.fx },
                        });
                        triggerPulse();
                      }}
                      className={`nx-press flex min-h-[76px] flex-col items-center justify-center gap-1 rounded-[22px] px-1.5 py-2.5 transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)] shadow-sm'
                          : 'border border-[var(--nx-border)] bg-[var(--nx-surface)] text-[var(--nx-text)] hover:bg-[var(--nx-surface-alt)]'
                      }`}
                    >
                      <ImageIcon className="h-4 w-4 opacity-80" aria-hidden="true" />
                      <span className="max-w-full truncate text-[11px] font-semibold">
                        {mood.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {/* EFFECTS SLIDERS + 4-COLUMN ANIMATION TILES */}
          {activeCategory === 'effects' && (
            <>
              <div className="rounded-[26px] border border-[var(--nx-border)] bg-[var(--nx-surface)] px-5 py-4">
                <div className="flex items-center justify-between gap-2">
                  <span id="fx-opacity-label" className="text-base font-semibold text-[var(--nx-text)]">
                    Opacity
                  </span>
                  <span className="text-sm font-semibold text-[var(--nx-text)] tabular-nums">
                    {wallpaperFx.animOpacity}%
                  </span>
                </div>
                <StudioSlider
                  id="fx-opacity-slider"
                  ariaLabelledBy="fx-opacity-label"
                  min={10}
                  max={100}
                  step={1}
                  value={wallpaperFx.animOpacity}
                  valueText={`${wallpaperFx.animOpacity}%`}
                  onChange={(animOpacity) => updateWallpaperFx({ animOpacity })}
                  className="mt-1.5"
                />
                <div className="mt-1 flex items-center justify-between text-xs text-[var(--nx-text-muted)]">
                  <span>subtle</span>
                  <span>vivid</span>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <div className="rounded-[24px] border border-[var(--nx-border)] bg-[var(--nx-surface)] px-3.5 py-3">
                  <div className="flex items-center justify-between text-[11px]">
                    <span id="fx-speed-label" className="font-semibold text-[var(--nx-text)]">Speed</span>
                    <span className="font-semibold text-[var(--nx-text)] tabular-nums">{wallpaperFx.animSpeed.toFixed(1)}×</span>
                  </div>
                  <StudioSlider
                    ariaLabelledBy="fx-speed-label"
                    min={0.3}
                    max={2.5}
                    step={0.1}
                    value={wallpaperFx.animSpeed}
                    valueText={`${wallpaperFx.animSpeed.toFixed(1)}×`}
                    onChange={(animSpeed) => updateWallpaperFx({ animSpeed })}
                    className="mt-1"
                  />
                </div>
                <div className="rounded-[24px] border border-[var(--nx-border)] bg-[var(--nx-surface)] px-3.5 py-3">
                  <div className="flex items-center justify-between text-[11px]">
                    <span id="fx-density-label" className="font-semibold text-[var(--nx-text)]">Density</span>
                    <span className="font-semibold text-[var(--nx-text)] tabular-nums">{wallpaperFx.animDensity.toFixed(1)}×</span>
                  </div>
                  <StudioSlider
                    ariaLabelledBy="fx-density-label"
                    min={0.3}
                    max={2.0}
                    step={0.1}
                    value={wallpaperFx.animDensity}
                    valueText={`${wallpaperFx.animDensity.toFixed(1)}×`}
                    onChange={(animDensity) => updateWallpaperFx({ animDensity })}
                    className="mt-1"
                  />
                </div>
                <div className="rounded-[24px] border border-[var(--nx-border)] bg-[var(--nx-surface)] px-3.5 py-3">
                  <div className="flex items-center justify-between text-[11px]">
                    <span id="fx-blur-label" className="font-semibold text-[var(--nx-text)]">Soft blur</span>
                    <span className="font-semibold text-[var(--nx-text)] tabular-nums">{wallpaperFx.animBlur}px</span>
                  </div>
                  <StudioSlider
                    ariaLabelledBy="fx-blur-label"
                    min={0}
                    max={16}
                    step={1}
                    value={wallpaperFx.animBlur}
                    valueText={`${wallpaperFx.animBlur}px`}
                    onChange={(animBlur) => updateWallpaperFx({ animBlur })}
                    className="mt-1"
                  />
                </div>
              </div>

              <div className="grid grid-cols-4 gap-2 pt-0.5">
                {WALLPAPER_ANIMATION_OPTIONS.map((opt) => {
                  const selected = wallpaperFx.animation === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        triggerHaptic('tap');
                        updateWallpaperFx({ animation: opt.id as WallpaperAnimationId });
                        triggerPulse();
                      }}
                      className={`nx-press flex min-h-[76px] flex-col items-center justify-center gap-1 rounded-[22px] px-1.5 py-2 transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)] shadow-sm'
                          : 'border border-[var(--nx-border)] bg-[var(--nx-surface)] text-[var(--nx-text)] hover:bg-[var(--nx-surface-alt)]'
                      }`}
                    >
                      <Sparkles className="h-3.5 w-3.5 opacity-80" aria-hidden="true" />
                      <span className="line-clamp-1 max-w-full text-[11px] font-semibold">
                        {opt.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {/* FONTS SLIDERS + 4x2 FONT PAIRING PRESET TILES */}
          {activeCategory === 'fonts' && (
            <>
              <div className="rounded-[26px] border border-[var(--nx-border)] bg-[var(--nx-surface)] px-5 py-4">
                <div className="flex items-center justify-between gap-2">
                  <span id="font-size-label" className="text-base font-semibold text-[var(--nx-text)]">
                    Text size
                  </span>
                  <span className="text-sm font-semibold text-[var(--nx-text)] tabular-nums">
                    {settings.editorFontSize}px
                  </span>
                </div>
                <StudioSlider
                  id="font-size-slider"
                  ariaLabelledBy="font-size-label"
                  min={13}
                  max={24}
                  step={1}
                  value={Math.min(24, Math.max(13, settings.editorFontSize))}
                  valueText={`${settings.editorFontSize}px`}
                  onChange={(editorFontSize) => void onUpdateSettings({ editorFontSize })}
                  className="mt-1.5"
                />
                <div className="mt-1 flex items-center justify-between text-xs text-[var(--nx-text-muted)]">
                  <span>compact</span>
                  <span>comfortable</span>
                </div>
              </div>

              <div className="rounded-[26px] border border-[var(--nx-border)] bg-[var(--nx-surface)] px-5 py-4">
                <div className="flex items-center justify-between gap-2">
                  <span id="font-lh-label" className="text-base font-semibold text-[var(--nx-text)]">
                    Line spacing
                  </span>
                  <span className="text-sm font-semibold text-[var(--nx-text)] tabular-nums">
                    {typo.lineHeight.toFixed(2)}
                  </span>
                </div>
                <StudioSlider
                  id="font-lh-slider"
                  ariaLabelledBy="font-lh-label"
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
                  className="mt-1.5"
                />
                <div className="mt-1 flex items-center justify-between text-xs text-[var(--nx-text-muted)]">
                  <span>tight</span>
                  <span>relaxed</span>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-2.5 pt-0.5">
                {FONT_PAIRING_PRESETS.map((pair) => {
                  const selected =
                    (settings.fontDisplay || activeTheme.fontDisplay) === pair.display &&
                    (settings.fontBody || settings.editorFont) === pair.body &&
                    settings.editorFontSize === pair.fontSize;
                  const stack = resolveFontStack(pair.display, customFonts);
                  return (
                    <button
                      key={pair.id}
                      type="button"
                      onClick={() => {
                        triggerHaptic('tap');
                        void onUpdateSettings({
                          fontDisplay: pair.display,
                          fontNoteTitle: pair.noteTitle,
                          fontBody: pair.body,
                          editorFont: pair.body,
                          editorFontSize: pair.fontSize,
                          readerTypography: { ...typo, lineHeight: pair.lineHeight },
                        });
                        triggerPulse();
                      }}
                      className={`nx-press flex min-h-[84px] flex-col items-center justify-center gap-1 rounded-[22px] px-1.5 py-2.5 transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)] shadow-sm'
                          : 'border border-[var(--nx-border)] bg-[var(--nx-surface)] text-[var(--nx-text)] hover:bg-[var(--nx-surface-alt)]'
                      }`}
                    >
                      <span
                        className="text-lg font-bold leading-none"
                        style={{ fontFamily: stack }}
                      >
                        Aa
                      </span>
                      <span className="max-w-full truncate px-1 text-[11px] font-semibold">
                        {pair.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
