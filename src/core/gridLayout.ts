import type { NoteBlock, ReadSortDirection, ReadSortMode } from '../types/document';

export const FIXED_GRID_PRESETS: { label: string; rows: number; cols: number }[] = [
  { label: '2×2', rows: 2, cols: 2 },
  { label: '3×3', rows: 3, cols: 3 },
  { label: '2×3', rows: 2, cols: 3 },
  { label: '4×2', rows: 4, cols: 2 },
];

/** Normalizes any stored note layoutMode (migrating legacy 'grid' Canvas notes to Fixed Grid 'fixed'). */
export function normalizeNoteLayoutMode(mode?: string): 'flow' | 'fixed' {
  if (mode === 'fixed' || mode === 'grid') return 'fixed';
  return 'flow';
}

/** Ensures each block in Fixed Grid mode has clamped colSpan / rowSpan fitting within `cols`. */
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

/**
 * Balances columns and fills empty gaps across a Fixed Grid in reading order.
 * - Groups blocks into rows fitting within `cols`.
 * - Distributes leftover column units across blocks in each row so no row has orphan gaps.
 * - Distributes extra row height across rows when fewer rows are used than `rows`.
 */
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

  // Decide balanced row partitioning in reading order
  const rowGroups: NoteBlock[][] = [];
  const rowCountEstimate = Math.max(1, Math.ceil(blocks.length / safeCols));
  const targetRows = Math.min(safeRows > 0 ? Math.max(rowCountEstimate, 1) : rowCountEstimate, blocks.length);

  if (blocks.length <= safeCols) {
    rowGroups.push([...blocks]);
  } else {
    // Distribute blocks as evenly as possible across `targetRows` rows
    const basePerRow = Math.floor(blocks.length / targetRows);
    const remainder = blocks.length % targetRows;
    let cursor = 0;
    for (let r = 0; r < targetRows; r++) {
      // Place slightly fuller rows first for a stable bottom-anchored aesthetic
      const count = basePerRow + (r < remainder ? 1 : 0);
      rowGroups.push(blocks.slice(cursor, cursor + count));
      cursor += count;
    }
  }

  // Compute balanced rowSpans if fewer rows exist than grid capacity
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

    // Prefer giving extra width to posters first, then boxes, then images, then text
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
    case 'image':
      return 2;
    case 'text':
      return 3;
    default:
      return 4;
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

/**
 * Non-destructive sorter for Reading mode across Grid cells, Posters, Boxes, and Text blocks.
 */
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

/**
 * Estimates a block's relative vertical height (px) for balanced shortest-column masonry packing.
 */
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

/**
 * Splits blocks into tight shortest-column masonry segments so shorter posters
 * immediately pull the next poster or box upward with zero wasted vertical gaps.
 * Blocks with explicit colSpan >= cols become full-width horizontal bands.
 */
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

    // Place block into the shortest column right now so gaps beneath short cards fill immediately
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
