import React, { useRef, useState } from 'react';
import { GripHorizontal, RotateCcw } from 'lucide-react';

export interface ResizableSize {
  height?: number;
  widthPct?: number;
}

interface ResizableBoxProps {
  height: number;
  widthPct?: number;
  minHeight?: number;
  maxHeight?: number;
  minWidthPct?: number;
  maxWidthPct?: number;
  resizable?: boolean;
  showReset?: boolean;
  onResizeCommit: (next: { height: number; widthPct: number }) => void;
  onReset?: () => void;
  className?: string;
  children: (live: { height: number; widthPct: number; dragging: boolean }) => React.ReactNode;
}

/**
 * Touch- and mouse-friendly resize wrapper with bottom (height) and
 * bottom-right corner (width + height) pointer-capture drag handles.
 */
export const ResizableBox: React.FC<ResizableBoxProps> = ({
  height,
  widthPct = 100,
  minHeight = 120,
  maxHeight = 760,
  minWidthPct = 48,
  maxWidthPct = 100,
  resizable = true,
  showReset = false,
  onResizeCommit,
  onReset,
  className = '',
  children,
}) => {
  const outerRef = useRef<HTMLDivElement>(null);
  const [liveHeight, setLiveHeight] = useState<number | null>(null);
  const [liveWidthPct, setLiveWidthPct] = useState<number | null>(null);
  const latestSizeRef = useRef<{ height: number; widthPct: number }>({ height, widthPct });
  const dragRef = useRef<{
    mode: 'height' | 'both';
    startX: number;
    startY: number;
    startHeight: number;
    startWidthPx: number;
    parentWidthPx: number;
  } | null>(null);

  const curHeight = liveHeight ?? height;
  const curWidthPct = liveWidthPct ?? widthPct;
  const dragging = liveHeight !== null || liveWidthPct !== null;

  const clampH = (v: number) => Math.round(Math.min(maxHeight, Math.max(minHeight, v)));
  const clampW = (v: number) => Math.round(Math.min(maxWidthPct, Math.max(minWidthPct, v)));

  const startDrag = (mode: 'height' | 'both') => (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!resizable) return;
    e.preventDefault();
    e.stopPropagation();
    const outer = outerRef.current;
    const parent = outer?.parentElement;
    const parentWidthPx = parent?.getBoundingClientRect().width || outer?.getBoundingClientRect().width || 600;
    const startWidthPx = outer?.getBoundingClientRect().width || parentWidthPx * (widthPct / 100);
    dragRef.current = {
      mode,
      startX: e.clientX,
      startY: e.clientY,
      startHeight: height,
      startWidthPx,
      parentWidthPx,
    };
    latestSizeRef.current = { height, widthPct };
    setLiveHeight(height);
    setLiveWidthPct(widthPct);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const st = dragRef.current;
    if (!st) return;
    e.preventDefault();
    const dy = e.clientY - st.startY;
    const nextH = clampH(st.startHeight + dy);
    let nextW = latestSizeRef.current.widthPct;
    if (st.mode === 'both') {
      const dx = e.clientX - st.startX;
      const nextWidthPx = st.startWidthPx + dx;
      nextW = clampW((nextWidthPx / Math.max(200, st.parentWidthPx)) * 100);
      setLiveWidthPct(nextW);
    }
    latestSizeRef.current = { height: nextH, widthPct: nextW };
    setLiveHeight(nextH);
  };

  const endDrag = (e: React.PointerEvent<HTMLButtonElement>) => {
    const st = dragRef.current;
    if (!st) return;
    dragRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const finalH = latestSizeRef.current.height;
    const finalW = latestSizeRef.current.widthPct;
    setLiveHeight(null);
    setLiveWidthPct(null);
    if (finalH !== height || finalW !== widthPct) {
      onResizeCommit({ height: finalH, widthPct: finalW });
    }
  };

  return (
    <div
      ref={outerRef}
      className={`relative max-w-full ${className}`}
      style={{
        width: curWidthPct < 100 ? `${curWidthPct}%` : '100%',
        transition: dragging ? 'none' : 'width 180ms ease-out',
      }}
    >
      {children({ height: curHeight, widthPct: curWidthPct, dragging })}

      {dragging && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-2 top-2 z-20 rounded bg-black/70 px-2 py-0.5 text-[11px] font-medium tabular-nums text-white"
        >
          {curWidthPct < 100 ? `${curWidthPct}% × ` : ''}
          {curHeight}px
        </div>
      )}

      {resizable && (
        <div className="relative flex h-6 items-center justify-center">
          {showReset && onReset && (
            <button
              type="button"
              onClick={onReset}
              aria-label="Reset size"
              className="absolute left-1 top-1/2 -translate-y-1/2 inline-flex min-h-[28px] items-center gap-1 rounded px-2 text-[11px] text-[var(--nx-text-muted)] hover:text-[var(--nx-text)] cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              Reset size
            </button>
          )}

          {/* Bottom edge height handle */}
          <button
            type="button"
            onPointerDown={startDrag('height')}
            onPointerMove={handleMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            aria-label="Drag to resize height"
            title="Drag to resize height"
            className="flex h-7 w-24 items-center justify-center rounded-full text-[var(--nx-text-muted)] opacity-65 hover:opacity-100 active:opacity-100 cursor-ns-resize select-none"
            style={{ touchAction: 'none' }}
          >
            <GripHorizontal className="h-4 w-4" aria-hidden="true" />
          </button>

          {/* Bottom-right corner width + height handle */}
          <button
            type="button"
            onPointerDown={startDrag('both')}
            onPointerMove={handleMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            aria-label="Drag corner to resize width and height"
            title="Drag corner to resize width and height"
            className="absolute -right-1 bottom-0 flex h-8 w-8 items-end justify-end p-1 text-[var(--nx-text-muted)] opacity-75 hover:opacity-100 active:opacity-100 cursor-nwse-resize select-none"
            style={{ touchAction: 'none' }}
          >
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
              <path d="M11 3L3 11M11 7L7 11" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </button>
        </div>
      )}
    </div>
  );
};
