import React, { useEffect, useRef, useState } from 'react';
import type { OpeningAnimationConfig } from '../types/settings';
import { TukroLogo } from '../ui/TukroLogo';

interface OpeningAnimationOverlayProps {
  config: OpeningAnimationConfig;
  performanceMode?: boolean;
  canExit?: boolean;
  onComplete: () => void;
  /** Optional label for accessibility; defaults to "Opening TUKRO". */
  label?: string;
}

const LETTERS = ['T', 'U', 'K', 'R', 'O'];

const BASE_DURATION_MS: Record<Exclude<OpeningAnimationConfig['style'], 'none'>, number> = {
  'morph-icon': 1250,
  'letter-bloom': 1200,
  'glass-ripple': 1300,
  'zoom-wipe': 860,
};

/**
 * Full-screen customizable opening animation overlay supporting all four
 * launch styles. Tap anywhere to skip immediately once ready.
 */
export const OpeningAnimationOverlay: React.FC<OpeningAnimationOverlayProps> = ({
  config,
  performanceMode = false,
  canExit = true,
  onComplete,
  label = 'Opening TUKRO',
}) => {
  const [exiting, setExiting] = useState(false);
  const [animFinished, setAnimFinished] = useState(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const reduced =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  const effectiveStyle = config.style;
  const speed = Math.max(0.5, Math.min(2.0, config.speedMultiplier || 1));

  useEffect(() => {
    if (effectiveStyle === 'none' || performanceMode || reduced) {
      setAnimFinished(true);
      return;
    }

    const totalMs = Math.round(BASE_DURATION_MS[effectiveStyle] / speed);
    const tDone = window.setTimeout(() => setAnimFinished(true), Math.max(300, totalMs - 220));

    return () => {
      window.clearTimeout(tDone);
    };
  }, [effectiveStyle, speed, performanceMode, reduced]);

  useEffect(() => {
    if (!animFinished || !canExit) return;
    if (effectiveStyle === 'none' || performanceMode || reduced) {
      onCompleteRef.current();
      return;
    }
    setExiting(true);
    const tExit = window.setTimeout(() => {
      onCompleteRef.current();
    }, 220);
    return () => window.clearTimeout(tExit);
  }, [animFinished, canExit, effectiveStyle, performanceMode, reduced]);

  if (effectiveStyle === 'none' || performanceMode || reduced) {
    if (!canExit) {
      return (
        <div
          role="status"
          aria-label={label}
          className="fixed inset-0 z-[120] flex items-center justify-center bg-[var(--nx-bg)]"
        />
      );
    }
    return null;
  }

  const durStyle = {
    '--tk-open-speed': `${speed}`,
  } as React.CSSProperties;

  return (
    <div
      role="status"
      aria-label={label}
      onClick={() => {
        setAnimFinished(true);
      }}
      style={durStyle}
      className={`tk-opening-overlay fixed inset-0 z-[120] flex flex-col items-center justify-center bg-[var(--nx-bg)] text-[var(--nx-text)] select-none cursor-pointer ${
        exiting ? 'tk-opening-exit' : ''
      }`}
    >
      {effectiveStyle === 'morph-icon' && (
        <div className="relative flex flex-col items-center justify-center">
          <div className="tk-open-morph-shell relative flex h-28 w-28 items-center justify-center bg-[var(--nx-surface)] border border-[var(--nx-border)]">
            <div className="tk-open-morph-glyph">
              <TukroLogo size={76} />
            </div>
          </div>
          {config.showWordmark && (
            <span
              className="tk-open-wordmark mt-5 text-2xl font-semibold tracking-[0.22em] text-[var(--nx-text)]"
              style={{ fontFamily: 'var(--nx-font-display)' }}
            >
              TUKRO
            </span>
          )}
        </div>
      )}

      {effectiveStyle === 'letter-bloom' && (
        <div className="flex flex-col items-center justify-center">
          <div className="tk-open-bloom-icon mb-5">
            <TukroLogo size={68} />
          </div>
          {config.showWordmark ? (
            <div className="flex items-center gap-1.5" aria-hidden="true">
              {LETTERS.map((ch, idx) => (
                <span
                  key={ch}
                  className="tk-open-letter inline-block text-4xl font-semibold tracking-tight text-[var(--nx-text)] sm:text-5xl"
                  style={{
                    fontFamily: 'var(--nx-font-display)',
                    animationDelay: `${Math.round((idx * 65) / speed)}ms`,
                  }}
                >
                  {ch}
                </span>
              ))}
            </div>
          ) : (
            <div className="tk-open-accent-bar h-1 w-14 rounded-full bg-[var(--nx-accent)]" />
          )}
        </div>
      )}

      {effectiveStyle === 'glass-ripple' && (
        <div className="relative flex flex-col items-center justify-center">
          <div className="relative flex h-36 w-36 items-center justify-center">
            <span className="tk-open-ripple-ring tk-open-ripple-1" aria-hidden="true" />
            <span className="tk-open-ripple-ring tk-open-ripple-2" aria-hidden="true" />
            <div className="tk-open-ripple-core relative z-10 flex h-24 w-24 items-center justify-center rounded-[28px] border border-[var(--nx-border)] bg-[var(--nx-surface)]/85 backdrop-blur-md">
              <TukroLogo size={60} />
            </div>
          </div>
          {config.showWordmark && (
            <span
              className="tk-open-wordmark-soft mt-3 text-xl font-semibold tracking-[0.26em] text-[var(--nx-text)]"
              style={{ fontFamily: 'var(--nx-font-display)' }}
            >
              TUKRO
            </span>
          )}
        </div>
      )}

      {effectiveStyle === 'zoom-wipe' && (
        <div className="tk-open-zoom-stage flex flex-col items-center justify-center">
          <TukroLogo size={88} />
          {config.showWordmark && (
            <span
              className="mt-4 text-lg font-semibold tracking-[0.28em] text-[var(--nx-text)]"
              style={{ fontFamily: 'var(--nx-font-display)' }}
            >
              TUKRO
            </span>
          )}
        </div>
      )}
    </div>
  );
};
