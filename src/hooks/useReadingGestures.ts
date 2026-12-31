import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReadingGestureActionId, ReadingGesturesConfig } from '../types/settings';
import { READING_GESTURE_ACTION_META } from '../core/constants';
import { triggerHaptic } from '../core/haptics';

interface UseReadingGesturesOptions {
  enabled: boolean;
  config: ReadingGesturesConfig;
  canExecute?: (action: ReadingGestureActionId) => boolean;
  onAction: (action: ReadingGestureActionId) => void;
}

export interface ReadingGestureHud {
  label: string;
  kind: 'swipeLeft' | 'swipeRight' | 'pinch';
  ready: boolean;
}

const INTERACTIVE_SELECTOR =
  'input, textarea, select, button, a, [role="button"], .nx-scroll-x, pre, code, [contenteditable="true"]';

function isBlockedTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(target.closest(INTERACTIVE_SELECTOR));
}

function getTouchDistance(a: React.Touch, b: React.Touch): number {
  const dx = a.clientX - b.clientX;
  const dy = a.clientY - b.clientY;
  return Math.hypot(dx, dy);
}

/**
 * Multi-touch Reading Mode gesture controller.
 * Supports customizable Swipe Left, Swipe Right, and Two-Finger Pinch with live sensitivity.
 */
