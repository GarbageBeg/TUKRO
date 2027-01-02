import type {
  UserProfileMode,
  UserProfileSnapshot,
  AppSettings,
  ThemeDefinition,
} from '../types/settings';
import {
  DEFAULT_HOME_CUSTOMIZATION,
  DEFAULT_LIGHTBOX_GESTURES,
  DEFAULT_MORPHING_CONFIG,
  DEFAULT_NEW_NOTE_BUTTON_CONFIG,
  DEFAULT_OPENING_ANIMATION,
  DEFAULT_READER_TYPOGRAPHY,
  DEFAULT_READING_GESTURES,
  DEFAULT_SCROLL_ANIMATION,
} from '../storage/defaults';
import { DEFAULT_WALLPAPER_EFFECTS } from '../animations/wallpapers';

export type ProfileSettingsSectionId =
  | 'appearance'
  | 'home'
  | 'editor'
  | 'reading'
  | 'daily'
  | 'toolbar'
  | 'quotes'
  | 'animations'
  | 'fonts'
  | 'extensions'
  | 'data';

export interface UserProfileMeta {
  id: UserProfileMode;
  label: string;
  tagline: string;
  summary: string;
  highlights: string[];
}

export const PROFILE_RANK: Record<UserProfileMode, number> = {
  normal: 0,
  advanced: 1,
  power: 2,
};

export const USER_PROFILE_ORDER: UserProfileMode[] = ['normal', 'advanced', 'power'];

export const USER_PROFILE_META: Record<UserProfileMode, UserProfileMeta> = {
  normal: {
    id: 'normal',
    label: 'Normal',
    tagline: 'Simple & everyday',
    summary:
      'Clean notes home like Google Keep with just 3 simple settings sections: Look, Home, and Data.',
    highlights: [
      'Clean search bar, notes & floating + button',
      '3 simple settings: Look, Home & Data',
      'Optional features tucked into the More menu',
    ],
  },
  advanced: {
    id: 'advanced',
    label: 'Advanced',
    tagline: 'Theme Studio & curated options',
    summary:
      'Same clean notes home plus Theme Studio, Writing & Reading presets, swipes, and motion in 5 clear sections.',
    highlights: [
      'Clean Home with optional classic toolbar',
      'Full Theme Studio & border colors',
      '5 clear sections: Look, Home, Reading, Motion & Data',
    ],
  },
  power: {
    id: 'power',
    label: 'Power',
    tagline: 'Full creative control',
    summary:
      'Every studio, custom font, wallpaper FX, toolbar editor, and extension organized into 6 clean sections.',
    highlights: [
      'Clean Home or full docked toolbar studio',
      'Organized sub-tabs for Studio, Toolbar & Motion',
      '6 sections with custom fonts, quotes & extensions',
    ],
  },
};

export const NORMAL_ALLOWED_SECTIONS: ProfileSettingsSectionId[] = [
  'appearance',
  'home',
  'reading',
  'data',
];

export const ADVANCED_ALLOWED_SECTIONS: ProfileSettingsSectionId[] = [
  'appearance',
  'home',
  'reading',
  'animations',
  'data',
];

export const POWER_ALLOWED_SECTIONS: ProfileSettingsSectionId[] = [
  'appearance',
  'home',
  'reading',
  'animations',
  'extensions',
  'data',
];

export function getAllowedSettingsSections(
  profile: UserProfileMode,
): Set<ProfileSettingsSectionId> {
  if (profile === 'normal') return new Set(NORMAL_ALLOWED_SECTIONS);
  if (profile === 'advanced') return new Set(ADVANCED_ALLOWED_SECTIONS);
  return new Set(POWER_ALLOWED_SECTIONS);
}

const EXCLUDED_SNAPSHOT_KEYS = new Set<string>([
  'id',
  'userProfile',
  'userProfileSelected',
  'profileSnapshots',
  'pinHash',
  'pinSalt',
  'recoveryHash',
  'showcaseNoteSeeded',
  'appOpenCount',
  'lastOpenedAt',
]);

function cloneValue<T>(val: T): T {
  if (val === undefined || val === null) return val;
  if (typeof val !== 'object') return val;
  try {
    return JSON.parse(JSON.stringify(val)) as T;
  } catch {
    return val;
  }
}

