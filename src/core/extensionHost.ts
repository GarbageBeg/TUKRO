import JSZip from 'jszip';
import type {
  AddonPackageManifest,
  AddonRecord,
  CustomFontRecord,
  ExtensionPermission,
  MarkdownTemplateDef,
  PosterTemplate,
  QuoteItem,
  ThemeDefinition,
  ToolbarLayoutAddon,
} from '../types/settings';
import { createId } from './dates';
import { db, registerCustomFont } from './db';
import { PREBUILT_EXTENSIONS } from './prebuiltExtensions';

/**
 * Extension Host (version 2: data packs + permission-gated sandboxed widgets).
 * Widget HTML runs strictly inside an origin-less <iframe sandbox="allow-scripts">
 * with a strict offline CSP and explicit user-approved postMessage capabilities.
 */
export interface ExtensionHostApi {
  readonly version: 2;
  readonly mode: 'sandboxed-widgets';
  listInstalledAddons: () => Promise<AddonRecord[]>;
}

export const extensionHost: ExtensionHostApi = {
  version: 2,
  mode: 'sandboxed-widgets',
  listInstalledAddons: () => db.addons.toArray(),
};

export interface ValidationResult<T> {
  ok: true;
  data: T;
}
export interface ValidationError {
  ok: false;
  error: string;
}

const VALID_SPEEDS = new Set(['ultra-slow', 'slow', 'normal', 'fast', 'snappiest', 'off']);
const VALID_EASINGS = new Set(['ease-out', 'smooth', 'snappy', 'spring', 'decelerate', 'linear']);
export const ALLOWED_EXTENSION_PERMISSIONS = new Set<ExtensionPermission>([
  'note:read',
  'note:insert',
  'storage:widget',
  'audio:playback',
  'storage:local',
]);
const MAX_WIDGET_HTML_BYTES = 250_000;
const MAX_STORAGE_KEY_LEN = 120;
const MAX_STORAGE_VALUE_LEN = 50_000;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isString(v: unknown): v is string {
  return typeof v === 'string' && v.trim().length > 0;
}

