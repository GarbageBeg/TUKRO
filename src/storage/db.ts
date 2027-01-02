import Dexie, { type Table } from 'dexie';
import type {
  BoxStylePreset,
  FolderRecord,
  NoteDocument,
  NoteSnapshotRecord,
  NoteTemplateRecord,
} from '../types/document';
import type {
  AddonRecord,
  AppSettings,
  CustomFontRecord,
  EditorToolbarItemId,
  HomeToolbarItemId,
  MediaBlobRecord,
  PosterTemplate,
  QuoteItem,
  ThemeDefinition,
  ToolbarLayoutAddon,
  WidgetStorageRecord,
} from '../types/settings';
import {
  createFeatureShowcaseNote,
  createStarterNotes,
  createStarterQuotes,
  DEFAULT_BOX_PRESETS,
  DEFAULT_HOME_CUSTOMIZATION,
  DEFAULT_NEW_NOTE_BUTTON_CONFIG,
  DEFAULT_NOTE_TEMPLATES,
  DEFAULT_POSTER_TEMPLATES,
  DEFAULT_READER_TYPOGRAPHY,
  DEFAULT_READING_GESTURES,
  DEFAULT_SCROLL_ANIMATION,
  DEFAULT_SETTINGS,
  DEFAULT_THEMES,
  resolveFirstOpenThemeId,
} from './defaults';
import { EDITOR_TOOLBAR_META } from '../editor/syntax';
import { HOME_TOOLBAR_META, createId } from '../ui/utils';
import { blurOptionsFromPreset } from '../ui/surfaces';