export function extractProfileSnapshot(settings: AppSettings): UserProfileSnapshot {
  const snapshot: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(settings)) {
    if (EXCLUDED_SNAPSHOT_KEYS.has(key)) continue;
    if (value === undefined) continue;
    snapshot[key] = cloneValue(value);
  }
  return snapshot as UserProfileSnapshot;
}

export interface PresetOption<TPatch = Partial<AppSettings>> {
  id: string;
  label: string;
  description: string;
  previewColors?: [string, string, string];
  patch: TPatch;
}

export interface ThemePresetOption extends PresetOption {
  tone: 'light' | 'dark';
}

export const NORMAL_THEME_PRESETS: ThemePresetOption[] = [
  {
    id: 'normal-clean-light',
    label: 'Clean Light',
    description: 'Crisp blue accent on bright slate paper',
    tone: 'light',
    previewColors: ['#f4f6f8', '#ffffff', '#1d4ed8'],
    patch: {
      activeThemeId: 'nordic-crisp',
      appSurface: 'solid-paper',
      noteSurface: 'solid-paper',
      blurStyle: 'none',
    },
  },
  {
    id: 'normal-calm-paper',
    label: 'Calm Paper',
    description: 'Warm off-white editorial surface with deep moss',
    tone: 'light',
    previewColors: ['#f7f5f0', '#efece4', '#2c4a3e'],
    patch: {
      activeThemeId: 'editorial-paper',
      appSurface: 'solid-paper',
      noteSurface: 'solid-paper',
      blurStyle: 'none',
    },
  },
  {
    id: 'normal-matcha-cream',
    label: 'Matcha Cream',
    description: 'Cozy botanical cream with soft sage accent',
    tone: 'light',
    previewColors: ['#f4f6ef', '#e7ecdc', '#4a6b48'],
    patch: {
      activeThemeId: 'matcha-cream',
      appSurface: 'solid-paper',
      noteSurface: 'solid-paper',
      blurStyle: 'none',
    },
  },
  {
    id: 'normal-blush-pastel',
    label: 'Blush Pastel',
    description: 'Warm rose-ivory pastel stationery palette',
    tone: 'light',
    previewColors: ['#faf2f4', '#f2e4e8', '#a84a68'],
    patch: {
      activeThemeId: 'blush-pastel',
      appSurface: 'solid-paper',
      noteSurface: 'solid-paper',
      blurStyle: 'none',
    },
  },
  {
    id: 'normal-warm-sepia',
    label: 'Warm Sepia',
    description: 'Soft archival book tone with sienna accent',
    tone: 'light',
    previewColors: ['#f3ece1', '#fbf7f0', '#8a3b2b'],
    patch: {
      activeThemeId: 'sepia-archive',
      appSurface: 'warm-sepia',
      noteSurface: 'warm-sepia',
      blurStyle: 'none',
    },
  },
  {
    id: 'normal-high-contrast-chalk',
    label: 'High-Contrast Chalk',
    description: 'Ultra-crisp ink on pure white for maximum clarity',
    tone: 'light',
    previewColors: ['#ffffff', '#eceff2', '#09090b'],
    patch: {
      activeThemeId: 'high-contrast-chalk',
      appSurface: 'hairline-minimal',
      noteSurface: 'high-contrast',
      blurStyle: 'none',
    },
  },
  {
    id: 'normal-midnight-dark',
    label: 'Midnight Dark',
    description: 'Low-glare charcoal ink for evening writing',
    tone: 'dark',
    previewColors: ['#131417', '#1c1e23', '#7aa2f7'],
    patch: {
      activeThemeId: 'midnight-ink',
      appSurface: 'solid-paper',
      noteSurface: 'solid-paper',
      blurStyle: 'none',
    },
  },
  {
    id: 'normal-forest-moss',
    label: 'Forest Moss',
    description: 'Deep evergreen dusk with calm mint highlights',
    tone: 'dark',
    previewColors: ['#111915', '#19241e', '#6cc495'],
    patch: {
      activeThemeId: 'forest-moss',
      appSurface: 'solid-paper',
      noteSurface: 'solid-paper',
      blurStyle: 'none',
    },
  },
  {
    id: 'normal-twilight-plum',
    label: 'Twilight Plum',
    description: 'Cozy plum dusk surface with soft lilac accent',
    tone: 'dark',
    previewColors: ['#18141f', '#221d2d', '#c09cf7'],
    patch: {
      activeThemeId: 'twilight-plum',
      appSurface: 'solid-paper',
      noteSurface: 'solid-paper',
      blurStyle: 'none',
    },
  },
  {
    id: 'normal-oled-obsidian',
    label: 'OLED Pure Black',
    description: 'True #000000 canvas with high-contrast gold accent',
    tone: 'dark',
    previewColors: ['#000000', '#0c0c0e', '#ffd166'],
    patch: {
      activeThemeId: 'oled-obsidian',
      appSurface: 'high-contrast',
      noteSurface: 'high-contrast',
      blurStyle: 'none',
    },
  },
];

