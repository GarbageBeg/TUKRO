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
