import Dexie, { type Table } from 'dexie';
import type { FolderRecord, NoteDocument } from '../types/document';
import type {
  AddonRecord,
  AppSettings,
  CustomFontRecord,
  MediaBlobRecord,
  PosterTemplate,
  QuoteItem,
  ThemeDefinition,
  ToolbarLayoutAddon,
  WidgetStorageRecord,
} from '../types/settings';
import {
  createStarterNotes,
  createStarterQuotes,
  DEFAULT_POSTER_TEMPLATES,
  DEFAULT_SETTINGS,
  DEFAULT_THEMES,
} from './defaults';
import { EDITOR_TOOLBAR_META } from './constants';
import { blurOptionsFromPreset } from './surfaces';
import type { EditorToolbarItemId } from '../types/settings';

export class NotesxFastDB extends Dexie {
  notes!: Table<NoteDocument, string>;
  folders!: Table<FolderRecord, string>;
  settings!: Table<AppSettings, string>;
  themes!: Table<ThemeDefinition, string>;
  quotes!: Table<QuoteItem, string>;
  posterTemplates!: Table<PosterTemplate, string>;
  addons!: Table<AddonRecord, string>;
  toolbarLayouts!: Table<ToolbarLayoutAddon, string>;
  mediaBlobs!: Table<MediaBlobRecord, string>;
  fontBlobs!: Table<CustomFontRecord, string>;
  widgetStorage!: Table<WidgetStorageRecord, string>;

  constructor() {
    super('notesxfast-db');
    this.version(1).stores({
      notes: 'id, updatedAt, createdAt, dailyDate, isDailyLog',
      settings: 'id',
      themes: 'id, addonId',
      quotes: 'id, createdAt, addonId',
      posterTemplates: 'id, addonId',
      addons: 'id, enabled, installedAt',
      toolbarLayouts: 'id, addonId, target',
      mediaBlobs: 'id, addonId, createdAt',
      fontBlobs: 'id, addonId, createdAt',
    });
    this.version(2).stores({
      notes: 'id, updatedAt, createdAt, dailyDate, isDailyLog, folderId, pinned',
      folders: 'id, createdAt, name',
      settings: 'id',
      themes: 'id, addonId',
      quotes: 'id, createdAt, addonId',
      posterTemplates: 'id, addonId',
      addons: 'id, enabled, installedAt',
      toolbarLayouts: 'id, addonId, target',
      mediaBlobs: 'id, addonId, createdAt',
      fontBlobs: 'id, addonId, createdAt',
      widgetStorage: 'key, addonId, updatedAt',
    });
  }
}

export const db = new NotesxFastDB();

let initPromise: Promise<AppSettings> | null = null;

