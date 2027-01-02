import React, { useCallback, useEffect, useRef, useState } from 'react';
import { triggerHaptic } from './utils';

const PIN_PREVIEW_STORAGE_KEY = 'tukro.studio.pinPreview.v1';
const PIN_PREVIEW_EVENT = 'tukro-studio-pin-preview-change';

export function useStudioPinPreview(): [boolean, () => void] {
  const [pinned, setPinned] = useState<boolean>(() => {
    try {
      const raw = localStorage.getItem(PIN_PREVIEW_STORAGE_KEY);
      return raw !== 'false';
    } catch {
      return true;
    }
  });

  useEffect(() => {
    const sync = () => {
      try {
        const raw = localStorage.getItem(PIN_PREVIEW_STORAGE_KEY);
        setPinned(raw !== 'false');
      } catch {
        // Ignore storage errors
      }
    };
    window.addEventListener(PIN_PREVIEW_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(PIN_PREVIEW_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const toggle = useCallback(() => {
    triggerHaptic('tap');
    setPinned((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(PIN_PREVIEW_STORAGE_KEY, next ? 'true' : 'false');
      } catch {
        // Ignore storage errors
      }
      window.dispatchEvent(new Event(PIN_PREVIEW_EVENT));
      return next;
    });
  }, []);

  return [pinned, toggle];
}

interface StudioSliderProps {
  id?: string;
  min: number;
  max: number;
  step?: number;
  value: number;
  onChange: (value: number) => void;
  onCommit?: (value: number) => void;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  valueText?: string;
  className?: string;
}

function snapToStep(raw: number, min: number, max: number, step: number): number {
  const clamped = Math.min(max, Math.max(min, raw));
  const safeStep = step > 0 ? step : 1;
  const stepsFromMin = Math.round((clamped - min) / safeStep);
  const decimals = (safeStep.toString().split('.')[1] ?? '').length;
  const stepped = min + stepsFromMin * safeStep;
  const rounded = Number(stepped.toFixed(decimals));
  return Math.min(max, Math.max(min, rounded));
}

export const StudioSlider: React.FC<StudioSliderProps> = ({
  id,
  min,
  max,
  step = 1,
  value,
  onChange,
  onCommit,
  ariaLabel,
  ariaLabelledBy,
  valueText,
  className = '',
}) => {
  const trackRef = useRef<HTMLDivElement>(null);
  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startValue: number;
    trackWidth: number;
    lastValue: number;
  } | null>(null);
  const [dragging, setDragging] = useState(false);

  const span = max - min;
  const clampedValue = Math.min(max, Math.max(min, value));
  const pct = span > 0 ? ((clampedValue - min) / span) * 100 : 0;

  const commitValue = useCallback(
    (next: number) => {
      onCommit?.(next);
    },
    [onCommit],
  );

  const handleThumbPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const track = trackRef.current;
    if (!track) return;
    const rect = track.getBoundingClientRect();
    if (rect.width <= 0) return;

    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);

    dragStateRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startValue: clampedValue,
      trackWidth: rect.width,
      lastValue: clampedValue,
    };
    setDragging(true);
    triggerHaptic('tick');
  };

  const handleThumbPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId || span <= 0) return;
    e.stopPropagation();

    const dx = e.clientX - drag.startX;
    const rawNext = drag.startValue + (dx / drag.trackWidth) * span;
    const next = snapToStep(rawNext, min, max, step);
    if (next !== drag.lastValue) {
      drag.lastValue = next;
      onChange(next);
    }
  };

  const endThumbDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    e.stopPropagation();
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const finalVal = drag.lastValue;
    dragStateRef.current = null;
    setDragging(false);
    commitValue(finalVal);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const safeStep = step > 0 ? step : 1;
    const bigStep = Math.max(safeStep, snapToStep(min + span / 10, min, max, safeStep) - min);
    let next: number | null = null;

    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      next = snapToStep(clampedValue + safeStep, min, max, safeStep);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      next = snapToStep(clampedValue - safeStep, min, max, safeStep);
    } else if (e.key === 'PageUp') {
      next = snapToStep(clampedValue + bigStep, min, max, safeStep);
    } else if (e.key === 'PageDown') {
      next = snapToStep(clampedValue - bigStep, min, max, safeStep);
    } else if (e.key === 'Home') {
      next = min;
    } else if (e.key === 'End') {
      next = max;
    }

    if (next !== null) {
      e.preventDefault();
      if (next !== clampedValue) {
        onChange(next);
        commitValue(next);
      }
    }
  };

  return (
    <div className={`px-2 select-none touch-pan-y ${className}`}>
      <div
        ref={trackRef}
        className="relative flex h-9 w-full items-center touch-pan-y"
      >
        {/* Visual Track: ignores taps & lets vertical page scrolling pass through */}
        <div
          aria-hidden="true"
          className="pointer-events-none relative h-2 w-full overflow-hidden rounded-full bg-[var(--nx-surface-alt)]"
        >
          <div
            className="h-full rounded-full bg-[var(--nx-accent)] transition-[width] duration-75 ease-out"
            style={{
              width: `${pct}%`,
              transitionDuration: dragging ? '0ms' : '75ms',
            }}
          />
        </div>

        {/* Thumb Button: ONLY dragging this 44x44 handle adjusts the value */}
        <div
          id={id}
          role="slider"
          tabIndex={0}
          aria-label={ariaLabel}
          aria-labelledby={ariaLabelledBy}
          aria-valuemin={min}
          aria-valuemax={max}
          aria-valuenow={clampedValue}
          aria-valuetext={valueText}
          onPointerDown={handleThumbPointerDown}
          onPointerMove={handleThumbPointerMove}
          onPointerUp={endThumbDrag}
          onPointerCancel={endThumbDrag}
          onKeyDown={handleKeyDown}
          style={{
            left: `${pct}%`,
            touchAction: 'none',
          }}
          className="group/thumb absolute top-1/2 flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 cursor-grab items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-[var(--nx-accent)] active:cursor-grabbing"
        >
          <span
            aria-hidden="true"
            className={`pointer-events-none block h-5 w-5 rounded-full border-2 border-[var(--nx-surface)] bg-[var(--nx-accent)] shadow-sm transition-transform duration-150 ${
              dragging
                ? 'scale-125 ring-4 ring-[var(--nx-accent)]/25'
                : 'group-hover/thumb:scale-110'
            }`}
          />
        </div>
      </div>
    </div>
  );
};