export type NormalHomeLayoutId = 'clean-list' | 'simple-cards' | 'minimal-focus';

export function buildNormalHomeLayoutPatch(
  layoutId: NormalHomeLayoutId,
  currentHC?: AppSettings['homeCustomization'],
): Partial<AppSettings> {
  const baseHC = { ...DEFAULT_HOME_CUSTOMIZATION, ...(currentHC ?? {}) };
  if (layoutId === 'simple-cards') {
    return {
      homeView: 'cards',
      cards: {
        size: 'medium',
        cornerRadius: 12,
        shadow: 'none',
        spacing: 12,
        showTitle: true,
        showDate: false,
        showPreview: true,
        showThumbnail: true,
        useWallpaperBackground: false,
      },
      homeCustomization: {
        ...baseHC,
        minimalFocus: false,
        scrollDirection: 'vertical',
      },
    };
  }
  if (layoutId === 'minimal-focus') {
    return {
      homeView: 'list',
      list: {
        rowDensity: 'comfortable',
        cornerRadius: 10,
        shadow: 'none',
        spacing: 4,
        showTitle: true,
        showDate: true,
        showPreview: false,
        showThumbnail: false,
        useWallpaperBackground: false,
      },
      homeCustomization: {
        ...baseHC,
        minimalFocus: true,
        showGreeting: false,
        showQuoteOnHome: false,
        showContinueCard: false,
        scrollDirection: 'vertical',
      },
    };
  }
  return {
    homeView: 'list',
    list: {
      rowDensity: 'comfortable',
      cornerRadius: 10,
      shadow: 'none',
      spacing: 8,
      showTitle: true,
      showDate: true,
      showPreview: true,
      showThumbnail: false,
      useWallpaperBackground: false,
    },
    homeCustomization: {
      ...baseHC,
      minimalFocus: false,
      scrollDirection: 'vertical',
    },
  };
}

export function detectNormalHomeLayoutId(settings: AppSettings): NormalHomeLayoutId {
  if (settings.homeCustomization?.minimalFocus) return 'minimal-focus';
  if (settings.homeView === 'cards') return 'simple-cards';
  return 'clean-list';
}

export const HOME_LAYOUT_PRESETS: {
  id: NormalHomeLayoutId;
  label: string;
  description: string;
}[] = [
  {
    id: 'clean-list',
    label: 'Clean List',
    description: 'Single-column rows with title, short preview & date',
  },
  {
    id: 'simple-cards',
    label: 'Simple Cards',
    description: 'Balanced card grid inspired by Google Keep',
  },
  {
    id: 'minimal-focus',
    label: 'Minimal Focus',
    description: 'Quiet title-only list with zero extra clutter',
  },
];

export const NORMAL_DENSITY_PRESETS: PresetOption[] = [
  {
    id: 'clean-list',
    label: 'Clean List',
    description: 'Single-column rows with title, short preview & date',
    patch: buildNormalHomeLayoutPatch('clean-list'),
  },
  {
    id: 'simple-cards',
    label: 'Simple Cards',
    description: 'Balanced card grid inspired by Google Keep',
    patch: buildNormalHomeLayoutPatch('simple-cards'),
  },
  {
    id: 'minimal-focus',
    label: 'Minimal Focus',
    description: 'Quiet title-only list with zero extra clutter',
    patch: buildNormalHomeLayoutPatch('minimal-focus'),
  },
];

