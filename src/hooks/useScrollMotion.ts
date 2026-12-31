import { useEffect, type RefObject } from 'react';
import type { ScrollAnimationStyle } from '../types/settings';

const CONTINUOUS_STYLES = new Set<ScrollAnimationStyle>(['parallax-drift', 'focus-dim']);

interface UseScrollMotionOptions {
  /** Optional scroll root element (defaults to window/document viewport). */
  rootRef?: RefObject<HTMLElement | null>;
  /** CSS selector for scroll-animated children. */
  selector?: string;
  /** Active scroll animation preset. */
  style: ScrollAnimationStyle;
  /** Replay reveal when items re-enter the viewport. */
  repeat?: boolean;
  /** Disable heavy motion when performance mode is on. */
  performanceMode?: boolean;
  /** Re-scan dependencies (list count, route, layout mode, filter, etc.). */
  refreshKey?: string | number;
}

/**
 * Lightweight, zero-re-render scroll animation engine.
 * - Uses IntersectionObserver for reveal styles (fade-rise, scale-reveal, glide-sides, etc.)
 * - Uses a single rAF-throttled passive scroll listener for continuous styles (parallax-drift, focus-dim)
 * - Immediately reveals above-the-fold elements so content is never stuck invisible.
 */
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

    // When disabled or in performance mode, show everything immediately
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
          // Skip elements far outside viewport for speed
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

    // Reveal styles via IntersectionObserver
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const el = entry.target as HTMLElement;
          if (entry.isIntersecting) {
            el.setAttribute('data-nx-inview', 'true');
            if (!repeat) observer.unobserve(el);
          } else if (repeat) {
            // Only reset elements below or clearly scrolled out to avoid top flicker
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

    // Watch for dynamically appended cards/blocks — batched into a single rAF to avoid layout thrash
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
