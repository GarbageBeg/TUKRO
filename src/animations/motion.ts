import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type React from 'react';
import type {
  ReadingGestureActionId,
  ReadingGesturesConfig,
  ScrollAnimationStyle,
} from '../types/settings';
import { READING_GESTURE_ACTION_META } from '../editor/syntax';
import { triggerHaptic } from '../ui/utils';

export const ANIMATION_DURATION_MS: Record<
  'ultra-slow' | 'slow' | 'normal' | 'fast' | 'snappiest' | 'off',
  number
> = {
  'ultra-slow': 600,
  slow: 420,
  normal: 260,
  fast: 150,
  snappiest: 95,
  off: 0,
};

export const ANIMATION_EASING_CSS: Record<
  'ease-out' | 'smooth' | 'snappy' | 'spring' | 'gentle-spring' | 'elastic' | 'decelerate' | 'linear',
  string
> = {
  'ease-out': 'cubic-bezier(0.22, 1, 0.36, 1)',
  smooth: 'cubic-bezier(0.32, 0.72, 0, 1)',
  snappy: 'cubic-bezier(0.2, 0.9, 0.3, 1)',
  spring: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
  'gentle-spring': 'cubic-bezier(0.28, 1.24, 0.48, 1)',
  elastic: 'cubic-bezier(0.22, 1.65, 0.44, 0.98)',
  decelerate: 'cubic-bezier(0, 0, 0.2, 1)',
  linear: 'linear',
};

export const SCROLL_ANIMATION_META: {
  id: ScrollAnimationStyle;
  label: string;
  desc: string;
}[] = [
  { id: 'none', label: 'Off', desc: 'Instant static scroll' },
  { id: 'fade-rise', label: 'Fade & Rise', desc: 'Soft upward entrance' },
  { id: 'scale-reveal', label: 'Scale Reveal', desc: 'Gentle zoom-in settle' },
  { id: 'glide-sides', label: 'Side Glide', desc: 'Alternating lateral slide' },
  { id: 'editorial-tilt', label: 'Editorial Tilt', desc: 'Subtle 3D page tilt' },
  { id: 'parallax-drift', label: 'Parallax Drift', desc: 'Smooth live scroll depth' },
  { id: 'card-stack', label: 'Deck Stack', desc: 'Layered card lift settle' },
  { id: 'bounce-settle', label: 'Spring Settle', desc: 'Playful tactile overshoot' },
  { id: 'blur-soft', label: 'Soft Focus', desc: 'Gentle focus-in reveal' },
  { id: 'focus-dim', label: 'Spotlight', desc: 'Emphasizes centered items' },
  { id: 'slide-up-skew', label: 'Kinetic Skew', desc: 'Subtle slant straighten' },
  { id: 'zoom-out-settle', label: 'Pull-Back', desc: 'Gentle scale-down settle' },
  { id: 'horizon-wipe', label: 'Horizon Wipe', desc: 'Clean clip-path reveal' },
  { id: 'flip-card', label: 'Page Flip', desc: 'Perspective card unfold' },
];

// Foreground activity guard for ambient wallpaper loops
let refCount = 0;
let pauseUntil = 0;
let listenersAttached = false;

