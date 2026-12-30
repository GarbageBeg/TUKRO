import JSZip from 'jszip';
import type {
  AddonPackageManifest,
  AddonRecord,
  CustomFontRecord,
  PosterTemplate,
  QuoteItem,
  ThemeDefinition,
  ToolbarLayoutAddon,
} from '../types/settings';
import { createId } from './dates';
import { db, registerCustomFont } from './db';

/**
 * Extension Host seam (version 1: data addons only).
 * Future sandboxed code plugins can register against ExtensionHost without changing storage schemas.
 */
export interface ExtensionHostApi {
  readonly version: 1;
  readonly mode: 'data-only';
  listInstalledAddons: () => Promise<AddonRecord[]>;
}

export const extensionHost: ExtensionHostApi = {
  version: 1,
  mode: 'data-only',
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

const VALID_SPEEDS = new Set(['slow', 'normal', 'fast', 'off']);
const VALID_EASINGS = new Set(['ease-out', 'smooth', 'snappy', 'linear']);

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isString(v: unknown): v is string {
  return typeof v === 'string' && v.trim().length > 0;
}

function isSafeColor(v: unknown): v is string {
  return typeof v === 'string' && /^(#[0-9a-fA-F]{3,8}|rgba?\([^)]{1,40}\))$/.test(v.trim());
}

/** Rejects any addon manifest containing executable scripts or invalid fields. */
export function validateAddonManifest(raw: unknown): ValidationResult<AddonPackageManifest> | ValidationError {
  if (!isRecord(raw)) return { ok: false, error: 'Addon manifest must be a JSON object.' };
  if ('scripts' in raw || 'code' in raw || 'main' in raw || 'js' in raw) {
    return { ok: false, error: 'Executable code fields are not allowed. Version 1 supports data-only addons.' };
  }
  if (raw.format !== 'notesxfast-addon') {
    return { ok: false, error: 'Invalid format field. Expected "notesxfast-addon".' };
  }
  if (typeof raw.version !== 'number' || raw.version < 1) {
    return { ok: false, error: 'Addon version must be a positive number.' };
  }
  if (!isString(raw.id) || !/^[a-zA-Z0-9._-]+$/.test(raw.id)) {
    return { ok: false, error: 'Addon id must contain only letters, numbers, dots, underscores, or hyphens.' };
  }
  if (!isString(raw.name)) {
    return { ok: false, error: 'Addon name is required.' };
  }

  if (raw.themes !== undefined) {
    if (!Array.isArray(raw.themes)) return { ok: false, error: 'themes must be an array.' };
    for (let i = 0; i < raw.themes.length; i++) {
      const check = validateThemeJson(raw.themes[i]);
      if (!check.ok) return { ok: false, error: `themes[${i}]: ${check.error}` };
    }
  }

  if (raw.posterTemplates !== undefined) {
    if (!Array.isArray(raw.posterTemplates)) return { ok: false, error: 'posterTemplates must be an array.' };
    for (let i = 0; i < raw.posterTemplates.length; i++) {
      const p = raw.posterTemplates[i];
      if (!isRecord(p) || !isString(p.id) || !isString(p.name)) {
        return { ok: false, error: `posterTemplates[${i}] requires string id and name.` };
      }
      if (p.panelSide !== 'left' && p.panelSide !== 'right') {
        return { ok: false, error: `posterTemplates[${i}].panelSide must be "left" or "right".` };
      }
      if (!isSafeColor(p.backgroundColor) || !isSafeColor(p.panelBackgroundColor) || !isSafeColor(p.textColor)) {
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
    if (!Array.isArray(raw.toolbarLayouts)) return { ok: false, error: 'toolbarLayouts must be an array.' };
    for (let i = 0; i < raw.toolbarLayouts.length; i++) {
      const t = raw.toolbarLayouts[i];
      if (!isRecord(t) || !isString(t.id) || !isString(t.name) || (t.target !== 'home' && t.target !== 'editor') || !Array.isArray(t.order)) {
        return { ok: false, error: `toolbarLayouts[${i}] is invalid.` };
      }
    }
  }

  if (raw.fonts !== undefined) {
    if (!Array.isArray(raw.fonts)) return { ok: false, error: 'fonts must be an array.' };
    for (let i = 0; i < raw.fonts.length; i++) {
      const f = raw.fonts[i];
      if (!isRecord(f) || !isString(f.id) || !isString(f.name) || !isString(f.file) || (f.format !== 'woff2' && f.format !== 'ttf')) {
        return { ok: false, error: `fonts[${i}] requires id, name, format ("woff2" | "ttf"), and file.` };
      }
      if (f.file.includes('..') || f.file.startsWith('/')) {
        return { ok: false, error: `fonts[${i}].file must be a safe relative path.` };
      }
    }
  }

  return { ok: true, data: raw as unknown as AddonPackageManifest };
}

export function validateThemeJson(raw: unknown): ValidationResult<ThemeDefinition> | ValidationError {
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
      ? Object.fromEntries(
          Object.entries(raw.namedColors).filter(([, v]) => isSafeColor(v)) as [string, string][],
        )
      : {},
    fontBody: typeof raw.fontBody === 'string' ? raw.fontBody : 'system-sans',
    fontDisplay: typeof raw.fontDisplay === 'string' ? raw.fontDisplay : 'editorial-serif',
    spacingScale: typeof raw.spacingScale === 'number' ? Math.min(1.3, Math.max(0.8, raw.spacingScale)) : 1,
    cornerRadius: typeof raw.cornerRadius === 'number' ? Math.min(28, Math.max(0, raw.cornerRadius)) : 12,
    animationSpeed: (raw.animationSpeed as ThemeDefinition['animationSpeed']) || 'normal',
    animationEasing: (raw.animationEasing as ThemeDefinition['animationEasing']) || 'ease-out',
  };
  return { ok: true, data: normalized };
}

/** Installs a validated data-only addon package from a .json or .zip file. */
export async function installAddonFile(file: File): Promise<AddonRecord> {
  const lower = file.name.toLowerCase();
  if (!lower.endsWith('.json') && !lower.endsWith('.zip')) {
    throw new Error('Only .json and .zip addon files are supported.');
  }

  let manifestRaw: unknown;
  let zip: JSZip | null = null;

  if (lower.endsWith('.json')) {
    const text = await file.text();
    try {
      manifestRaw = JSON.parse(text);
    } catch {
      throw new Error('Invalid JSON file. Could not parse addon manifest.');
    }
  } else {
    zip = await JSZip.loadAsync(file);
    // Security check: reject any executable JS/HTML files bundled inside addon ZIPs
    for (const path of Object.keys(zip.files)) {
      if (/\.(js|mjs|cjs|ts|html|htm|exe|sh)$/i.test(path)) {
        throw new Error(`Rejected addon ZIP: forbidden file "${path}". Addons must contain data only.`);
      }
    }
    const manifestEntry = zip.file('manifest.json') ?? zip.file('addon.json');
    if (!manifestEntry) {
      throw new Error('ZIP addon must contain a manifest.json or addon.json file at its root.');
    }
    try {
      manifestRaw = JSON.parse(await manifestEntry.async('text'));
    } catch {
      throw new Error('Invalid JSON inside addon manifest.');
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
        throw new Error(`Missing font file "${f.file}" inside addon ZIP.`);
      }
      const blob = await fontEntry.async('blob');
      const fontRecord: CustomFontRecord = {
        id: `${addonId}:${f.id}`,
        name: f.name,
        format: f.format,
        blob,
        addonId,
        createdAt: now,
      };
      fonts.push(fontRecord);
    }
  }

  const record: AddonRecord = {
    id: addonId,
    name: manifest.name,
    version: manifest.version,
    description: manifest.description || '',
    author: manifest.author,
    enabled: true,
    installedAt: now,
    counts: {
      themes: themes.length,
      posterTemplates: posterTemplates.length,
      quotes: quotes.length,
      fonts: fonts.length,
      toolbarLayouts: toolbarLayouts.length,
    },
  };

  await db.transaction(
    'rw',
    [db.addons, db.themes, db.posterTemplates, db.quotes, db.toolbarLayouts, db.fontBlobs],
    async () => {
      // Remove previous items from same addonId on upgrade, preserve toggle if re-installing? Set enabled=true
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
    [db.addons, db.themes, db.posterTemplates, db.quotes, db.toolbarLayouts, db.fontBlobs, db.mediaBlobs],
    async () => {
      await db.addons.delete(addonId);
      await db.themes.where('addonId').equals(addonId).delete();
      await db.posterTemplates.where('addonId').equals(addonId).delete();
      await db.quotes.where('addonId').equals(addonId).delete();
      await db.toolbarLayouts.where('addonId').equals(addonId).delete();
      await db.fontBlobs.where('addonId').equals(addonId).delete();
      await db.mediaBlobs.where('addonId').equals(addonId).delete();
    },
  );
}