export const ADVANCED_LOOK_PRESETS: PresetOption[] = [
  {
    id: 'adv-editorial-glass',
    label: 'Editorial Paper',
    description: 'Warm paper ground with subtle hairline cards',
    previewColors: ['#f7f5f0', '#ffffff', '#2c4a3e'],
    patch: {
      activeThemeId: 'editorial-paper',
      appSurface: 'solid-paper',
      noteSurface: 'paper-grain',
      blurStyle: 'micro',
      blurOptions: { radius: 4, saturation: 105, brightness: 100, contrast: 100 },
      wallpaperEffects: { ...DEFAULT_WALLPAPER_EFFECTS, animation: 'none' },
    },
  },
  {
    id: 'adv-frosted-midnight',
    label: 'Frosted Midnight',
    description: 'Deep slate theme with frosted glass cards & soft aurora',
    previewColors: ['#131417', '#1c1e23', '#7aa2f7'],
    patch: {
      activeThemeId: 'midnight-ink',
      appSurface: 'frosted-glass',
      noteSurface: 'frosted-glass',
      blurStyle: 'soft',
      blurOptions: { radius: 10, saturation: 118, brightness: 98, contrast: 102 },
      wallpaperEffects: {
        ...DEFAULT_WALLPAPER_EFFECTS,
        animation: 'aurora',
        animOpacity: 36,
        animSpeed: 0.9,
        showAnimWithoutWallpaper: true,
      },
    },
  },
  {
    id: 'adv-nordic-ledger',
    label: 'Nordic Ledger',
    description: 'Crisp matte studio surface with faint dot grid',
    previewColors: ['#f4f6f8', '#eaeff4', '#1d4ed8'],
    patch: {
      activeThemeId: 'nordic-crisp',
      appSurface: 'satin-matte',
      noteSurface: 'dot-grid',
      blurStyle: 'none',
      blurOptions: { radius: 0, saturation: 100, brightness: 100, contrast: 100 },
      wallpaperEffects: { ...DEFAULT_WALLPAPER_EFFECTS, animation: 'none' },
    },
  },
  {
    id: 'adv-archival-folio',
    label: 'Archival Folio',
    description: 'Warm sepia sheets with subtle grain & elevated paper',
    previewColors: ['#f3ece1', '#fbf7f0', '#8a3b2b'],
    patch: {
      activeThemeId: 'sepia-archive',
      appSurface: 'warm-sepia',
      noteSurface: 'warm-sepia',
      blurStyle: 'micro',
      blurOptions: { radius: 3, saturation: 104, brightness: 100, contrast: 102 },
      wallpaperEffects: { ...DEFAULT_WALLPAPER_EFFECTS, grain: 10, animation: 'none' },
    },
  },
  {
    id: 'adv-obsidian-clean',
    label: 'High-Contrast Ink',
    description: 'Sharp hairline borders on dark obsidian matte',
    previewColors: ['#131417', '#24272f', '#eceae4'],
    patch: {
      activeThemeId: 'midnight-ink',
      appSurface: 'hairline-minimal',
      noteSurface: 'high-contrast',
      blurStyle: 'none',
      blurOptions: { radius: 0, saturation: 100, brightness: 100, contrast: 100 },
      wallpaperEffects: { ...DEFAULT_WALLPAPER_EFFECTS, animation: 'none' },
    },
  },
  {
    id: 'adv-matcha-botanical',
    label: 'Botanical Matcha',
    description: 'Cozy matcha paper texture with gentle organic warmth',
    previewColors: ['#f4f6ef', '#e7ecdc', '#4a6b48'],
    patch: {
      activeThemeId: 'matcha-cream',
      appSurface: 'satin-matte',
      noteSurface: 'paper-grain',
      blurStyle: 'none',
      blurOptions: { radius: 0, saturation: 100, brightness: 100, contrast: 100 },
      wallpaperEffects: { ...DEFAULT_WALLPAPER_EFFECTS, animation: 'none' },
    },
  },
  {
    id: 'adv-twilight-glass',
    label: 'Twilight Velvet',
    description: 'Deep plum frosted cards with subtle night-sky glow',
    previewColors: ['#18141f', '#2c253b', '#c09cf7'],
    patch: {
      activeThemeId: 'twilight-plum',
      appSurface: 'frosted-glass',
      noteSurface: 'frosted-glass',
      blurStyle: 'soft',
      blurOptions: { radius: 9, saturation: 114, brightness: 98, contrast: 102 },
      wallpaperEffects: {
        ...DEFAULT_WALLPAPER_EFFECTS,
        animation: 'starfield',
        animOpacity: 32,
        animSpeed: 0.8,
        showAnimWithoutWallpaper: true,
      },
    },
  },
  {
    id: 'adv-oled-trueblack',
    label: 'OLED Pure Studio',
    description: 'Zero-backlight black canvas with crisp gold contrast',
    previewColors: ['#000000', '#0c0c0e', '#ffd166'],
    patch: {
      activeThemeId: 'oled-obsidian',
      appSurface: 'high-contrast',
      noteSurface: 'high-contrast',
      blurStyle: 'none',
      blurOptions: { radius: 0, saturation: 100, brightness: 100, contrast: 100 },
      wallpaperEffects: { ...DEFAULT_WALLPAPER_EFFECTS, animation: 'none' },
    },
  },
];

