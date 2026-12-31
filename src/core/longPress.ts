import { useCallback, useEffect, useRef, useState } from 'react';
import type React from 'react';

interface LongPressOptions {
  enabled: boolean;
  delayMs?: number;
  onLongPress: () => void;
}

/**
 * Returns pointer handlers that trigger `onLongPress` when held for `delayMs`
 * without moving >8px or starting inside nested action buttons/controls.
 */
export function useLongPress({ enabled, delayMs = 440, onLongPress }: LongPressOptions) {
  const [pressing, setPressing] = useState(false);
  const timerRef = useRef<number | null>(null);
  const startRef = useRef<{ x: number; y: number } | null>(null);
  const firedRef = useRef(false);

  const clear = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    startRef.current = null;
    setPressing(false);
  }, []);

  useEffect(() => () => clear(), [clear]);

  const onPointerDown = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      if (!enabled) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;

      const target = e.target as HTMLElement | null;
      if (target?.closest('button, a, select, input[type="range"], input[type="color"]')) {
        return;
      }

      clear();
      firedRef.current = false;
      startRef.current = { x: e.clientX, y: e.clientY };
      setPressing(true);

      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        startRef.current = null;
        firedRef.current = true;
        setPressing(false);
        if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
          document.activeElement.blur();
        }
        onLongPress();
        window.setTimeout(() => {
          firedRef.current = false;
        }, 300);
      }, delayMs);
    },
    [clear, delayMs, enabled, onLongPress],
  );

  const onPointerMove = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      const start = startRef.current;
      if (!start) return;
      if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 8) {
        clear();
      }
    },
    [clear],
  );

  const onPointerUp = useCallback(() => {
    clear();
  }, [clear]);

  const onPointerCancel = useCallback(() => {
    clear();
  }, [clear]);

  const onClickCapture = useCallback((e: React.MouseEvent<HTMLElement>) => {
    if (firedRef.current) {
      firedRef.current = false;
      e.preventDefault();
      e.stopPropagation();
    }
  }, []);

  return {
    pressing,
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel,
      onClickCapture,
    },
  };
}
