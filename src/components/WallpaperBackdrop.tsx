import React, { useEffect, useRef } from 'react';
import type { WallpaperEffectsConfig } from '../types/settings';
import {
  computeWallpaperImageFilter,
  normalizeWallpaperEffects,
} from '../core/wallpaperEffects';

interface WallpaperBackdropProps {
  imageUrl?: string | null;
  fit?: 'cover' | 'contain';
  scrimPct?: number;
  isDark: boolean;
  accentColor: string;
  effects?: WallpaperEffectsConfig;
  /** When true, renders positioned absolute inside a preview card instead of fixed fullscreen. */
  contained?: boolean;
  /** Disable animation if global reduced-motion preference asks for it. */
  respectReducedMotion?: boolean;
  /** Disable ambient canvas loop, full-screen grain, and heavy CSS image blurs for max framerate. */
  performanceMode?: boolean;
}

const GRAIN_SVG_URI = `url("data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160' viewBox='0 0 160 160'><filter id='g'><feTurbulence type='fractalNoise' baseFrequency='0.88' numOctaves='2' stitchTiles='stitch'/></filter><rect width='160' height='160' filter='url(%23g)' opacity='0.75'/></svg>`,
)}")`;

function parseHexToRgb(hex: string, fallback: [number, number, number]): [number, number, number] {
  const clean = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  }
  return fallback;
}

interface Particle {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  phase: number;
  alpha: number;
}