export class NotesxFastDB extends Dexie {
  notes!: Table<NoteDocument, string>;
  folders!: Table<FolderRecord, string>;
  snapshots!: Table<NoteSnapshotRecord, string>;
  boxPresets!: Table<BoxStylePreset, string>;
  noteTemplates!: Table<NoteTemplateRecord, string>;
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
    this.version(3).stores({
      notes: 'id, updatedAt, createdAt, dailyDate, isDailyLog, folderId, pinned, trashedAt',
      folders: 'id, createdAt, name',
      snapshots: 'id, noteId, savedAt',
      boxPresets: 'id, createdAt',
      noteTemplates: 'id, createdAt',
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

export async function ensureDbReady(): Promise<AppSettings> {
  if (initPromise) return initPromise;
  initPromise = (async () => {
    await db.open();

    const existingSettings = await db.settings.get('app-settings');
    const now = Date.now();

    if (!existingSettings) {
      const initialSettings: AppSettings = {
        ...DEFAULT_SETTINGS,
        activeThemeId: resolveFirstOpenThemeId(),
        appOpenCount: 1,
        lastOpenedAt: now,
      };
      await db.transaction(
        'rw',
        [
          db.settings,
          db.themes,
          db.posterTemplates,
          db.boxPresets,
          db.noteTemplates,
          db.quotes,
          db.notes,
        ],
        async () => {
          await db.settings.put(initialSettings);
          await db.themes.bulkPut(DEFAULT_THEMES);
          await db.posterTemplates.bulkPut(DEFAULT_POSTER_TEMPLATES);
          await db.boxPresets.bulkPut(DEFAULT_BOX_PRESETS);
          await db.noteTemplates.bulkPut(DEFAULT_NOTE_TEMPLATES);
          await db.quotes.bulkPut(createStarterQuotes(now));
          await db.notes.bulkPut(createStarterNotes(now));
        },
      );
      return initialSettings;
    }

    const [
      existingThemeIds,
      existingPosterIds,
      existingBoxPresetIds,
      existingNoteTplIds,
      existingQuoteIds,
    ] = await Promise.all([
      db.themes.toCollection().primaryKeys(),
      db.posterTemplates.toCollection().primaryKeys(),
      db.boxPresets.toCollection().primaryKeys(),
      db.noteTemplates.toCollection().primaryKeys(),
      db.quotes.toCollection().primaryKeys(),
    ]);

    const missingThemes = DEFAULT_THEMES.filter((t) => !existingThemeIds.includes(t.id));
    if (missingThemes.length > 0) {
      await db.themes.bulkPut(missingThemes);
    }

    const missingPosters = DEFAULT_POSTER_TEMPLATES.filter((p) => !existingPosterIds.includes(p.id));
    if (missingPosters.length > 0) {
      await db.posterTemplates.bulkPut(missingPosters);
    }

    const missingBoxPresets = DEFAULT_BOX_PRESETS.filter((b) => !existingBoxPresetIds.includes(b.id));
    if (missingBoxPresets.length > 0) {
      await db.boxPresets.bulkPut(missingBoxPresets);
    }

    const missingNoteTpls = DEFAULT_NOTE_TEMPLATES.filter((t) => !existingNoteTplIds.includes(t.id));
    if (missingNoteTpls.length > 0) {
      await db.noteTemplates.bulkPut(missingNoteTpls);
    }

    const missingStarterQuotes = createStarterQuotes(now).filter((q) => !existingQuoteIds.includes(q.id));
    if (missingStarterQuotes.length > 0) {
      await db.quotes.bulkPut(missingStarterQuotes);
    }

    await purgeExpiredTrash(30).catch(() => 0);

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

    if (!existingSettings.showcaseNoteSeeded) {
      const existingShowcase = await db.notes.get('feature-showcase-note');
      if (!existingShowcase) {
        await db.notes.put(createFeatureShowcaseNote(now));
      }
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
      toolbarHome: (() => {
        const merged = {
          ...DEFAULT_SETTINGS.toolbarHome,
          ...existingSettings.toolbarHome,
        };
        const allHomeIds = Object.keys(HOME_TOOLBAR_META) as HomeToolbarItemId[];
        const validOrder = merged.order.filter((id) => allHomeIds.includes(id));
        const missing = allHomeIds.filter((id) => !validOrder.includes(id));
        const nextOrder = [...validOrder];
        for (const mid of missing) {
          if (mid === 'filters') {
            const searchIdx = nextOrder.indexOf('search');
            if (searchIdx >= 0) nextOrder.splice(searchIdx + 1, 0, 'filters');
            else nextOrder.push('filters');
          } else {
            nextOrder.push(mid);
          }
        }
        const mergedHidden = Array.from(
          new Set([
            ...merged.hidden.filter((id) => allHomeIds.includes(id)),
            ...missing.filter((id) =>
              ['quickCapture', 'templates', 'trash', 'lockVault'].includes(id),
            ),
          ]),
        );
        return {
          ...merged,
          order: nextOrder,
          hidden: mergedHidden,
          rows: merged.rows ?? 1,
          columns: merged.columns ?? 'auto',
          buttonSize: merged.buttonSize ?? 'medium',
          showLabels: merged.showLabels ?? true,
          surface: merged.surface ?? 'solid',
          opacity: merged.opacity ?? 96,
          compactSpacing: merged.compactSpacing ?? false,
          items: merged.items ?? {},
        };
      })(),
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
      scrollAnimation: existingSettings.scrollAnimation
        ? { ...DEFAULT_SCROLL_ANIMATION, ...existingSettings.scrollAnimation }
        : DEFAULT_SCROLL_ANIMATION,
      readingGestures: existingSettings.readingGestures
        ? {
            ...DEFAULT_READING_GESTURES,
            ...existingSettings.readingGestures,
            swipeLeft: {
              ...DEFAULT_READING_GESTURES.swipeLeft,
              ...existingSettings.readingGestures.swipeLeft,
            },
            swipeRight: {
              ...DEFAULT_READING_GESTURES.swipeRight,
              ...existingSettings.readingGestures.swipeRight,
            },
            pinch: {
              ...DEFAULT_READING_GESTURES.pinch,
              ...existingSettings.readingGestures.pinch,
            },
          }
        : DEFAULT_READING_GESTURES,
      homeCustomization: (() => {
        const merged = {
          ...DEFAULT_HOME_CUSTOMIZATION,
          ...(existingSettings.homeCustomization ?? {}),
          newNoteButton: {
            ...DEFAULT_NEW_NOTE_BUTTON_CONFIG,
            ...(existingSettings.homeCustomization?.newNoteButton ?? {}),
          },
        };
        if (!existingSettings.folderBarDefaultMigrated) {
          return {
            ...merged,
            showFolders: true,
            folderLayout: merged.folderLayout ?? 'bar',
            showEmptyFolders: true,
          };
        }
        return merged;
      })(),
      folderBarDefaultMigrated: true,
      newNoteMorph: existingSettings.newNoteMorph ?? DEFAULT_SETTINGS.newNoteMorph,
      newNoteTakeover: existingSettings.newNoteTakeover ?? DEFAULT_SETTINGS.newNoteTakeover,
      performanceMode: existingSettings.performanceMode ?? DEFAULT_SETTINGS.performanceMode,
      keepKeyboardOpen: existingSettings.keepKeyboardOpen ?? DEFAULT_SETTINGS.keepKeyboardOpen,
      hapticsEnabled: existingSettings.hapticsEnabled ?? DEFAULT_SETTINGS.hapticsEnabled,
      hapticStrength: existingSettings.hapticStrength ?? DEFAULT_SETTINGS.hapticStrength,
      readerTypography: existingSettings.readerTypography
        ? { ...DEFAULT_READER_TYPOGRAPHY, ...existingSettings.readerTypography }
        : DEFAULT_READER_TYPOGRAPHY,
      autoLockMinutes: existingSettings.autoLockMinutes ?? DEFAULT_SETTINGS.autoLockMinutes,
      showcaseNoteSeeded: true,
      appOpenCount: (existingSettings.appOpenCount || 0) + 1,
      lastOpenedAt: now,
    };
    await db.settings.put(updated);
    return updated;
  })();

  return initPromise;
}

export async function purgeExpiredTrash(maxAgeDays = 30): Promise<number> {
  const cutoff = Date.now() - maxAgeDays * 24 * 60 * 60 * 1000;
  const expired = await db.notes
    .filter((n) => typeof n.trashedAt === 'number' && n.trashedAt < cutoff)
    .toArray();
  if (expired.length === 0) return 0;
  await db.notes.bulkDelete(expired.map((n) => n.id));
  return expired.length;
}

function countSnapshotWords(note: Pick<NoteDocument, 'title' | 'blocks'>): number {
  const parts: string[] = [];
  if (note.title.trim()) parts.push(note.title.trim());
  for (const b of note.blocks) {
    if (b.type === 'text') parts.push(b.spans.map((s) => s.text).join(' '));
    else if (b.type === 'box' || b.type === 'poster') parts.push(`${b.title ?? ''} ${b.text}`);
    else if (b.type === 'image' && b.caption) parts.push(b.caption);
  }
  const combined = parts.join(' ').trim();
  return combined ? combined.split(/\s+/).filter(Boolean).length : 0;
}

export async function saveNoteSnapshot(
  note: NoteDocument,
  label = 'Checkpoint',
): Promise<NoteSnapshotRecord | null> {
  if (isNoteEmpty(note)) return null;
  const existing = await db.snapshots.where('noteId').equals(note.id).sortBy('savedAt');
  const serializedCurrent = JSON.stringify({ title: note.title, blocks: note.blocks });
  const latest = existing[existing.length - 1];
  if (
    latest &&
    label === 'Auto checkpoint' &&
    JSON.stringify({ title: latest.title, blocks: latest.blocks }) === serializedCurrent
  ) {
    return null;
  }

  const record: NoteSnapshotRecord = {
    id: createId('snap'),
    noteId: note.id,
    savedAt: Date.now(),
    label,
    title: note.title,
    layoutMode: note.layoutMode,
    fixedGrid: note.fixedGrid,
    blocks: JSON.parse(JSON.stringify(note.blocks)),
    wordCount: countSnapshotWords(note),
  };

  await db.snapshots.put(record);
  const all = [...existing, record];
  if (all.length > 15) {
    const pruneIds = all.slice(0, all.length - 15).map((s) => s.id);
    await db.snapshots.bulkDelete(pruneIds);
  }
  return record;
}

let settingsWriteQueue: Promise<AppSettings> = Promise.resolve(DEFAULT_SETTINGS);

export function saveSettings(
  patchOrUpdater:
    | Partial<AppSettings>
    | ((current: AppSettings) => Partial<AppSettings>),
): Promise<AppSettings> {
  const run = async (): Promise<AppSettings> => {
    const current = (await db.settings.get('app-settings')) ?? DEFAULT_SETTINGS;
    const patch =
      typeof patchOrUpdater === 'function' ? patchOrUpdater(current) : patchOrUpdater;
    const next: AppSettings = {
      ...current,
      ...patch,
      id: 'app-settings',
    };
    await db.settings.put(next);
    return next;
  };

  const nextTask = settingsWriteQueue.then(run, run);
  settingsWriteQueue = nextTask;
  return nextTask;
}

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
        // Ignore corrupt font binaries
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
    } else if (block.type === 'widget') {
      const txt = [block.title, block.kind === 'text' ? block.content : ''].filter(Boolean).join(': ').replace(/\s+/g, ' ').trim();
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
    } else if (block.type === 'widget') {
      const t = [block.title, block.kind === 'text' ? block.content : ''].filter(Boolean).join('\n').trim();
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
    if (block.type === 'widget') return false;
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