/** Initializes IndexedDB once per session, seeds defaults on first run, and bumps appOpenCount. */
export async function ensureDbReady(): Promise<AppSettings> {
  if (initPromise) return initPromise;
  initPromise = (async () => {
    await db.open();

    const existingSettings = await db.settings.get('app-settings');
    const now = Date.now();

    if (!existingSettings) {
      await db.transaction(
        'rw',
        [db.settings, db.themes, db.posterTemplates, db.quotes, db.notes],
        async () => {
          const settings: AppSettings = {
            ...DEFAULT_SETTINGS,
            appOpenCount: 1,
            lastOpenedAt: now,
          };
          await db.settings.put(settings);
          await db.themes.bulkPut(DEFAULT_THEMES);
          await db.posterTemplates.bulkPut(DEFAULT_POSTER_TEMPLATES);
          await db.quotes.bulkPut(createStarterQuotes(now));
          await db.notes.bulkPut(createStarterNotes(now));
        },
      );
      return { ...DEFAULT_SETTINGS, appOpenCount: 1, lastOpenedAt: now };
    }

    const existingThemeCount = await db.themes.count();
    if (existingThemeCount === 0) {
      await db.themes.bulkPut(DEFAULT_THEMES);
    }
    const existingPosterCount = await db.posterTemplates.count();
    if (existingPosterCount === 0) {
      await db.posterTemplates.bulkPut(DEFAULT_POSTER_TEMPLATES);
    }

    // Migrate retired Canvas ('grid') notes cleanly to Fixed Grid ('fixed')
    const legacyCanvasNotes = await db.notes.filter((n) => n.layoutMode === 'grid').toArray();
    if (legacyCanvasNotes.length > 0) {
      await db.notes.bulkPut(
        legacyCanvasNotes.map((n) => ({
          ...n,
          layoutMode: 'fixed',
          fixedGrid: n.fixedGrid ?? { rows: 2, cols: 2 },
        })),
      );
    }

    const updated: AppSettings = {
      ...DEFAULT_SETTINGS,
      ...existingSettings,
      homeToolbarPosition:
        existingSettings.homeToolbarPosition ?? DEFAULT_SETTINGS.homeToolbarPosition,
      homeWallpaperScrim:
        existingSettings.homeWallpaperScrim ?? DEFAULT_SETTINGS.homeWallpaperScrim,
      homeWallpaperFit:
        existingSettings.homeWallpaperFit ?? DEFAULT_SETTINGS.homeWallpaperFit,
      appSurface: existingSettings.appSurface ?? DEFAULT_SETTINGS.appSurface,
      noteSurface: existingSettings.noteSurface ?? DEFAULT_SETTINGS.noteSurface,
      blurStyle: existingSettings.blurStyle ?? DEFAULT_SETTINGS.blurStyle,
      blurOptions: existingSettings.blurOptions
        ? { ...DEFAULT_SETTINGS.blurOptions!, ...existingSettings.blurOptions }
        : blurOptionsFromPreset(existingSettings.blurStyle),
      swipeLeftAction:
        existingSettings.swipeLeftAction ?? DEFAULT_SETTINGS.swipeLeftAction,
      swipeRightAction:
        existingSettings.swipeRightAction ?? DEFAULT_SETTINGS.swipeRightAction,
      defaultNoteMode:
        existingSettings.defaultNoteMode ?? DEFAULT_SETTINGS.defaultNoteMode,
      cards: { ...DEFAULT_SETTINGS.cards, ...existingSettings.cards },
      list: { ...DEFAULT_SETTINGS.list, ...existingSettings.list },
      gallery: { ...DEFAULT_SETTINGS.gallery, ...existingSettings.gallery },
      titleBar: { ...DEFAULT_SETTINGS.titleBar, ...existingSettings.titleBar },
      toolbarHome: {
        ...DEFAULT_SETTINGS.toolbarHome,
        ...existingSettings.toolbarHome,
      },
      toolbarEditor: (() => {
        const merged = {
          ...DEFAULT_SETTINGS.toolbarEditor,
          ...existingSettings.toolbarEditor,
        };
        const allIds = Object.keys(EDITOR_TOOLBAR_META) as EditorToolbarItemId[];
        const validOrder = merged.order.filter((id) => allIds.includes(id));
        const missing = allIds.filter((id) => !validOrder.includes(id));
        return {
          ...merged,
          order: [...validOrder, ...missing],
          rows: merged.rows ?? 1,
          columns: merged.columns ?? 'auto',
          buttonSize: merged.buttonSize ?? 'medium',
          compressed: merged.compressed ?? DEFAULT_SETTINGS.toolbarEditor.compressed,
          items: merged.items ?? {},
        };
      })(),
      wallpaperEffects: existingSettings.wallpaperEffects
        ? { ...DEFAULT_SETTINGS.wallpaperEffects!, ...existingSettings.wallpaperEffects }
        : DEFAULT_SETTINGS.wallpaperEffects,
      quotes: { ...DEFAULT_SETTINGS.quotes, ...existingSettings.quotes },
      animation: { ...DEFAULT_SETTINGS.animation, ...existingSettings.animation },
      appOpenCount: (existingSettings.appOpenCount || 0) + 1,
      lastOpenedAt: now,
    };
    await db.settings.put(updated);
    return updated;
  })();

  return initPromise;
}

