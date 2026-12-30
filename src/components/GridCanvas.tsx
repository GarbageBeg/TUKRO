import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, GripVertical, Trash2 } from 'lucide-react';
import type { BlockGridLayout, NoteBlock } from '../types/document';
import {
  clampGrid,
  ensureGridLayout,
  getDefaultGridSpan,
  GRID_COLUMNS,
  GRID_GAP_PX,
  GRID_MIN_COL_SPAN,
  GRID_ROW_UNIT_PX,
  placeAndResolveCollisions,
} from '../core/gridLayout';

interface GridCanvasProps {
  blocks: NoteBlock[];
  readOnly: boolean;
  onLayoutChange: (nextBlocks: NoteBlock[]) => void;
  onMoveOrder: (index: number, delta: -1 | 1) => void;
  onDeleteBlock: (blockId: string) => void;
  renderBlock: (block: NoteBlock, index: number) => React.ReactNode;
}

interface DragState {
  mode: 'move' | 'resize-col' | 'resize-row' | 'resize-both';
  blockId: string;
  startX: number;
  startY: number;
  initialGrid: BlockGridLayout;
  colWidthPx: number;
  preview: BlockGridLayout;
}

/**
 * Freeform 12-column drag-and-drop grid canvas for posters, boxes, text, and images.
 * Displays snap tracks and drag/resize affordances only in Edit mode; stacks gracefully
 * on narrow mobile screens (< 600px) while preserving saved desktop grid coordinates.
 */
