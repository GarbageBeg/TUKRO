import type {
  BoxBlock,
  NoteDocument,
  PosterBlock,
} from '../types/document';
import type { CustomFontRecord } from '../types/settings';
import { resolveFontStack } from './constants';
import { db } from './db';
import { exportZipWithNativeFallback } from './native';
import { POSTER_TEXTURES } from './textures';

export interface NoteStats {
  words: number;
  chars: number;
  blocks: number;
  tasksDone: number;
  tasksTotal: number;
  readMinutes: number;
}

export function computeNoteStats(note: Pick<NoteDocument, 'title' | 'blocks'>): NoteStats {
  const textParts: string[] = [];
  if (note.title.trim()) textParts.push(note.title.trim());

  let tasksDone = 0;
  let tasksTotal = 0;

  for (const blk of note.blocks) {
    let raw = '';
    if (blk.type === 'text') {
      raw = blk.spans.map((s) => s.text).join('');
    } else if (blk.type === 'box') {
      raw = [blk.title, blk.text].filter(Boolean).join(' ');
    } else if (blk.type === 'poster') {
      raw = [blk.title, blk.text].filter(Boolean).join(' ');
    } else if (blk.type === 'image') {
      raw = blk.caption ?? '';
    }
    if (raw) {
      textParts.push(raw);
      const matches = raw.match(/^\s*[-*]\s+\[([ xX])\]/gm);
      if (matches) {
        tasksTotal += matches.length;
        for (const m of matches) {
          if (/\[[xX]\]/.test(m)) tasksDone += 1;
        }
      }
    }
  }

  const combined = textParts.join(' ').trim();
  const words = combined ? combined.split(/\s+/).filter(Boolean).length : 0;
  const chars = combined.length;
  const readMinutes = words === 0 ? 0 : Math.max(1, Math.ceil(words / 200));

  return {
    words,
    chars,
    blocks: note.blocks.length,
    tasksDone,
    tasksTotal,
    readMinutes,
  };
}

export function noteToMarkdown(note: NoteDocument): string {
  const lines: string[] = [];
  lines.push(`# ${note.title.trim() || 'Untitled note'}`);
  if (note.tags && note.tags.length > 0) {
    lines.push('');
    lines.push(`Tags: ${note.tags.map((t) => `#${t}`).join(' ')}`);
  }

  for (const blk of note.blocks) {
    lines.push('');
    if (blk.type === 'text') {
      const text = blk.spans.map((s) => s.text).join('').trimEnd();
      if (text) lines.push(text);
    } else if (blk.type === 'box') {
      const header = blk.title ? `**${blk.title}**` : '**Box**';
      const meta = [blk.date, ...(blk.tags ?? []).map((t) => `#${t}`)].filter(Boolean).join(' · ');
      lines.push(`> ${header}${meta ? ` (${meta})` : ''}`);
      for (const row of blk.text.split('\n')) {
        lines.push(`> ${row}`);
      }
    } else if (blk.type === 'poster') {
      const header = blk.title ? `### ${blk.title}` : '### Poster';
      lines.push(header);
      if (blk.tags && blk.tags.length > 0) {
        lines.push(`_${blk.tags.map((t) => `#${t}`).join(' ')}_`);
      }
      if (blk.text.trim()) {
        lines.push('');
        lines.push(blk.text.trim());
      }
    } else if (blk.type === 'image') {
      lines.push(`![${blk.alt || 'Image'}](${blk.blobId})`);
      if (blk.caption) lines.push(`_${blk.caption}_`);
    }
  }

  return `${lines.join('\n').trim()}\n`;
}

function sanitizeFilename(name: string, fallback: string): string {
  const clean = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return clean || fallback;
}

export async function exportNoteMarkdownFile(
  note: NoteDocument,
): Promise<'shared' | 'cancelled' | 'downloaded'> {
  const md = noteToMarkdown(note);
  const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
  const filename = `${sanitizeFilename(note.title || 'note', 'note')}.md`;
  return exportZipWithNativeFallback(blob, filename);
}

function loadImageFromBlob(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not decode local image asset.'));
    };
    img.src = url;
  });
}

