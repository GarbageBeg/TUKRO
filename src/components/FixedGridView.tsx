import React from 'react';
import { ArrowDown, ArrowUp, Box, LayoutTemplate, Minus, Plus, Trash2, Type } from 'lucide-react';
import type { FixedGridConfig, NoteBlock } from '../types/document';
import { FIXED_GRID_PRESETS, normalizeFixedGridBlocks } from '../core/gridLayout';

interface FixedGridViewProps {
  blocks: NoteBlock[];
  config: FixedGridConfig;
  readOnly: boolean;
  onConfigChange: (next: FixedGridConfig) => void;
  onBlocksChange: (nextBlocks: NoteBlock[]) => void;
  onMoveBlock: (index: number, delta: -1 | 1) => void;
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
  onDeleteBlock,
  onQuickAddBlock,
  renderBlock,
}) => {
  const rows = Math.min(12, Math.max(1, config.rows || 2));
  const cols = Math.min(8, Math.max(1, config.cols || 2));
  const normalizedBlocks = normalizeFixedGridBlocks(blocks, cols);
  const totalSlots = rows * cols;
  const emptySlotCount = Math.max(0, totalSlots - normalizedBlocks.length);

  const adjustSpan = (blockId: string, field: 'colSpan' | 'rowSpan', delta: -1 | 1) => {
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
          x: b.grid?.x,
          y: b.grid?.y,
          width: b.grid?.width,
          height: b.grid?.height,
          [field]: updatedVal,
        },
      };
    });
    onBlocksChange(next);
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
                  onClick={() => onConfigChange({ rows: preset.rows, cols: preset.cols })}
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
                onClick={() => onConfigChange({ rows: Math.max(1, rows - 1), cols })}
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
                    onConfigChange({ rows: Math.min(12, Math.max(1, val)), cols });
                  }
                }}
                aria-label="Grid rows"
                className="min-h-[36px] w-12 rounded border border-[var(--nx-border)] bg-[var(--nx-bg)] px-1 text-center font-mono text-xs font-semibold tabular-nums text-[var(--nx-text)]"
              />
              <button
                type="button"
                onClick={() => onConfigChange({ rows: Math.min(12, rows + 1), cols })}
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
                onClick={() => onConfigChange({ rows, cols: Math.max(1, cols - 1) })}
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
                    onConfigChange({ rows, cols: Math.min(8, Math.max(1, val)) });
                  }
                }}
                aria-label="Grid columns"
                className="min-h-[36px] w-12 rounded border border-[var(--nx-border)] bg-[var(--nx-bg)] px-1 text-center font-mono text-xs font-semibold tabular-nums text-[var(--nx-text)]"
              />
              <button
                type="button"
                onClick={() => onConfigChange({ rows, cols: Math.min(8, cols + 1) })}
                disabled={cols >= 8}
                aria-label="Increase columns"
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded border border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)] disabled:opacity-35 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Fixed Row × Column Matrix — fits viewport width & height cleanly */}
      <div className="flex min-h-0 w-full flex-1 flex-col overflow-y-auto overflow-x-hidden">
        <div
          className="grid min-h-full w-full flex-1 gap-2 sm:gap-3"
          style={{
            gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
            gridTemplateRows:
              rows <= 5
                ? `repeat(${rows}, minmax(0, 1fr))`
                : `repeat(${rows}, minmax(112px, 1fr))`,
            gridAutoFlow: 'row dense',
          }}
        >
          {normalizedBlocks.map((block, index) => {
            const cSpan = Math.min(cols, Math.max(1, block.grid?.colSpan ?? 1));
            const rSpan = Math.min(rows, Math.max(1, block.grid?.rowSpan ?? 1));
            return (
              <div
                key={block.id}
                className={`flex h-full min-h-0 min-w-0 flex-col overflow-hidden rounded-[var(--nx-radius)] ${
                  readOnly
                    ? 'border border-[var(--nx-border)]/45 bg-[var(--nx-surface)]/25 p-1.5 sm:p-2'
                    : 'border border-[var(--nx-border)] bg-[var(--nx-surface)]/55 p-1.5 sm:p-2'
                }`}
                style={{
                  gridColumn: cSpan > 1 ? `span ${cSpan} / span ${cSpan}` : undefined,
                  gridRow: rSpan > 1 ? `span ${rSpan} / span ${rSpan}` : undefined,
                }}
              >
                {!readOnly && (
                  <div className="mb-1.5 flex shrink-0 flex-wrap items-center justify-between gap-1 border-b border-[var(--nx-border)]/70 pb-1 text-[11px]">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onMoveBlock(index, -1)}
                        disabled={index === 0}
                        aria-label="Move cell earlier"
                        className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded border border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text-muted)] disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onMoveBlock(index, 1)}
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
                      {rows > 1 && (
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
                      <button
                        type="button"
                        onClick={() => onDeleteBlock(block.id)}
                        aria-label="Delete block"
                        className="ml-1 min-h-[34px] min-w-[34px] flex items-center justify-center rounded text-[var(--nx-text-muted)] hover:bg-red-50 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto overflow-x-hidden">
                  {renderBlock(block, index)}
                </div>
              </div>
            );
          })}

          {/* Open slots in Edit mode let user quickly fill remaining cells */}
          {!readOnly &&
            Array.from({ length: emptySlotCount }).map((_, idx) => (
              <div
                key={`empty-cell-${idx}`}
                className="flex h-full min-h-[88px] min-w-0 flex-col items-center justify-center gap-1.5 rounded-[var(--nx-radius)] border border-dashed border-[var(--nx-border)] bg-[var(--nx-bg)]/35 p-2 text-center"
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
            ))}
        </div>
      </div>
    </div>
  );
};
