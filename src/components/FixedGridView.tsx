import React, { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Box,
  Copy,
  GripVertical,
  LayoutGrid,
  LayoutTemplate,
  Minus,
  Plus,
  Trash2,
  Type,
} from 'lucide-react';
import type { FixedGridConfig, FixedGridGap, NoteBlock } from '../types/document';
import {
  autoAlignFixedGridBlocks,
  buildMasonrySegments,
  FIXED_GRID_PRESETS,
  normalizeFixedGridBlocks,
} from '../core/gridLayout';
import { triggerHaptic } from '../core/haptics';

interface FixedGridViewProps {
  blocks: NoteBlock[];
  config: FixedGridConfig;
  readOnly: boolean;
  onConfigChange: (next: FixedGridConfig) => void;
  onBlocksChange: (nextBlocks: NoteBlock[]) => void;
  onMoveBlock: (index: number, delta: -1 | 1) => void;
  onSwapBlocks?: (fromIndex: number, toIndex: number) => void;
  onDuplicateBlock?: (blockId: string) => void;
  onDeleteBlock: (blockId: string) => void;
  onQuickAddBlock: (kind: 'text' | 'box' | 'poster') => void;
  renderBlock: (block: NoteBlock, index: number) => React.ReactNode;
}

export const FixedGridView: React.FC<FixedGridViewProps> = ({
  blocks,
  config,
  readOnly,
  onConfigChange,
  onBlocksChange,
  onMoveBlock,
  onSwapBlocks,
  onDuplicateBlock,
  onDeleteBlock,
  onQuickAddBlock,
  renderBlock,
}) => {
  const rows = Math.min(12, Math.max(1, config.rows || 2));
  const cols = Math.min(8, Math.max(1, config.cols || 2));
  const autoSpace = config.autoSpace !== false;
  const gapPreset: FixedGridGap = config.gap ?? 'balanced';
  const gapPx = gapPreset === 'compact' ? 8 : gapPreset === 'airy' ? 20 : 12;
  const normalizedBlocks = normalizeFixedGridBlocks(blocks, cols);
  const totalSlots = rows * cols;
  const emptySlotCount = Math.max(0, totalSlots - normalizedBlocks.length);

  const cellRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [dragState, setDragState] = useState<{
    fromIndex: number;
    hoverIndex: number;
    startX: number;
    startY: number;
    dx: number;
    dy: number;
  } | null>(null);
  const [alignedNotice, setAlignedNotice] = useState(false);

  const handleAutoAlign = () => {
    if (normalizedBlocks.length === 0) return;
    triggerHaptic('snap');
    const aligned = autoAlignFixedGridBlocks(normalizedBlocks, cols, rows);
    onBlocksChange(aligned);
    setAlignedNotice(true);
    window.setTimeout(() => setAlignedNotice(false), 1600);
  };

  const adjustSpan = (blockId: string, field: 'colSpan' | 'rowSpan', delta: -1 | 1) => {
    triggerHaptic('tap');
    const next = normalizedBlocks.map((b) => {
      if (b.id !== blockId) return b;
      const cur = b.grid?.[field] ?? 1;
      const maxVal = field === 'colSpan' ? cols : rows;
      const updatedVal = Math.min(maxVal, Math.max(1, cur + delta));
      return {
        ...b,
        grid: {
          col: b.grid?.col ?? 1,
          row: b.grid?.row ?? 1,
          colSpan: b.grid?.colSpan ?? 1,
          rowSpan: b.grid?.rowSpan ?? 1,
          cellRow: b.grid?.cellRow,
          cellCol: b.grid?.cellCol,
          [field]: updatedVal,
        },
      };
    });
    onBlocksChange(next);
  };

  const handleGripPointerDown = (index: number, e: React.PointerEvent<HTMLButtonElement>) => {
    if (readOnly || normalizedBlocks.length < 2) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    triggerHaptic('tap');
    setDragState({
      fromIndex: index,
      hoverIndex: index,
      startX: e.clientX,
      startY: e.clientY,
      dx: 0,
      dy: 0,
    });
  };

  const handleGripPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!dragState) return;
    const dx = e.clientX - dragState.startX;
    const dy = e.clientY - dragState.startY;
    let foundIndex = dragState.hoverIndex;
    for (let i = 0; i < normalizedBlocks.length; i += 1) {
      const el = cellRefs.current[i];
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      if (
        e.clientX >= rect.left &&
        e.clientX <= rect.right &&
        e.clientY >= rect.top &&
        e.clientY <= rect.bottom
      ) {
        foundIndex = i;
        break;
      }
    }
    if (foundIndex !== dragState.hoverIndex) {
      triggerHaptic('tick');
    }
    setDragState((prev) =>
      prev ? { ...prev, hoverIndex: foundIndex, dx, dy } : null,
    );
  };

  const handleGripPointerUp = () => {
    if (!dragState) return;
    const { fromIndex, hoverIndex } = dragState;
    setDragState(null);
    if (fromIndex !== hoverIndex) {
      triggerHaptic('snap');
      if (onSwapBlocks) {
        onSwapBlocks(fromIndex, hoverIndex);
      } else {
        const next = [...normalizedBlocks];
        [next[fromIndex], next[hoverIndex]] = [next[hoverIndex], next[fromIndex]];
        onBlocksChange(next);
      }
    }
  };

  return (
    <div className="flex min-h-0 w-full flex-1 flex-col gap-2.5">
      {/* Presets & Custom Rows / Columns Controls (Edit mode only) */}
      {!readOnly && (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)]/95 px-2.5 py-1.5 text-xs shadow-sm sm:px-3 sm:py-2">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Grid presets">
            <span className="mr-1 font-medium text-[var(--nx-text-muted)]">Presets</span>
            {FIXED_GRID_PRESETS.map((preset) => {
              const active = preset.rows === rows && preset.cols === cols;
              return (
                <button
                  key={preset.label}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    triggerHaptic('tap');
                    onConfigChange({ ...config, rows: preset.rows, cols: preset.cols });
                  }}
                  className={`nx-press min-h-[38px] rounded-md border px-2.5 font-mono text-xs font-semibold tabular-nums cursor-pointer ${
                    active
                      ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                      : 'border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)] hover:border-[var(--nx-accent)]'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Custom Rows */}
            <div className="flex items-center gap-1">
              <span className="text-[var(--nx-text-muted)]">Rows</span>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('tap');
                  onConfigChange({ ...config, rows: Math.max(1, rows - 1), cols });
                }}
                disabled={rows <= 1}
                aria-label="Decrease rows"
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded border border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)] disabled:opacity-35 cursor-pointer"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <input
                type="number"
                min={1}
                max={12}
                value={rows}
                onChange={(e) => {
                  const val = parseInt(e.target.value, 10);
                  if (!Number.isNaN(val)) {
                    onConfigChange({ ...config, rows: Math.min(12, Math.max(1, val)), cols });
                  }
                }}
                aria-label="Grid rows"
                className="min-h-[36px] w-12 rounded border border-[var(--nx-border)] bg-[var(--nx-bg)] px-1 text-center font-mono text-xs font-semibold tabular-nums text-[var(--nx-text)]"
              />
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('tap');
                  onConfigChange({ ...config, rows: Math.min(12, rows + 1), cols });
                }}
                disabled={rows >= 12}
                aria-label="Increase rows"
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded border border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)] disabled:opacity-35 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Custom Columns */}
            <div className="flex items-center gap-1">
              <span className="text-[var(--nx-text-muted)]">Cols</span>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('tap');
                  onConfigChange({ ...config, rows, cols: Math.max(1, cols - 1) });
                }}
                disabled={cols <= 1}
                aria-label="Decrease columns"
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded border border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)] disabled:opacity-35 cursor-pointer"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <input
                type="number"
                min={1}
                max={8}
                value={cols}
                onChange={(e) => {
                  const val = parseInt(e.target.value, 10);
                  if (!Number.isNaN(val)) {
                    onConfigChange({ ...config, rows, cols: Math.min(8, Math.max(1, val)) });
                  }
                }}
                aria-label="Grid columns"
                className="min-h-[36px] w-12 rounded border border-[var(--nx-border)] bg-[var(--nx-bg)] px-1 text-center font-mono text-xs font-semibold tabular-nums text-[var(--nx-text)]"
              />
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('tap');
                  onConfigChange({ ...config, rows, cols: Math.min(8, cols + 1) });
                }}
                disabled={cols >= 8}
                aria-label="Increase columns"
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded border border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)] disabled:opacity-35 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                triggerHaptic('tap');
                onConfigChange({ ...config, rows, cols, autoSpace: !autoSpace });
              }}
              aria-pressed={autoSpace}
              title="Automatically adjust row heights to fit posters and boxes cleanly"
              className={`nx-press inline-flex min-h-[38px] items-center gap-1.5 rounded-md border px-2.5 text-xs font-semibold whitespace-nowrap cursor-pointer ${
                autoSpace
                  ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                  : 'border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text-muted)]'
              }`}
            >
              <span>{autoSpace ? 'Auto-space: On' : 'Auto-space: Off'}</span>
            </button>

            <div className="flex items-center gap-0.5 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] p-0.5" role="group" aria-label="Grid spacing">
              {(['compact', 'balanced', 'airy'] as FixedGridGap[]).map((g) => {
                const active = gapPreset === g;
                return (
                  <button
                    key={g}
                    type="button"
                    onClick={() => {
                      triggerHaptic('tap');
                      onConfigChange({ ...config, rows, cols, gap: g });
                    }}
                    aria-pressed={active}
                    className={`min-h-[32px] rounded px-2 text-[11px] font-medium capitalize cursor-pointer ${
                      active
                        ? 'bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                        : 'text-[var(--nx-text-muted)] hover:text-[var(--nx-text)]'
                    }`}
                  >
                    {g}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={handleAutoAlign}
              disabled={normalizedBlocks.length === 0}
              aria-label="Auto-align boxes and posters to fill empty grid gaps"
              title="Balance columns and fill empty gaps"
              className="nx-press inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-[var(--nx-accent)]/45 bg-[var(--nx-surface-alt)] px-2.5 text-xs font-semibold text-[var(--nx-accent)] hover:bg-[var(--nx-accent)] hover:text-[var(--nx-accent-contrast)] disabled:opacity-40 whitespace-nowrap cursor-pointer"
            >
              <LayoutGrid className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{alignedNotice ? 'Aligned' : 'Auto-align'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Fixed Row × Column Matrix — pulls cards upward into empty gaps via masonry columns when Auto-space is on */}
      {(() => {
        const renderCellCard = (block: NoteBlock, index: number, inMasonry: boolean) => {
          const cSpan = Math.min(cols, Math.max(1, block.grid?.colSpan ?? 1));
          const rSpan = Math.min(rows, Math.max(1, block.grid?.rowSpan ?? 1));
          const isDragging = dragState?.fromIndex === index;
          const isSwapTarget =
            dragState !== null &&
            dragState.fromIndex !== index &&
            dragState.hoverIndex === index;

          return (
            <div
              key={block.id}
              ref={(el) => {
                cellRefs.current[index] = el;
              }}
              className={`relative flex min-h-0 min-w-0 flex-col rounded-[var(--nx-radius)] transition-shadow duration-150 ${
                inMasonry ? 'h-auto overflow-visible' : 'h-full overflow-hidden'
              } ${readOnly ? 'nx-scroll-item' : ''} ${
                readOnly
                  ? 'border border-[var(--nx-border)]/45 bg-[var(--nx-surface)]/25 p-1.5 sm:p-2'
                  : isSwapTarget
                    ? 'border-2 border-dashed border-[var(--nx-accent)] bg-[var(--nx-surface-alt)]/75 p-1.5 sm:p-2 shadow-md'
                    : isDragging
                      ? 'z-30 border-2 border-[var(--nx-accent)] bg-[var(--nx-surface)] p-1.5 sm:p-2 shadow-2xl'
                      : 'border border-[var(--nx-border)] bg-[var(--nx-surface)]/55 p-1.5 sm:p-2'
              }`}
              style={{
                gridColumn: !inMasonry && cSpan > 1 ? `span ${cSpan} / span ${cSpan}` : undefined,
                gridRow: !inMasonry && rSpan > 1 ? `span ${rSpan} / span ${rSpan}` : undefined,
                transform: isDragging
                  ? `translate3d(${dragState.dx}px, ${dragState.dy}px, 0) scale(1.02)`
                  : isSwapTarget
                    ? 'scale(0.985)'
                    : undefined,
              }}
            >
              {!readOnly && (
                <div className="mb-1.5 flex shrink-0 flex-wrap items-center justify-between gap-1 border-b border-[var(--nx-border)]/70 pb-1 text-[11px]">
                  <div className="flex items-center gap-1">
                    {normalizedBlocks.length > 1 && (
                      <button
                        type="button"
                        onPointerDown={(e) => handleGripPointerDown(index, e)}
                        onPointerMove={handleGripPointerMove}
                        onPointerUp={handleGripPointerUp}
                        onPointerCancel={handleGripPointerUp}
                        title="Drag onto another cell to swap"
                        aria-label="Drag to swap cell"
                        className="min-h-[34px] min-w-[34px] flex touch-none items-center justify-center rounded border border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text-muted)] hover:border-[var(--nx-accent)] hover:text-[var(--nx-accent)] cursor-grab active:cursor-grabbing"
                      >
                        <GripVertical className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic('tick');
                        onMoveBlock(index, -1);
                      }}
                      disabled={index === 0}
                      aria-label="Move cell earlier"
                      className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded border border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text-muted)] disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic('tick');
                        onMoveBlock(index, 1);
                      }}
                      disabled={index === normalizedBlocks.length - 1}
                      aria-label="Move cell later"
                      className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded border border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text-muted)] disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center gap-1 font-mono tabular-nums text-[var(--nx-text-muted)]">
                    {cols > 1 && (
                      <>
                        <span>W:{cSpan}</span>
                        <button
                          type="button"
                          onClick={() => adjustSpan(block.id, 'colSpan', -1)}
                          disabled={cSpan <= 1}
                          aria-label="Shrink column span"
                          className="min-h-[32px] min-w-[28px] rounded border border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)] disabled:opacity-30 cursor-pointer"
                        >
                          -
                        </button>
                        <button
                          type="button"
                          onClick={() => adjustSpan(block.id, 'colSpan', 1)}
                          disabled={cSpan >= cols}
                          aria-label="Expand column span"
                          className="min-h-[32px] min-w-[28px] rounded border border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)] disabled:opacity-30 cursor-pointer"
                        >
                          +
                        </button>
                      </>
                    )}
                    {!inMasonry && rows > 1 && (
                      <>
                        <span className="ml-1">H:{rSpan}</span>
                        <button
                          type="button"
                          onClick={() => adjustSpan(block.id, 'rowSpan', -1)}
                          disabled={rSpan <= 1}
                          aria-label="Shrink row span"
                          className="min-h-[32px] min-w-[28px] rounded border border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)] disabled:opacity-30 cursor-pointer"
                        >
                          -
                        </button>
                        <button
                          type="button"
                          onClick={() => adjustSpan(block.id, 'rowSpan', 1)}
                          disabled={rSpan >= rows}
                          aria-label="Expand row span"
                          className="min-h-[32px] min-w-[28px] rounded border border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)] disabled:opacity-30 cursor-pointer"
                        >
                          +
                        </button>
                      </>
                    )}
                    {onDuplicateBlock && (
                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic('tap');
                          onDuplicateBlock(block.id);
                        }}
                        aria-label="Duplicate block"
                        title="Duplicate block"
                        className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded text-[var(--nx-text-muted)] hover:bg-[var(--nx-surface-alt)] hover:text-[var(--nx-text)] cursor-pointer"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic('warning');
                        onDeleteBlock(block.id);
                      }}
                      aria-label="Delete block"
                      className="ml-0.5 min-h-[34px] min-w-[34px] flex items-center justify-center rounded text-[var(--nx-text-muted)] hover:bg-red-50 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}

              <div
                className={`flex min-h-0 min-w-0 flex-1 flex-col ${
                  inMasonry ? 'overflow-visible' : 'overflow-y-auto overflow-x-hidden'
                }`}
              >
                {renderBlock(block, index)}
              </div>
            </div>
          );
        };

        const renderEmptySlot = (idx: number) => (
          <div
            key={`empty-cell-${idx}`}
            className="flex min-h-[92px] min-w-0 flex-col items-center justify-center gap-1.5 rounded-[var(--nx-radius)] border border-dashed border-[var(--nx-border)] bg-[var(--nx-bg)]/35 p-2 text-center"
          >
            <span className="truncate text-[11px] font-medium text-[var(--nx-text-muted)]">
              Empty cell
            </span>
            <div className="flex flex-wrap justify-center gap-1">
              <button
                type="button"
                onClick={() => onQuickAddBlock('text')}
                className="nx-press inline-flex min-h-[34px] items-center gap-1 rounded-md border border-[var(--nx-border)] bg-[var(--nx-surface)] px-2 text-[11px] text-[var(--nx-text)] cursor-pointer"
              >
                <Type className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>Text</span>
              </button>
              <button
                type="button"
                onClick={() => onQuickAddBlock('box')}
                className="nx-press inline-flex min-h-[34px] items-center gap-1 rounded-md border border-[var(--nx-border)] bg-[var(--nx-surface)] px-2 text-[11px] text-[var(--nx-text)] cursor-pointer"
              >
                <Box className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>Box</span>
              </button>
              <button
                type="button"
                onClick={() => onQuickAddBlock('poster')}
                className="nx-press inline-flex min-h-[34px] items-center gap-1 rounded-md border border-[var(--nx-border)] bg-[var(--nx-surface)] px-2 text-[11px] text-[var(--nx-text)] cursor-pointer"
              >
                <LayoutTemplate className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>Poster</span>
              </button>
            </div>
          </div>
        );

        if (autoSpace) {
          const segments = buildMasonrySegments(normalizedBlocks, cols, gapPx);
          return (
            <div className="flex min-h-0 w-full flex-1 flex-col overflow-visible" style={{ gap: `${gapPx}px` }}>
              {segments.map((seg, segIdx) => {
                if (seg.kind === 'full') {
                  return (
                    <div key={`full-${seg.entry.block.id}`} className="w-full min-w-0">
                      {renderCellCard(seg.entry.block, seg.entry.index, true)}
                    </div>
                  );
                }
                return (
                  <div
                    key={`cols-${segIdx}`}
                    className="grid w-full items-start"
                    style={{
                      gap: `${gapPx}px`,
                      gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
                    }}
                  >
                    {seg.columns.map((colItems, colIdx) => (
                      <div
                        key={`col-${segIdx}-${colIdx}`}
                        className="flex min-w-0 flex-col"
                        style={{ gap: `${gapPx}px` }}
                      >
                        {colItems.map((entry) => renderCellCard(entry.block, entry.index, true))}
                      </div>
                    ))}
                  </div>
                );
              })}

              {!readOnly && emptySlotCount > 0 && (
                <div
                  className="grid w-full"
                  style={{
                    gap: `${gapPx}px`,
                    gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
                  }}
                >
                  {Array.from({ length: Math.min(emptySlotCount, cols) }).map((_, idx) =>
                    renderEmptySlot(idx),
                  )}
                </div>
              )}
            </div>
          );
        }

        return (
          <div className="flex min-h-0 w-full flex-1 flex-col overflow-y-auto overflow-x-hidden">
            <div
              className="grid min-h-full w-full flex-1 items-stretch"
              style={{
                gap: `${gapPx}px`,
                gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
                gridTemplateRows:
                  rows <= 5
                    ? `repeat(${rows}, minmax(0, 1fr))`
                    : `repeat(${rows}, minmax(112px, 1fr))`,
                gridAutoFlow: 'row dense',
              }}
            >
              {normalizedBlocks.map((block, index) => renderCellCard(block, index, false))}
              {!readOnly && Array.from({ length: emptySlotCount }).map((_, idx) => renderEmptySlot(idx))}
            </div>
          </div>
        );
      })()}
    </div>
  );
};