function loadImageFromSvgDataUri(dataUriUrl: string): Promise<HTMLImageElement | null> {
  const match = dataUriUrl.match(/^url\("([^"]+)"\)$/);
  const src = match ? match[1] : dataUriUrl;
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const paragraphs = text.split('\n');
  const out: string[] = [];
  for (const para of paragraphs) {
    if (!para.trim()) {
      out.push('');
      continue;
    }
    const words = para.split(/\s+/);
    let current = '';
    for (const w of words) {
      const test = current ? `${current} ${w}` : w;
      if (ctx.measureText(test).width <= maxWidth) {
        current = test;
      } else {
        if (current) out.push(current);
        current = w;
      }
    }
    if (current) out.push(current);
  }
  return out;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

async function drawTextureLayer(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  poster: Pick<
    PosterBlock,
    'textureId' | 'customTextureBlobId' | 'textureOpacity' | 'textureScale' | 'textureBlend'
  >,
) {
  const texId = poster.textureId ?? 'none';
  if (texId === 'none') return;

  let tileImg: HTMLImageElement | null = null;
  let baseTilePx = 64;

  if (texId === 'custom' && poster.customTextureBlobId) {
    const rec = await db.mediaBlobs.get(poster.customTextureBlobId);
    if (rec) {
      tileImg = await loadImageFromBlob(rec.blob).catch(() => null);
      baseTilePx = 180;
    }
  } else {
    const def = POSTER_TEXTURES.find((t) => t.id === texId);
    if (def?.dataUri) {
      tileImg = await loadImageFromSvgDataUri(def.dataUri);
      baseTilePx = def.baseTilePx;
    }
  }

  if (!tileImg) return;
  const scale = Math.min(2.5, Math.max(0.5, poster.textureScale ?? 1));
  const tileSize = Math.max(8, Math.round(baseTilePx * scale * 2));
  const tileCanvas = document.createElement('canvas');
  tileCanvas.width = tileSize;
  tileCanvas.height = tileSize;
  const tctx = tileCanvas.getContext('2d');
  if (!tctx) return;
  tctx.drawImage(tileImg, 0, 0, tileSize, tileSize);

  const pattern = ctx.createPattern(tileCanvas, 'repeat');
  if (!pattern) return;

  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.globalAlpha = Math.min(0.9, Math.max(0.04, (poster.textureOpacity ?? 28) / 100));
  const blendMap: Record<string, GlobalCompositeOperation> = {
    'soft-light': 'soft-light',
    multiply: 'multiply',
    overlay: 'overlay',
    normal: 'source-over',
  };
  ctx.globalCompositeOperation = blendMap[poster.textureBlend ?? 'soft-light'] ?? 'soft-light';
  ctx.fillStyle = pattern;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
}

export async function renderPosterToPngBlob(
  poster: PosterBlock,
  customFonts: CustomFontRecord[] = [],
): Promise<Blob> {
  const scale = 2;
  const logicalW = 840;
  const logicalH = Math.max(360, poster.height ? Math.round(poster.height * 1.45) : 520);
  const canvas = document.createElement('canvas');
  canvas.width = logicalW * scale;
  canvas.height = logicalH * scale;

  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context is unavailable.');

  ctx.scale(scale, scale);

  // Outer poster frame
  drawRoundedRectPath(ctx, 0, 0, logicalW, logicalH, 24);
  ctx.clip();
  ctx.fillStyle = poster.backgroundColor;
  ctx.fillRect(0, 0, logicalW, logicalH);

  const side = poster.panelSide;
  const isHorizontalSplit = side === 'left' || side === 'right';
  const ratio = Math.min(62, Math.max(24, poster.panelWidth || 42)) / 100;

  let panelRect = { x: 0, y: 0, w: logicalW, h: logicalH };
  let imageRect = { x: 0, y: 0, w: logicalW, h: logicalH };

  if (isHorizontalSplit) {
    const pw = Math.round(logicalW * ratio);
    const iw = logicalW - pw;
    if (side === 'left') {
      panelRect = { x: 0, y: 0, w: pw, h: logicalH };
      imageRect = { x: pw, y: 0, w: iw, h: logicalH };
    } else {
      imageRect = { x: 0, y: 0, w: iw, h: logicalH };
      panelRect = { x: iw, y: 0, w: pw, h: logicalH };
    }
  } else {
    const ph = Math.round(logicalH * ratio);
    const ih = logicalH - ph;
    if (side === 'top') {
      panelRect = { x: 0, y: 0, w: logicalW, h: ph };
      imageRect = { x: 0, y: ph, w: logicalW, h: ih };
    } else {
      imageRect = { x: 0, y: 0, w: logicalW, h: ih };
      panelRect = { x: 0, y: ih, w: logicalW, h: ph };
    }
  }

  // Draw panel surface
  ctx.fillStyle = poster.panelBackgroundColor;
  ctx.fillRect(panelRect.x, panelRect.y, panelRect.w, panelRect.h);

  // Draw image area
  if (poster.imageBlobId) {
    const media = await db.mediaBlobs.get(poster.imageBlobId);
    if (media) {
      const img = await loadImageFromBlob(media.blob).catch(() => null);
      if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(imageRect.x, imageRect.y, imageRect.w, imageRect.h);
        ctx.clip();

        const fit = poster.imageFit ?? 'contain';
        const zoom = fit === 'crop' ? Math.min(3, Math.max(1, poster.imageZoom ?? 1)) : 1;
        const posX = (poster.imagePositionX ?? 50) / 100;
        const posY = (poster.imagePositionY ?? 50) / 100;

        let drawW = imageRect.w;
        let drawH = imageRect.h;

        if (fit === 'fill') {
          drawW = imageRect.w;
          drawH = imageRect.h;
        } else if (fit === 'cover' || fit === 'crop') {
          const s = Math.max(imageRect.w / img.naturalWidth, imageRect.h / img.naturalHeight) * zoom;
          drawW = img.naturalWidth * s;
          drawH = img.naturalHeight * s;
        } else if (fit === 'scale-down') {
          const s = Math.min(1, imageRect.w / img.naturalWidth, imageRect.h / img.naturalHeight);
          drawW = img.naturalWidth * s;
          drawH = img.naturalHeight * s;
        } else {
          // contain
          const s = Math.min(imageRect.w / img.naturalWidth, imageRect.h / img.naturalHeight);
          drawW = img.naturalWidth * s;
          drawH = img.naturalHeight * s;
        }

        const dx = imageRect.x + (imageRect.w - drawW) * posX;
        const dy = imageRect.y + (imageRect.h - drawH) * posY;
        ctx.drawImage(img, dx, dy, drawW, drawH);
        ctx.restore();
      }
    }
  }

  // Texture overlays
  const texTarget = poster.textureTarget ?? 'both';
  if (texTarget === 'both' || texTarget === 'image') {
    await drawTextureLayer(ctx, imageRect.x, imageRect.y, imageRect.w, imageRect.h, poster);
  }
  if (texTarget === 'both' || texTarget === 'panel') {
    await drawTextureLayer(ctx, panelRect.x, panelRect.y, panelRect.w, panelRect.h, poster);
  }

  // Subtle divider between panel and image
  ctx.strokeStyle = poster.borderColor;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  if (side === 'left') {
    ctx.moveTo(panelRect.w, 0);
    ctx.lineTo(panelRect.w, logicalH);
  } else if (side === 'right') {
    ctx.moveTo(panelRect.x, 0);
    ctx.lineTo(panelRect.x, logicalH);
  } else if (side === 'top') {
    ctx.moveTo(0, panelRect.h);
    ctx.lineTo(logicalW, panelRect.h);
  } else {
    ctx.moveTo(0, panelRect.y);
    ctx.lineTo(logicalW, panelRect.y);
  }
  ctx.stroke();

  // Panel text
  const pad = 28;
  const maxTextW = Math.max(120, panelRect.w - pad * 2);
  const fontStack = resolveFontStack(poster.font, customFonts);
  const baseFontSize = Math.max(14, Math.min(34, Math.round((poster.textSize || 16) * 1.18)));

  ctx.save();
  ctx.beginPath();
  ctx.rect(panelRect.x + 10, panelRect.y + 10, panelRect.w - 20, panelRect.h - 20);
  ctx.clip();
  ctx.fillStyle = poster.textColor;

  let cursorY = panelRect.y + pad + 4;
  if (poster.title?.trim()) {
    ctx.font = `700 ${Math.round(baseFontSize * 1.12)}px ${fontStack}`;
    const titleLines = wrapLines(ctx, poster.title.trim(), maxTextW);
    for (const line of titleLines) {
      cursorY += Math.round(baseFontSize * 1.35);
      ctx.fillText(line, panelRect.x + pad, cursorY);
    }
    cursorY += 12;
  }

  ctx.font = `400 ${baseFontSize}px ${fontStack}`;
  const bodyLines = wrapLines(ctx, poster.text || '', maxTextW);
  const lineH = Math.round(baseFontSize * 1.5);
  for (const line of bodyLines) {
    cursorY += lineH;
    if (cursorY > panelRect.y + panelRect.h - pad) break;
    ctx.fillText(line, panelRect.x + pad, cursorY);
  }

  if (poster.tags && poster.tags.length > 0) {
    ctx.globalAlpha = 0.72;
    ctx.font = `500 12px ${fontStack}`;
    ctx.fillText(
      poster.tags.map((t) => `#${t}`).join(' · '),
      panelRect.x + pad,
      panelRect.y + panelRect.h - 16,
    );
  }
  ctx.restore();

  // Outer border stroke
  ctx.strokeStyle = poster.borderColor;
  ctx.lineWidth = 2;
  drawRoundedRectPath(ctx, 1, 1, logicalW - 2, logicalH - 2, 24);
  ctx.stroke();

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('Could not generate PNG image.'));
        return;
      }
      resolve(blob);
    }, 'image/png');
  });
}

