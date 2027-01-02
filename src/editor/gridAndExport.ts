import type React from 'react';
import type {
  BoxBlock,
  NoteBlock,
  NoteDocument,
  PosterBlock,
  PosterTextureBlend,
  PosterTextureId,
  PosterTextureTarget,
  ReadSortDirection,
  ReadSortMode,
} from '../types/document';
import type { CustomFontRecord } from '../types/settings';
import { db } from '../storage/db';
import { exportZipWithNativeFallback } from '../ui/utils';
import { resolveFontStack } from './syntax';

// Fixed Grid & Shortest-Column Masonry Layout
export const FIXED_GRID_PRESETS: { label: string; rows: number; cols: number }[] = [
  { label: '2×2', rows: 2, cols: 2 },
  { label: '3×3', rows: 3, cols: 3 },
  { label: '2×3', rows: 2, cols: 3 },
  { label: '4×2', rows: 4, cols: 2 },
];

export function normalizeNoteLayoutMode(mode?: string): 'flow' | 'fixed' {
  if (mode === 'fixed' || mode === 'grid') return 'fixed';
  return 'flow';
}

export function normalizeFixedGridBlocks(
  blocks: NoteBlock[],
  cols: number,
): NoteBlock[] {
  return blocks.map((block) => {
    const existing = block.grid;
    const colSpan = Math.min(cols, Math.max(1, existing?.colSpan ?? 1));
    const rowSpan = Math.min(6, Math.max(1, existing?.rowSpan ?? 1));
    if (existing && existing.colSpan === colSpan && existing.rowSpan === rowSpan) {
      return block;
    }
    return {
      ...block,
      grid: {
        col: existing?.col ?? 1,
        row: existing?.row ?? 1,
        cellRow: existing?.cellRow,
        cellCol: existing?.cellCol,
        colSpan,
        rowSpan,
      },
    };
  });
}

export function autoAlignFixedGridBlocks(
  blocks: NoteBlock[],
  cols: number,
  rows: number,
): NoteBlock[] {
  const safeCols = Math.max(1, Math.min(8, cols || 2));
  const safeRows = Math.max(1, Math.min(12, rows || 2));
  if (blocks.length === 0) return blocks;

  if (blocks.length === 1) {
    const b = blocks[0];
    return [
      {
        ...b,
        grid: {
          col: 1,
          row: 1,
          cellRow: 1,
          cellCol: 1,
          colSpan: safeCols,
          rowSpan: safeRows,
        },
      },
    ];
  }

  const rowGroups: NoteBlock[][] = [];
  const rowCountEstimate = Math.max(1, Math.ceil(blocks.length / safeCols));
  const targetRows = Math.min(safeRows > 0 ? Math.max(rowCountEstimate, 1) : rowCountEstimate, blocks.length);

  if (blocks.length <= safeCols) {
    rowGroups.push([...blocks]);
  } else {
    const basePerRow = Math.floor(blocks.length / targetRows);
    const remainder = blocks.length % targetRows;
    let cursor = 0;
    for (let r = 0; r < targetRows; r++) {
      const count = basePerRow + (r < remainder ? 1 : 0);
      rowGroups.push(blocks.slice(cursor, cursor + count));
      cursor += count;
    }
  }

  const rowSpans: number[] = rowGroups.map(() => 1);
  if (rowGroups.length < safeRows) {
    let extraRows = safeRows - rowGroups.length;
    let idx = 0;
    while (extraRows > 0) {
      rowSpans[idx % rowSpans.length] += 1;
      extraRows -= 1;
      idx += 1;
    }
  }

  const nextBlocks: NoteBlock[] = [];
  let currentRowStart = 1;

  for (let r = 0; r < rowGroups.length; r++) {
    const group = rowGroups[r];
    const rSpan = rowSpans[r] ?? 1;
    const count = group.length;
    const baseColSpan = Math.floor(safeCols / count);
    const extraCols = safeCols % count;

    const priorityIndices = group
      .map((b, i) => ({
        i,
        score: b.type === 'poster' ? 0 : b.type === 'box' ? 1 : b.type === 'image' ? 2 : 3,
      }))
      .sort((a, b) => a.score - b.score || a.i - b.i)
      .map((item) => item.i);

    const colSpans = group.map(() => Math.max(1, baseColSpan));
    for (let k = 0; k < extraCols; k++) {
      colSpans[priorityIndices[k % priorityIndices.length]] += 1;
    }

    let currentColStart = 1;
    for (let i = 0; i < group.length; i++) {
      const b = group[i];
      const cSpan = Math.min(safeCols, colSpans[i]);
      nextBlocks.push({
        ...b,
        grid: {
          col: currentColStart,
          row: currentRowStart,
          cellCol: currentColStart,
          cellRow: currentRowStart,
          colSpan: cSpan,
          rowSpan: rSpan,
        },
      });
      currentColStart += cSpan;
    }

    currentRowStart += rSpan;
  }

  return nextBlocks;
}

