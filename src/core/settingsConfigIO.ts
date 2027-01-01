import type { BoxStylePreset } from '../types/document';
import type { MusicPlayerSettings } from '../types/music';
import type {
  AppSettings,
  PosterTemplate,
  SettingsConfigSectionId,
  ThemeDefinition,
  UserProfileMode,
  UserProfileSnapshot,
} from '../types/settings';
import { getLocalDateKey } from './dates';
import { db } from './db';
import { loadMusicSettings, saveMusicSettings } from './musicStorage';
import { exportZipWithNativeFallback } from './native';
import { extractProfileSnapshot } from './userProfiles';

export const SETTINGS_CONFIG_FORMAT = 'tukro-settings-config' as const;
export const SETTINGS_CONFIG_VERSION = 1 as const;

export interface SettingsConfigSectionMeta {
  id: SettingsConfigSectionId;
  label: string;
  description: string;
}

export const SETTINGS_CONFIG_SECTIONS: SettingsConfigSectionMeta[] = [
  {
    id: 'workspace',
    label: 'Workspace & Editor',
    description: 'Layout mode, default note behavior, editor font, daily log & haptics.',
  },
  {
    id: 'appearance',
    label: 'Appearance & Themes',
    description: 'Active theme, custom themes, surfaces, blur & wallpaper effects.',
  },
  {
    id: 'home',
    label: 'Home Screen',
    description: 'Cards/List/Gallery styles, folders, sorting, reverse order & long-press.',
  },
  {
    id: 'reading',
    label: 'Reading & Gestures',
    description: 'Typography, page width, reading gestures & lightbox gestures.',
  },
  {
    id: 'animations',
    label: 'Animation Studio',
    description: 'Global speed, springs, morphing, opening splash & scroll presets.',
  },
  {
    id: 'toolbar',
    label: 'Toolbars & Title Bar',
    description: 'Home & editor toolbar order, placement, button styles & title bar.',
  },
  {
    id: 'presets',
    label: 'Box & Poster Presets',
    description: 'Saved reusable box style presets and poster templates (no media blobs).',
  },
  {
    id: 'profiles',
    label: 'Saved Profile Snapshots',
    description: 'Saved Normal, Advanced & Power snapshots without changing active tier.',
  },
  {
    id: 'music',
    label: 'Music Bar Preferences',
    description: 'Bar appearance, button order, gestures & lyrics display preferences.',
  },
];

export interface SettingsConfigPayload {
  format: typeof SETTINGS_CONFIG_FORMAT;
  version: number;
  exportedAt: string;
  sections: SettingsConfigSectionId[];
  workspace?: Partial<AppSettings>;
  appearance?: {
    settings: Partial<AppSettings>;
    customThemes?: ThemeDefinition[];
  };
  home?: Partial<AppSettings>;
  reading?: Partial<AppSettings>;
  animations?: Partial<AppSettings>;
  toolbar?: Partial<AppSettings>;
  presets?: {
    boxPresets: BoxStylePreset[];
    posterTemplates: PosterTemplate[];
  };
  profiles?: Partial<Record<UserProfileMode, UserProfileSnapshot>>;
  music?: MusicPlayerSettings;
}

export interface ParsedSettingsConfig {
  payload: SettingsConfigPayload;
  availableSections: SettingsConfigSectionId[];
  summary: Partial<Record<SettingsConfigSectionId, string>>;
}

const VALID_SECTION_IDS = new Set<SettingsConfigSectionId>(
  SETTINGS_CONFIG_SECTIONS.map((s) => s.id),
);

const SENSITIVE_KEYS = new Set<string>([
  'id',
  'pinHash',
  'pinSalt',
  'recoveryHash',
  'userProfile',
  'userProfileSelected',
  'profileSnapshots',
  'showcaseNoteSeeded',
  'appOpenCount',
  'lastOpenedAt',
]);

function stripSensitive(obj: Record<string, unknown> | undefined): Partial<AppSettings> {
  if (!obj || typeof obj !== 'object') return {};
  const clean: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(obj)) {
    if (SENSITIVE_KEYS.has(key)) continue;
    if (val === undefined) continue;
    clean[key] = JSON.parse(JSON.stringify(val));
  }
  return clean as Partial<AppSettings>;
}

