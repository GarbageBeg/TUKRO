import { useEffect, useState } from 'react';
import JSZip from 'jszip';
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
  MediaBlobRecord,
  PosterTemplate,
  QuoteItem,
  ThemeDefinition,
  ToolbarLayoutAddon,
} from '../types/settings';
import { createId } from '../ui/utils';
import { db, registerCustomFont } from './db';

export interface BackupPreview {
  notesToAdd: number;
  notesToReplace: number;
  themesToAdd: number;
  themesToReplace: number;
  quotesToAdd: number;
  quotesToReplace: number;
  imagesCount: number;
  fontsCount: number;
  replaceSettings: boolean;
  raw: {
    notes: NoteDocument[];
    folders: FolderRecord[];
    snapshots: NoteSnapshotRecord[];
    boxPresets: BoxStylePreset[];
    noteTemplates: NoteTemplateRecord[];
    settings: AppSettings | null;
    themes: ThemeDefinition[];
    quotes: QuoteItem[];
    posterTemplates: PosterTemplate[];
    addons: AddonRecord[];
    toolbarLayouts: ToolbarLayoutAddon[];
    images: { id: string; mimeType: string; blob: Blob }[];
    fonts: { id: string; name: string; format: 'woff2' | 'ttf'; blob: Blob }[];
  };
}

function extFromMime(mime: string): string {
  if (mime.includes('png')) return 'png';
  if (mime.includes('webp')) return 'webp';
  if (mime.includes('svg')) return 'svg';
  if (mime.includes('gif')) return 'gif';
  return 'jpg';
}

function mimeFromExt(name: string): string {
  const lower = name.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.svg')) return 'image/svg+xml';
  if (lower.endsWith('.gif')) return 'image/gif';
  return 'image/jpeg';
}

export async function exportBackupZip(): Promise<Blob> {
  const zip = new JSZip();
  const [
    notes,
    folders,
    snapshots,
    boxPresets,
    noteTemplates,
    settings,
    themes,
    quotes,
    posterTemplates,
    addons,
    toolbarLayouts,
    mediaBlobs,
    fontBlobs,
  ] = await Promise.all([
    db.notes.toArray(),
    db.folders.toArray(),
    db.snapshots.toArray(),
    db.boxPresets.toArray(),
    db.noteTemplates.toArray(),
    db.settings.get('app-settings'),
    db.themes.toArray(),
    db.quotes.toArray(),
    db.posterTemplates.toArray(),
    db.addons.toArray(),
    db.toolbarLayouts.toArray(),
    db.mediaBlobs.toArray(),
    db.fontBlobs.toArray(),
  ]);

  zip.file('notes.json', JSON.stringify(notes, null, 2));
  zip.file('folders.json', JSON.stringify(folders, null, 2));
  zip.file('snapshots.json', JSON.stringify(snapshots, null, 2));
  zip.file('boxPresets.json', JSON.stringify(boxPresets, null, 2));
  zip.file('noteTemplates.json', JSON.stringify(noteTemplates, null, 2));
  zip.file('settings.json', JSON.stringify(settings ?? {}, null, 2));
  zip.file('themes.json', JSON.stringify(themes, null, 2));
  zip.file('quotes.json', JSON.stringify(quotes, null, 2));
  zip.file('posterTemplates.json', JSON.stringify(posterTemplates, null, 2));
  zip.file('addons.json', JSON.stringify(addons, null, 2));
  zip.file('toolbarLayouts.json', JSON.stringify(toolbarLayouts, null, 2));

  const imagesFolder = zip.folder('images')!;
  const imageIndex: Record<string, string> = {};
  for (const img of mediaBlobs) {
    const fname = `${img.id}.${extFromMime(img.mimeType)}`;
    imagesFolder.file(fname, img.blob);
    imageIndex[img.id] = fname;
  }
  imagesFolder.file('_index.json', JSON.stringify(imageIndex, null, 2));

  const fontsFolder = zip.folder('fonts')!;
  const fontIndex: Record<string, { name: string; format: 'woff2' | 'ttf'; file: string }> = {};
  for (const font of fontBlobs) {
    const fname = `${font.id.replace(/[^a-zA-Z0-9._-]/g, '_')}.${font.format}`;
    fontsFolder.file(fname, font.blob);
    fontIndex[font.id] = { name: font.name, format: font.format, file: fname };
  }
  fontsFolder.file('_index.json', JSON.stringify(fontIndex, null, 2));

  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } });
}

