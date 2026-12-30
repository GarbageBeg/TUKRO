import { useEffect, useState } from 'react';
import type { MediaBlobRecord } from '../types/settings';
import { createId } from './dates';
import { db } from './db';

const blobUrlCache = new Map<string, string>();

export interface CompressOptions {
  maxWidth?: number;
  maxHeight?: number;
  quality?: number;
}

/**
 * Compresses large uploaded images in-browser via HTMLCanvasElement and saves as a Blob in IndexedDB.
 * Keeps small images (e.g. crisp small PNG/SVG) intact when already compact.
 */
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
      // Fallback to original blob if decoding fails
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

/** Reactive hook returning a cached object URL for an IndexedDB mediaBlob id. */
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
