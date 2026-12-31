import React, { useEffect, useRef } from 'react';

interface ScrollProgressBarProps {
  /** Whether the hairline progress bar is enabled. */
  enabled: boolean;
  /** Optional scroll container ref; defaults to window scroll. */
  containerRef?: React.RefObject<HTMLElement | null>;
  /** Extra CSS classes for positioning. */
  className?: string;
}

/**
 * Ultra-lightweight GPU scaleX reading/browsing progress hairline.
 * Updates DOM transform directly inside rAF to avoid React re-renders during scroll.
 */
export const ScrollProgressBar: React.FC<ScrollProgressBarProps> = ({
  enabled,
  containerRef,
  className = '',
}) => {
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!enabled) return;
    const barEl = barRef.current;
    if (!barEl) return;

    const scrollEl = containerRef?.current ?? null;
    let rafId = 0;

    const update = () => {
      rafId = 0;
      let progress = 0;
      if (scrollEl) {
        const max = scrollEl.scrollHeight - scrollEl.clientHeight;
        progress = max > 4 ? Math.max(0, Math.min(1, scrollEl.scrollTop / max)) : 0;
      } else {
        const doc = document.documentElement;
        const max = doc.scrollHeight - window.innerHeight;
        progress = max > 4 ? Math.max(0, Math.min(1, window.scrollY / max)) : 0;
      }
      barEl.style.transform = `scaleX(${progress.toFixed(4)})`;
      barEl.style.opacity = progress > 0.005 ? '1' : '0';
    };

    const schedule = () => {
      if (rafId !== 0) return;
      rafId = window.requestAnimationFrame(update);
    };

    const target: EventTarget = scrollEl ?? window;
    target.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });
    update();

    return () => {
      target.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      if (rafId !== 0) window.cancelAnimationFrame(rafId);
    };
  }, [containerRef, enabled]);

  if (!enabled) return null;

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none fixed left-0 right-0 top-0 z-50 h-[2.5px] bg-transparent ${className}`}
    >
      <div
        ref={barRef}
        className="h-full w-full origin-left bg-[var(--nx-accent)] transition-opacity duration-150"
        style={{ transform: 'scaleX(0)', opacity: 0 }}
      />
    </div>
  );
};