export async function saveSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
  const current = (await db.settings.get('app-settings')) ?? DEFAULT_SETTINGS;
  const next: AppSettings = {
    ...current,
    ...patch,
    id: 'app-settings',
  };
  await db.settings.put(next);
  return next;
}

/** Loads a FontFace binary blob stored in IndexedDB into document.fonts. */
const loadedFontIds = new Set<string>();

export async function registerCustomFont(font: CustomFontRecord): Promise<void> {
  if (typeof FontFace === 'undefined' || typeof document === 'undefined') return;
  if (loadedFontIds.has(font.id)) return;
  const buffer = await font.blob.arrayBuffer();
  const face = new FontFace(font.id, buffer);
  const loaded = await face.load();
  document.fonts.add(loaded);
  loadedFontIds.add(font.id);
}

export async function loadAllCustomFonts(enabledAddonIds: Set<string>): Promise<CustomFontRecord[]> {
  const all = await db.fontBlobs.toArray();
  const visible = all.filter((f) => !f.addonId || enabledAddonIds.has(f.addonId));
  await Promise.all(
    visible.map((font) =>
      registerCustomFont(font).catch(() => {
        // Ignore corrupt font binaries so startup stays resilient
      }),
    ),
  );
  return visible;
}

export function extractNotePreview(note: NoteDocument, maxLen = 140): string {
  for (const block of note.blocks) {
    if (block.type === 'text') {
      const txt = block.spans
        .map((s) => s.text)
        .join('')
        .replace(/[#*_`~>\[\]]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
      if (txt) return txt.length > maxLen ? `${txt.slice(0, maxLen).trim()}…` : txt;
    } else if (block.type === 'box') {
      const txt = [block.title, block.text].filter(Boolean).join(': ').replace(/\s+/g, ' ').trim();
      if (txt) return txt.length > maxLen ? `${txt.slice(0, maxLen).trim()}…` : txt;
    } else if (block.type === 'poster') {
      const txt = block.text.replace(/\s+/g, ' ').trim();
      if (txt) return txt.length > maxLen ? `${txt.slice(0, maxLen).trim()}…` : txt;
    }
  }
  return '';
}

export function collectNoteAllTags(note: NoteDocument): string[] {
  const tagSet = new Set<string>();
  for (const t of note.tags ?? []) {
    if (t.trim()) tagSet.add(t.trim());
  }
  for (const block of note.blocks) {
    if ((block.type === 'box' || block.type === 'poster') && block.tags) {
      for (const t of block.tags) {
        if (t.trim()) tagSet.add(t.trim());
      }
    }
  }
  return Array.from(tagSet);
}

export function extractNotePlainText(note: NoteDocument): string {
  const parts: string[] = [];
  for (const block of note.blocks) {
    if (block.type === 'text') {
      const t = block.spans.map((s) => s.text).join('').trim();
      if (t) parts.push(t);
    } else if (block.type === 'box') {
      const t = [block.title, block.text, ...(block.tags ?? [])].filter(Boolean).join('\n').trim();
      if (t) parts.push(t);
    } else if (block.type === 'poster') {
      const t = [block.title, block.text, ...(block.tags ?? [])].filter(Boolean).join('\n').trim();
      if (t) parts.push(t);
    }
  }
  return parts.join('\n\n');
}

export function isNoteEmpty(note: NoteDocument): boolean {
  if (note.title.trim().length > 0) return false;
  for (const block of note.blocks) {
    if (block.type === 'image' && block.blobId) return false;
    if (block.type === 'poster' && (block.text.trim() || block.imageBlobId)) return false;
    if (block.type === 'box' && (block.title?.trim() || block.text.trim())) return false;
    if (block.type === 'text' && block.spans.some((s) => s.text.trim().length > 0)) return false;
  }
  return true;
}

export function extractFirstImageBlobId(note: NoteDocument): string | undefined {
  for (const block of note.blocks) {
    if (block.type === 'image' && block.blobId) return block.blobId;
    if (block.type === 'poster' && block.imageBlobId) return block.imageBlobId;
  }
  return note.wallpaper;
}
