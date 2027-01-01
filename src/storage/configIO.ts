import type { BoxStylePreset } from '../types/document';
import type {
  AppSettings,
  PosterTemplate,
  SettingsConfigSectionId,
  ThemeDefinition,
  UserProfileMode,
  UserProfileSnapshot,
} from '../types/settings';
import { getLocalDateKey, exportZipWithNativeFallback } from '../ui/utils';
import { extractProfileSnapshot, USER_PROFILE_META } from '../ui/userProfiles';
import { db } from './db';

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
    description: 'Saved Normal, Advanced & Power snapshots alongside your active tier.',
  },
];

export interface SettingsConfigPayload {
  format: typeof SETTINGS_CONFIG_FORMAT;
  version: number;
  exportedAt: string;
  activeProfile?: UserProfileMode;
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
}

export interface ParsedSettingsConfig {
  payload: SettingsConfigPayload;
  availableSections: SettingsConfigSectionId[];
  summary: Partial<Record<SettingsConfigSectionId, string>>;
}

export type ConfigDiffGroupId = 'profile' | SettingsConfigSectionId;

export interface ConfigChangeItem {
  id: string;
  group: ConfigDiffGroupId;
  groupLabel: string;
  label: string;
  currentValue: string;
  incomingValue: string;
  kind: 'profile' | 'setting' | 'theme' | 'boxPreset' | 'posterTemplate' | 'profileSnapshot';
  settingKey?: keyof AppSettings;
  incomingRaw?: unknown;
  theme?: ThemeDefinition;
  boxPreset?: BoxStylePreset;
  posterTemplate?: PosterTemplate;
  profileTier?: UserProfileMode;
}

const VALID_SECTION_IDS = new Set<SettingsConfigSectionId>(
  SETTINGS_CONFIG_SECTIONS.map((s) => s.id),
);

const VALID_PROFILES = new Set<UserProfileMode>(['normal', 'advanced', 'power']);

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

function stableSortValue(val: unknown): unknown {
  if (val === null || val === undefined) return val;
  if (Array.isArray(val)) return val.map(stableSortValue);
  if (typeof val === 'object') {
    const record = val as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    for (const k of Object.keys(record).sort()) {
      if (record[k] !== undefined) {
        sorted[k] = stableSortValue(record[k]);
      }
    }
    return sorted;
  }
  return val;
}

function stableEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  return JSON.stringify(stableSortValue(a)) === JSON.stringify(stableSortValue(b));
}

function formatProfileName(tier: UserProfileMode): string {
  return USER_PROFILE_META[tier]?.label ?? tier;
}