function pickKeys(settings: AppSettings, keys: (keyof AppSettings)[]): Partial<AppSettings> {
  const out: Record<string, unknown> = {};
  for (const key of keys) {
    if (SENSITIVE_KEYS.has(key)) continue;
    const val = settings[key];
    if (val !== undefined) out[key] = JSON.parse(JSON.stringify(val));
  }
  return out as Partial<AppSettings>;
}

/** Builds a standalone JSON payload with only the selected sections (zero PIN hashes, notes, or blobs). */
export async function buildSettingsConfigPayload(
  selectedSections: SettingsConfigSectionId[],
  settings: AppSettings,
): Promise<SettingsConfigPayload> {
  const uniqueSections = selectedSections.filter((id) => VALID_SECTION_IDS.has(id));
  const payload: SettingsConfigPayload = {
    format: SETTINGS_CONFIG_FORMAT,
    version: SETTINGS_CONFIG_VERSION,
    exportedAt: new Date().toISOString(),
    sections: uniqueSections,
  };

  if (uniqueSections.includes('workspace')) {
    payload.workspace = pickKeys(settings, [
      'settingsLayout',
      'defaultNoteMode',
      'editorFont',
      'editorFontSize',
      'immersiveMode',
      'keepKeyboardOpen',
      'hapticsEnabled',
      'hapticStrength',
      'dailyMode',
      'dailyBoxOrder',
      'dailyAutoCreate',
      'quotes',
      'autoLockMinutes',
    ]);
  }

  if (uniqueSections.includes('appearance')) {
    const allThemes = await db.themes.toArray();
    const customThemes = allThemes.filter((t) => !t.builtIn);
    payload.appearance = {
      settings: pickKeys(settings, [
        'activeThemeId',
        'appSurface',
        'noteSurface',
        'blurStyle',
        'blurOptions',
        'homeWallpaperScrim',
        'homeWallpaperFit',
        'wallpaperEffects',
      ]),
      customThemes,
    };
  }

  if (uniqueSections.includes('home')) {
    payload.home = pickKeys(settings, [
      'homeView',
      'cards',
      'list',
      'gallery',
      'homeCustomization',
      'swipeLeftAction',
      'swipeRightAction',
    ]);
  }

  if (uniqueSections.includes('reading')) {
    payload.reading = pickKeys(settings, [
      'readerTypography',
      'readingGestures',
      'lightboxGestures',
    ]);
  }

  if (uniqueSections.includes('animations')) {
    payload.animations = pickKeys(settings, [
      'animation',
      'morphing',
      'openingAnimation',
      'scrollAnimation',
      'performanceMode',
    ]);
  }

  if (uniqueSections.includes('toolbar')) {
    payload.toolbar = pickKeys(settings, [
      'homeToolbarPosition',
      'titleBar',
      'toolbarHome',
      'toolbarEditor',
    ]);
  }

  if (uniqueSections.includes('presets')) {
    const [boxPresets, posterTemplates] = await Promise.all([
      db.boxPresets.toArray(),
      db.posterTemplates.toArray(),
    ]);
    payload.presets = {
      boxPresets: boxPresets.filter((p) => !p.builtIn),
      posterTemplates: posterTemplates
        .filter((t) => !t.builtIn)
        .map(({ defaultImageBlobId: _img, customTextureBlobId: _tex, ...rest }) => rest),
    };
  }

  if (uniqueSections.includes('profiles')) {
    const activeTier = settings.userProfile ?? 'normal';
    const nextSnapshots: Partial<Record<UserProfileMode, UserProfileSnapshot>> = {
      ...(settings.profileSnapshots ?? {}),
      [activeTier]: extractProfileSnapshot(settings),
    };
    const sanitized: Partial<Record<UserProfileMode, UserProfileSnapshot>> = {};
    for (const tier of ['normal', 'advanced', 'power'] as UserProfileMode[]) {
      if (nextSnapshots[tier]) {
        sanitized[tier] = stripSensitive(nextSnapshots[tier] as Record<string, unknown>);
      }
    }
    payload.profiles = sanitized;
  }

  if (uniqueSections.includes('music')) {
    payload.music = loadMusicSettings();
  }

  return payload;
}