function getBlockSortLabel(block: NoteBlock): string {
  if (block.type === 'poster') {
    return (block.title?.trim() || block.text.trim() || 'Poster').toLowerCase();
  }
  if (block.type === 'box') {
    return (block.title?.trim() || block.text.trim() || 'Box').toLowerCase();
  }
  if (block.type === 'image') {
    return (block.caption?.trim() || block.alt?.trim() || 'Image').toLowerCase();
  }
  if (block.type === 'widget') {
    return (block.title?.trim() || block.builtInType || 'Widget').toLowerCase();
  }
  const plain = block.spans
    .map((s) => s.text)
    .join('')
    .replace(/[#*_`~>\[\]]/g, '')
    .trim();
  return (plain || 'Note text').toLowerCase();
}

function getBlockTypeRank(block: NoteBlock): number {
  switch (block.type) {
    case 'poster':
      return 0;
    case 'box':
      return 1;
    case 'widget':
      return 2;
    case 'image':
      return 3;
    case 'text':
      return 4;
    default:
      return 5;
  }
}

function getBlockPrimaryTag(block: NoteBlock): string {
  if ((block.type === 'box' || block.type === 'poster') && block.tags && block.tags.length > 0) {
    return block.tags.map((t) => t.toLowerCase()).sort()[0] ?? '';
  }
  return '';
}

function getBlockSortTime(block: NoteBlock, fallbackIndex: number): number {
  if (typeof block.updatedAt === 'number' && block.updatedAt > 0) return block.updatedAt;
  if (typeof block.createdAt === 'number' && block.createdAt > 0) return block.createdAt;
  if (block.type === 'box' && block.date) {
    const parsed = Date.parse(block.date);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return fallbackIndex;
}

export function sortBlocksForReading(
  blocks: NoteBlock[],
  mode: ReadSortMode = 'default',
  direction: ReadSortDirection = 'asc',
): NoteBlock[] {
  if (mode === 'default' || blocks.length <= 1) {
    return blocks;
  }

  const dir = direction === 'desc' ? -1 : 1;
  const indexed = blocks.map((block, index) => ({ block, index }));

  indexed.sort((a, b) => {
    let cmp = 0;

    if (mode === 'az') {
      cmp = getBlockSortLabel(a.block).localeCompare(getBlockSortLabel(b.block), undefined, {
        sensitivity: 'base',
        numeric: true,
      });
    } else if (mode === 'type') {
      cmp = getBlockTypeRank(a.block) - getBlockTypeRank(b.block);
      if (cmp === 0) {
        cmp = getBlockSortLabel(a.block).localeCompare(getBlockSortLabel(b.block), undefined, {
          sensitivity: 'base',
          numeric: true,
        });
      }
    } else if (mode === 'tag') {
      const tagA = getBlockPrimaryTag(a.block);
      const tagB = getBlockPrimaryTag(b.block);
      if (tagA && !tagB) return -1;
      if (!tagA && tagB) return 1;
      if (tagA && tagB) {
        cmp = tagA.localeCompare(tagB, undefined, { sensitivity: 'base', numeric: true });
      }
      if (cmp === 0) {
        cmp = getBlockSortLabel(a.block).localeCompare(getBlockSortLabel(b.block), undefined, {
          sensitivity: 'base',
          numeric: true,
        });
      }
    } else if (mode === 'time') {
      cmp = getBlockSortTime(a.block, a.index) - getBlockSortTime(b.block, b.index);
    }

    if (cmp !== 0) return cmp * dir;
    return a.index - b.index;
  });

  return indexed.map((item) => item.block);
}

export interface MasonryEntry {
  block: NoteBlock;
  index: number;
}

export type MasonrySegment =
  | { kind: 'full'; entry: MasonryEntry }
  | { kind: 'columns'; columns: MasonryEntry[][] };

export function estimateBlockHeight(block: NoteBlock): number {
  if (block.type === 'poster') {
    const isVertical = block.panelSide === 'top' || block.panelSide === 'bottom';
    const textLen = (block.title?.length ?? 0) + (block.text?.length ?? 0);
    const lines = Math.max(1, Math.ceil(textLen / (isVertical ? 40 : 24)));
    const tagBonus = block.tags && block.tags.length > 0 ? 28 : 0;
    if (isVertical) {
      return Math.max(block.height ?? 196, 150 + lines * 20 + tagBonus);
    }
    return Math.max(block.height ?? 196, 160 + lines * 16 + tagBonus);
  }
  if (block.type === 'box') {
    const lines = Math.max(1, (block.text?.split('\n').length ?? 1) + Math.floor((block.text?.length ?? 0) / 48));
    const headerBonus = (block.title ? 26 : 0) + (block.date ? 16 : 0);
    const tagBonus = block.tags && block.tags.length > 0 ? 24 : 0;
    return 44 + headerBonus + lines * 21 + tagBonus;
  }
  if (block.type === 'image') {
    return 220 + (block.caption ? 28 : 0);
  }
  if (block.type === 'widget') {
    return Math.max(120, block.height ?? 160);
  }
  const plain = block.spans.map((s) => s.text).join('');
  const rawLines = plain.split('\n');
  let estLines = 0;
  for (const line of rawLines) {
    const trimmed = line.trim();
    if (!trimmed) {
      estLines += 0.55;
    } else if (trimmed.startsWith('#')) {
      estLines += 1.6;
    } else if (trimmed.startsWith(':::')) {
      estLines += 0.8;
    } else {
      estLines += Math.max(1, Math.ceil(trimmed.length / 46));
    }
  }
  return Math.max(88, Math.round(48 + estLines * 24));
}

export function buildMasonrySegments(
  blocks: NoteBlock[],
  cols: number,
  gapPx = 12,
): MasonrySegment[] {
  const safeCols = Math.max(1, Math.min(8, cols || 2));
  if (safeCols === 1) {
    return [{ kind: 'columns', columns: [blocks.map((block, index) => ({ block, index }))] }];
  }

  const segments: MasonrySegment[] = [];
  let currentCols: MasonryEntry[][] = Array.from({ length: safeCols }, () => []);
  let colHeights: number[] = Array.from({ length: safeCols }, () => 0);

  const flush = () => {
    if (currentCols.some((c) => c.length > 0)) {
      segments.push({ kind: 'columns', columns: currentCols });
      currentCols = Array.from({ length: safeCols }, () => []);
      colHeights = Array.from({ length: safeCols }, () => 0);
    }
  };

  blocks.forEach((block, index) => {
    const cSpan = Math.min(safeCols, Math.max(1, block.grid?.colSpan ?? 1));
    if (cSpan >= safeCols) {
      flush();
      segments.push({ kind: 'full', entry: { block, index } });
      return;
    }

    let shortestCol = 0;
    for (let c = 1; c < safeCols; c += 1) {
      if (colHeights[c] < colHeights[shortestCol]) {
        shortestCol = c;
      }
    }

    currentCols[shortestCol].push({ block, index });
    colHeights[shortestCol] += estimateBlockHeight(block) + gapPx;
  });

  flush();
  return segments;
}

// Poster & Box SVG Textures
export interface PosterTextureDef {
  id: Exclude<PosterTextureId, 'custom'>;
  label: string;
  baseTilePx: number;
  dataUri?: string;
}

const svgUri = (svg: string) => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;

export const POSTER_TEXTURES: PosterTextureDef[] = [
  { id: 'none', label: 'None', baseTilePx: 64 },
  {
    id: 'paper-grain',
    label: 'Paper Grain',
    baseTilePx: 140,
    dataUri: svgUri(
      `<svg xmlns='http://www.w3.org/2000/svg' width='140' height='140' viewBox='0 0 140 140'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/></filter><rect width='140' height='140' filter='url(%23n)' opacity='0.65'/></svg>`,
    ),
  },
  {
    id: 'linen',
    label: 'Linen',
    baseTilePx: 12,
    dataUri: svgUri(
      `<svg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12'><path d='M0 3h12M0 9h12M3 0v12M9 0v12' stroke='#000' stroke-opacity='0.35' stroke-width='0.75'/><path d='M0 6h12M6 0v12' stroke='#fff' stroke-opacity='0.28' stroke-width='0.6'/></svg>`,
    ),
  },
  {
    id: 'canvas-weave',
    label: 'Canvas',
    baseTilePx: 16,
    dataUri: svgUri(
      `<svg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 16 16'><rect width='16' height='16' fill='none'/><path d='M0 2h8v2H0zM8 6h8v2H8zM0 10h8v2H0zM8 14h8v2H8z' fill='#000' fill-opacity='0.28'/><path d='M2 0h2v8H2zM6 8h2v8H6zM10 0h2v8h-2zM14 8h2v8h-2z' fill='#fff' fill-opacity='0.24'/></svg>`,
    ),
  },
  {
    id: 'halftone',
    label: 'Halftone',
    baseTilePx: 12,
    dataUri: svgUri(
      `<svg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12'><circle cx='3' cy='3' r='1.35' fill='#000' fill-opacity='0.45'/><circle cx='9' cy='9' r='1.35' fill='#000' fill-opacity='0.45'/></svg>`,
    ),
  },
  {
    id: 'stripes',
    label: 'Diagonal',
    baseTilePx: 14,
    dataUri: svgUri(
      `<svg xmlns='http://www.w3.org/2000/svg' width='14' height='14' viewBox='0 0 14 14'><path d='M-3 14L14 -3M0 17L17 0M-6 7L7 -6' stroke='#000' stroke-opacity='0.34' stroke-width='1.5'/></svg>`,
    ),
  },
  {
    id: 'blueprint',
    label: 'Blueprint',
    baseTilePx: 24,
    dataUri: svgUri(
      `<svg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24'><path d='M24 0H0v24' fill='none' stroke='#000' stroke-opacity='0.36' stroke-width='1'/><path d='M12 0v24M0 12h24' fill='none' stroke='#000' stroke-opacity='0.14' stroke-width='0.6'/></svg>`,
    ),
  },
  {
    id: 'marble',
    label: 'Cloud Noise',
    baseTilePx: 180,
    dataUri: svgUri(
      `<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180' viewBox='0 0 180 180'><filter id='m'><feTurbulence type='turbulence' baseFrequency='0.025' numOctaves='3' stitchTiles='stitch'/><feColorMatrix type='saturate' values='0'/></filter><rect width='180' height='180' filter='url(%23m)' opacity='0.55'/></svg>`,
    ),
  },
];

export interface TextureOverlayInput {
  textureId?: PosterTextureId;
  customTextureUrl?: string | null;
  opacity?: number;
  scale?: number;
  blend?: PosterTextureBlend;
  target?: PosterTextureTarget;
}

export function buildPosterTextureStyle(
  input: TextureOverlayInput,
  layer: 'panel' | 'image',
): React.CSSProperties | null {
  const id = input.textureId ?? 'none';
  if (id === 'none') return null;

  const target = input.target ?? 'both';
  if (target !== 'both' && target !== layer) return null;

  const opacity = Math.min(0.9, Math.max(0.04, (input.opacity ?? 28) / 100));
  const scale = Math.min(2.5, Math.max(0.5, input.scale ?? 1));
  const blend = input.blend ?? 'soft-light';

  if (id === 'custom') {
    if (!input.customTextureUrl) return null;
    const tilePx = Math.round(180 * scale);
    return {
      backgroundImage: `url("${input.customTextureUrl}")`,
      backgroundRepeat: 'repeat',
      backgroundSize: `${tilePx}px auto`,
      opacity,
      mixBlendMode: blend,
    };
  }

  const def = POSTER_TEXTURES.find((t) => t.id === id);
  if (!def || !def.dataUri) return null;
  const tilePx = Math.round(def.baseTilePx * scale);
  return {
    backgroundImage: def.dataUri,
    backgroundRepeat: 'repeat',
    backgroundSize: `${tilePx}px ${tilePx}px`,
    opacity,
    mixBlendMode: blend,
  };
}

// Note Stats, Markdown Export, and High-DPI PNG Rendering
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

  ctx.fillStyle = poster.panelBackgroundColor;
  ctx.fillRect(panelRect.x, panelRect.y, panelRect.w, panelRect.h);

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

  const texTarget = poster.textureTarget ?? 'both';
  if (texTarget === 'both' || texTarget === 'image') {
    await drawTextureLayer(ctx, imageRect.x, imageRect.y, imageRect.w, imageRect.h, poster);
  }
  if (texTarget === 'both' || texTarget === 'panel') {
    await drawTextureLayer(ctx, panelRect.x, panelRect.y, panelRect.w, panelRect.h, poster);
  }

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