function bumpPause(ms: number): void {
  const target = performance.now() + ms;
  if (target > pauseUntil) pauseUntil = target;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

const onScroll = (): void => bumpPause(160);
const onKeyOrInput = (ev: Event): void => {
  if (isEditableTarget(ev.target)) bumpPause(340);
};
const onPointerMoveTouch = (): void => bumpPause(90);

function attachListeners(): void {
  if (listenersAttached || typeof window === 'undefined') return;
  listenersAttached = true;
  window.addEventListener('scroll', onScroll, { passive: true, capture: true });
  window.addEventListener('keydown', onKeyOrInput, { passive: true, capture: true });
  window.addEventListener('input', onKeyOrInput, { passive: true, capture: true });
  window.addEventListener('touchmove', onPointerMoveTouch, { passive: true, capture: true });
}

function detachListeners(): void {
  if (!listenersAttached || typeof window === 'undefined') return;
  listenersAttached = false;
  window.removeEventListener('scroll', onScroll, { capture: true });
  window.removeEventListener('keydown', onKeyOrInput, { capture: true });
  window.removeEventListener('input', onKeyOrInput, { capture: true });
  window.removeEventListener('touchmove', onPointerMoveTouch, { capture: true });
}

export function subscribeMotionGuard(): () => void {
  refCount += 1;
  attachListeners();
  return () => {
    refCount = Math.max(0, refCount - 1);
    if (refCount === 0) detachListeners();
  };
}

export function signalMotionPause(durationMs = 420): void {
  if (typeof performance === 'undefined') return;
  bumpPause(durationMs);
}

export function isMotionPaused(now: number): boolean {
  return document.hidden || now < pauseUntil;
}

// Scroll motion engine
const CONTINUOUS_STYLES = new Set<ScrollAnimationStyle>(['parallax-drift', 'focus-dim']);

interface UseScrollMotionOptions {
  rootRef?: RefObject<HTMLElement | null>;
  selector?: string;
  style: ScrollAnimationStyle;
  repeat?: boolean;
  performanceMode?: boolean;
  refreshKey?: string | number;
}

export function useScrollMotion({
  rootRef,
  selector = '.nx-scroll-item',
  style,
  repeat = false,
  performanceMode = false,
  refreshKey = '',
}: UseScrollMotionOptions): void {
  useEffect(() => {
    const rootEl = rootRef?.current ?? null;
    const scopeEl: ParentNode = rootEl ?? document;

    const getElements = (): HTMLElement[] =>
      Array.from(scopeEl.querySelectorAll<HTMLElement>(selector));

    if (style === 'none' || performanceMode) {
      for (const el of getElements()) {
        el.setAttribute('data-nx-inview', 'true');
        el.style.removeProperty('--nx-scroll-p');
        el.style.removeProperty('--nx-scroll-abs');
      }
      return;
    }

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches &&
      document.documentElement.getAttribute('data-respect-reduced') === 'true';

    if (prefersReduced) {
      for (const el of getElements()) {
        el.setAttribute('data-nx-inview', 'true');
        el.style.removeProperty('--nx-scroll-p');
        el.style.removeProperty('--nx-scroll-abs');
      }
      return;
    }

    const isContinuous = CONTINUOUS_STYLES.has(style);

    if (isContinuous) {
      let rafId = 0;

      const updateContinuous = () => {
        rafId = 0;
        const elements = getElements();
        const rootRect = rootEl ? rootEl.getBoundingClientRect() : null;
        const vh = rootRect ? rootRect.height : window.innerHeight || 800;
        const centerY = rootRect ? rootRect.top + vh * 0.5 : vh * 0.5;
        const normRange = Math.max(180, vh * 0.65);

        for (const el of elements) {
          el.setAttribute('data-nx-inview', 'true');
          const rect = el.getBoundingClientRect();
          if (rect.bottom < -vh * 0.5 || rect.top > (rootRect ? rootRect.bottom : vh) + vh * 0.5) {
            continue;
          }
          const elCenter = rect.top + rect.height * 0.5;
          const raw = (elCenter - centerY) / normRange;
          const clamped = Math.max(-1, Math.min(1, raw));
          el.style.setProperty('--nx-scroll-p', clamped.toFixed(3));
          el.style.setProperty('--nx-scroll-abs', Math.abs(clamped).toFixed(3));
        }
      };

      const schedule = () => {
        if (rafId !== 0) return;
        rafId = window.requestAnimationFrame(updateContinuous);
      };

      const target: EventTarget = rootEl ?? window;
      target.addEventListener('scroll', schedule, { passive: true });
      window.addEventListener('resize', schedule, { passive: true });
      updateContinuous();

      return () => {
        target.removeEventListener('scroll', schedule);
        window.removeEventListener('resize', schedule);
        if (rafId !== 0) window.cancelAnimationFrame(rafId);
        for (const el of getElements()) {
          el.style.removeProperty('--nx-scroll-p');
          el.style.removeProperty('--nx-scroll-abs');
        }
      };
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const el = entry.target as HTMLElement;
          if (entry.isIntersecting) {
            el.setAttribute('data-nx-inview', 'true');
            if (!repeat) observer.unobserve(el);
          } else if (repeat) {
            el.setAttribute('data-nx-inview', 'false');
          }
        }
      },
      {
        root: rootEl,
        threshold: 0.04,
        rootMargin: '40px 0px -12px 0px',
      },
    );

    const registerElements = () => {
      const elements = getElements();
      const rootRect = rootEl ? rootEl.getBoundingClientRect() : null;
      const topEdge = rootRect ? rootRect.top : 0;
      const bottomEdge = rootRect ? rootRect.bottom : window.innerHeight || 800;

      elements.forEach((el, idx) => {
        el.setAttribute('data-nx-side', idx % 2 === 0 ? 'left' : 'right');
        const rect = el.getBoundingClientRect();
        const isAlreadyVisible = rect.top < bottomEdge + 40 && rect.bottom > topEdge - 40;
        if (isAlreadyVisible) {
          el.setAttribute('data-nx-inview', 'true');
          if (repeat) observer.observe(el);
        } else {
          if (!el.hasAttribute('data-nx-inview')) {
            el.setAttribute('data-nx-inview', 'false');
          }
          observer.observe(el);
        }
      });
    };

    registerElements();

    let mutRafId = 0;
    const scheduleRegister = () => {
      if (mutRafId !== 0) return;
      mutRafId = window.requestAnimationFrame(() => {
        mutRafId = 0;
        registerElements();
      });
    };
    const mo = new MutationObserver(scheduleRegister);
    const observeTarget = rootEl ?? document.body;
    mo.observe(observeTarget, { childList: true, subtree: true });

    return () => {
      if (mutRafId !== 0) window.cancelAnimationFrame(mutRafId);
      observer.disconnect();
      mo.disconnect();
    };
  }, [performanceMode, refreshKey, repeat, rootRef, selector, style]);
}

// Reading Mode touch gesture controller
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
  const swipeThreshold = Math.round(78 * sensitivity);
  const pinchThreshold = Math.round(52 * sensitivity);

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

// VisualViewport keyboard offset hook for bottom editor toolbar
export function useKeyboardOffset(): { bottomOffset: number; keyboardOpen: boolean } {
  const [state, setState] = useState({ bottomOffset: 0, keyboardOpen: false });

  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;

    let rafId = 0;
    const update = () => {
      const rawOffset = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      const bottomOffset = rawOffset > 12 ? Math.round(rawOffset) : 0;
      const keyboardOpen = bottomOffset > 80;
      setState((prev) =>
        prev.bottomOffset === bottomOffset && prev.keyboardOpen === keyboardOpen
          ? prev
          : { bottomOffset, keyboardOpen },
      );
    };

    const schedule = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(update);
    };

    update();
    vv.addEventListener('resize', schedule);
    vv.addEventListener('scroll', schedule);
    window.addEventListener('orientationchange', schedule);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      vv.removeEventListener('resize', schedule);
      vv.removeEventListener('scroll', schedule);
      window.removeEventListener('orientationchange', schedule);
    };
  }, []);

  return state;
}
