import type { BlockGridLayout, NoteBlock } from '../types/document';

export const GRID_COLUMNS = 12;
export const GRID_MIN_COL_SPAN = 2;
export const GRID_ROW_UNIT_PX = 88;
export const GRID_GAP_PX = 16;

export function getDefaultGridSpan(block: NoteBlock): { colSpan: number; rowSpan: number } {
  switch (block.type) {
    case 'poster':
      return { colSpan: 6, rowSpan: Math.max(3, Math.ceil(((block.height ?? 280) + 56) / (GRID_ROW_UNIT_PX + GRID_GAP_PX))) };
    case 'box':
      return { colSpan: 6, rowSpan: 2 };
    case 'image':
      return { colSpan: 6, rowSpan: 3 };
    case 'text':
    default:
      return { colSpan: 12, rowSpan: 1 };
  }
}

export function clampGrid(grid: BlockGridLayout): BlockGridLayout {
  const colSpan = Math.min(GRID_COLUMNS, Math.max(GRID_MIN_COL_SPAN, Math.round(grid.colSpan)));
  const col = Math.min(GRID_COLUMNS - colSpan + 1, Math.max(1, Math.round(grid.col)));
  const row = Math.max(1, Math.round(grid.row));
  const rowSpan = grid.rowSpan !== undefined ? Math.max(1, Math.round(grid.rowSpan)) : undefined;
  return rowSpan !== undefined ? { col, colSpan, row, rowSpan } : { col, colSpan, row };
}

function effectiveRowSpan(block: NoteBlock): number {
  if (block.grid?.rowSpan && block.grid.rowSpan >= 1) return block.grid.rowSpan;
  return getDefaultGridSpan(block).rowSpan;
}

function gridsOverlap(a: BlockGridLayout, aH: number, b: BlockGridLayout, bH: number): boolean {
  const aColEnd = a.col + a.colSpan;
  const bColEnd = b.col + b.colSpan;
  if (a.col >= bColEnd || b.col >= aColEnd) return false;
  const aRowEnd = a.row + aH;
  const bRowEnd = b.row + bH;
  if (a.row >= bRowEnd || b.row >= aRowEnd) return false;
  return true;
}

/**
 * Ensures every block has valid non-overlapping 12-column grid coordinates.
 * Blocks without coordinates are packed left-to-right neatly.
 */
export function ensureGridLayout(blocks: NoteBlock[]): NoteBlock[] {
  const placed: Array<{ grid: BlockGridLayout; rowSpan: number }> = [];
  let cursorCol = 1;
  let cursorRow = 1;
  let rowBottom = 1;

  return blocks.map((block) => {
    const def = getDefaultGridSpan(block);
    if (block.grid) {
      const clamped = clampGrid({
        ...block.grid,
        rowSpan: block.grid.rowSpan ?? def.rowSpan,
      });
      const rSpan = clamped.rowSpan ?? def.rowSpan;
      placed.push({ grid: clamped, rowSpan: rSpan });
      rowBottom = Math.max(rowBottom, clamped.row + rSpan);
      cursorRow = Math.max(cursorRow, clamped.row);
      return block.grid.col === clamped.col &&
        block.grid.colSpan === clamped.colSpan &&
        block.grid.row === clamped.row &&
        block.grid.rowSpan === clamped.rowSpan
        ? block
        : { ...block, grid: clamped };
    }

    if (cursorCol + def.colSpan - 1 > GRID_COLUMNS) {
      cursorCol = 1;
      cursorRow = rowBottom;
    }

    let candidate: BlockGridLayout = {
      col: cursorCol,
      colSpan: def.colSpan,
      row: cursorRow,
      rowSpan: def.rowSpan,
    };

    while (placed.some((p) => gridsOverlap(candidate, def.rowSpan, p.grid, p.rowSpan))) {
      candidate = { ...candidate, row: candidate.row + 1 };
    }

    placed.push({ grid: candidate, rowSpan: def.rowSpan });
    cursorCol = candidate.col + candidate.colSpan;
    cursorRow = candidate.row;
    rowBottom = Math.max(rowBottom, candidate.row + def.rowSpan);
    return { ...block, grid: candidate };
  });
}

/**
 * Places `movedId` at `nextGrid` and gently shifts any colliding blocks down
 * in deterministic reading order so items never obscure each other.
 */
export function placeAndResolveCollisions(
  blocks: NoteBlock[],
  movedId: string,
  nextGrid: BlockGridLayout,
): NoteBlock[] {
  const normalized = ensureGridLayout(blocks);
  const movedIdx = normalized.findIndex((b) => b.id === movedId);
  if (movedIdx === -1) return normalized;

  const movedBlock = normalized[movedIdx];
  const clampedMoved = clampGrid({
    ...nextGrid,
    rowSpan: nextGrid.rowSpan ?? effectiveRowSpan(movedBlock),
  });
  const movedSpan = clampedMoved.rowSpan ?? effectiveRowSpan(movedBlock);

  const others = normalized
    .filter((b) => b.id !== movedId)
    .sort((a, b) => (a.grid!.row - b.grid!.row) || (a.grid!.col - b.grid!.col));

  const settled: Array<{ id: string; grid: BlockGridLayout; rowSpan: number }> = [
    { id: movedId, grid: clampedMoved, rowSpan: movedSpan },
  ];

  const byId = new Map<string, BlockGridLayout>([[movedId, clampedMoved]]);

  for (const item of others) {
    let g = { ...item.grid! };
    const rSpan = g.rowSpan ?? effectiveRowSpan(item);
    let safety = 0;
    while (
      safety < 200 &&
      settled.some((s) => gridsOverlap(g, rSpan, s.grid, s.rowSpan))
    ) {
      g = { ...g, row: g.row + 1 };
      safety++;
    }
    settled.push({ id: item.id, grid: g, rowSpan: rSpan });
    byId.set(item.id, g);
  }

  return normalized.map((b) => {
    const next = byId.get(b.id);
    if (!next) return b;
    return { ...b, grid: next };
  });
}
