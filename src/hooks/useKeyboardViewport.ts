import { useEffect, useState } from 'react';

export interface KeyboardViewportState {
  /** True when the on-screen soft keyboard appears to be open. */
  isKeyboardOpen: boolean;
  /** Bottom inset in CSS pixels occupied by the soft keyboard (0 when closed). */
  keyboardHeightPx: number;
}

const KEYBOARD_THRESHOLD_PX = 120;

function isEditableFocused(): boolean {
  const el = document.activeElement;
  if (!(el instanceof HTMLElement)) return false;
  if (el.isContentEditable) return true;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA';
}

/**
 * Detects soft-keyboard open/close state and height so the Music & Lyrics bar
 * can dock smoothly right above the keyboard without covering typed text.
 *
 * Detection strategy:
 * 1. Primary: `window.visualViewport` resize & scroll events.
 *    We compare `window.innerHeight` against `visualViewport.height + visualViewport.offsetTop`
 *    to calculate the exact occluded height occupied by the on-screen keyboard.
 * 2. Fallback: `window.resize` event comparing against the baseline innerHeight
 *    recorded while no text input was focused.
 * 3. Threshold (`120px`): avoids treating browser URL-bar collapse/expand as a keyboard.
 */
export function useKeyboardViewport(): KeyboardViewportState {
  const [state, setState] = useState<KeyboardViewportState>({
    isKeyboardOpen: false,
    keyboardHeightPx: 0,
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;

    let baselineHeight = window.innerHeight;
    let rafId = 0;

    const measure = () => {
      rafId = 0;
      const vv = window.visualViewport;
      const layoutHeight = window.innerHeight;
      let occluded = 0;

      if (vv) {
        // Primary path: exact delta between layout viewport and visual viewport bottom
        const visibleBottom = vv.height + vv.offsetTop;
        occluded = Math.max(0, Math.round(layoutHeight - visibleBottom));
      } else {
        // Fallback path for older browsers without visualViewport
        if (!isEditableFocused() && layoutHeight > baselineHeight) {
          baselineHeight = layoutHeight;
        }
        occluded = Math.max(0, Math.round(baselineHeight - layoutHeight));
      }

      const open = occluded > KEYBOARD_THRESHOLD_PX;
      setState((prev) => {
        const nextH = open ? occluded : 0;
        if (prev.isKeyboardOpen === open && prev.keyboardHeightPx === nextH) return prev;
        return { isKeyboardOpen: open, keyboardHeightPx: nextH };
      });
    };

    const schedule = () => {
      if (rafId !== 0) return;
      rafId = window.requestAnimationFrame(measure);
    };

    const vv = window.visualViewport;
    if (vv) {
      vv.addEventListener('resize', schedule);
      vv.addEventListener('scroll', schedule);
    }
    window.addEventListener('resize', schedule);
    window.addEventListener('focusin', schedule);
    window.addEventListener('focusout', schedule);
    measure();

    return () => {
      if (rafId !== 0) window.cancelAnimationFrame(rafId);
      if (vv) {
        vv.removeEventListener('resize', schedule);
        vv.removeEventListener('scroll', schedule);
      }
      window.removeEventListener('resize', schedule);
      window.removeEventListener('focusin', schedule);
      window.removeEventListener('focusout', schedule);
    };
  }, []);

  return state;
}