export async function previewBackupZip(file: File): Promise<BackupPreview> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.json')) {
    throw new Error('Full backups must be a .zip archive. Use Import addon below for .json themes, quotes, or addon files.');
  }
  if (!lower.endsWith('.zip')) {
    throw new Error('Please select a valid .zip backup file.');
  }
  const zip = await JSZip.loadAsync(file);

  const readJson = async <T,>(name: string, fallback: T): Promise<T> => {
    const entry = zip.file(name);
    if (!entry) return fallback;
    try {
      return JSON.parse(await entry.async('text')) as T;
    } catch {
      throw new Error(`Backup file contains invalid JSON in "${name}".`);
    }
  };

  const notes = await readJson<NoteDocument[]>('notes.json', []);
  const folders = await readJson<FolderRecord[]>('folders.json', []);
  const snapshots = await readJson<NoteSnapshotRecord[]>('snapshots.json', []);
  const boxPresets = await readJson<BoxStylePreset[]>('boxPresets.json', []);
  const noteTemplates = await readJson<NoteTemplateRecord[]>('noteTemplates.json', []);
  const settings = await readJson<AppSettings | null>('settings.json', null);
  const themes = await readJson<ThemeDefinition[]>('themes.json', []);
  const quotes = await readJson<QuoteItem[]>('quotes.json', []);
  const posterTemplates = await readJson<PosterTemplate[]>('posterTemplates.json', []);
  const addons = await readJson<AddonRecord[]>('addons.json', []);
  const toolbarLayouts = await readJson<ToolbarLayoutAddon[]>('toolbarLayouts.json', []);

  if (!Array.isArray(notes) || !Array.isArray(themes) || !Array.isArray(quotes)) {
    throw new Error('Backup format is invalid: notes, themes, and quotes must be arrays.');
  }

  const images: { id: string; mimeType: string; blob: Blob }[] = [];
  const imageIndex = await readJson<Record<string, string>>('images/_index.json', {});
  for (const [id, fname] of Object.entries(imageIndex)) {
    const entry = zip.file(`images/${fname}`);
    if (entry) {
      const blob = await entry.async('blob');
      images.push({ id, mimeType: mimeFromExt(fname), blob });
    }
  }
  if (Object.keys(imageIndex).length === 0) {
    for (const path of Object.keys(zip.files)) {
      if (path.startsWith('images/') && !path.endsWith('/') && !path.endsWith('_index.json')) {
        const entry = zip.file(path);
        if (entry) {
          const fname = path.replace('images/', '');
          const id = fname.replace(/\.[^.]+$/, '');
          images.push({ id, mimeType: mimeFromExt(fname), blob: await entry.async('blob') });
        }
      }
    }
  }

  const fonts: { id: string; name: string; format: 'woff2' | 'ttf'; blob: Blob }[] = [];
  const fontIndex = await readJson<Record<string, { name: string; format: 'woff2' | 'ttf'; file: string }>>(
    'fonts/_index.json',
    {},
  );
  for (const [id, meta] of Object.entries(fontIndex)) {
    const entry = zip.file(`fonts/${meta.file}`);
    if (entry) {
      fonts.push({
        id,
        name: meta.name,
        format: meta.format === 'ttf' ? 'ttf' : 'woff2',
        blob: await entry.async('blob'),
      });
    }
  }

  const [existingNoteIds, existingThemeIds, existingQuoteIds] = await Promise.all([
    db.notes.toCollection().primaryKeys(),
    db.themes.toCollection().primaryKeys(),
    db.quotes.toCollection().primaryKeys(),
  ]);
  const noteSet = new Set(existingNoteIds);
  const themeSet = new Set(existingThemeIds);
  const quoteSet = new Set(existingQuoteIds);

  return {
    notesToAdd: notes.filter((n) => !noteSet.has(n.id)).length,
    notesToReplace: notes.filter((n) => noteSet.has(n.id)).length,
    themesToAdd: themes.filter((t) => !themeSet.has(t.id)).length,
    themesToReplace: themes.filter((t) => themeSet.has(t.id)).length,
    quotesToAdd: quotes.filter((q) => !quoteSet.has(q.id)).length,
    quotesToReplace: quotes.filter((q) => quoteSet.has(q.id)).length,
    imagesCount: images.length,
    fontsCount: fonts.length,
    replaceSettings: Boolean(settings && typeof settings === 'object' && 'activeThemeId' in settings),
    raw: {
      notes,
      folders,
      snapshots,
      boxPresets,
      noteTemplates,
      settings,
      themes,
      quotes,
      posterTemplates,
      addons,
      toolbarLayouts,
      images,
      fonts,
    },
  };
}

