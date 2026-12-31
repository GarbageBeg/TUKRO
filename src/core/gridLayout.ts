import type { BlockGridLayout, NoteBlock } from '../types/document';

export const GRID_COLUMNS = 12;
export const GRID_MIN_COL_SPAN = 2;
export const GRID_ROW_UNIT_PX = 88;
export const GRID_GAP_PX = 16;

// Free-position X/Y snap-to-grid canvas constants
export const CANVAS_SNAP_PX = 20;
export const CANVAS_MIN_WIDTH_PX = 180;
export const CANVAS_MAX_WIDTH_PX = 1200;

export function snapPx(value: number, enabled: boolean, step = CANVAS_SNAP_PX): number {
  if (!enabled) return Math.round(value);
  return Math.round(value / step) * step;
}

export function getDefaultCanvasWidth(block: NoteBlock, boardWidth: number): number {
  const safeBoard = Math.max(300, boardWidth - 24);
  if (block.type === 'poster') {
    return Math.min(safeBoard, safeBoard < 520 ? safeBoard : Math.max(340, Math.round(safeBoard * 0.48)));
  }
  if (block.type === 'box' || block.type === 'image') {
    return Math.min(safeBoard, safeBoard < 520 ? safeBoard : Math.max(260, Math.round(safeBoard * 0.46)));
  }
  return Math.min(safeBoard, Math.round(safeBoard));
}

function estimateBlockHeight(block: NoteBlock): number {
  if (block.grid?.height && block.grid.height > 40) return block.grid.height;
  if (block.type === 'poster') return (block.height ?? 280) + 64;
  if (block.type === 'image') return 260;
  if (block.type === 'box') return Math.max(120, Math.ceil(block.text.length / 40) * 26 + 80);
  const textLen = block.spans.map((s) => s.text).join('').length;
  return Math.max(92, Math.ceil(textLen / 55) * 26 + 60);
}

/**
 * Ensures every block has valid free-position X/Y coordinates and width.
 * Blocks without coordinates are arranged neatly inside `boardWidth` without overlapping.
 */
export function ensureCanvasLayout(blocks: NoteBlock[], boardWidth: number): NoteBlock[] {
  const pad = 12;
  const gap = 16;
  const usable = Math.max(300, boardWidth - pad * 2);
  let cursorX = pad;
  let cursorY = pad;
  let rowHeight = 0;

  return blocks.map((block) => {
    const existing = block.grid;
    if (
      existing &&
      typeof existing.x === 'number' &&
      typeof existing.y === 'number' &&
      typeof existing.width === 'number'
    ) {
      return block;
    }

    const w = snapPx(
      Math.max(CANVAS_MIN_WIDTH_PX, existing?.width ?? getDefaultCanvasWidth(block, boardWidth)),
      true,
    );
    const estH = estimateBlockHeight(block);

    if (cursorX > pad && cursorX + w > pad + usable) {
      cursorX = pad;
      cursorY += rowHeight + gap;
      rowHeight = 0;
    }

    const nextGrid: BlockGridLayout = {
      col: existing?.col ?? 1,
      colSpan: existing?.colSpan ?? 6,
      row: existing?.row ?? 1,
      rowSpan: existing?.rowSpan,
      x: snapPx(Math.max(0, cursorX), true),
      y: snapPx(Math.max(0, cursorY), true),
      width: w,
      height: existing?.height,
    };

    cursorX += w + gap;
    rowHeight = Math.max(rowHeight, estH);
    return { ...block, grid: nextGrid };
  });
}

/** Neatly packs all blocks left-to-right into non-overlapping snapped rows. */
export function autoArrangeCanvas(blocks: NoteBlock[], boardWidth: number): NoteBlock[] {
  const cleared = blocks.map((b) => ({
    ...b,
    grid: b.grid
      ? { ...b.grid, x: undefined, y: undefined }
      : undefined,
  }));
  return ensureCanvasLayout(cleared, boardWidth);
}

export const FIXED_GRID_PRESETS: { label: string; rows: number; cols: number }[] = [
  { label: '2×2', rows: 2, cols: 2 },
  { label: '3×3', rows: 3, cols: 3 },
  { label: '2×3', rows: 2, cols: 3 },
  { label: '4×2', rows: 4, cols: 2 },
];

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
        x: existing?.x,
        y: existing?.y,
        width: existing?.width,
        height: existing?.height,
        cellRow: existing?.cellRow,
        cellCol: existing?.cellCol,
        colSpan,
        rowSpan,
      },
    };
  });
}