export async function exportSettingsConfigFile(
  payload: SettingsConfigPayload,
): Promise<'shared' | 'cancelled' | 'downloaded'> {
  const filename = `tukro-config-${getLocalDateKey()}.json`;
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json',
  });
  return exportZipWithNativeFallback(blob, filename);
}

/** Validates an uploaded JSON config file and returns preview metadata per section. */
export async function parseSettingsConfigFile(file: File): Promise<ParsedSettingsConfig> {
  if (!file.name.toLowerCase().endsWith('.json') && file.type && !file.type.includes('json')) {
    throw new Error('Please select a valid TUKRO settings .json file.');
  }

  let parsed: unknown;
  try {
    const text = await file.text();
    parsed = JSON.parse(text);
  } catch {
    throw new Error('This file could not be read as valid JSON.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid config format: expected a JSON object.');
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.format !== SETTINGS_CONFIG_FORMAT) {
    throw new Error('This is not a TUKRO settings config file.');
  }
  if (obj.version !== SETTINGS_CONFIG_VERSION) {
    throw new Error(
      `Unsupported config version (${String(obj.version ?? 'unknown')}). Expected version ${SETTINGS_CONFIG_VERSION}.`,
    );
  }

  const availableSections: SettingsConfigSectionId[] = [];
  const summary: Partial<Record<SettingsConfigSectionId, string>> = {};

  if (obj.workspace && typeof obj.workspace === 'object') {
    availableSections.push('workspace');
    summary.workspace = `${Object.keys(stripSensitive(obj.workspace as Record<string, unknown>)).length} settings`;
  }
  if (obj.appearance && typeof obj.appearance === 'object') {
    availableSections.push('appearance');
    const ap = obj.appearance as { customThemes?: unknown[] };
    const themeCount = Array.isArray(ap.customThemes) ? ap.customThemes.length : 0;
    summary.appearance = themeCount > 0 ? `Theme & ${themeCount} custom` : 'Surface, theme & FX';
  }
  if (obj.home && typeof obj.home === 'object') {
    availableSections.push('home');
    summary.home = 'Layout, folders & swipes';
  }
  if (obj.reading && typeof obj.reading === 'object') {
    availableSections.push('reading');
    summary.reading = 'Typography & gestures';
  }
  if (obj.animations && typeof obj.animations === 'object') {
    availableSections.push('animations');
    summary.animations = 'Motion, morphing & splash';
  }
  if (obj.toolbar && typeof obj.toolbar === 'object') {
    availableSections.push('toolbar');
    summary.toolbar = 'Home & editor toolbars';
  }
  if (obj.presets && typeof obj.presets === 'object') {
    availableSections.push('presets');
    const pr = obj.presets as { boxPresets?: unknown[]; posterTemplates?: unknown[] };
    const bCount = Array.isArray(pr.boxPresets) ? pr.boxPresets.length : 0;
    const pCount = Array.isArray(pr.posterTemplates) ? pr.posterTemplates.length : 0;
    summary.presets = `${bCount} box, ${pCount} poster`;
  }
  if (obj.profiles && typeof obj.profiles === 'object') {
    availableSections.push('profiles');
    const tiers = (['normal', 'advanced', 'power'] as UserProfileMode[]).filter(
      (t) => Boolean((obj.profiles as Record<string, unknown>)[t]),
    );
    summary.profiles = tiers.length > 0 ? tiers.join(', ') : 'Snapshots';
  }
  if (obj.music && typeof obj.music === 'object') {
    availableSections.push('music');
    summary.music = 'Bar style & gestures';
  }

  if (availableSections.length === 0) {
    throw new Error('This config file contains no recognized settings sections.');
  }

  return {
    payload: obj as unknown as SettingsConfigPayload,
    availableSections,
    summary,
  };
}

/**
 * Safely merges selected config sections into IndexedDB / localStorage.
 * Always preserves local security hashes, notes, media blobs, and active profile selection.
 */