export const ADVANCED_MOTION_PRESETS: PresetOption[] = [
  {
    id: 'adv-motion-calm',
    label: 'Calm',
    description: 'Gentle fade transitions with subtle morphing',
    patch: {
      animation: {
        speed: 'slow',
        easing: 'smooth',
        speedMultiplier: 0.9,
        respectReducedMotion: true,
        style: 'gentle',
        intensity: 0.7,
        staggerCards: false,
        interactiveMotion: true,
      },
      morphing: {
        cardMorph: 'subtle',
        toolbarMorph: 'subtle',
        cornerMorph: false,
      },
      scrollAnimation: {
        ...DEFAULT_SCROLL_ANIMATION,
        style: 'fade-rise',
        intensity: 0.65,
      },
      openingAnimation: {
        style: 'letter-bloom',
        frequency: 'per-session',
        speedMultiplier: 0.95,
        showWordmark: true,
      },
      performanceMode: false,
    },
  },
  {
    id: 'adv-motion-fluid',
    label: 'Fluid',
    description: 'Balanced spring morphing across cards, drawers & sheets',
    patch: {
      animation: {
        speed: 'normal',
        easing: 'gentle-spring',
        speedMultiplier: 1,
        respectReducedMotion: true,
        style: 'blur-in',
        intensity: 1,
        staggerCards: true,
        interactiveMotion: true,
      },
      morphing: { ...DEFAULT_MORPHING_CONFIG },
      scrollAnimation: { ...DEFAULT_SCROLL_ANIMATION },
      openingAnimation: { ...DEFAULT_OPENING_ANIMATION },
      performanceMode: false,
    },
  },
  {
    id: 'adv-motion-expressive',
    label: 'Expressive',
    description: 'Snappy spring curves, staggered cards & elastic morphing',
    patch: {
      animation: {
        speed: 'fast',
        easing: 'spring',
        speedMultiplier: 1.25,
        respectReducedMotion: true,
        style: 'spring-bounce',
        intensity: 1.35,
        staggerCards: true,
        interactiveMotion: true,
      },
      morphing: {
        cardMorph: 'expressive',
        toolbarMorph: 'expressive',
        cornerMorph: true,
      },
      scrollAnimation: {
        ...DEFAULT_SCROLL_ANIMATION,
        style: 'scale-reveal',
        intensity: 1.2,
      },
      openingAnimation: {
        style: 'glass-ripple',
        frequency: 'per-session',
        speedMultiplier: 1.15,
        showWordmark: true,
      },
      performanceMode: false,
    },
  },
  {
    id: 'adv-motion-reduced',
    label: 'Reduced',
    description: 'Minimal motion for instant response and battery saving',
    patch: {
      animation: {
        speed: 'off',
        easing: 'ease-out',
        speedMultiplier: 1,
        respectReducedMotion: true,
        style: 'none',
        intensity: 0.4,
        staggerCards: false,
        interactiveMotion: false,
      },
      morphing: {
        cardMorph: 'off',
        toolbarMorph: 'off',
        cornerMorph: false,
      },
      scrollAnimation: {
        ...DEFAULT_SCROLL_ANIMATION,
        style: 'none',
        progressBar: false,
      },
      openingAnimation: {
        style: 'none',
        frequency: 'per-session',
        speedMultiplier: 1,
        showWordmark: false,
      },
      performanceMode: true,
    },
  },
];

