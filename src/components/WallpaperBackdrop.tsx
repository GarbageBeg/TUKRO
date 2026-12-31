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
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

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
              : 1.8 + rndC * 3.6,
        vx:
          fx.animation === 'bokeh'
            ? (rndC - 0.5) * 18
            : fx.animation === 'rain'
              ? -24 - rndC * 16
              : (rndC - 0.5) * 14,
        vy:
          fx.animation === 'bokeh'
            ? -8 - rndB * 14
            : fx.animation === 'rain'
              ? 280 + rndC * 190
              : 24 + rndB * 36,
        phase: rndA * Math.PI * 2,
        alpha: 0.25 + rndC * 0.55,
      };
    });

    let rafId = 0;
    let lastTs = performance.now();
    let elapsed = 0;

    const draw = (now: number) => {
      if (document.hidden) {
        lastTs = now;
        rafId = requestAnimationFrame(draw);
        return;
      }

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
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
          const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r);
          grad.addColorStop(0, `rgba(${cr}, ${cg}, ${cb}, ${(p.alpha * 0.55 * pulse).toFixed(3)})`);
          grad.addColorStop(0.6, `rgba(${cr}, ${cg}, ${cb}, ${(p.alpha * 0.22 * pulse).toFixed(3)})`);
          grad.addColorStop(1, `rgba(${cr}, ${cg}, ${cb}, 0)`);
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
        }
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
        const cell = Math.max(26, Math.round(64 / Math.max(0.5, density * 0.9)));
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

        // Subtle animated intersection nodes
        for (let gx = shiftX - cell; gx <= width + cell; gx += cell) {
          for (let gy = shiftY - cell; gy <= height + cell; gy += cell) {
            const wave = 0.25 + 0.75 * Math.max(0, Math.sin(elapsed * 1.4 + gx * 0.015 + gy * 0.015));
            ctx.fillStyle = `rgba(${cr}, ${cg}, ${cb}, ${(0.35 * wave).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(gx, gy, 1.8, 0, Math.PI * 2);
            ctx.fill();
          }
        }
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
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      ro?.disconnect();
    };
  }, [accentColor, fx.animColor, fx.animDensity, fx.animSpeed, fx.animation, isDark, respectReducedMotion]);

  if (fx.animation === 'none') return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
      style={{
        opacity: fx.animOpacity / 100,
        filter: fx.animBlur > 0 ? `blur(${fx.animBlur}px)` : undefined,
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
}) => {
  const fx = normalizeWallpaperEffects(effects);
  const hasImage = Boolean(imageUrl);
  const shouldRenderAnimation =
    fx.animation !== 'none' && (hasImage || fx.showAnimWithoutWallpaper !== false);

  if (!hasImage && !shouldRenderAnimation && !contained) {
    return null;
  }

  const imageFilter = computeWallpaperImageFilter(fx);
  const clampedScrim = Math.max(0, Math.min(85, scrimPct)) / 100;

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none inset-0 z-0 overflow-hidden ${
        contained ? 'absolute' : 'fixed'
      }`}
    >
      {/* Wallpaper Image + Blur / Color Filters */}
      {hasImage && imageUrl ? (
        <img
          src={imageUrl}
          alt=""
          className={`h-full w-full ${fit === 'contain' ? 'object-contain' : 'object-cover'}`}
          style={{
            filter: imageFilter === 'none' ? undefined : imageFilter,
            transform: fx.blur > 0 ? `scale(${1 + fx.blur * 0.004})` : undefined,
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
            mixBlendMode: 'soft-light',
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

      {/* Film Grain Overlay */}
      {fx.grain > 0 && (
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
