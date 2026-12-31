/**
 * Lightweight, zero-re-render foreground activity guard.
 * Temporarily yields ambient wallpaper canvas redraws during scrolling,
 * typing, and route/view transitions so foreground interactions stay crisp.
 */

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