export const ADVANCED_LAYOUT_PRESETS: PresetOption[] = [
  {
    id: 'adv-layout-cards',
    label: 'Classic Cards',
    description: 'Comfortable vertical cards with previews & thumbnails',
    patch: {
      homeView: 'cards',
      homeCustomization: {
        ...DEFAULT_HOME_CUSTOMIZATION,
        showFolders: true,
        folderLayout: 'bar',
        showEmptyFolders: true,
        scrollDirection: 'vertical',
        startAtEnd: false,
        reverseOrder: false,
      },
    },
  },
  {
    id: 'adv-layout-list',
    label: 'Compact List',
    description: 'Dense scannable rows for fast browsing',
    patch: {
      homeView: 'list',
      homeCustomization: {
        ...DEFAULT_HOME_CUSTOMIZATION,
        showFolders: true,
        folderLayout: 'bar',
        showEmptyFolders: true,
        scrollDirection: 'vertical',
        startAtEnd: false,
        reverseOrder: false,
      },
    },
  },
  {
    id: 'adv-layout-gallery',
    label: 'Photo Gallery',
    description: 'Visual grid emphasizing posters and cover images',
    patch: {
      homeView: 'gallery',
      homeCustomization: {
        ...DEFAULT_HOME_CUSTOMIZATION,
        showFolders: true,
        folderLayout: 'bar',
        showEmptyFolders: true,
        scrollDirection: 'vertical',
        startAtEnd: false,
      },
    },
  },
  {
    id: 'adv-layout-folders',
    label: 'Folder Shelf',
    description: 'Organize notes on Home with folder cards right up top',
    patch: {
      homeView: 'cards',
      homeCustomization: {
        ...DEFAULT_HOME_CUSTOMIZATION,
        showFolders: true,
        folderLayout: 'cards',
        showFolderCounts: true,
        scrollDirection: 'vertical',
      },
    },
  },
  {
    id: 'adv-layout-deck',
    label: 'Horizontal Deck',
    description: 'Side-scrolling card stream starting from your latest note',
    patch: {
      homeView: 'cards',
      homeCustomization: {
        ...DEFAULT_HOME_CUSTOMIZATION,
        showFolders: true,
        folderLayout: 'bar',
        scrollDirection: 'horizontal',
        reverseOrder: false,
        startAtEnd: false,
      },
    },
  },
];

export const ADVANCED_READING_PRESETS: PresetOption[] = [
  {
    id: 'adv-read-comfortable',
    label: 'Comfortable',
    description: 'Balanced line spacing and clean reading measure',
    patch: {
      editorFontSize: 16,
      readerTypography: {
        lineHeight: 1.65,
        letterSpacing: 0,
        pageWidth: 'balanced',
        fontOverride: 'theme',
      },
    },
  },
  {
    id: 'adv-read-serif',
    label: 'Focused Serif',
    description: 'Narrower book column in classic literary serif',
    patch: {
      editorFontSize: 17,
      readerTypography: {
        lineHeight: 1.75,
        letterSpacing: 0.1,
        pageWidth: 'narrow',
        fontOverride: 'serif',
      },
    },
  },
  {
    id: 'adv-read-wide',
    label: 'Wide Study',
    description: 'Broad canvas ideal for grids, posters & tables',
    patch: {
      editorFontSize: 15,
      readerTypography: {
        lineHeight: 1.55,
        letterSpacing: 0,
        pageWidth: 'wide',
        fontOverride: 'theme',
      },
    },
  },
  {
    id: 'adv-read-mono',
    label: 'Crisp Mono',
    description: 'Structured monospace typography for code & logs',
    patch: {
      editorFontSize: 15,
      readerTypography: {
        lineHeight: 1.6,
        letterSpacing: 0,
        pageWidth: 'balanced',
        fontOverride: 'mono',
      },
    },
  },
];

function findClosestNormalThemeId(
  currentThemeId: string,
  themes: ThemeDefinition[],
): string {
  const presetThemeIds = NORMAL_THEME_PRESETS.map((p) => p.patch.activeThemeId).filter(
    (id): id is string => Boolean(id),
  );
  if (presetThemeIds.includes(currentThemeId)) return currentThemeId;
  const active = themes.find((t) => t.id === currentThemeId);
  if (active?.isDark) return 'midnight-ink';
  return 'editorial-paper';
}

function findClosestMotionPreset(settings: AppSettings): PresetOption {
  if (settings.performanceMode || settings.animation.speed === 'off') {
    return ADVANCED_MOTION_PRESETS[3];
  }
  if (
    settings.animation.speed === 'fast' ||
    settings.animation.speed === 'snappiest' ||
    settings.morphing?.cardMorph === 'expressive'
  ) {
    return ADVANCED_MOTION_PRESETS[2];
  }
  if (
    settings.animation.speed === 'slow' ||
    settings.animation.speed === 'ultra-slow' ||
    settings.morphing?.cardMorph === 'subtle'
  ) {
    return ADVANCED_MOTION_PRESETS[0];
  }
  return ADVANCED_MOTION_PRESETS[1];
}