export const GridCanvas: React.FC<GridCanvasProps> = ({
  blocks,
  readOnly,
  onLayoutChange,
  onMoveOrder,
  onDeleteBlock,
  renderBlock,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState(960);
  const [dragState, setDragState] = useState<DragState | null>(null);
  const dragRef = useRef<DragState | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (w && w > 0) setContainerWidth(w);
    });
    ro.observe(el);
    setContainerWidth(el.getBoundingClientRect().width || 960);
    return () => ro.disconnect();
  }, []);

  const isWide = containerWidth >= 560;
  const laidOutBlocks = useMemo(() => ensureGridLayout(blocks), [blocks]);

  const maxRow = useMemo(() => {
    let bottom = 3;
    for (const b of laidOutBlocks) {
      const g = b.grid!;
      bottom = Math.max(bottom, g.row + (g.rowSpan ?? getDefaultGridSpan(b).rowSpan));
    }
    if (dragState) {
      bottom = Math.max(bottom, dragState.preview.row + (dragState.preview.rowSpan ?? 2));
    }
    return bottom;
  }, [dragState, laidOutBlocks]);

  const colWidthPx = useMemo(
    () => (containerWidth - GRID_GAP_PX * (GRID_COLUMNS - 1)) / GRID_COLUMNS,
    [containerWidth],
  );

  const startPointer =
    (mode: DragState['mode'], block: NoteBlock) => (e: React.PointerEvent<HTMLButtonElement>) => {
      if (readOnly || !isWide) return;
      e.preventDefault();
      e.stopPropagation();
      const g = block.grid ?? {
        col: 1,
        colSpan: getDefaultGridSpan(block).colSpan,
        row: 1,
        rowSpan: getDefaultGridSpan(block).rowSpan,
      };
      const st: DragState = {
        mode,
        blockId: block.id,
        startX: e.clientX,
        startY: e.clientY,
        initialGrid: { ...g },
        colWidthPx: Math.max(24, colWidthPx),
        preview: { ...g },
      };
      dragRef.current = st;
      setDragState(st);
      e.currentTarget.setPointerCapture(e.pointerId);
    };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const st = dragRef.current;
    if (!st) return;
    e.preventDefault();
    const stepX = st.colWidthPx + GRID_GAP_PX;
    const stepY = GRID_ROW_UNIT_PX + GRID_GAP_PX;
    const dCol = Math.round((e.clientX - st.startX) / stepX);
    const dRow = Math.round((e.clientY - st.startY) / stepY);

    let next: BlockGridLayout = { ...st.initialGrid };
    if (st.mode === 'move') {
      next.col = st.initialGrid.col + dCol;
      next.row = st.initialGrid.row + dRow;
    } else if (st.mode === 'resize-col') {
      next.colSpan = Math.max(GRID_MIN_COL_SPAN, st.initialGrid.colSpan + dCol);
    } else if (st.mode === 'resize-row') {
      next.rowSpan = Math.max(1, (st.initialGrid.rowSpan ?? 2) + dRow);
    } else if (st.mode === 'resize-both') {
      next.colSpan = Math.max(GRID_MIN_COL_SPAN, st.initialGrid.colSpan + dCol);
      next.rowSpan = Math.max(1, (st.initialGrid.rowSpan ?? 2) + dRow);
    }

    const clamped = clampGrid(next);
    const updated: DragState = { ...st, preview: clamped };
    dragRef.current = updated;
    setDragState(updated);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const st = dragRef.current;
    if (!st) return;
    dragRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const changed =
      st.preview.col !== st.initialGrid.col ||
      st.preview.colSpan !== st.initialGrid.colSpan ||
      st.preview.row !== st.initialGrid.row ||
      st.preview.rowSpan !== st.initialGrid.rowSpan;
    setDragState(null);
    if (changed) {
      onLayoutChange(placeAndResolveCollisions(laidOutBlocks, st.blockId, st.preview));
    }
  };

  const blockLabel = (type: NoteBlock['type']) => {
    if (type === 'poster') return 'Poster';
    if (type === 'box') return 'Box';
    if (type === 'image') return 'Image';
    return 'Text';
  };

  return (
    <div ref={containerRef} className="relative w-full">
      {/* Subtle 12-column snap guide visible only while dragging/resizing */}
      {!readOnly && isWide && dragState && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0 grid"
          style={{
            gridTemplateColumns: `repeat(${GRID_COLUMNS}, minmax(0, 1fr))`,
            gap: GRID_GAP_PX,
            minHeight: maxRow * (GRID_ROW_UNIT_PX + GRID_GAP_PX),
          }}
        >
          {Array.from({ length: GRID_COLUMNS }).map((_, i) => (
            <div
              key={i}
              className="rounded-sm border border-dashed border-[var(--nx-accent)]/25 bg-[var(--nx-accent)]/[0.03]"
            />
          ))}
        </div>
      )}

      <div
        className={`relative z-10 ${isWide ? 'grid items-start' : 'flex flex-col'}`}
        style={
          isWide
            ? {
                gridTemplateColumns: `repeat(${GRID_COLUMNS}, minmax(0, 1fr))`,
                gridAutoRows: `minmax(${GRID_ROW_UNIT_PX}px, auto)`,
                gap: GRID_GAP_PX,
              }
            : { gap: GRID_GAP_PX }
        }
      >
        {/* Live ghost drop slot */}
        {!readOnly && isWide && dragState && (
          <div
            aria-hidden="true"
            className="pointer-events-none rounded-[var(--nx-radius)] border-2 border-dashed border-[var(--nx-accent)] bg-[var(--nx-accent)]/10"
            style={{
              gridColumn: `${dragState.preview.col} / span ${dragState.preview.colSpan}`,
              gridRow: `${dragState.preview.row} / span ${dragState.preview.rowSpan ?? 2}`,
              minHeight: (dragState.preview.rowSpan ?? 1) * GRID_ROW_UNIT_PX,
              zIndex: 5,
            }}
          />
        )}

        {laidOutBlocks.map((block, index) => {
          const isActive = dragState?.blockId === block.id;
          const g = isActive ? dragState.preview : block.grid!;
          const rowSpan = g.rowSpan ?? getDefaultGridSpan(block).rowSpan;
          const gridStyle: React.CSSProperties | undefined = isWide
            ? {
                gridColumn: `${g.col} / span ${g.colSpan}`,
                gridRow: `${g.row} / span ${rowSpan}`,
                zIndex: isActive ? 20 : 10,
              }
            : undefined;

          return (
            <div
              key={block.id}
              style={gridStyle}
              className={`relative min-w-0 rounded-[var(--nx-radius)] transition-shadow ${
                isActive ? 'ring-2 ring-[var(--nx-accent)] shadow-lg opacity-95' : ''
              }`}
            >
              {!readOnly && (
                <div className="mb-1 flex items-center justify-between gap-1 rounded-[calc(var(--nx-radius)-4px)] border border-[var(--nx-border)] bg-[var(--nx-surface)]/90 px-1.5 py-0.5">
                  <button
                    type="button"
                    onPointerDown={startPointer('move', block)}
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerUp}
                    onPointerCancel={handlePointerUp}
                    disabled={!isWide}
                    aria-label={`Drag ${blockLabel(block.type)} to reposition on grid`}
                    title={isWide ? 'Drag to move on grid' : 'Use arrows on narrow screen'}
                    className={`inline-flex min-h-[40px] items-center gap-1 rounded px-1.5 text-xs font-medium text-[var(--nx-text-muted)] hover:text-[var(--nx-text)] select-none ${
                      isWide ? 'cursor-grab active:cursor-grabbing' : 'opacity-50'
                    }`}
                    style={{ touchAction: isWide ? 'none' : 'auto' }}
                  >
                    <GripVertical className="h-4 w-4" aria-hidden="true" />
                    <span>{blockLabel(block.type)}</span>
                    {isWide && (
                      <span className="ml-1 font-mono text-[11px] opacity-70 tabular-nums">
                        {g.colSpan}/12
                      </span>
                    )}
                  </button>

                  <div className="flex items-center gap-0.5">
                    {!isWide && (
                      <>
                        <button
                          type="button"
                          onClick={() => onMoveOrder(index, -1)}
                          disabled={index === 0}
                          aria-label="Move block up"
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded text-[var(--nx-text-muted)] hover:bg-[var(--nx-surface-alt)] disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onMoveOrder(index, 1)}
                          disabled={index === blocks.length - 1}
                          aria-label="Move block down"
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded text-[var(--nx-text-muted)] hover:bg-[var(--nx-surface-alt)] disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => onDeleteBlock(block.id)}
                      aria-label="Delete block"
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded text-[var(--nx-text-muted)] hover:bg-red-50 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}

              <div className="min-w-0">{renderBlock(block, index)}</div>

              {/* Grid Snap Resize Handles (Edit mode on wide viewports) */}
              {!readOnly && isWide && (
                <>
                  <button
                    type="button"
                    onPointerDown={startPointer('resize-col', block)}
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerUp}
                    onPointerCancel={handlePointerUp}
                    aria-label="Drag right edge to change column width"
                    title="Drag to resize width"
                    className="absolute -right-2 top-12 bottom-6 z-20 flex w-4 items-center justify-center opacity-0 hover:opacity-100 focus-visible:opacity-100 cursor-ew-resize select-none"
                    style={{ touchAction: 'none' }}
                  >
                    <span className="h-10 w-1 rounded-full bg-[var(--nx-accent)]/70" />
                  </button>

                  <button
                    type="button"
                    onPointerDown={startPointer('resize-both', block)}
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerUp}
                    onPointerCancel={handlePointerUp}
                    aria-label="Drag corner to resize grid span"
                    title="Drag corner to resize width & rows"
                    className="absolute -bottom-2 -right-2 z-20 flex h-7 w-7 items-center justify-center rounded-full border border-[var(--nx-border)] bg-[var(--nx-surface)] text-[var(--nx-text-muted)] shadow-sm opacity-75 hover:opacity-100 cursor-nwse-resize select-none"
                    style={{ touchAction: 'none' }}
                  >
                    <svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden="true">
                      <path
                        d="M9 2L2 9M9 6L6 9"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                      />
                    </svg>
                  </button>
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