export async function applySettingsConfigImport(
  payload: SettingsConfigPayload,
  selectedSections: SettingsConfigSectionId[],
  currentSettings: AppSettings,
): Promise<{ settingsPatch: Partial<AppSettings>; musicUpdated: boolean; themesAdded: number; presetsAdded: number }> {
  const chosen = new Set(selectedSections);
  let settingsPatch: Partial<AppSettings> = {};
  let musicUpdated = false;
  let themesAdded = 0;
  let presetsAdded = 0;

  if (chosen.has('workspace') && payload.workspace) {
    settingsPatch = { ...settingsPatch, ...stripSensitive(payload.workspace as Record<string, unknown>) };
  }

  if (chosen.has('appearance') && payload.appearance) {
    settingsPatch = {
      ...settingsPatch,
      ...stripSensitive(payload.appearance.settings as Record<string, unknown>),
    };
    if (Array.isArray(payload.appearance.customThemes)) {
      const safeThemes = payload.appearance.customThemes.filter(
        (t): t is ThemeDefinition => Boolean(t && typeof t.id === 'string' && typeof t.name === 'string' && t.colors),
      );
      if (safeThemes.length > 0) {
        await db.themes.bulkPut(safeThemes.map((t) => ({ ...t, builtIn: false })));
        themesAdded = safeThemes.length;
      }
    }
  }

  if (chosen.has('home') && payload.home) {
    settingsPatch = { ...settingsPatch, ...stripSensitive(payload.home as Record<string, unknown>) };
  }

  if (chosen.has('reading') && payload.reading) {
    settingsPatch = { ...settingsPatch, ...stripSensitive(payload.reading as Record<string, unknown>) };
  }

  if (chosen.has('animations') && payload.animations) {
    settingsPatch = { ...settingsPatch, ...stripSensitive(payload.animations as Record<string, unknown>) };
  }

  if (chosen.has('toolbar') && payload.toolbar) {
    settingsPatch = { ...settingsPatch, ...stripSensitive(payload.toolbar as Record<string, unknown>) };
  }

  if (chosen.has('presets') && payload.presets) {
    if (Array.isArray(payload.presets.boxPresets)) {
      const validBoxes = payload.presets.boxPresets.filter(
        (b): b is BoxStylePreset => Boolean(b && typeof b.id === 'string' && typeof b.name === 'string'),
      );
      if (validBoxes.length > 0) {
        await db.boxPresets.bulkPut(validBoxes.map((b) => ({ ...b, builtIn: false })));
        presetsAdded += validBoxes.length;
      }
    }
    if (Array.isArray(payload.presets.posterTemplates)) {
      const validPosters = payload.presets.posterTemplates.filter(
        (p): p is PosterTemplate => Boolean(p && typeof p.id === 'string' && typeof p.name === 'string'),
      );
      if (validPosters.length > 0) {
        await db.posterTemplates.bulkPut(validPosters.map((p) => ({ ...p, builtIn: false })));
        presetsAdded += validPosters.length;
      }
    }
  }

  if (chosen.has('profiles') && payload.profiles) {
    const mergedSnapshots: Partial<Record<UserProfileMode, UserProfileSnapshot>> = {
      ...(currentSettings.profileSnapshots ?? {}),
    };
    for (const tier of ['normal', 'advanced', 'power'] as UserProfileMode[]) {
      const snap = payload.profiles[tier];
      if (snap && typeof snap === 'object') {
        mergedSnapshots[tier] = stripSensitive(snap as Record<string, unknown>);
      }
    }
    settingsPatch.profileSnapshots = mergedSnapshots;
  }

  if (chosen.has('music') && payload.music) {
    const currentMusic = loadMusicSettings();
    const mergedMusic: MusicPlayerSettings = {
      ...currentMusic,
      ...payload.music,
      customColors: {
        ...currentMusic.customColors,
        ...(payload.music.customColors ?? {}),
      },
      gestures: {
        ...currentMusic.gestures,
        ...(payload.music.gestures ?? {}),
      },
    };
    saveMusicSettings(mergedMusic, true);
    musicUpdated = true;
  }

  return { settingsPatch, musicUpdated, themesAdded, presetsAdded };
}