export function useReadingGestures({
  enabled,
  config,
  canExecute,
  onAction,
}: UseReadingGesturesOptions) {
  const [dragOffsetX, setDragOffsetX] = useState(0);
  const [hud, setHud] = useState<ReadingGestureHud | null>(null);
  const [flashMsg, setFlashMsg] = useState<string>('');

  const flashTimerRef = useRef<number | null>(null);
  const touchRef = useRef<{
    mode: 'idle' | 'swipe' | 'pinch' | 'blocked';
    startX: number;
    startY: number;
    startDist: number;
    lastDx: number;
    crossed: boolean;
    pinchFired: boolean;
  }>({
    mode: 'idle',
    startX: 0,
    startY: 0,
    startDist: 0,
    lastDx: 0,
    crossed: false,
    pinchFired: false,
  });

  const sensitivity = Math.max(0.4, Math.min(1.6, config.sensitivity || 1));
  const swipeThreshold = Math.round(78 * sensitivity); // ~31px gentle → ~125px firm
  const pinchThreshold = Math.round(52 * sensitivity); // ~21px gentle → ~83px firm

  const showFlash = useCallback((text: string) => {
    setFlashMsg(text);
    if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
    flashTimerRef.current = window.setTimeout(() => {
      setFlashMsg('');
      flashTimerRef.current = null;
    }, 1100);
  }, []);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
    };
  }, []);

  const canRun = useCallback(
    (action: ReadingGestureActionId) => {
      if (action === 'none') return false;
      if (canExecute) return canExecute(action);
      return true;
    },
    [canExecute],
  );

  const resetVisuals = useCallback(() => {
    setDragOffsetX(0);
    setHud(null);
    touchRef.current = {
      mode: 'idle',
      startX: 0,
      startY: 0,
      startDist: 0,
      lastDx: 0,
      crossed: false,
      pinchFired: false,
    };
  }, []);

  const onTouchStart = useCallback(
    (e: React.TouchEvent<HTMLElement>) => {
      if (!enabled || !config.enabled) return;

      // Two-finger pinch detection
      if (e.touches.length === 2) {
        if (!config.pinch.enabled || !canRun(config.pinch.action)) {
          touchRef.current.mode = 'blocked';
          return;
        }
        const dist = getTouchDistance(e.touches[0], e.touches[1]);
        touchRef.current = {
          mode: 'pinch',
          startX: 0,
          startY: 0,
          startDist: dist,
          lastDx: 0,
          crossed: false,
          pinchFired: false,
        };
        setDragOffsetX(0);
        return;
      }

      if (e.touches.length !== 1) return;

      // Skip if user is selecting text or touching an interactive control / horizontal scroller
      const selection = typeof window !== 'undefined' ? window.getSelection() : null;
      if ((selection && selection.toString().length > 0) || isBlockedTarget(e.target)) {
        touchRef.current.mode = 'blocked';
        return;
      }

      const t = e.touches[0];
      touchRef.current = {
        mode: 'idle',
        startX: t.clientX,
        startY: t.clientY,
        startDist: 0,
        lastDx: 0,
        crossed: false,
        pinchFired: false,
      };
    },
    [canRun, config.enabled, config.pinch.action, config.pinch.enabled, enabled],
  );

  const onTouchMove = useCallback(
    (e: React.TouchEvent<HTMLElement>) => {
      if (!enabled || !config.enabled) return;
      const st = touchRef.current;
      if (st.mode === 'blocked') return;

      // Promote to pinch seamlessly if a second finger lands mid-gesture
      if (e.touches.length === 2) {
        if (!config.pinch.enabled || !canRun(config.pinch.action)) {
          st.mode = 'blocked';
          setHud(null);
          setDragOffsetX(0);
          return;
        }
        const dist = getTouchDistance(e.touches[0], e.touches[1]);
        if (st.mode !== 'pinch') {
          st.mode = 'pinch';
          st.startDist = dist;
          st.pinchFired = false;
          setDragOffsetX(0);
          return;
        }
        if (st.pinchFired) return;

        const delta = Math.abs(dist - st.startDist);
        const ready = delta >= pinchThreshold;
        if (config.showHints && delta > 14) {
          setHud({
            label: READING_GESTURE_ACTION_META[config.pinch.action].shortLabel,
            kind: 'pinch',
            ready,
          });
        }
        if (ready) {
          st.pinchFired = true;
          triggerHaptic('snap');
          const action = config.pinch.action;
          resetVisuals();
          showFlash(READING_GESTURE_ACTION_META[action].shortLabel);
          onAction(action);
        }
        return;
      }

      if (e.touches.length !== 1 || st.mode === 'pinch') return;
      const t = e.touches[0];
      const dx = t.clientX - st.startX;
      const dy = t.clientY - st.startY;

      if (st.mode === 'idle') {
        if (Math.abs(dx) < 12 && Math.abs(dy) < 12) return;
        // Abort cleanly when scrolling vertically
        if (Math.abs(dy) >= Math.abs(dx) * 0.9) {
          st.mode = 'blocked';
          return;
        }
        const binding = dx < 0 ? config.swipeLeft : config.swipeRight;
        if (!binding.enabled || binding.action === 'none') {
          st.mode = 'blocked';
          return;
        }
        st.mode = 'swipe';
      }

      if (st.mode !== 'swipe') return;
      st.lastDx = dx;
      const isLeft = dx < 0;
      const binding = isLeft ? config.swipeLeft : config.swipeRight;
      const runnable = binding.enabled && canRun(binding.action);
      const absDx = Math.abs(dx);
      const ready = runnable && absDx >= swipeThreshold;

      // Apply subtle rubber-band offset so swipe feels tactile without moving the whole layout offscreen
      const resisted = runnable
        ? Math.sign(dx) * Math.min(absDx * 0.34, 48)
        : Math.sign(dx) * Math.min(absDx * 0.12, 14);
      setDragOffsetX(resisted);

      if (ready && !st.crossed) {
        st.crossed = true;
        triggerHaptic('tick');
      } else if (!ready && st.crossed) {
        st.crossed = false;
      }

      if (config.showHints && absDx > 16) {
        setHud({
          label: runnable
            ? READING_GESTURE_ACTION_META[binding.action].shortLabel
            : isLeft
              ? 'No next note'
              : 'No previous note',
          kind: isLeft ? 'swipeLeft' : 'swipeRight',
          ready,
        });
      }
    },
    [
      canRun,
      config.enabled,
      config.pinch.action,
      config.pinch.enabled,
      config.showHints,
      config.swipeLeft,
      config.swipeRight,
      enabled,
      onAction,
      pinchThreshold,
      resetVisuals,
      showFlash,
      swipeThreshold,
    ],
  );

  const onTouchEnd = useCallback(() => {
    const st = touchRef.current;
    if (st.mode === 'swipe') {
      const dx = st.lastDx;
      const isLeft = dx < 0;
      const binding = isLeft ? config.swipeLeft : config.swipeRight;
      if (Math.abs(dx) >= swipeThreshold && binding.enabled && canRun(binding.action)) {
        triggerHaptic('snap');
        const action = binding.action;
        resetVisuals();
        showFlash(READING_GESTURE_ACTION_META[action].shortLabel);
        onAction(action);
        return;
      }
    }
    resetVisuals();
  }, [canRun, config.swipeLeft, config.swipeRight, onAction, resetVisuals, showFlash, swipeThreshold]);

  return {
    dragOffsetX,
    hud,
    flashMsg,
    gestureHandlers: {
      onTouchStart,
      onTouchMove,
      onTouchEnd,
      onTouchCancel: onTouchEnd,
    },
  };
}
