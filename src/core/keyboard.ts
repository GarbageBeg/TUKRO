import { useEffect, useState } from 'react';

/**
 * Tracks the software keyboard offset via the VisualViewport API so bottom editor
 * toolbars ride smoothly right above the keyboard on Android and iOS.
 */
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