function findClosestReadingPreset(settings: AppSettings): PresetOption {
  const typo = settings.readerTypography ?? DEFAULT_READER_TYPOGRAPHY;
  if (typo.fontOverride === 'mono' || settings.editorFont.includes('mono')) {
    return ADVANCED_READING_PRESETS[3];
  }
  if (typo.pageWidth === 'wide') {
    return ADVANCED_READING_PRESETS[2];
  }
  if (typo.fontOverride === 'serif' || typo.pageWidth === 'narrow') {
    return ADVANCED_READING_PRESETS[1];
  }
  return ADVANCED_READING_PRESETS[0];
}

export function mapToClosestProfilePreset(
  settings: AppSettings,
  target: UserProfileMode,
  themes: ThemeDefinition[],
): UserProfileSnapshot {
  const base = extractProfileSnapshot(settings);

  if (target === 'power') {
    return base;
  }

  const closestThemeId = findClosestNormalThemeId(settings.activeThemeId, themes);

  if (target === 'normal') {
    const themePreset =
      NORMAL_THEME_PRESETS.find((p) => p.patch.activeThemeId === closestThemeId) ??
      NORMAL_THEME_PRESETS[1];
    const useList = settings.homeView === 'list';
    const layoutId: NormalHomeLayoutId = settings.homeCustomization?.minimalFocus
      ? 'minimal-focus'
      : useList
        ? 'clean-list'
        : 'simple-cards';
    const layoutPatch = buildNormalHomeLayoutPatch(layoutId);
    const clampedSize = Math.min(22, Math.max(14, Math.round(settings.editorFontSize)));

    return {
      ...base,
      ...themePreset.patch,
      ...layoutPatch,
      homeToolbarPosition: 'top',
      editorFontSize: clampedSize,
      editorFont: settings.editorFont || 'system-sans',
      readerTypography: {
        ...DEFAULT_READER_TYPOGRAPHY,
        ...(settings.readerTypography ?? {}),
      },
      homeCustomization: {
        ...DEFAULT_HOME_CUSTOMIZATION,
        ...(layoutPatch.homeCustomization ?? {}),
        showFolders:
          settings.homeCustomization?.showFolders ?? DEFAULT_HOME_CUSTOMIZATION.showFolders,
        showEmptyFolders:
          settings.homeCustomization?.showEmptyFolders ??
          DEFAULT_HOME_CUSTOMIZATION.showEmptyFolders,
        scrollDirection: 'vertical',
        reverseOrder: false,
        startAtEnd: false,
        longPressMode: 'menu',
        useClassicToolbar: false,
        newNoteButton:
          settings.homeCustomization?.newNoteButton ?? DEFAULT_NEW_NOTE_BUTTON_CONFIG,
      },
      wallpaperEffects: { ...DEFAULT_WALLPAPER_EFFECTS, animation: 'none' },
      animation: {
        speed: 'normal',
        easing: 'ease-out',
        speedMultiplier: 1,
        respectReducedMotion: true,
        style: 'gentle',
        intensity: 0.75,
        staggerCards: false,
        interactiveMotion: true,
      },
      morphing: {
        cardMorph: 'subtle',
        toolbarMorph: 'subtle',
        cornerMorph: false,
      },
      openingAnimation: settings.openingAnimation ?? {
        style: 'morph-icon',
        frequency: 'per-session',
        speedMultiplier: 1,
        showWordmark: true,
      },
      scrollAnimation: { ...DEFAULT_SCROLL_ANIMATION, style: 'fade-rise', intensity: 0.65 },
      lightboxGestures: { ...DEFAULT_LIGHTBOX_GESTURES },
      readingGestures: { ...DEFAULT_READING_GESTURES },
      settingsLayout: settings.settingsLayout ?? 'hub',
    };
  }

  const motionPreset = findClosestMotionPreset(settings);
  const readingPreset = findClosestReadingPreset(settings);
  const lookPreset =
    ADVANCED_LOOK_PRESETS.find((p) => p.patch.activeThemeId === closestThemeId) ??
    ADVANCED_LOOK_PRESETS[0];

  const wantsFolders = Boolean(settings.homeCustomization?.showFolders);
  const isHorizontal = settings.homeCustomization?.scrollDirection === 'horizontal';
  let layoutPreset = ADVANCED_LAYOUT_PRESETS[0];
  if (settings.homeView === 'list') layoutPreset = ADVANCED_LAYOUT_PRESETS[1];
  else if (settings.homeView === 'gallery') layoutPreset = ADVANCED_LAYOUT_PRESETS[2];
  else if (isHorizontal) layoutPreset = ADVANCED_LAYOUT_PRESETS[4];
  else if (wantsFolders) layoutPreset = ADVANCED_LAYOUT_PRESETS[3];

  return {
    ...base,
    ...lookPreset.patch,
    ...motionPreset.patch,
    ...layoutPreset.patch,
    ...readingPreset.patch,
    activeThemeId: closestThemeId,
    homeCustomization: {
      ...DEFAULT_HOME_CUSTOMIZATION,
      ...(layoutPreset.patch.homeCustomization ?? {}),
      showFolders: wantsFolders || Boolean(layoutPreset.patch.homeCustomization?.showFolders),
      useClassicToolbar: Boolean(settings.homeCustomization?.useClassicToolbar),
      newNoteButton:
        settings.homeCustomization?.newNoteButton ?? DEFAULT_NEW_NOTE_BUTTON_CONFIG,
    },
    lightboxGestures: settings.lightboxGestures ?? { ...DEFAULT_LIGHTBOX_GESTURES },
    readingGestures: settings.readingGestures ?? { ...DEFAULT_READING_GESTURES },
    settingsLayout: settings.settingsLayout ?? 'hub',
  };
}