function titleCase(str: string): string {
  return str
    .replace(/[-_]/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

const SETTING_LABELS: Partial<Record<keyof AppSettings, string>> = {
  settingsLayout: 'Settings layout',
  defaultNoteMode: 'Default note opening mode',
  editorFont: 'Writing font',
  editorFontSize: 'Editor text size',
  immersiveMode: 'Immersive mode',
  keepKeyboardOpen: 'Keep keyboard open',
  hapticsEnabled: 'Tactile haptics',
  hapticStrength: 'Haptic strength',
  dailyMode: 'Daily notes mode',
  dailyBoxOrder: 'Daily Log box order',
  dailyAutoCreate: 'Auto-create daily entry',
  quotes: 'Daily quotes behavior',
  autoLockMinutes: 'Vault auto-lock timeout',
  activeThemeId: 'Active color theme',
  appSurface: 'App background surface',
  noteSurface: 'Note & card surface',
  blurStyle: 'Glass blur preset',
  blurOptions: 'Glass blur fine-tuning',
  homeWallpaperScrim: 'Wallpaper scrim opacity',
  homeWallpaperFit: 'Wallpaper image fit',
  wallpaperEffects: 'Wallpaper visual & overlay FX',
  homeView: 'Home screen view mode',
  cards: 'Cards layout options',
  list: 'List layout options',
  gallery: 'Gallery layout options',
  homeCustomization: 'Home folders, sorting & scroll',
  swipeLeftAction: 'Card swipe left action',
  swipeRightAction: 'Card swipe right action',
  readerTypography: 'Reading typography & width',
  readingGestures: 'Reading mode gestures',
  lightboxGestures: 'Lightbox media gestures',
  animation: 'App animations & speed',
  morphing: 'Card & toolbar morphing',
  openingAnimation: 'Opening launch splash',
  scrollAnimation: 'Scroll reveal & progress bar',
  performanceMode: 'Performance / reduced motion',
  homeToolbarPosition: 'Home toolbar dock position',
  titleBar: 'Home title bar',
  toolbarHome: 'Home toolbar buttons & style',
  toolbarEditor: 'Editor toolbar buttons & style',
};

function formatSettingValue(
  key: keyof AppSettings,
  val: unknown,
  themeNames: Map<string, string>,
): string {
  if (val === undefined || val === null) return 'Default';
  if (typeof val === 'boolean') return val ? 'On' : 'Off';
  if (key === 'activeThemeId' && typeof val === 'string') {
    return themeNames.get(val) ?? titleCase(val);
  }
  if (key === 'editorFontSize' && typeof val === 'number') return `${val}px`;
  if (key === 'homeWallpaperScrim' && typeof val === 'number') return `${val}%`;
  if (key === 'autoLockMinutes' && typeof val === 'number') {
    if (val === 0) return 'Immediate';
    if (val < 0) return 'Manual only';
    return `${val} min`;
  }
  if (typeof val === 'string') return titleCase(val);
  if (typeof val === 'number') return String(val);

  if (typeof val === 'object') {
    const obj = val as Record<string, unknown>;
    if (key === 'quotes') {
      return `${obj.enabled ? 'On' : 'Off'} · ${String(obj.frequency ?? 'daily')}`;
    }
    if (key === 'blurOptions') {
      return `${String(obj.radius ?? 0)}px blur · ${String(obj.saturation ?? 100)}% sat`;
    }
    if (key === 'wallpaperEffects') {
      const anim = String(obj.animation ?? 'none');
      return `${anim === 'none' ? 'No overlay' : titleCase(anim)} · ${String(obj.blur ?? 0)}px blur`;
    }
    if (key === 'cards' || key === 'list' || key === 'gallery') {
      const parts: string[] = [];
      if (obj.size) parts.push(titleCase(String(obj.size)));
      if (obj.rowDensity) parts.push(titleCase(String(obj.rowDensity)));
      if (obj.columns) parts.push(`${String(obj.columns)} cols`);
      if (obj.cornerRadius !== undefined) parts.push(`${String(obj.cornerRadius)}px radius`);
      return parts.join(' · ') || 'Customized';
    }
    if (key === 'homeCustomization') {
      return `${obj.showFolders ? 'Folders on' : 'Folders off'} · ${titleCase(String(obj.sortBy ?? 'updated'))} · ${titleCase(String(obj.scrollDirection ?? 'vertical'))}`;
    }
    if (key === 'readerTypography') {
      return `${titleCase(String(obj.pageWidth ?? 'balanced'))} · ${String(obj.lineHeight ?? 1.65)} line-height`;
    }
    if (key === 'readingGestures' || key === 'lightboxGestures') {
      if ('enabled' in obj) {
        return obj.enabled ? `On (${String(obj.sensitivity ?? 1)}×)` : 'Off';
      }
      return `Sensitivity: ${titleCase(String(obj.sensitivity ?? 'balanced'))}`;
    }
    if (key === 'animation') {
      return `${titleCase(String(obj.style ?? 'blur-in'))} · ${titleCase(String(obj.speed ?? 'normal'))}`;
    }
    if (key === 'morphing') {
      return `Cards ${titleCase(String(obj.cardMorph ?? 'fluid'))} · Toolbar ${titleCase(String(obj.toolbarMorph ?? 'fluid'))}`;
    }
    if (key === 'openingAnimation') {
      return `${titleCase(String(obj.style ?? 'morph-icon'))} (${titleCase(String(obj.frequency ?? 'per-session'))})`;
    }
    if (key === 'scrollAnimation') {
      return `${titleCase(String(obj.style ?? 'fade-rise'))} · Bar ${obj.progressBar ? 'on' : 'off'}`;
    }
    if (key === 'titleBar') {
      return obj.visible ? `“${String(obj.text ?? 'TUKRO')}” (${titleCase(String(obj.align ?? 'left'))})` : 'Hidden';
    }
    if (key === 'toolbarHome' || key === 'toolbarEditor') {
      const order = Array.isArray(obj.order) ? obj.order.length : 0;
      const hidden = Array.isArray(obj.hidden) ? obj.hidden.length : 0;
      const visible = Math.max(0, order - hidden);
      return `${visible} visible · ${titleCase(String(obj.buttonSize ?? 'medium'))}`;
    }
    return 'Customized';
  }
  return String(val);
}

export async function buildSettingsConfigPayload(
  selectedSections: SettingsConfigSectionId[],
  settings: AppSettings,
): Promise<SettingsConfigPayload> {
  const uniqueSections = selectedSections.filter((id) => VALID_SECTION_IDS.has(id));
  const payload: SettingsConfigPayload = {
    format: SETTINGS_CONFIG_FORMAT,
    version: SETTINGS_CONFIG_VERSION,
    exportedAt: new Date().toISOString(),
    activeProfile: settings.userProfile ?? 'normal',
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

  const hasActiveProfile =
    typeof obj.activeProfile === 'string' && VALID_PROFILES.has(obj.activeProfile as UserProfileMode);

  if (availableSections.length === 0 && !hasActiveProfile) {
    throw new Error('This config file contains no recognized settings sections.');
  }

  return {
    payload: obj as unknown as SettingsConfigPayload,
    availableSections,
    summary,
  };
}

export async function computeSettingsConfigDiff(
  payload: SettingsConfigPayload,
  currentSettings: AppSettings,
): Promise<ConfigChangeItem[]> {
  const [existingThemes, existingBoxes, existingPosters] = await Promise.all([
    db.themes.toArray(),
    db.boxPresets.toArray(),
    db.posterTemplates.toArray(),
  ]);

  const themeNames = new Map<string, string>();
  const existingThemeMap = new Map<string, ThemeDefinition>();
  for (const t of existingThemes) {
    themeNames.set(t.id, t.name);
    existingThemeMap.set(t.id, t);
  }
  if (Array.isArray(payload.appearance?.customThemes)) {
    for (const t of payload.appearance.customThemes) {
      if (t && typeof t.id === 'string' && typeof t.name === 'string') {
        themeNames.set(t.id, t.name);
      }
    }
  }

  const changes: ConfigChangeItem[] = [];
  const currentProfile: UserProfileMode = currentSettings.userProfile ?? 'normal';

  if (
    payload.activeProfile &&
    VALID_PROFILES.has(payload.activeProfile) &&
    payload.activeProfile !== currentProfile
  ) {
    changes.push({
      id: 'profile:activeProfile',
      group: 'profile',
      groupLabel: 'User Profile',
      label: 'Switch active user profile',
      currentValue: formatProfileName(currentProfile),
      incomingValue: formatProfileName(payload.activeProfile),
      kind: 'profile',
      incomingRaw: payload.activeProfile,
    });
  }

  const sectionBuckets: {
    group: SettingsConfigSectionId;
    groupLabel: string;
    obj?: Partial<AppSettings>;
  }[] = [
    { group: 'workspace', groupLabel: 'Workspace & Editor', obj: payload.workspace },
    {
      group: 'appearance',
      groupLabel: 'Appearance & Themes',
      obj: payload.appearance?.settings,
    },
    { group: 'home', groupLabel: 'Home Screen', obj: payload.home },
    { group: 'reading', groupLabel: 'Reading & Gestures', obj: payload.reading },
    { group: 'animations', groupLabel: 'Animation Studio', obj: payload.animations },
    { group: 'toolbar', groupLabel: 'Toolbars & Title Bar', obj: payload.toolbar },
  ];

  for (const bucket of sectionBuckets) {
    if (!bucket.obj || typeof bucket.obj !== 'object') continue;
    const clean = stripSensitive(bucket.obj as Record<string, unknown>);
    for (const [rawKey, incomingVal] of Object.entries(clean)) {
      const key = rawKey as keyof AppSettings;
      const currentVal = currentSettings[key];
      if (stableEqual(currentVal, incomingVal)) continue;

      changes.push({
        id: `${bucket.group}:${rawKey}`,
        group: bucket.group,
        groupLabel: bucket.groupLabel,
        label: SETTING_LABELS[key] ?? titleCase(rawKey),
        currentValue: formatSettingValue(key, currentVal, themeNames),
        incomingValue: formatSettingValue(key, incomingVal, themeNames),
        kind: 'setting',
        settingKey: key,
        incomingRaw: incomingVal,
      });
    }
  }

  if (Array.isArray(payload.appearance?.customThemes)) {
    for (const t of payload.appearance.customThemes) {
      if (!t || typeof t.id !== 'string' || typeof t.name !== 'string' || !t.colors) continue;
      const normalized: ThemeDefinition = { ...t, builtIn: false };
      const existing = existingThemeMap.get(t.id);
      if (existing && stableEqual({ ...existing, builtIn: false }, normalized)) {
        continue;
      }
      changes.push({
        id: `appearance:theme:${t.id}`,
        group: 'appearance',
        groupLabel: 'Appearance & Themes',
        label: `Custom theme “${t.name}”`,
        currentValue: existing ? 'Existing theme' : 'Not installed',
        incomingValue: existing ? 'Update theme' : 'Add theme',
        kind: 'theme',
        theme: normalized,
      });
    }
  }

  if (payload.presets) {
    const existingBoxMap = new Map(existingBoxes.map((b) => [b.id, b]));
    if (Array.isArray(payload.presets.boxPresets)) {
      for (const b of payload.presets.boxPresets) {
        if (!b || typeof b.id !== 'string' || typeof b.name !== 'string') continue;
        const normalized: BoxStylePreset = { ...b, builtIn: false };
        const existing = existingBoxMap.get(b.id);
        if (existing && stableEqual({ ...existing, builtIn: false }, normalized)) {
          continue;
        }
        changes.push({
          id: `presets:box:${b.id}`,
          group: 'presets',
          groupLabel: 'Box & Poster Presets',
          label: `Box preset “${b.name}”`,
          currentValue: existing ? 'Existing preset' : 'Not installed',
          incomingValue: existing ? 'Update preset' : 'Add preset',
          kind: 'boxPreset',
          boxPreset: normalized,
        });
      }
    }

    const existingPosterMap = new Map(existingPosters.map((p) => [p.id, p]));
    if (Array.isArray(payload.presets.posterTemplates)) {
      for (const p of payload.presets.posterTemplates) {
        if (!p || typeof p.id !== 'string' || typeof p.name !== 'string') continue;
        const normalized: PosterTemplate = { ...p, builtIn: false };
        const existing = existingPosterMap.get(p.id);
        if (existing && stableEqual({ ...existing, builtIn: false }, normalized)) {
          continue;
        }
        changes.push({
          id: `presets:poster:${p.id}`,
          group: 'presets',
          groupLabel: 'Box & Poster Presets',
          label: `Poster template “${p.name}”`,
          currentValue: existing ? 'Existing template' : 'Not installed',
          incomingValue: existing ? 'Update template' : 'Add template',
          kind: 'posterTemplate',
          posterTemplate: normalized,
        });
      }
    }
  }

  if (payload.profiles && typeof payload.profiles === 'object') {
    for (const tier of ['normal', 'advanced', 'power'] as UserProfileMode[]) {
      const snap = payload.profiles[tier];
      if (!snap || typeof snap !== 'object') continue;
      const cleanSnap = stripSensitive(snap as Record<string, unknown>);
      const existingSnap = currentSettings.profileSnapshots?.[tier];
      if (existingSnap && stableEqual(existingSnap, cleanSnap)) continue;

      changes.push({
        id: `profiles:${tier}`,
        group: 'profiles',
        groupLabel: 'Saved Profile Snapshots',
        label: `${formatProfileName(tier)} profile snapshot`,
        currentValue: existingSnap ? 'Saved snapshot' : 'None',
        incomingValue: `${Object.keys(cleanSnap).length} settings`,
        kind: 'profileSnapshot',
        profileTier: tier,
        incomingRaw: cleanSnap,
      });
    }
  }

  return changes;
}

export async function applySelectedConfigChanges(
  selectedItems: ConfigChangeItem[],
  currentSettings: AppSettings,
): Promise<{
  settingsPatch: Partial<AppSettings>;
  themesAdded: number;
  presetsAdded: number;
  profileChangedTo: UserProfileMode | null;
}> {
  const settingsPatch: Partial<AppSettings> = {};
  const themesToPut: ThemeDefinition[] = [];
  const boxPresetsToPut: BoxStylePreset[] = [];
  const posterTemplatesToPut: PosterTemplate[] = [];
  let profileChangedTo: UserProfileMode | null = null;
  let hasSnapshotChanges = false;

  const mergedSnapshots: Partial<Record<UserProfileMode, UserProfileSnapshot>> = {
    ...(currentSettings.profileSnapshots ?? {}),
  };

  for (const item of selectedItems) {
    if (item.kind === 'setting' && item.settingKey) {
      (settingsPatch as Record<string, unknown>)[item.settingKey] =
        item.incomingRaw !== undefined ? JSON.parse(JSON.stringify(item.incomingRaw)) : undefined;
    } else if (item.kind === 'theme' && item.theme) {
      themesToPut.push(item.theme);
    } else if (item.kind === 'boxPreset' && item.boxPreset) {
      boxPresetsToPut.push(item.boxPreset);
    } else if (item.kind === 'posterTemplate' && item.posterTemplate) {
      posterTemplatesToPut.push(item.posterTemplate);
    } else if (item.kind === 'profileSnapshot' && item.profileTier && item.incomingRaw) {
      mergedSnapshots[item.profileTier] = stripSensitive(
        item.incomingRaw as Record<string, unknown>,
      );
      hasSnapshotChanges = true;
    } else if (
      item.kind === 'profile' &&
      typeof item.incomingRaw === 'string' &&
      VALID_PROFILES.has(item.incomingRaw as UserProfileMode)
    ) {
      profileChangedTo = item.incomingRaw as UserProfileMode;
    }
  }

  if (themesToPut.length > 0) {
    await db.themes.bulkPut(themesToPut);
  }
  if (boxPresetsToPut.length > 0) {
    await db.boxPresets.bulkPut(boxPresetsToPut);
  }
  if (posterTemplatesToPut.length > 0) {
    await db.posterTemplates.bulkPut(posterTemplatesToPut);
  }

  if (profileChangedTo) {
    const previousProfile: UserProfileMode = currentSettings.userProfile ?? 'normal';
    if (!hasSnapshotChanges || !mergedSnapshots[previousProfile]) {
      mergedSnapshots[previousProfile] = extractProfileSnapshot(currentSettings);
    }
    settingsPatch.userProfile = profileChangedTo;
    settingsPatch.userProfileSelected = true;
    const mergedTarget: AppSettings = {
      ...currentSettings,
      ...settingsPatch,
      id: 'app-settings',
    };
    mergedSnapshots[profileChangedTo] = extractProfileSnapshot(mergedTarget);
    settingsPatch.profileSnapshots = mergedSnapshots;
  } else if (hasSnapshotChanges) {
    settingsPatch.profileSnapshots = mergedSnapshots;
  }

  return {
    settingsPatch,
    themesAdded: themesToPut.length,
    presetsAdded: boxPresetsToPut.length + posterTemplatesToPut.length,
    profileChangedTo,
  };
}

export async function applySettingsConfigImport(
  payload: SettingsConfigPayload,
  selectedSections: SettingsConfigSectionId[],
  currentSettings: AppSettings,
): Promise<{ settingsPatch: Partial<AppSettings>; themesAdded: number; presetsAdded: number }> {
  const allDiffs = await computeSettingsConfigDiff(payload, currentSettings);
  const chosen = new Set(selectedSections);
  const matching = allDiffs.filter(
    (item) => item.kind !== 'profile' && chosen.has(item.group as SettingsConfigSectionId),
  );
  const res = await applySelectedConfigChanges(matching, currentSettings);
  return {
    settingsPatch: res.settingsPatch,
    themesAdded: res.themesAdded,
    presetsAdded: res.presetsAdded,
  };
}