export async function renderBoxToPngBlob(box: BoxBlock): Promise<Blob> {
  const scale = 2;
  const logicalW = 760;
  const ctxMeasure = document.createElement('canvas').getContext('2d');
  if (!ctxMeasure) throw new Error('Canvas 2D context is unavailable.');

  ctxMeasure.font = '400 18px ui-sans-serif, system-ui, sans-serif';
  const lines = wrapLines(ctxMeasure, box.text || '', logicalW - 88);
  const logicalH = Math.max(260, Math.min(920, 140 + lines.length * 29));

  const canvas = document.createElement('canvas');
  canvas.width = logicalW * scale;
  canvas.height = logicalH * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context is unavailable.');
  ctx.scale(scale, scale);

  const radius = Math.min(36, Math.max(0, box.borderRadius * 1.35));
  drawRoundedRectPath(ctx, 0, 0, logicalW, logicalH, radius);
  ctx.clip();
  ctx.fillStyle = box.backgroundColor;
  ctx.fillRect(0, 0, logicalW, logicalH);

  await drawTextureLayer(ctx, 0, 0, logicalW, logicalH, box);

  const hex = box.backgroundColor.replace('#', '');
  let textColor = '#1f1e1b';
  if (/^[0-9a-fA-F]{6}$/.test(hex)) {
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    if (lum < 0.5) textColor = '#f4f4f5';
  }

  ctx.fillStyle = textColor;
  let y = 52;
  if (box.title?.trim() || box.date?.trim()) {
    ctx.font = '700 22px Georgia, serif';
    if (box.title?.trim()) {
      ctx.fillText(box.title.trim(), 44, y);
    }
    if (box.date?.trim()) {
      ctx.save();
      ctx.globalAlpha = 0.65;
      ctx.font = '500 13px ui-monospace, monospace';
      const w = ctx.measureText(box.date.trim()).width;
      ctx.fillText(box.date.trim(), logicalW - 44 - w, y);
      ctx.restore();
    }
    y += 38;
  }

  ctx.font = '400 18px ui-sans-serif, system-ui, sans-serif';
  for (const line of lines) {
    if (y > logicalH - 52) break;
    ctx.fillText(line, 44, y);
    y += 29;
  }

  if (box.tags && box.tags.length > 0) {
    ctx.save();
    ctx.globalAlpha = 0.68;
    ctx.font = '500 13px ui-sans-serif, system-ui, sans-serif';
    ctx.fillText(box.tags.map((t) => `#${t}`).join(' · '), 44, logicalH - 24);
    ctx.restore();
  }

  ctx.strokeStyle = box.borderColor;
  ctx.lineWidth = 2;
  drawRoundedRectPath(ctx, 1, 1, logicalW - 2, logicalH - 2, radius);
  ctx.stroke();

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('Could not generate PNG image.'));
        return;
      }
      resolve(blob);
    }, 'image/png');
  });
}

export async function exportPosterPngFile(
  poster: PosterBlock,
  customFonts: CustomFontRecord[] = [],
): Promise<'shared' | 'cancelled' | 'downloaded'> {
  const blob = await renderPosterToPngBlob(poster, customFonts);
  const filename = `${sanitizeFilename(poster.title || 'poster', 'poster')}.png`;
  return exportZipWithNativeFallback(blob, filename);
}

export async function exportBoxPngFile(
  box: BoxBlock,
): Promise<'shared' | 'cancelled' | 'downloaded'> {
  const blob = await renderBoxToPngBlob(box);
  const filename = `${sanitizeFilename(box.title || 'box-card', 'box-card')}.png`;
  return exportZipWithNativeFallback(blob, filename);
}