export function buildProfileSwitchPatch(
  current: AppSettings,
  target: UserProfileMode,
  themes: ThemeDefinition[],
  forceClosestPreset = false,
): Partial<AppSettings> {
  const previousProfile: UserProfileMode = current.userProfile ?? 'normal';
  const nextSnapshots: Partial<Record<UserProfileMode, UserProfileSnapshot>> = {
    ...(current.profileSnapshots ?? {}),
    [previousProfile]: extractProfileSnapshot(current),
  };

  const savedTarget = nextSnapshots[target];
  const resolvedTargetSnapshot =
    !forceClosestPreset && savedTarget
      ? cloneValue(savedTarget)
      : mapToClosestProfilePreset(current, target, themes);

  nextSnapshots[target] = cloneValue(resolvedTargetSnapshot);

  return {
    ...resolvedTargetSnapshot,
    userProfile: target,
    userProfileSelected: true,
    profileSnapshots: nextSnapshots,
  };
}

export function detectActiveLookPresetId(
  settings: AppSettings,
  presets: PresetOption[],
): string | null {
  for (const preset of presets) {
    if (
      preset.patch.activeThemeId === settings.activeThemeId &&
      (!preset.patch.appSurface || preset.patch.appSurface === settings.appSurface)
    ) {
      return preset.id;
    }
  }
  return null;
}

export function detectActiveMotionPresetId(settings: AppSettings): string | null {
  if (settings.performanceMode || settings.animation.speed === 'off') return 'adv-motion-reduced';
  if (
    settings.animation.speed === 'fast' &&
    settings.morphing?.cardMorph === 'expressive'
  ) {
    return 'adv-motion-expressive';
  }
  if (settings.animation.speed === 'slow' && settings.morphing?.cardMorph === 'subtle') {
    return 'adv-motion-calm';
  }
  if (settings.animation.speed === 'normal' && settings.morphing?.cardMorph === 'fluid') {
    return 'adv-motion-fluid';
  }
  return null;
}

export function detectActiveLayoutPresetId(settings: AppSettings): string | null {
  const hc = settings.homeCustomization;
  if (settings.homeView === 'list') return 'adv-layout-list';
  if (settings.homeView === 'gallery') return 'adv-layout-gallery';
  if (hc?.scrollDirection === 'horizontal') return 'adv-layout-deck';
  if (hc?.showFolders) return 'adv-layout-folders';
  return 'adv-layout-cards';
}

export function detectActiveReadingPresetId(settings: AppSettings): string | null {
  const typo = settings.readerTypography;
  if (typo?.fontOverride === 'mono') return 'adv-read-mono';
  if (typo?.pageWidth === 'wide') return 'adv-read-wide';
  if (typo?.fontOverride === 'serif' && typo?.pageWidth === 'narrow') {
    return 'adv-read-serif';
  }
  if (!typo || typo.pageWidth === 'balanced') return 'adv-read-comfortable';
  return null;
}
