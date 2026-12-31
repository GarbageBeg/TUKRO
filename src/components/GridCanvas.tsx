import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  GripVertical,
  LayoutGrid,
  Magnet,
  Maximize2,
  Trash2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { NoteBlock } from '../types/document';
import {
  autoArrangeCanvas,
  CANVAS_MAX_WIDTH_PX,
  CANVAS_MIN_WIDTH_PX,
  CANVAS_SNAP_PX,
  ensureCanvasLayout,
  snapPx,
} from '../core/gridLayout';

export const CANVAS_MIN_ZOOM = 0.5;
export const CANVAS_MAX_ZOOM = 2.0;

function clampZoom(z: number): number {
  return Math.round(Math.min(CANVAS_MAX_ZOOM, Math.max(CANVAS_MIN_ZOOM, z)) * 100) / 100;
}

interface GridCanvasProps {
  blocks: NoteBlock[];
  readOnly: boolean;
  initialZoom?: number;
  onZoomChange?: (zoom: number | undefined) => void;
  onLayoutChange: (nextBlocks: NoteBlock[]) => void;
  onDeleteBlock: (blockId: string) => void;
  renderBlock: (block: NoteBlock, index: number) => React.ReactNode;
}

interface DragState {
  mode: 'move' | 'resize';
  blockId: string;
  startX: number;
  startY: number;
  originX: number;
  originY: number;
  originW: number;
  liveX: number;
  liveY: number;
  liveW: number;
}

/**
 * Polished free-position X/Y snap-to-grid canvas board with Zoom In / Zoom Out
 * (toolbar buttons + Fit, two-finger touch pinch-zoom, and Ctrl/Cmd + scroll wheel).
 */