function isSafeColor(v: unknown): v is string {
  return typeof v === 'string' && /^(#[0-9a-fA-F]{3,8}|rgba?\([^)]{1,40}\))$/.test(v.trim());
}

/** Merges built-in extensions with user state persisted in IndexedDB. */
export function mergePrebuiltWithInstalled(installed: AddonRecord[]): AddonRecord[] {
  const byId = new Map(installed.map((item) => [item.id, item]));
  const merged: AddonRecord[] = PREBUILT_EXTENSIONS.map((builtin) => {
    const saved = byId.get(builtin.id);
    if (!saved) return builtin;
    byId.delete(builtin.id);
    return {
      ...builtin,
      enabled: saved.enabled,
      widgetHeight: saved.widgetHeight ?? builtin.widgetHeight,
      approvedPermissions: (saved.approvedPermissions ?? []).filter((p) =>
        ALLOWED_EXTENSION_PERMISSIONS.has(p),
      ),
      installedAt: saved.installedAt || 0,
    };
  });
  for (const custom of byId.values()) {
    if (!custom.builtIn) {
      merged.push({
        ...custom,
        requestedPermissions: (custom.requestedPermissions ?? []).filter((p) =>
          ALLOWED_EXTENSION_PERMISSIONS.has(p),
        ),
        approvedPermissions: (custom.approvedPermissions ?? []).filter((p) =>
          ALLOWED_EXTENSION_PERMISSIONS.has(p),
        ),
      });
    }
  }
  return merged;
}

/** Validates an addon/extension manifest strictly before storing in IndexedDB. */
export function validateAddonManifest(
  raw: unknown,
): ValidationResult<AddonPackageManifest> | ValidationError {
  if (!isRecord(raw)) return { ok: false, error: 'Extension manifest must be a JSON object.' };
  if ('scripts' in raw || 'code' in raw || 'main' in raw || 'js' in raw) {
    return {
      ok: false,
      error:
        'Host script fields (scripts/code/main/js) are not allowed. Use kind: "widget" with widget.html for sandboxed UI widgets.',
    };
  }
  if (raw.format !== 'notesxfast-addon') {
    return { ok: false, error: 'Invalid format field. Expected "notesxfast-addon".' };
  }
  if (typeof raw.version !== 'number' || raw.version < 1) {
    return { ok: false, error: 'Extension version must be a positive number.' };
  }
  if (!isString(raw.id) || !/^[a-zA-Z0-9._-]+$/.test(raw.id)) {
    return {
      ok: false,
      error: 'Extension id must contain only letters, numbers, dots, underscores, or hyphens.',
    };
  }
  if (PREBUILT_EXTENSIONS.some((b) => b.id === raw.id)) {
    return { ok: false, error: `Extension id "${raw.id}" is reserved by a built-in extension.` };
  }
  if (!isString(raw.name)) {
    return { ok: false, error: 'Extension name is required.' };
  }

  if (raw.kind !== undefined && raw.kind !== 'data' && raw.kind !== 'widget' && raw.kind !== 'hybrid') {
    return { ok: false, error: 'kind must be "data", "widget", or "hybrid".' };
  }

  if (raw.permissions !== undefined) {
    if (!Array.isArray(raw.permissions)) {
      return { ok: false, error: 'permissions must be an array.' };
    }
    for (const p of raw.permissions) {
      if (typeof p !== 'string' || !ALLOWED_EXTENSION_PERMISSIONS.has(p as ExtensionPermission)) {
        return { ok: false, error: `Unknown permission "${String(p)}".` };
      }
    }
  }

  if (raw.widget !== undefined) {
    if (!isRecord(raw.widget)) return { ok: false, error: 'widget must be an object.' };
    if (!isString(raw.widget.title)) {
      return { ok: false, error: 'widget.title must be a non-empty string.' };
    }
    if (typeof raw.widget.html !== 'string' || raw.widget.html.trim().length === 0) {
      return { ok: false, error: 'widget.html must be a non-empty HTML string.' };
    }
    if (raw.widget.html.length > MAX_WIDGET_HTML_BYTES) {
      return { ok: false, error: 'widget.html exceeds the 250 KB size limit.' };
    }
    if (raw.widget.height !== undefined) {
      if (typeof raw.widget.height !== 'number' || Number.isNaN(raw.widget.height)) {
        return { ok: false, error: 'widget.height must be a number.' };
      }
    }
  }

  if (raw.markdownTemplates !== undefined) {
    if (!Array.isArray(raw.markdownTemplates)) {
      return { ok: false, error: 'markdownTemplates must be an array.' };
    }
    for (let i = 0; i < raw.markdownTemplates.length; i++) {
      const tpl = raw.markdownTemplates[i];
      if (!isRecord(tpl) || !isString(tpl.id) || !isString(tpl.name) || typeof tpl.content !== 'string') {
        return { ok: false, error: `markdownTemplates[${i}] requires id, name, and content.` };
      }
    }
  }

  if (raw.themes !== undefined) {
    if (!Array.isArray(raw.themes)) return { ok: false, error: 'themes must be an array.' };
    for (let i = 0; i < raw.themes.length; i++) {
      const check = validateThemeJson(raw.themes[i]);
      if (!check.ok) return { ok: false, error: `themes[${i}]: ${check.error}` };
    }
  }

  if (raw.posterTemplates !== undefined) {
    if (!Array.isArray(raw.posterTemplates)) {
      return { ok: false, error: 'posterTemplates must be an array.' };
    }
    for (let i = 0; i < raw.posterTemplates.length; i++) {
      const p = raw.posterTemplates[i];
      if (!isRecord(p) || !isString(p.id) || !isString(p.name)) {
        return { ok: false, error: `posterTemplates[${i}] requires string id and name.` };
      }
      if (
        p.panelSide !== 'top' &&
        p.panelSide !== 'right' &&
        p.panelSide !== 'bottom' &&
        p.panelSide !== 'left'
      ) {
        return {
          ok: false,
          error: `posterTemplates[${i}].panelSide must be "top", "right", "bottom", or "left".`,
        };
      }
      if (
        !isSafeColor(p.backgroundColor) ||
        !isSafeColor(p.panelBackgroundColor) ||
        !isSafeColor(p.textColor)
      ) {
        return { ok: false, error: `posterTemplates[${i}] has invalid color values.` };
      }
    }
  }

  if (raw.quotes !== undefined) {
    if (!Array.isArray(raw.quotes)) return { ok: false, error: 'quotes must be an array.' };
    for (let i = 0; i < raw.quotes.length; i++) {
      const q = raw.quotes[i];
      if (!isRecord(q) || !isString(q.text)) {
        return { ok: false, error: `quotes[${i}] requires a non-empty text field.` };
      }
    }
  }

  if (raw.toolbarLayouts !== undefined) {
    if (!Array.isArray(raw.toolbarLayouts)) {
      return { ok: false, error: 'toolbarLayouts must be an array.' };
    }
    for (let i = 0; i < raw.toolbarLayouts.length; i++) {
      const t = raw.toolbarLayouts[i];
      if (
        !isRecord(t) ||
        !isString(t.id) ||
        !isString(t.name) ||
        (t.target !== 'home' && t.target !== 'editor') ||
        !Array.isArray(t.order)
      ) {
        return { ok: false, error: `toolbarLayouts[${i}] is invalid.` };
      }
    }
  }

  if (raw.fonts !== undefined) {
    if (!Array.isArray(raw.fonts)) return { ok: false, error: 'fonts must be an array.' };
    for (let i = 0; i < raw.fonts.length; i++) {
      const f = raw.fonts[i];
      if (
        !isRecord(f) ||
        !isString(f.id) ||
        !isString(f.name) ||
        !isString(f.file) ||
        (f.format !== 'woff2' && f.format !== 'ttf')
      ) {
        return {
          ok: false,
          error: `fonts[${i}] requires id, name, format ("woff2" | "ttf"), and file.`,
        };
      }
      if (f.file.includes('..') || f.file.startsWith('/')) {
        return { ok: false, error: `fonts[${i}].file must be a safe relative path.` };
      }
    }
  }

  return { ok: true, data: raw as unknown as AddonPackageManifest };
}

export function validateThemeJson(
  raw: unknown,
): ValidationResult<ThemeDefinition> | ValidationError {
  if (!isRecord(raw)) return { ok: false, error: 'Theme must be a JSON object.' };
  if (!isString(raw.id) || !isString(raw.name)) {
    return { ok: false, error: 'Theme requires non-empty id and name.' };
  }
  if (!isRecord(raw.colors)) return { ok: false, error: 'Theme colors object is required.' };
  const requiredKeys = [
    'background',
    'surface',
    'surfaceAlt',
    'text',
    'textMuted',
    'accent',
    'accentContrast',
    'border',
  ];
  for (const key of requiredKeys) {
    if (!isSafeColor(raw.colors[key])) {
      return { ok: false, error: `Theme colors.${key} must be a valid hex or rgb() color.` };
    }
  }
  if (raw.animationSpeed && !VALID_SPEEDS.has(String(raw.animationSpeed))) {
    return { ok: false, error: 'Theme animationSpeed is invalid.' };
  }
  if (raw.animationEasing && !VALID_EASINGS.has(String(raw.animationEasing))) {
    return { ok: false, error: 'Theme animationEasing is invalid.' };
  }
  const normalized: ThemeDefinition = {
    id: String(raw.id),
    name: String(raw.name),
    isDark: Boolean(raw.isDark),
    colors: {
      background: String(raw.colors.background),
      surface: String(raw.colors.surface),
      surfaceAlt: String(raw.colors.surfaceAlt),
      text: String(raw.colors.text),
      textMuted: String(raw.colors.textMuted),
      accent: String(raw.colors.accent),
      accentContrast: String(raw.colors.accentContrast),
      border: String(raw.colors.border),
    },
    namedColors: isRecord(raw.namedColors)
      ? (Object.fromEntries(
          Object.entries(raw.namedColors).filter(([, v]) => isSafeColor(v)),
        ) as Record<string, string>)
      : {},
    fontBody: typeof raw.fontBody === 'string' ? raw.fontBody : 'system-sans',
    fontDisplay: typeof raw.fontDisplay === 'string' ? raw.fontDisplay : 'editorial-serif',
    spacingScale:
      typeof raw.spacingScale === 'number' ? Math.min(1.3, Math.max(0.8, raw.spacingScale)) : 1,
    cornerRadius:
      typeof raw.cornerRadius === 'number' ? Math.min(28, Math.max(0, raw.cornerRadius)) : 12,
    animationSpeed: (raw.animationSpeed as ThemeDefinition['animationSpeed']) || 'normal',
    animationEasing: (raw.animationEasing as ThemeDefinition['animationEasing']) || 'ease-out',
  };
  return { ok: true, data: normalized };
}

/** Installs a validated data pack or sandboxed widget extension from a .json or .zip file. */
export async function installAddonFile(file: File): Promise<AddonRecord> {
  const lower = file.name.toLowerCase();
  if (!lower.endsWith('.json') && !lower.endsWith('.zip')) {
    throw new Error('Only .json and .zip extension files are supported.');
  }

  let manifestRaw: unknown;
  let zip: JSZip | null = null;

  if (lower.endsWith('.json')) {
    const text = await file.text();
    try {
      manifestRaw = JSON.parse(text);
    } catch {
      throw new Error('Invalid JSON file. Could not parse extension manifest.');
    }
  } else {
    zip = await JSZip.loadAsync(file);
    for (const path of Object.keys(zip.files)) {
      if (path.includes('..') || path.startsWith('/')) {
        throw new Error(`Rejected extension ZIP: unsafe path "${path}".`);
      }
      if (/\.(js|mjs|cjs|ts|exe|sh|bat|ps1|cmd|dll|msi)$/i.test(path)) {
        throw new Error(
          `Rejected extension ZIP: forbidden file "${path}". Bundle sandboxed widget HTML inside manifest.json.`,
        );
      }
    }
    const manifestEntry = zip.file('manifest.json') ?? zip.file('addon.json');
    if (!manifestEntry) {
      throw new Error('ZIP extension must contain a manifest.json or addon.json file at its root.');
    }
    try {
      manifestRaw = JSON.parse(await manifestEntry.async('text'));
    } catch {
      throw new Error('Invalid JSON inside extension manifest.');
    }
  }

  const check = validateAddonManifest(manifestRaw);
  if (!check.ok) throw new Error(check.error);
  const manifest = check.data;
  const addonId = manifest.id;
  const now = Date.now();

  const themes: ThemeDefinition[] = (manifest.themes ?? []).map((t) => ({
    ...t,
    id: `${addonId}:${t.id}`,
    builtIn: false,
    addonId,
  }));

  const posterTemplates: PosterTemplate[] = [];
  for (const p of manifest.posterTemplates ?? []) {
    let defaultImageBlobId: string | undefined;
    if (zip && p.defaultImageBlobId) {
      const imgFile = zip.file(p.defaultImageBlobId);
      if (imgFile) {
        const blob = await imgFile.async('blob');
        const blobId = `${addonId}:img:${createId('tpl')}`;
        await db.mediaBlobs.put({
          id: blobId,
          mimeType: blob.type || 'image/png',
          blob,
          addonId,
          createdAt: now,
        });
        defaultImageBlobId = blobId;
      }
    }
    posterTemplates.push({
      ...p,
      id: `${addonId}:${p.id}`,
      builtIn: false,
      addonId,
      defaultImageBlobId,
    });
  }

  const quotes: QuoteItem[] = (manifest.quotes ?? []).map((q, idx) => ({
    id: `${addonId}:q:${q.id || idx}`,
    text: q.text.trim(),
    author: q.author?.trim() || undefined,
    addonId,
    createdAt: now + idx,
  }));

  const toolbarLayouts: ToolbarLayoutAddon[] = (manifest.toolbarLayouts ?? []).map((tl) => ({
    id: `${addonId}:tb:${tl.id}`,
    name: tl.name,
    addonId,
    target: tl.target,
    order: tl.order,
    hidden: tl.hidden ?? [],
  }));

  const fonts: CustomFontRecord[] = [];
  if (zip && manifest.fonts?.length) {
    for (const f of manifest.fonts) {
      const fontEntry = zip.file(f.file);
      if (!fontEntry) {
        throw new Error(`Missing font file "${f.file}" inside extension ZIP.`);
      }
      const blob = await fontEntry.async('blob');
      fonts.push({
        id: `${addonId}:${f.id}`,
        name: f.name,
        format: f.format,
        blob,
        addonId,
        createdAt: now,
      });
    }
  }

  const markdownTemplates: MarkdownTemplateDef[] = (manifest.markdownTemplates ?? []).map((tpl) => ({
    id: `${addonId}:tpl:${tpl.id}`,
    name: tpl.name.trim(),
    description: tpl.description?.trim(),
    content: tpl.content,
  }));

  const requestedPermissions = Array.from(new Set(manifest.permissions ?? []));
  const hasWidget = Boolean(manifest.widget?.html);
  const kind =
    manifest.kind ?? (hasWidget ? (themes.length || quotes.length || markdownTemplates.length ? 'hybrid' : 'widget') : 'data');

  // Force explicit user permission approval before enabling any widget requesting permissions.
  const startEnabled = requestedPermissions.length === 0 && !hasWidget;

  const record: AddonRecord = {
    id: addonId,
    name: manifest.name,
    version: manifest.version,
    description: manifest.description || '',
    author: manifest.author,
    builtIn: false,
    kind,
    enabled: startEnabled,
    installedAt: now,
    requestedPermissions,
    approvedPermissions: [],
    widgetTitle: manifest.widget?.title.trim(),
    widgetHeight: manifest.widget?.height
      ? Math.min(560, Math.max(96, Math.round(manifest.widget.height)))
      : hasWidget
        ? 180
        : undefined,
    widgetHtml: manifest.widget?.html,
    markdownTemplates,
    counts: {
      themes: themes.length,
      posterTemplates: posterTemplates.length,
      quotes: quotes.length,
      fonts: fonts.length,
      toolbarLayouts: toolbarLayouts.length,
      markdownTemplates: markdownTemplates.length,
      widgets: hasWidget ? 1 : 0,
    },
  };

  await db.transaction(
    'rw',
    [db.addons, db.themes, db.posterTemplates, db.quotes, db.toolbarLayouts, db.fontBlobs],
    async () => {
      await db.themes.where('addonId').equals(addonId).delete();
      await db.posterTemplates.where('addonId').equals(addonId).delete();
      await db.quotes.where('addonId').equals(addonId).delete();
      await db.toolbarLayouts.where('addonId').equals(addonId).delete();
      await db.fontBlobs.where('addonId').equals(addonId).delete();

      await db.addons.put(record);
      if (themes.length) await db.themes.bulkPut(themes);
      if (posterTemplates.length) await db.posterTemplates.bulkPut(posterTemplates);
      if (quotes.length) await db.quotes.bulkPut(quotes);
      if (toolbarLayouts.length) await db.toolbarLayouts.bulkPut(toolbarLayouts);
      if (fonts.length) await db.fontBlobs.bulkPut(fonts);
    },
  );

  for (const font of fonts) {
    await registerCustomFont(font).catch(() => {});
  }

  return record;
}

export async function removeAddon(addonId: string): Promise<void> {
  await db.transaction(
    'rw',
    [
      db.addons,
      db.themes,
      db.posterTemplates,
      db.quotes,
      db.toolbarLayouts,
      db.fontBlobs,
      db.mediaBlobs,
      db.widgetStorage,
    ],
    async () => {
      await db.addons.delete(addonId);
      await db.themes.where('addonId').equals(addonId).delete();
      await db.posterTemplates.where('addonId').equals(addonId).delete();
      await db.quotes.where('addonId').equals(addonId).delete();
      await db.toolbarLayouts.where('addonId').equals(addonId).delete();
      await db.fontBlobs.where('addonId').equals(addonId).delete();
      await db.mediaBlobs.where('addonId').equals(addonId).delete();
      await db.widgetStorage.where('addonId').equals(addonId).delete();
    },
  );
}

/** Persists a widget's private key/value entry inside IndexedDB. */
export async function setWidgetStorage(
  addonId: string,
  localKey: string,
  value: string,
): Promise<boolean> {
  if (
    !localKey ||
    localKey.length > MAX_STORAGE_KEY_LEN ||
    value.length > MAX_STORAGE_VALUE_LEN
  ) {
    return false;
  }
  await db.widgetStorage.put({
    key: `${addonId}::${localKey}`,
    addonId,
    value,
    updatedAt: Date.now(),
  });
  return true;
}

export async function getWidgetStorage(
  addonId: string,
  localKey: string,
): Promise<string | null> {
  if (!localKey || localKey.length > MAX_STORAGE_KEY_LEN) return null;
  const row = await db.widgetStorage.get(`${addonId}::${localKey}`);
  return row ? row.value : null;
}