export async function applyBackupPreview(preview: BackupPreview): Promise<void> {
  const {
    notes,
    folders,
    snapshots,
    boxPresets,
    noteTemplates,
    settings,
    themes,
    quotes,
    posterTemplates,
    addons,
    toolbarLayouts,
    images,
    fonts,
  } = preview.raw;
  const now = Date.now();

  await db.transaction(
    'rw',
    [
      db.notes,
      db.folders,
      db.snapshots,
      db.boxPresets,
      db.noteTemplates,
      db.settings,
      db.themes,
      db.quotes,
      db.posterTemplates,
      db.addons,
      db.toolbarLayouts,
      db.mediaBlobs,
      db.fontBlobs,
    ],
    async () => {
      if (notes.length) await db.notes.bulkPut(notes);
      if (folders.length) await db.folders.bulkPut(folders);
      if (snapshots.length) await db.snapshots.bulkPut(snapshots);
      if (boxPresets.length) await db.boxPresets.bulkPut(boxPresets);
      if (noteTemplates.length) await db.noteTemplates.bulkPut(noteTemplates);
      if (themes.length) await db.themes.bulkPut(themes);
      if (quotes.length) await db.quotes.bulkPut(quotes);
      if (posterTemplates.length) await db.posterTemplates.bulkPut(posterTemplates);
      if (addons.length) {
        const safeAddons = addons.map((a) =>
          a.requestedPermissions?.length
            ? { ...a, enabled: false, approvedPermissions: [] }
            : a,
        );
        await db.addons.bulkPut(safeAddons);
      }
      if (toolbarLayouts.length) await db.toolbarLayouts.bulkPut(toolbarLayouts);
      if (preview.replaceSettings && settings) {
        await db.settings.put({ ...settings, id: 'app-settings' });
      }
      if (images.length) {
        const records: MediaBlobRecord[] = images.map((img) => ({
          id: img.id,
          mimeType: img.mimeType,
          blob: img.blob,
          createdAt: now,
        }));
        await db.mediaBlobs.bulkPut(records);
      }
      if (fonts.length) {
        const fontRecords: CustomFontRecord[] = fonts.map((f) => ({
          id: f.id,
          name: f.name,
          format: f.format,
          blob: f.blob,
          createdAt: now,
        }));
        await db.fontBlobs.bulkPut(fontRecords);
      }
    },
  );

  for (const f of fonts) {
    await registerCustomFont({
      id: f.id,
      name: f.name,
      format: f.format,
      blob: f.blob,
      createdAt: now,
    }).catch(() => {});
  }
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

// Media Blob Storage & Object URL Cache
const blobUrlCache = new Map<string, string>();

export interface CompressOptions {
  maxWidth?: number;
  maxHeight?: number;
  quality?: number;
}

export async function compressAndStoreImage(
  file: File,
  options: CompressOptions = {},
): Promise<MediaBlobRecord> {
  const { maxWidth = 1600, maxHeight = 1600, quality = 0.82 } = options;

  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file.');
  }

  let outputBlob: Blob = file;
  let width: number | undefined;
  let height: number | undefined;

  const isCompressible =
    file.type !== 'image/svg+xml' && file.type !== 'image/gif';

  if (isCompressible) {
    try {
      const bitmap = await loadImageElement(file);
      width = bitmap.naturalWidth;
      height = bitmap.naturalHeight;

      const scale = Math.min(1, maxWidth / width, maxHeight / height);
      const targetW = Math.max(1, Math.round(width * scale));
      const targetH = Math.max(1, Math.round(height * scale));

      const shouldReencode = scale < 1 || file.size > 350 * 1024;
      if (shouldReencode) {
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(bitmap, 0, 0, targetW, targetH);
          const mime = file.type === 'image/png' && file.size < 900 * 1024
            ? 'image/png'
            : 'image/webp';
          const compressed = await canvasToBlob(canvas, mime, quality);
          if (compressed && compressed.size < file.size) {
            outputBlob = compressed;
            width = targetW;
            height = targetH;
          }
        }
      }
    } catch {
      outputBlob = file;
    }
  }

  const record: MediaBlobRecord = {
    id: createId('img'),
    mimeType: outputBlob.type || file.type || 'image/webp',
    blob: outputBlob,
    width,
    height,
    createdAt: Date.now(),
  };

  await db.mediaBlobs.put(record);
  return record;
}

function loadImageElement(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mime: string,
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mime, quality);
  });
}

export function useMediaBlobUrl(blobId?: string): string | null {
  const [url, setUrl] = useState<string | null>(() =>
    blobId && blobUrlCache.has(blobId) ? blobUrlCache.get(blobId)! : null,
  );

  useEffect(() => {
    if (!blobId) {
      setUrl(null);
      return;
    }
    const cached = blobUrlCache.get(blobId);
    if (cached) {
      setUrl(cached);
      return;
    }
    let cancelled = false;
    db.mediaBlobs.get(blobId).then((record) => {
      if (cancelled) return;
      if (!record) {
        setUrl(null);
        return;
      }
      const nextUrl = URL.createObjectURL(record.blob);
      blobUrlCache.set(blobId, nextUrl);
      setUrl(nextUrl);
    });
    return () => {
      cancelled = true;
    };
  }, [blobId]);

  return url;
}

export function clearMediaUrlCache(blobId?: string): void {
  if (blobId) {
    const url = blobUrlCache.get(blobId);
    if (url) URL.revokeObjectURL(url);
    blobUrlCache.delete(blobId);
    return;
  }
  for (const url of blobUrlCache.values()) {
    URL.revokeObjectURL(url);
  }
  blobUrlCache.clear();
}
