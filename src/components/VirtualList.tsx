import React, { useEffect, useMemo, useRef, useState } from 'react';

interface VirtualListProps<T> {
  items: T[];
  estimateRowHeight: number;
  overscan?: number;
  gap?: number;
  keyExtractor: (item: T, index: number) => string;
  renderRow: (item: T, index: number) => React.ReactNode;
  className?: string;
}

/**
 * Zero-dependency windowing virtualizer for long note lists.
 * Uses document scroll position so headers and natural page flow work smoothly on desktop and mobile.
 */
export function VirtualList<T>({
  items,
  estimateRowHeight,
  overscan = 5,
  gap = 8,
  keyExtractor,
  renderRow,
  className = '',
}: VirtualListProps<T>) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [viewport, setViewport] = useState({ start: 0, end: 24 });

  const stride = Math.max(24, estimateRowHeight + gap);
  const totalHeight = Math.max(0, items.length * stride - (items.length > 0 ? gap : 0));

  // For small lists (< 30 rows), render directly to keep layout height exact without fixed offsets.
  const useVirtual = items.length >= 30;

  useEffect(() => {
    if (!useVirtual) return;

    let rafId = 0;
    const recalc = () => {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const winH = window.innerHeight || 800;
      const visibleTop = Math.max(0, -rect.top);
      const visibleBottom = Math.max(0, winH - rect.top);
      const start = Math.max(0, Math.floor(visibleTop / stride) - overscan);
      const end = Math.min(items.length, Math.ceil(visibleBottom / stride) + overscan);
      setViewport((prev) => (prev.start === start && prev.end === end ? prev : { start, end }));
    };

    const schedule = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(recalc);
    };

    recalc();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, [items.length, overscan, stride, useVirtual]);

  const visibleSlice = useMemo(() => {
    if (!useVirtual) return { start: 0, list: items };
    return { start: viewport.start, list: items.slice(viewport.start, viewport.end) };
  }, [items, useVirtual, viewport.end, viewport.start]);

  if (!useVirtual) {
    return (
      <div className={className} style={{ display: 'flex', flexDirection: 'column', gap }}>
        {items.map((item, idx) => (
          <div key={keyExtractor(item, idx)}>{renderRow(item, idx)}</div>
        ))}
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={className}
      style={{ position: 'relative', height: totalHeight, width: '100%' }}
    >
      {visibleSlice.list.map((item, localIdx) => {
        const index = visibleSlice.start + localIdx;
        return (
          <div
            key={keyExtractor(item, index)}
            style={{
              position: 'absolute',
              top: index * stride,
              left: 0,
              right: 0,
              minHeight: estimateRowHeight,
              touchAction: 'pan-y',
            }}
          >
            {renderRow(item, index)}
          </div>
        );
      })}
    </div>
  );
}