const WallpaperAnimationCanvas: React.FC<{
  fx: WallpaperEffectsConfig;
  isDark: boolean;
  accentColor: string;
  respectReducedMotion?: boolean;
}> = ({ fx, isDark, accentColor, respectReducedMotion = true }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || fx.animation === 'none') return;

    const prefersReduced =
      respectReducedMotion &&
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = canvas.clientWidth || 640;
    let height = canvas.clientHeight || 480;
    // Cap DPR at 1.25 to cut pixel fill rate ~2.6× on retina mobile devices
    const dpr = Math.min(window.devicePixelRatio || 1, 1.25);

    const resize = () => {
      width = Math.max(120, canvas.clientWidth || window.innerWidth);
      height = Math.max(120, canvas.clientHeight || window.innerHeight);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(resize);
      ro.observe(canvas);
    }

    const baseColor = fx.animColor || accentColor || (isDark ? '#7aa2f7' : '#2c4a3e');
    const [cr, cg, cb] = parseHexToRgb(baseColor, isDark ? [122, 162, 247] : [44, 74, 62]);
    const density = fx.animDensity;
    const speed = fx.animSpeed;

    // Seed deterministic-feeling particles
    const baseCount =
      fx.animation === 'bokeh'
        ? Math.round(18 * density)
        : fx.animation === 'rain'
          ? Math.round(68 * density)
          : fx.animation === 'snow'
            ? Math.round(52 * density)
            : fx.animation === 'fireflies'
              ? Math.round(32 * density)
              : fx.animation === 'starfield'
                ? Math.round(80 * density)
                : fx.animation === 'confetti'
                  ? Math.round(44 * density)
                  : 0;

    const particles: Particle[] = Array.from({ length: Math.max(0, baseCount) }, (_, idx) => {
      const seed = (idx * 9301 + 49297) % 233280;
      const rndA = seed / 233280;
      const rndB = ((idx * 4391 + 12347) % 233280) / 233280;
      const rndC = ((idx * 7919 + 8191) % 233280) / 233280;
      return {
        x: rndA * width,
        y: rndB * height,
        r:
          fx.animation === 'bokeh'
            ? 18 + rndC * 46
            : fx.animation === 'rain'
              ? 14 + rndC * 22
              : fx.animation === 'fireflies'
                ? 2.2 + rndC * 3.4
                : fx.animation === 'starfield'
                  ? 0.9 + rndC * 2.1
                  : fx.animation === 'confetti'
                    ? 3.5 + rndC * 4.5
                    : 1.8 + rndC * 3.6,
        vx:
          fx.animation === 'bokeh'
            ? (rndC - 0.5) * 18
            : fx.animation === 'rain'
              ? -24 - rndC * 16
              : fx.animation === 'fireflies'
                ? (rndC - 0.5) * 26
                : fx.animation === 'starfield'
                  ? 4 + rndC * 8
                  : fx.animation === 'confetti'
                    ? (rndC - 0.5) * 22
                    : (rndC - 0.5) * 14,
        vy:
          fx.animation === 'bokeh'
            ? -8 - rndB * 14
            : fx.animation === 'rain'
              ? 280 + rndC * 190
              : fx.animation === 'fireflies'
                ? (rndB - 0.5) * 22
                : fx.animation === 'starfield'
                  ? (rndB - 0.5) * 3
                  : fx.animation === 'confetti'
                    ? 22 + rndB * 34
                    : 24 + rndB * 36,
        phase: rndA * Math.PI * 2,
        alpha: 0.25 + rndC * 0.55,
      };
    });

    // Pre-render radial glow sprite once for bokeh & fireflies (avoids per-frame gradient allocations)
    const glowSprite = document.createElement('canvas');
    glowSprite.width = 64;
    glowSprite.height = 64;
    const gCtx = glowSprite.getContext('2d');
    if (gCtx) {
      const spriteGrad = gCtx.createRadialGradient(32, 32, 0, 32, 32, 32);
      const midStop = fx.animation === 'fireflies' ? 0.35 : 0.6;
      const coreAlpha = fx.animation === 'fireflies' ? 0.9 : 0.58;
      const midAlpha = fx.animation === 'fireflies' ? 0.34 : 0.22;
      spriteGrad.addColorStop(0, `rgba(${cr}, ${cg}, ${cb}, ${coreAlpha})`);
      spriteGrad.addColorStop(midStop, `rgba(${cr}, ${cg}, ${cb}, ${midAlpha})`);
      spriteGrad.addColorStop(1, `rgba(${cr}, ${cg}, ${cb}, 0)`);
      gCtx.fillStyle = spriteGrad;
      gCtx.fillRect(0, 0, 64, 64);
    }

    // Pause heavy redraws momentarily while user is actively scrolling
    let scrollPauseUntil = 0;
    const onScroll = () => {
      scrollPauseUntil = performance.now() + 140;
    };
    window.addEventListener('scroll', onScroll, { passive: true });

    let rafId = 0;
    let lastTs = performance.now();
    let lastDrawTs = 0;
    let elapsed = 0;
    const minFrameIntervalMs = 32; // Smooth ~30fps for ambient background effects

    const draw = (now: number) => {
      if (document.hidden || now < scrollPauseUntil || now - lastDrawTs < minFrameIntervalMs) {
        if (document.hidden || now < scrollPauseUntil) lastTs = now;
        rafId = requestAnimationFrame(draw);
        return;
      }

      const dt = Math.min(0.06, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      lastDrawTs = now;
      elapsed += dt * speed;

      ctx.clearRect(0, 0, width, height);

      if (fx.animation === 'bokeh') {
        for (const p of particles) {
          p.x += p.vx * dt * speed;
          p.y += p.vy * dt * speed;
          if (p.y < -p.r * 2) p.y = height + p.r * 2;
          if (p.x < -p.r * 2) p.x = width + p.r * 2;
          if (p.x > width + p.r * 2) p.x = -p.r * 2;

          const pulse = 0.72 + 0.28 * Math.sin(elapsed * 0.9 + p.phase);
          ctx.globalAlpha = Math.min(1, p.alpha * pulse);
          const size = p.r * 2;
          ctx.drawImage(glowSprite, p.x - p.r, p.y - p.r, size, size);
        }
        ctx.globalAlpha = 1;
      } else if (fx.animation === 'rain') {
        ctx.lineCap = 'round';
        for (const p of particles) {
          p.x += p.vx * dt * speed;
          p.y += p.vy * dt * speed;
          if (p.y > height + 30) {
            p.y = -30;
            p.x = ((p.x + width * 1.3) % width);
          }
          if (p.x < -30) p.x = width + 20;

          ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, ${(p.alpha * 0.55).toFixed(3)})`;
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x + p.vx * 0.045, p.y + p.r);
          ctx.stroke();
        }
      } else if (fx.animation === 'snow') {
        for (const p of particles) {
          p.y += p.vy * dt * speed;
          p.x += (p.vx + Math.sin(elapsed * 1.2 + p.phase) * 16) * dt * speed;
          if (p.y > height + 12) {
            p.y = -12;
            p.x = (p.x + width) % width;
          }
          if (p.x < -12) p.x = width + 12;
          if (p.x > width + 12) p.x = -12;

          ctx.fillStyle = `rgba(${isDark ? 245 : cr}, ${isDark ? 248 : cg}, ${isDark ? 255 : cb}, ${(p.alpha * 0.72).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (fx.animation === 'grid') {
        const cell = Math.max(44, Math.round(72 / Math.max(0.5, density * 0.85)));
        const shiftX = (elapsed * 18) % cell;
        const shiftY = (elapsed * 18) % cell;
        ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, 0.24)`;
        ctx.lineWidth = 1;

        ctx.beginPath();
        for (let gx = shiftX - cell; gx <= width + cell; gx += cell) {
          ctx.moveTo(gx, 0);
          ctx.lineTo(gx, height);
        }
        for (let gy = shiftY - cell; gy <= height + cell; gy += cell) {
          ctx.moveTo(0, gy);
          ctx.lineTo(width, gy);
        }
        ctx.stroke();

        // Batched subtle intersection dots (single fill pass)
        ctx.fillStyle = `rgba(${cr}, ${cg}, ${cb}, 0.28)`;
        ctx.beginPath();
        for (let gx = shiftX - cell; gx <= width + cell; gx += cell) {
          for (let gy = shiftY - cell; gy <= height + cell; gy += cell) {
            ctx.moveTo(gx + 1.8, gy);
            ctx.arc(gx, gy, 1.8, 0, Math.PI * 2);
          }
        }
        ctx.fill();
      } else if (fx.animation === 'aurora') {
        const bands = Math.max(2, Math.min(5, Math.round(3 * density)));
        for (let b = 0; b < bands; b++) {
          const baseY = height * (0.22 + b * 0.16);
          const amp = 28 + b * 14;
          const grad = ctx.createLinearGradient(0, baseY - amp * 2, width, baseY + amp * 2);
          const shiftR = (cr + b * 28) % 255;
          const shiftG = (cg + 45 - b * 12 + 255) % 255;
          const shiftB = (cb + b * 36) % 255;
          grad.addColorStop(0, `rgba(${cr}, ${cg}, ${cb}, 0.06)`);
          grad.addColorStop(0.5, `rgba(${shiftR}, ${shiftG}, ${shiftB}, 0.34)`);
          grad.addColorStop(1, `rgba(${cr}, ${cg}, ${cb}, 0.06)`);

          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.moveTo(0, height);
          for (let x = 0; x <= width; x += 28) {
            const y =
              baseY +
              Math.sin(x * 0.0055 + elapsed * (0.55 + b * 0.12) + b) * amp +
              Math.cos(x * 0.009 - elapsed * 0.35) * (amp * 0.45);
            ctx.lineTo(x, y);
          }
          ctx.lineTo(width, height);
          ctx.closePath();
          ctx.fill();
        }
      } else if (fx.animation === 'fireflies') {
        for (const p of particles) {
          p.x += (p.vx + Math.sin(elapsed * 0.9 + p.phase) * 14) * dt * speed;
          p.y += (p.vy + Math.cos(elapsed * 0.75 + p.phase) * 14) * dt * speed;
          if (p.x < -20) p.x = width + 20;
          if (p.x > width + 20) p.x = -20;
          if (p.y < -20) p.y = height + 20;
          if (p.y > height + 20) p.y = -20;

          const glow = Math.pow(0.5 + 0.5 * Math.sin(elapsed * 1.9 + p.phase * 2), 1.6);
          const haloR = p.r * 5.2;
          ctx.globalAlpha = Math.min(1, glow);
          ctx.drawImage(glowSprite, p.x - haloR, p.y - haloR, haloR * 2, haloR * 2);
        }
        ctx.globalAlpha = 1;
      } else if (fx.animation === 'starfield') {
        for (const p of particles) {
          p.x += p.vx * dt * speed;
          p.y += p.vy * dt * speed;
          if (p.x > width + 8) p.x = -8;
          if (p.y < -8) p.y = height + 8;
          if (p.y > height + 8) p.y = -8;

          const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(elapsed * 1.7 + p.phase));
          ctx.fillStyle = `rgba(${isDark ? 248 : cr}, ${isDark ? 250 : cg}, ${isDark ? 255 : cb}, ${(p.alpha * twinkle).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (fx.animation === 'waves') {
        const layers = Math.max(3, Math.min(6, Math.round(4 * density)));
        for (let l = 0; l < layers; l++) {
          const yCenter = height * (0.28 + (l / layers) * 0.56);
          const amp = 18 + l * 8;
          ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, ${(0.18 + (l % 2) * 0.08).toFixed(3)})`;
          ctx.lineWidth = 2 + (l % 3);
          ctx.beginPath();
          for (let x = 0; x <= width; x += 18) {
            const y =
              yCenter +
              Math.sin(x * 0.008 + elapsed * (0.65 + l * 0.14) + l * 1.1) * amp +
              Math.cos(x * 0.004 - elapsed * 0.45) * (amp * 0.5);
            if (x === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
      } else if (fx.animation === 'confetti') {
        for (const p of particles) {
          p.y += p.vy * dt * speed;
          p.x += (p.vx + Math.sin(elapsed * 1.4 + p.phase) * 18) * dt * speed;
          if (p.y > height + 16) {
            p.y = -16;
            p.x = (p.x + width) % width;
          }
          if (p.x < -16) p.x = width + 16;
          if (p.x > width + 16) p.x = -16;

          const idxShift = Math.round(p.phase * 30);
          const pr = (cr + idxShift * 17) % 255;
          const pg = (cg + idxShift * 29) % 255;
          const pb = (cb + idxShift * 43) % 255;
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(elapsed * 1.6 + p.phase);
          ctx.fillStyle = `rgba(${pr}, ${pg}, ${pb}, ${(p.alpha * 0.65).toFixed(3)})`;
          ctx.beginPath();
          ctx.ellipse(0, 0, p.r, p.r * 0.52, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      ro?.disconnect();
    };
  }, [accentColor, fx.animColor, fx.animDensity, fx.animSpeed, fx.animation, isDark, respectReducedMotion]);

  if (fx.animation === 'none') return null;

  // Keep canvas GPU-composited without expensive full-screen multi-pass blur filters
  const safeCanvasBlur = Math.min(3, Math.round(fx.animBlur * 0.25));

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
      style={{
        opacity: fx.animOpacity / 100,
        filter: safeCanvasBlur > 0 ? `blur(${safeCanvasBlur}px)` : undefined,
        transform: 'translate3d(0, 0, 0)',
      }}
    />
  );
};

export const WallpaperBackdrop: React.FC<WallpaperBackdropProps> = ({
  imageUrl,
  fit = 'cover',
  scrimPct = 45,
  isDark,
  accentColor,
  effects,
  contained = false,
  respectReducedMotion = true,
  performanceMode = false,
}) => {
  const fx = normalizeWallpaperEffects(effects);
  const hasImage = Boolean(imageUrl);
  const shouldRenderAnimation =
    !performanceMode &&
    fx.animation !== 'none' &&
    (hasImage || fx.showAnimWithoutWallpaper !== false);

  if (!hasImage && !shouldRenderAnimation && !contained) {
    return null;
  }

  const imageFilter = performanceMode ? 'none' : computeWallpaperImageFilter(fx);
  const clampedScrim = Math.max(0, Math.min(85, scrimPct)) / 100;

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none inset-0 z-0 overflow-hidden ${
        contained ? 'absolute' : 'fixed'
      }`}
      style={{ contain: 'strict' }}
    >
      {/* Wallpaper Image + Blur / Color Filters */}
      {hasImage && imageUrl ? (
        <img
          src={imageUrl}
          alt=""
          className={`h-full w-full ${fit === 'contain' ? 'object-contain' : 'object-cover'}`}
          style={{
            filter: imageFilter === 'none' ? undefined : imageFilter,
            transform: !performanceMode && fx.blur > 0 ? `scale(${1 + fx.blur * 0.004})` : undefined,
          }}
        />
      ) : contained ? (
        <div
          className="absolute inset-0 opacity-65"
          style={{
            background: isDark
              ? 'linear-gradient(135deg, #1f2937 0%, #374151 50%, #0f172a 100%)'
              : 'linear-gradient(135deg, #f3e8d8 0%, #d8e2dc 55%, #e5e5e5 100%)',
          }}
        />
      ) : null}

      {/* Base Theme Readability Scrim */}
      {hasImage && clampedScrim > 0 && (
        <div
          className="absolute inset-0"
          style={{
            backgroundColor: isDark
              ? `rgba(12, 13, 16, ${clampedScrim})`
              : `rgba(247, 245, 240, ${clampedScrim})`,
          }}
        />
      )}

      {/* Custom Wallpaper Color Tint Overlay */}
      {fx.tintColor && fx.tintOpacity > 0 && (
        <div
          className="absolute inset-0"
          style={{
            backgroundColor: fx.tintColor,
            opacity: fx.tintOpacity / 100,
            mixBlendMode: performanceMode ? undefined : 'soft-light',
          }}
        />
      )}

      {/* Edge Vignette */}
      {fx.vignette > 0 && (
        <div
          className="absolute inset-0"
          style={{
            background: `radial-gradient(circle at center, transparent 42%, rgba(0, 0, 0, ${(fx.vignette / 100).toFixed(2)}) 100%)`,
          }}
        />
      )}

      {/* Film Grain Overlay (disabled in Performance Mode to avoid full-screen overlay blending) */}
      {!performanceMode && fx.grain > 0 && (
        <div
          className="absolute inset-0"
          style={{
            backgroundImage: GRAIN_SVG_URI,
            backgroundRepeat: 'repeat',
            backgroundSize: '160px 160px',
            opacity: fx.grain / 100,
            mixBlendMode: 'overlay',
          }}
        />
      )}

      {/* Top-Layer Custom Ambient Animation sitting directly on top of the wallpaper */}
      {shouldRenderAnimation && (
        <WallpaperAnimationCanvas
          fx={fx}
          isDark={isDark}
          accentColor={accentColor}
          respectReducedMotion={respectReducedMotion}
        />
      )}
    </div>
  );
};