export const GridCanvas: React.FC<GridCanvasProps> = ({
  blocks,
  readOnly,
  initialZoom = 1,
  onZoomChange,
  onLayoutChange,
  onDeleteBlock,
  renderBlock,
}) => {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [boardViewport, setBoardViewport] = useState({ w: 640, h: 460 });
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [autoFit, setAutoFit] = useState<boolean>(() => initialZoom === undefined);
  const [zoom, setZoom] = useState<number>(() => clampZoom(initialZoom ?? 1));
  const [drag, setDrag] = useState<DragState | null>(null);
  const [activeZId, setActiveZId] = useState<string | null>(null);
  const [measuredHeights, setMeasuredHeights] = useState<Record<string, number>>({});
  const dragRef = useRef<DragState | null>(null);
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const itemRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  // Pinch-zoom touch tracker
  const activeTouchesRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStartRef = useRef<{ dist: number; zoom: number } | null>(null);

  const commitZoom = useCallback(
    (next: number) => {
      const clamped = clampZoom(next);
      setAutoFit(false);
      setZoom(clamped);
      zoomRef.current = clamped;
      onZoomChange?.(clamped);
    },
    [onZoomChange],
  );

  useEffect(() => {
    if (initialZoom === undefined) {
      setAutoFit(true);
    } else {
      setAutoFit(false);
      setZoom(clampZoom(initialZoom));
    }
  }, [initialZoom]);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const updateSize = (w: number, h: number) => {
      if (w > 0 && h > 0) {
        setBoardViewport((prev) =>
          Math.abs(prev.w - w) < 1 && Math.abs(prev.h - h) < 1 ? prev : { w, h },
        );
      }
    };
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect) updateSize(rect.width, rect.height);
    });
    ro.observe(el);
    const rect = el.getBoundingClientRect();
    updateSize(rect.width || 640, rect.height || 460);
    return () => ro.disconnect();
  }, []);

  // Ctrl / Cmd + scroll wheel zoom inside the canvas viewport
  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const delta = -e.deltaY * 0.0018;
      commitZoom(zoomRef.current + delta);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [commitZoom]);

  const placedBlocks = useMemo(
    () => ensureCanvasLayout(blocks, boardViewport.w),
    [blocks, boardViewport.w],
  );

  // Measure rendered heights so the scrollable board always encloses every block comfortably.
  useEffect(() => {
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      const next: Record<string, number> = {};
      itemRefs.current.forEach((node, id) => {
        next[id] = node.offsetHeight;
      });
      setMeasuredHeights(next);
    });
    itemRefs.current.forEach((node) => ro.observe(node));
    return () => ro.disconnect();
  }, [placedBlocks]);

  const contentExtent = useMemo(() => {
    if (placedBlocks.length === 0) {
      return { width: 320, height: 240 };
    }
    let maxR = 240;
    let maxB = 180;
    for (const b of placedBlocks) {
      const g = b.grid!;
      const isDragging = drag?.blockId === b.id;
      const x = isDragging ? drag.liveX : (g.x ?? 12);
      const y = isDragging ? drag.liveY : (g.y ?? 12);
      const w = isDragging ? drag.liveW : (g.width ?? 300);
      const h = measuredHeights[b.id] ?? (b.type === 'poster' ? (b.height ?? 280) + 56 : 160);
      maxR = Math.max(maxR, x + w + 20);
      maxB = Math.max(maxB, y + h + 24);
    }
    return { width: maxR, height: maxB };
  }, [drag, measuredHeights, placedBlocks]);

  const boardBounds = useMemo(
    () => ({
      width: Math.max(contentExtent.width, Math.ceil(boardViewport.w / (zoom || 1))),
      height: Math.max(contentExtent.height, Math.ceil(boardViewport.h / (zoom || 1))),
    }),
    [boardViewport.h, boardViewport.w, contentExtent.height, contentExtent.width, zoom],
  );

  const computeFitZoom = useCallback(() => {
    if (placedBlocks.length === 0) return 1;
    const fitX = (boardViewport.w - 12) / contentExtent.width;
    const fitY = (boardViewport.h - 12) / contentExtent.height;
    return clampZoom(Math.min(1, fitX, fitY));
  }, [boardViewport.h, boardViewport.w, contentExtent.height, contentExtent.width, placedBlocks.length]);

  useEffect(() => {
    if (!autoFit || drag) return;
    const fitZ = computeFitZoom();
    setZoom(fitZ);
    zoomRef.current = fitZ;
  }, [autoFit, computeFitZoom, drag]);

  const handleFitZoom = () => {
    const fitZ = computeFitZoom();
    setAutoFit(true);
    setZoom(fitZ);
    zoomRef.current = fitZ;
    onZoomChange?.(undefined);
  };

  // Two-finger pinch-zoom handlers on the scroller container
  const onStageTouchPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'touch') return;
    activeTouchesRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (activeTouchesRef.current.size === 2) {
      const pts = Array.from(activeTouchesRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      if (dist > 10) {
        pinchStartRef.current = { dist, zoom: zoomRef.current };
      }
    }
  };

  const onStageTouchPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'touch') return;
    if (!activeTouchesRef.current.has(e.pointerId)) return;
    activeTouchesRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (activeTouchesRef.current.size === 2 && pinchStartRef.current) {
      const pts = Array.from(activeTouchesRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      if (pinchStartRef.current.dist > 0) {
        const ratio = dist / pinchStartRef.current.dist;
        commitZoom(pinchStartRef.current.zoom * ratio);
      }
    }
  };

  const onStageTouchPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'touch') return;
    activeTouchesRef.current.delete(e.pointerId);
    if (activeTouchesRef.current.size < 2) {
      pinchStartRef.current = null;
    }
  };

  const beginPointer =
    (mode: 'move' | 'resize', block: NoteBlock) => (e: React.PointerEvent<HTMLButtonElement>) => {
      if (readOnly) return;
      e.preventDefault();
      e.stopPropagation();
      const g = block.grid!;
      const st: DragState = {
        mode,
        blockId: block.id,
        startX: e.clientX,
        startY: e.clientY,
        originX: g.x ?? 12,
        originY: g.y ?? 12,
        originW: g.width ?? 300,
        liveX: g.x ?? 12,
        liveY: g.y ?? 12,
        liveW: g.width ?? 300,
      };
      dragRef.current = st;
      setActiveZId(block.id);
      setDrag(st);
      e.currentTarget.setPointerCapture(e.pointerId);
    };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const st = dragRef.current;
    if (!st) return;
    e.preventDefault();
    const curZoom = zoomRef.current || 1;
    const dx = (e.clientX - st.startX) / curZoom;
    const dy = (e.clientY - st.startY) / curZoom;
    let updated: DragState;
    if (st.mode === 'move') {
      const nextX = snapPx(Math.max(0, st.originX + dx), snapEnabled);
      const nextY = snapPx(Math.max(0, st.originY + dy), snapEnabled);
      updated = { ...st, liveX: nextX, liveY: nextY };
    } else {
      const nextW = Math.min(
        CANVAS_MAX_WIDTH_PX,
        Math.max(CANVAS_MIN_WIDTH_PX, snapPx(st.originW + dx, snapEnabled)),
      );
      updated = { ...st, liveW: nextW };
    }
    dragRef.current = updated;
    setDrag(updated);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const st = dragRef.current;
    if (!st) return;
    dragRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const changed =
      st.liveX !== st.originX || st.liveY !== st.originY || st.liveW !== st.originW;
    setDrag(null);
    if (changed) {
      const nextBlocks = placedBlocks.map((b) => {
        if (b.id !== st.blockId) return b;
        return {
          ...b,
          grid: {
            ...b.grid!,
            x: st.liveX,
            y: st.liveY,
            width: st.liveW,
          },
        };
      });
      onLayoutChange(nextBlocks);
    }
  };

  const blockLabel = (type: NoteBlock['type']) => {
    if (type === 'poster') return 'Poster';
    if (type === 'box') return 'Box';
    if (type === 'image') return 'Image';
    return 'Text';
  };

  const scaledContentW = Math.round(contentExtent.width * zoom);
  const scaledContentH = Math.round(contentExtent.height * zoom);
  const zoomPct = Math.round(zoom * 100);

  return (
    <div className="flex min-h-0 w-full flex-1 flex-col gap-2.5">
      {/* Polished Canvas Controls Bar */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)]/95 px-3 py-2 text-xs shadow-sm">
        <div className="flex flex-wrap items-center gap-1.5">
          {!readOnly && (
            <>
              <button
                type="button"
                onClick={() => setSnapEnabled((v) => !v)}
                aria-pressed={snapEnabled}
                className={`nx-press inline-flex min-h-[38px] items-center gap-1.5 rounded-md border px-2.5 font-medium whitespace-nowrap cursor-pointer ${
                  snapEnabled
                    ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                    : 'border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text-muted)]'
                }`}
              >
                <Magnet className="h-3.5 w-3.5" aria-hidden="true" />
                Snap {snapEnabled ? `${CANVAS_SNAP_PX}px` : 'Off'}
              </button>
              <button
                type="button"
                onClick={() => onLayoutChange(autoArrangeCanvas(placedBlocks, boardViewport.w))}
                className="nx-press inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 font-medium text-[var(--nx-text)] hover:border-[var(--nx-accent)] whitespace-nowrap cursor-pointer"
              >
                <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                Auto-arrange
              </button>
            </>
          )}
          {readOnly && (
            <span className="text-[11px] font-medium text-[var(--nx-text-muted)]">
              Canvas zoom · Pinch or Ctrl+Scroll
            </span>
          )}
        </div>

        {/* Zoom Controls */}
        <div className="flex items-center gap-1" role="group" aria-label="Canvas zoom controls">
          <button
            type="button"
            onClick={() => commitZoom(zoom - 0.15)}
            disabled={zoom <= CANVAS_MIN_ZOOM}
            aria-label="Zoom out"
            title="Zoom out"
            className="nx-press min-h-[38px] min-w-[38px] flex items-center justify-center rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)] disabled:opacity-35 cursor-pointer"
          >
            <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => commitZoom(1)}
            title="Reset zoom to 100%"
            aria-label={`Canvas zoom ${zoomPct} percent. Tap to reset to 100%`}
            className="nx-press min-h-[38px] min-w-[56px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2 font-mono text-xs font-semibold tabular-nums text-[var(--nx-text)] cursor-pointer"
          >
            {zoomPct}%
          </button>

          <button
            type="button"
            onClick={() => commitZoom(zoom + 0.15)}
            disabled={zoom >= CANVAS_MAX_ZOOM}
            aria-label="Zoom in"
            title="Zoom in"
            className="nx-press min-h-[38px] min-w-[38px] flex items-center justify-center rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)] disabled:opacity-35 cursor-pointer"
          >
            <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={handleFitZoom}
            aria-pressed={autoFit}
            title="Fit blocks to screen width & height"
            aria-label="Fit canvas to screen"
            className={`nx-press inline-flex min-h-[38px] items-center gap-1 rounded-md border px-2.5 text-xs font-medium cursor-pointer ${
              autoFit
                ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                : 'border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)] hover:border-[var(--nx-accent)]'
            }`}
          >
            <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
            Fit
          </button>
        </div>
      </div>

      {/* Scrollable + Pinchable Free-Position X/Y Board */}
      <div
        ref={scrollerRef}
        onPointerDown={onStageTouchPointerDown}
        onPointerMove={onStageTouchPointerMove}
        onPointerUp={onStageTouchPointerUp}
        onPointerCancel={onStageTouchPointerUp}
        className={`relative min-h-[260px] w-full flex-1 overflow-auto rounded-[var(--nx-radius)] ${
          readOnly
            ? 'border border-[var(--nx-border)]/60 bg-[var(--nx-bg)]/20'
            : 'border border-[var(--nx-border)] bg-[var(--nx-bg)]/55 shadow-inner'
        }`}
        style={{
          touchAction: activeTouchesRef.current.size >= 2 ? 'none' : 'pan-x pan-y',
        }}
      >
        {/* Scaled outer footprint so scrollbars match zoom cleanly */}
        <div
          className="relative overflow-hidden"
          style={{
            width: scaledContentW <= boardViewport.w ? '100%' : scaledContentW,
            height: scaledContentH <= boardViewport.h ? '100%' : scaledContentH,
          }}
        >
          <div
            className="relative origin-top-left"
            style={{
              width: boardBounds.width,
              height: boardBounds.height,
              transform: `scale(${zoom})`,
              transformOrigin: '0 0',
              backgroundImage:
                !readOnly && snapEnabled
                  ? `radial-gradient(circle, color-mix(in srgb, var(--nx-text-muted) 32%, transparent) 1.1px, transparent 1.1px)`
                  : undefined,
              backgroundSize: `${CANVAS_SNAP_PX}px ${CANVAS_SNAP_PX}px`,
            }}
          >
            {placedBlocks.map((block, index) => {
              const g = block.grid!;
              const isDragging = drag?.blockId === block.id;
              const isActive = activeZId === block.id;
              const x = isDragging ? drag.liveX : (g.x ?? 12);
              const y = isDragging ? drag.liveY : (g.y ?? 12);
              const w = isDragging ? drag.liveW : (g.width ?? 300);
              const zIndex = isDragging ? 40 : isActive ? 25 : 10 + index;

              return (
                <div
                  key={block.id}
                  ref={(el) => {
                    if (el) itemRefs.current.set(block.id, el);
                    else itemRefs.current.delete(block.id);
                  }}
                  onPointerDown={() => setActiveZId(block.id)}
                  className={`absolute rounded-[var(--nx-radius)] ${
                    isDragging
                      ? 'ring-2 ring-[var(--nx-accent)] shadow-2xl'
                      : isActive && !readOnly
                        ? 'ring-1 ring-[var(--nx-accent)]/50'
                        : ''
                  }`}
                  style={{
                    transform: `translate3d(${x}px, ${y}px, 0)`,
                    width: w,
                    zIndex,
                    transition: isDragging ? 'none' : 'transform 120ms ease-out',
                  }}
                >
                  {!readOnly && (
                    <div className="mb-1 flex items-center justify-between gap-1 rounded-[calc(var(--nx-radius)-4px)] border border-[var(--nx-border)] bg-[var(--nx-surface)]/95 px-1.5 py-0.5 shadow-sm">
                      <button
                        type="button"
                        onPointerDown={beginPointer('move', block)}
                        onPointerMove={handlePointerMove}
                        onPointerUp={handlePointerUp}
                        onPointerCancel={handlePointerUp}
                        aria-label={`Drag ${blockLabel(block.type)} to move on canvas`}
                        title="Drag to move anywhere"
                        className="inline-flex min-h-[40px] flex-1 items-center gap-1 rounded px-1 text-xs font-medium text-[var(--nx-text-muted)] hover:text-[var(--nx-text)] cursor-grab active:cursor-grabbing select-none"
                        style={{ touchAction: 'none' }}
                      >
                        <GripVertical className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span className="truncate">{blockLabel(block.type)}</span>
                        <span className="ml-auto font-mono text-[11px] opacity-70 tabular-nums">
                          {x}, {y}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onDeleteBlock(block.id)}
                        aria-label="Delete block"
                        className="min-h-[40px] min-w-[40px] shrink-0 flex items-center justify-center rounded text-[var(--nx-text-muted)] hover:bg-red-50 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}

                  <div className="min-w-0">{renderBlock(block, index)}</div>

                  {/* Bottom-right Width Resize Grip (Edit mode only) */}
                  {!readOnly && (
                    <button
                      type="button"
                      onPointerDown={beginPointer('resize', block)}
                      onPointerMove={handlePointerMove}
                      onPointerUp={handlePointerUp}
                      onPointerCancel={handlePointerUp}
                      aria-label="Drag corner to resize width"
                      title="Drag corner to resize width"
                      className="absolute -bottom-2.5 -right-2.5 z-30 flex h-8 w-8 items-center justify-center rounded-full border border-[var(--nx-border)] bg-[var(--nx-surface)] text-[var(--nx-text-muted)] shadow-sm opacity-90 hover:opacity-100 cursor-ew-resize select-none"
                      style={{ touchAction: 'none' }}
                    >
                      <svg width="11" height="11" viewBox="0 0 11 11" fill="none" aria-hidden="true">
                        <path
                          d="M9.5 2.5L2.5 9.5M9.5 6.5L6.5 9.5"
                          stroke="currentColor"
                          strokeWidth="1.5"
                          strokeLinecap="round"
                        />
                      </svg>
                    </button>
                  )}

                  {isDragging && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute -top-7 left-0 rounded bg-black/75 px-2 py-0.5 font-mono text-[11px] tabular-nums text-white"
                    >
                      {drag.mode === 'move' ? `X ${x} · Y ${y}` : `W ${w}px`}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
