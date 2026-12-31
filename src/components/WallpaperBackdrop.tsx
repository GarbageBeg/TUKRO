import React, { useEffect, useRef } from 'react';
import type { WallpaperEffectsConfig } from '../types/settings';
import {
  CSS_AMBIENT_ANIMATIONS,
  computeWallpaperImageFilter,
  normalizeWallpaperEffects,
} from '../core/wallpaperEffects';
import { isMotionPaused, subscribeMotionGuard } from '../core/motionGuard';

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
  `<svg xmlns='http://www.w3.org/2000/svg' width='140' height='140' viewBox='0 0 140 140'><filter id='g'><feTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='1' stitchTiles='stitch'/></filter><rect width='140' height='140' filter='url(%23g)' opacity='0.55'/></svg>`,
)}")`;

const MATRIX_GLYPHS = '01アイウエオカキクケコサシスセソ+-*=:.';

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
  life?: number;
  maxLife?: number;
}

/** Pure GPU-composited CSS ambient layer (zero JS frame loop, compositor-only transform/opacity). */
const CssAmbientLayer: React.FC<{
  fx: WallpaperEffectsConfig;
  isDark: boolean;
  accentColor: string;
  respectReducedMotion?: boolean;
}> = ({ fx, isDark, accentColor, respectReducedMotion = true }) => {
  const baseColor = fx.animColor || accentColor || (isDark ? '#7aa2f7' : '#2c4a3e');
  const [cr, cg, cb] = parseHexToRgb(baseColor, isDark ? [122, 162, 247] : [44, 74, 62]);
  const durScale = Math.max(0.45, Math.min(3, 1 / Math.max(0.3, fx.animSpeed)));
  const opacity = Math.max(0.1, Math.min(1, fx.animOpacity / 100));
  const clsReduce = respectReducedMotion ? 'nx-ambient-respect-reduced' : '';

  if (fx.animation === 'nebula') {
    const altR = (cr + 54) % 255;
    const altG = (cg + 28) % 255;
    const altB = (cb + 88) % 255;
    return (
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 overflow-hidden ${clsReduce}`}
        style={{ opacity }}
      >
        <div
          className="nx-ambient-nebula-a absolute -inset-[20%]"
          style={{
            background: `radial-gradient(ellipse 46% 38% at 28% 36%, rgba(${cr}, ${cg}, ${cb}, 0.52), transparent 72%), radial-gradient(ellipse 42% 36% at 74% 66%, rgba(${altR}, ${altG}, ${altB}, 0.42), transparent 72%)`,
            animationDuration: `${Math.round(18 * durScale)}s`,
          }}
        />
        <div
          className="nx-ambient-nebula-b absolute -inset-[18%]"
          style={{
            background: `radial-gradient(ellipse 38% 32% at 68% 28%, rgba(${cr}, ${cg}, ${cb}, 0.36), transparent 70%), radial-gradient(ellipse 44% 38% at 32% 72%, rgba(${altR}, ${altG}, ${altB}, 0.32), transparent 74%)`,
            animationDuration: `${Math.round(24 * durScale)}s`,
          }}
        />
      </div>
    );
  }

  if (fx.animation === 'sunbeams') {
    const rayAlpha = isDark ? 0.24 : 0.28;
    const densityBoost = Math.min(1.4, Math.max(0.5, fx.animDensity));
    return (
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 overflow-hidden ${clsReduce}`}
        style={{ opacity: Math.min(1, opacity * (0.7 + densityBoost * 0.25)) }}
      >
        <div
          className="nx-ambient-sunbeams-a absolute -top-[25%] -left-[20%] h-[150%] w-[140%]"
          style={{
            background: `conic-gradient(from 118deg at 18% 0%, transparent 0deg, rgba(${cr}, ${cg}, ${cb}, ${rayAlpha}) 10deg, transparent 22deg, rgba(${cr}, ${cg}, ${cb}, ${(rayAlpha * 0.7).toFixed(3)}) 32deg, transparent 48deg, rgba(${cr}, ${cg}, ${cb}, ${(rayAlpha * 0.55).toFixed(3)}) 58deg, transparent 74deg)`,
            animationDuration: `${Math.round(20 * durScale)}s`,
          }}
        />
        <div
          className="nx-ambient-sunbeams-b absolute -top-[20%] left-[5%] h-[145%] w-[130%]"
          style={{
            background: `conic-gradient(from 132deg at 36% -4%, transparent 0deg, rgba(${isDark ? 235 : cr}, ${isDark ? 242 : cg}, ${isDark ? 255 : cb}, ${(rayAlpha * 0.45).toFixed(3)}) 12deg, transparent 28deg, rgba(${cr}, ${cg}, ${cb}, ${(rayAlpha * 0.35).toFixed(3)}) 44deg, transparent 62deg)`,
            animationDuration: `${Math.round(28 * durScale)}s`,
          }}
        />
      </div>
    );
  }

  return null;
};

const SOFT_CANVAS_EFFECTS = new Set(['bokeh', 'aurora', 'fireflies', 'embers', 'waves', 'ripples']);

const WallpaperAnimationCanvas: React.FC<{
  fx: WallpaperEffectsConfig;
  isDark: boolean;
  accentColor: string;
  contained?: boolean;
  respectReducedMotion?: boolean;
}> = ({ fx, isDark, accentColor, contained = false, respectReducedMotion = true }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || fx.animation === 'none' || CSS_AMBIENT_ANIMATIONS.has(fx.animation)) return;

    const prefersReduced =
      respectReducedMotion &&
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const isSoftEffect = SOFT_CANVAS_EFFECTS.has(fx.animation);
    // Half-resolution for soft atmospheric effects cuts pixel fill 4–6× while looking smoother upscaled
    const renderScale = contained ? 0.65 : isSoftEffect ? 0.55 : Math.min(0.8, window.devicePixelRatio || 1);

    let width = 640;
    let height = 480;
    let auroraGrads: CanvasGradient[] = [];
    let matrixDrops: number[] = [];
    let matrixColW = 18;

    const baseColor = fx.animColor || accentColor || (isDark ? '#7aa2f7' : '#2c4a3e');
    const [cr, cg, cb] = parseHexToRgb(baseColor, isDark ? [122, 162, 247] : [44, 74, 62]);
    const density = Math.max(0.3, Math.min(1.8, fx.animDensity));
    const speed = fx.animSpeed;

    const rebuildAuroraGrads = () => {
      if (fx.animation !== 'aurora') return;
      const bands = Math.max(2, Math.min(4, Math.round(3 * density)));
      auroraGrads = [];
      for (let b = 0; b < bands; b++) {
        const grad = ctx.createLinearGradient(0, 0, width, height * 0.4);
        const shiftR = (cr + b * 28) % 255;
        const shiftG = (cg + 45 - b * 12 + 255) % 255;
        const shiftB = (cb + b * 36) % 255;
        grad.addColorStop(0, `rgba(${cr}, ${cg}, ${cb}, 0.05)`);
        grad.addColorStop(0.5, `rgba(${shiftR}, ${shiftG}, ${shiftB}, 0.32)`);
        grad.addColorStop(1, `rgba(${cr}, ${cg}, ${cb}, 0.05)`);
        auroraGrads.push(grad);
      }
    };

    const rebuildMatrixCols = () => {
      if (fx.animation !== 'matrix') return;
      matrixColW = Math.max(14, Math.round(22 / Math.max(0.65, density * 0.85)));
      const cols = Math.max(4, Math.min(42, Math.floor(width / matrixColW)));
      matrixDrops = Array.from({ length: cols }, (_, i) => ((i * 7 + 3) % 18) * -28);
    };

    const resize = () => {
      const cssW = Math.max(120, canvas.clientWidth || window.innerWidth);
      const cssH = Math.max(120, canvas.clientHeight || window.innerHeight);
      width = cssW;
      height = cssH;
      canvas.width = Math.max(64, Math.round(cssW * renderScale));
      canvas.height = Math.max(64, Math.round(cssH * renderScale));
      ctx.setTransform(renderScale, 0, 0, renderScale, 0, 0);
      rebuildAuroraGrads();
      rebuildMatrixCols();
    };
    resize();

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(resize);
      ro.observe(canvas);
    }

    // Lighter adaptive particle counts tuned for smooth low-overhead layering
    const areaFactor = contained ? 0.55 : Math.min(1.15, Math.max(0.6, (width * height) / (1280 * 720)));
    const baseCount =
      fx.animation === 'bokeh'
        ? Math.round(13 * density * areaFactor)
        : fx.animation === 'rain'
          ? Math.round(42 * density * areaFactor)
          : fx.animation === 'snow'
            ? Math.round(34 * density * areaFactor)
            : fx.animation === 'fireflies'
              ? Math.round(22 * density * areaFactor)
              : fx.animation === 'embers'
                ? Math.round(26 * density * areaFactor)
                : fx.animation === 'starfield'
                  ? Math.round(54 * density * areaFactor)
                  : fx.animation === 'constellation'
                    ? Math.min(34, Math.round(26 * density * areaFactor))
                    : fx.animation === 'dust'
                      ? Math.round(36 * density * areaFactor)
                      : fx.animation === 'ripples'
                        ? Math.max(3, Math.round(5 * density))
                        : fx.animation === 'shootingStars'
                          ? Math.round(40 * density * areaFactor)
                          : fx.animation === 'confetti'
                            ? Math.round(28 * density * areaFactor)
                            : 0;

    const particles: Particle[] = Array.from({ length: Math.max(0, baseCount) }, (_, idx) => {
      const rndA = ((idx * 9301 + 49297) % 233280) / 233280;
      const rndB = ((idx * 4391 + 12347) % 233280) / 233280;
      const rndC = ((idx * 7919 + 8191) % 233280) / 233280;
      return {
        x: rndA * width,
        y: rndB * height,
        r:
          fx.animation === 'bokeh'
            ? 22 + rndC * 44
            : fx.animation === 'rain'
              ? 14 + rndC * 20
              : fx.animation === 'fireflies' || fx.animation === 'embers'
                ? 2.4 + rndC * 3.2
                : fx.animation === 'starfield' || fx.animation === 'shootingStars'
                  ? 0.9 + rndC * 1.9
                  : fx.animation === 'dust'
                    ? 1.1 + rndC * 1.8
                    : fx.animation === 'constellation'
                      ? 1.6 + rndC * 1.4
                      : fx.animation === 'ripples'
                        ? 18 + rndC * 95
                        : fx.animation === 'confetti'
                          ? 3.4 + rndC * 4.2
                          : 1.8 + rndC * 3.2,
        vx:
          fx.animation === 'bokeh'
            ? (rndC - 0.5) * 16
            : fx.animation === 'rain'
              ? -22 - rndC * 14
              : fx.animation === 'fireflies'
                ? (rndC - 0.5) * 22
                : fx.animation === 'embers'
                  ? (rndC - 0.5) * 14
                  : fx.animation === 'constellation'
                    ? (rndC - 0.5) * 18
                    : fx.animation === 'dust'
                      ? (rndC - 0.5) * 8
                      : fx.animation === 'starfield' || fx.animation === 'shootingStars'
                        ? 3 + rndC * 6
                        : fx.animation === 'confetti'
                          ? (rndC - 0.5) * 18
                          : (rndC - 0.5) * 12,
        vy:
          fx.animation === 'bokeh'
            ? -8 - rndB * 12
            : fx.animation === 'rain'
              ? 260 + rndC * 170
              : fx.animation === 'fireflies'
                ? (rndB - 0.5) * 20
                : fx.animation === 'embers'
                  ? -24 - rndB * 36
                  : fx.animation === 'constellation'
                    ? (rndB - 0.5) * 16
                    : fx.animation === 'dust'
                      ? -4 + rndB * 10
                      : fx.animation === 'starfield' || fx.animation === 'shootingStars'
                        ? (rndB - 0.5) * 2.5
                        : fx.animation === 'confetti'
                          ? 20 + rndB * 28
                          : 22 + rndB * 32,
        phase: rndA * Math.PI * 2,
        alpha: 0.25 + rndC * 0.55,
        life: rndB * 4.5,
        maxLife: 3.5 + rndC * 2.5,
      };
    });

    // Sparse meteors for Shooting Stars
    const meteors: { x: number; y: number; vx: number; vy: number; len: number; life: number; maxLife: number; delay: number }[] =
      fx.animation === 'shootingStars'
        ? Array.from({ length: contained ? 2 : 3 }, (_, i) => ({
            x: ((i * 0.37 + 0.15) % 0.9) * width,
            y: ((i * 0.23) % 0.45) * height,
            vx: 260 + i * 45,
            vy: 145 + i * 28,
            len: 58 + i * 18,
            life: 0,
            maxLife: 0.9 + i * 0.15,
            delay: i * 1.9 + 0.6,
          }))
        : [];

    // Pre-render soft glow sprite once — replaces live CSS blur filter on canvas completely
    const glowSprite = document.createElement('canvas');
    glowSprite.width = 64;
    glowSprite.height = 64;
    const gCtx = glowSprite.getContext('2d');
    if (gCtx) {
      const spriteSoftness = Math.min(1, Math.max(0.25, 0.55 + fx.animBlur * 0.025));
      const [er, eg, eb] =
        fx.animation === 'embers' && !fx.animColor
          ? [251, 146, 60]
          : [cr, cg, cb];
      const spriteGrad = gCtx.createRadialGradient(32, 32, 0, 32, 32, 32);
      const midStop = fx.animation === 'fireflies' || fx.animation === 'embers' ? 0.32 : 0.55 * spriteSoftness;
      const coreAlpha = fx.animation === 'fireflies' || fx.animation === 'embers' ? 0.92 : 0.56;
      const midAlpha = fx.animation === 'fireflies' || fx.animation === 'embers' ? 0.36 : 0.22;
      spriteGrad.addColorStop(0, `rgba(${er}, ${eg}, ${eb}, ${coreAlpha})`);
      spriteGrad.addColorStop(Math.min(0.85, Math.max(0.12, midStop)), `rgba(${er}, ${eg}, ${eb}, ${midAlpha})`);
      spriteGrad.addColorStop(1, `rgba(${er}, ${eg}, ${eb}, 0)`);
      gCtx.fillStyle = spriteGrad;
      gCtx.fillRect(0, 0, 64, 64);
    }

    const unsubscribeGuard = subscribeMotionGuard();

    let rafId = 0;
    let lastTs = performance.now();
    let lastDrawTs = 0;
    let elapsed = 0;
    // Contained previews tick gently; fullscreen adapts if a frame runs slow
    let minFrameIntervalMs = contained ? 64 : 38; // ~15fps previews, ~26fps smooth ambient

    const draw = (now: number) => {
      if (isMotionPaused(now) || now - lastDrawTs < minFrameIntervalMs) {
        if (isMotionPaused(now)) lastTs = now;
        rafId = requestAnimationFrame(draw);
        return;
      }

      const drawStart = performance.now();
      const dt = Math.min(0.08, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      lastDrawTs = now;
      elapsed += dt * speed;

      if (fx.animation === 'matrix') {
        // Gentle translucent fade trail without clearing whole canvas
        ctx.fillStyle = isDark ? 'rgba(13, 15, 20, 0.16)' : 'rgba(247, 245, 240, 0.2)';
        ctx.fillRect(0, 0, width, height);
        ctx.font = `600 ${Math.max(10, matrixColW - 4)}px ui-monospace, Menlo, monospace`;
        ctx.fillStyle = `rgba(${cr}, ${cg}, ${cb}, ${isDark ? 0.58 : 0.44})`;
        for (let c = 0; c < matrixDrops.length; c++) {
          const y = matrixDrops[c] + dt * speed * (72 + (c % 4) * 20);
          const ch = MATRIX_GLYPHS[(Math.floor(elapsed * 5) + c * 3) % MATRIX_GLYPHS.length];
          ctx.fillText(ch, c * matrixColW + 2, y);
          matrixDrops[c] = y > height + 24 ? -Math.abs(((c * 37) % 120) + 12) : y;
        }
      } else {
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
          ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, 0.42)`;
          ctx.lineWidth = 1.2;
          ctx.lineCap = 'round';
          ctx.beginPath();
          for (const p of particles) {
            p.x += p.vx * dt * speed;
            p.y += p.vy * dt * speed;
            if (p.y > height + 30) {
              p.y = -30;
              p.x = (p.x + width * 1.3) % width;
            }
            if (p.x < -30) p.x = width + 20;
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(p.x + p.vx * 0.045, p.y + p.r);
          }
          ctx.stroke();
        } else if (fx.animation === 'snow') {
          ctx.fillStyle = `rgba(${isDark ? 245 : cr}, ${isDark ? 248 : cg}, ${isDark ? 255 : cb}, 0.56)`;
          ctx.beginPath();
          for (const p of particles) {
            p.y += p.vy * dt * speed;
            p.x += (p.vx + Math.sin(elapsed * 1.1 + p.phase) * 14) * dt * speed;
            if (p.y > height + 12) {
              p.y = -12;
              p.x = (p.x + width) % width;
            }
            if (p.x < -12) p.x = width + 12;
            if (p.x > width + 12) p.x = -12;
            ctx.moveTo(p.x + p.r, p.y);
            ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          }
          ctx.fill();
        } else if (fx.animation === 'dust') {
          ctx.fillStyle = `rgba(${isDark ? 236 : cr}, ${isDark ? 234 : cg}, ${isDark ? 228 : cb}, 0.36)`;
          ctx.beginPath();
          for (const p of particles) {
            p.x += (p.vx + Math.sin(elapsed * 0.65 + p.phase) * 7) * dt * speed;
            p.y += (p.vy + Math.cos(elapsed * 0.45 + p.phase) * 5) * dt * speed;
            if (p.x < -8) p.x = width + 8;
            if (p.x > width + 8) p.x = -8;
            if (p.y < -8) p.y = height + 8;
            if (p.y > height + 8) p.y = -8;
            ctx.moveTo(p.x + p.r, p.y);
            ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          }
          ctx.fill();
        } else if (fx.animation === 'grid') {
          const cell = Math.max(48, Math.round(74 / Math.max(0.55, density * 0.85)));
          const shiftX = (elapsed * 16) % cell;
          const shiftY = (elapsed * 16) % cell;
          ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, 0.22)`;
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
          const bands = auroraGrads.length;
          for (let b = 0; b < bands; b++) {
            const baseY = height * (0.24 + b * 0.17);
            const amp = 26 + b * 14;
            ctx.fillStyle = auroraGrads[b];
            ctx.beginPath();
            ctx.moveTo(0, height);
            for (let x = 0; x <= width; x += 36) {
              const y =
                baseY +
                Math.sin(x * 0.0055 + elapsed * (0.5 + b * 0.12) + b) * amp +
                Math.cos(x * 0.009 - elapsed * 0.35) * (amp * 0.42);
              ctx.lineTo(x, y);
            }
            ctx.lineTo(width, height);
            ctx.closePath();
            ctx.fill();
          }
        } else if (fx.animation === 'fireflies') {
          for (const p of particles) {
            p.x += (p.vx + Math.sin(elapsed * 0.85 + p.phase) * 13) * dt * speed;
            p.y += (p.vy + Math.cos(elapsed * 0.72 + p.phase) * 13) * dt * speed;
            if (p.x < -20) p.x = width + 20;
            if (p.x > width + 20) p.x = -20;
            if (p.y < -20) p.y = height + 20;
            if (p.y > height + 20) p.y = -20;

            const glow = 0.2 + 0.8 * Math.pow(0.5 + 0.5 * Math.sin(elapsed * 1.8 + p.phase * 2), 1.6);
            const haloR = p.r * 5.2;
            ctx.globalAlpha = Math.min(1, glow);
            ctx.drawImage(glowSprite, p.x - haloR, p.y - haloR, haloR * 2, haloR * 2);
          }
          ctx.globalAlpha = 1;
        } else if (fx.animation === 'embers') {
          for (const p of particles) {
            p.y += p.vy * dt * speed;
            p.x += (p.vx + Math.sin(elapsed * 1.5 + p.phase) * 18) * dt * speed;
            if (p.y < -24) {
              p.y = height + 20;
              p.x = (p.x + width * 1.17) % width;
            }
            if (p.x < -20) p.x = width + 20;
            if (p.x > width + 20) p.x = -20;

            const flicker = 0.55 + 0.45 * Math.sin(elapsed * 3.1 + p.phase * 2);
            const haloR = p.r * 4.4;
            ctx.globalAlpha = Math.min(1, p.alpha * flicker);
            ctx.drawImage(glowSprite, p.x - haloR, p.y - haloR, haloR * 2, haloR * 2);
          }
          ctx.globalAlpha = 1;
        } else if (fx.animation === 'constellation') {
          const maxDist = Math.min(130, Math.max(80, width * 0.14));
          const maxDistSq = maxDist * maxDist;
          for (const p of particles) {
            p.x += p.vx * dt * speed;
            p.y += p.vy * dt * speed;
            if (p.x < 0 || p.x > width) p.vx *= -1;
            if (p.y < 0 || p.y > height) p.vy *= -1;
          }
          // Batched connecting lines
          ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, 0.22)`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          for (let i = 0; i < particles.length; i++) {
            const a = particles[i];
            for (let j = i + 1; j < particles.length; j++) {
              const b = particles[j];
              const dx = a.x - b.x;
              const dy = a.y - b.y;
              if (dx * dx + dy * dy < maxDistSq) {
                ctx.moveTo(a.x, a.y);
                ctx.lineTo(b.x, b.y);
              }
            }
          }
          ctx.stroke();

          ctx.fillStyle = `rgba(${isDark ? 236 : cr}, ${isDark ? 242 : cg}, ${isDark ? 255 : cb}, 0.65)`;
          ctx.beginPath();
          for (const p of particles) {
            ctx.moveTo(p.x + p.r, p.y);
            ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          }
          ctx.fill();
        } else if (fx.animation === 'ripples') {
          const maxR = Math.min(width, height) * 0.34;
          ctx.lineWidth = 1.6;
          for (const p of particles) {
            const nextLife = (p.life ?? 0) + dt * speed * 0.65;
            const maxL = p.maxLife ?? 4;
            if (nextLife >= maxL) {
              p.life = 0;
              p.x = ((p.x * 1.37 + width * 0.29) % (width * 0.85)) + width * 0.075;
              p.y = ((p.y * 1.23 + height * 0.31) % (height * 0.8)) + height * 0.1;
            } else {
              p.life = nextLife;
            }
            const t = (p.life ?? 0) / maxL;
            const radius = 10 + t * maxR;
            const alpha = Math.sin(t * Math.PI) * 0.36;
            ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, ${alpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
            ctx.stroke();
          }
        } else if (fx.animation === 'starfield' || fx.animation === 'shootingStars') {
          ctx.fillStyle = `rgba(${isDark ? 248 : cr}, ${isDark ? 250 : cg}, ${isDark ? 255 : cb}, 0.62)`;
          ctx.beginPath();
          for (const p of particles) {
            p.x += p.vx * dt * speed;
            p.y += p.vy * dt * speed;
            if (p.x > width + 8) p.x = -8;
            if (p.y < -8) p.y = height + 8;
            if (p.y > height + 8) p.y = -8;
            const twinkle = 0.55 + 0.45 * Math.sin(elapsed * 1.6 + p.phase);
            const rr = p.r * twinkle;
            ctx.moveTo(p.x + rr, p.y);
            ctx.arc(p.x, p.y, rr, 0, Math.PI * 2);
          }
          ctx.fill();

          if (fx.animation === 'shootingStars') {
            ctx.lineCap = 'round';
            for (const m of meteors) {
              if (m.delay > 0) {
                m.delay -= dt * speed;
                continue;
              }
              m.life += dt * speed;
              m.x += m.vx * dt * speed;
              m.y += m.vy * dt * speed;
              if (m.life >= m.maxLife || m.x > width + 100 || m.y > height + 100) {
                m.life = 0;
                m.delay = 2.2 + ((m.x * 0.013) % 3.4);
                m.x = ((m.x + width * 0.31) % (width * 0.72));
                m.y = ((m.y + height * 0.19) % (height * 0.36));
                continue;
              }
              const fade = Math.sin((m.life / m.maxLife) * Math.PI);
              ctx.strokeStyle = `rgba(${isDark ? 240 : cr}, ${isDark ? 246 : cg}, ${isDark ? 255 : cb}, ${(fade * 0.78).toFixed(3)})`;
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.moveTo(m.x, m.y);
              ctx.lineTo(m.x - m.len * 0.85, m.y - m.len * 0.48);
              ctx.stroke();
            }
          }
        } else if (fx.animation === 'waves') {
          const layers = Math.max(2, Math.min(5, Math.round(3.5 * density)));
          for (let l = 0; l < layers; l++) {
            const yCenter = height * (0.28 + (l / layers) * 0.54);
            const amp = 18 + l * 8;
            ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, ${(0.18 + (l % 2) * 0.08).toFixed(3)})`;
            ctx.lineWidth = 2 + (l % 2);
            ctx.beginPath();
            for (let x = 0; x <= width; x += 28) {
              const y =
                yCenter +
                Math.sin(x * 0.008 + elapsed * (0.62 + l * 0.14) + l * 1.1) * amp +
                Math.cos(x * 0.004 - elapsed * 0.42) * (amp * 0.45);
              if (x === 0) ctx.moveTo(x, y);
              else ctx.lineTo(x, y);
            }
            ctx.stroke();
          }
        } else if (fx.animation === 'confetti') {
          for (const p of particles) {
            p.y += p.vy * dt * speed;
            p.x += (p.vx + Math.sin(elapsed * 1.3 + p.phase) * 16) * dt * speed;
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
            const angle = elapsed * 1.5 + p.phase;
            const cos = Math.cos(angle) * renderScale;
            const sin = Math.sin(angle) * renderScale;
            ctx.setTransform(cos, sin, -sin, cos, p.x * renderScale, p.y * renderScale);
            ctx.fillStyle = `rgba(${pr}, ${pg}, ${pb}, ${(p.alpha * 0.62).toFixed(3)})`;
            ctx.beginPath();
            ctx.ellipse(0, 0, p.r, p.r * 0.52, 0, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.setTransform(renderScale, 0, 0, renderScale, 0, 0);
        }
      }

      // Adaptive pacing: gently back off if a single frame ever runs heavy
      const frameCost = performance.now() - drawStart;
      if (!contained && frameCost > 8 && minFrameIntervalMs < 62) {
        minFrameIntervalMs = Math.min(62, minFrameIntervalMs + 6);
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      unsubscribeGuard();
      ro?.disconnect();
    };
  }, [accentColor, contained, fx.animBlur, fx.animColor, fx.animDensity, fx.animSpeed, fx.animation, isDark, respectReducedMotion]);

  if (fx.animation === 'none' || CSS_AMBIENT_ANIMATIONS.has(fx.animation)) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
      style={{
        opacity: fx.animOpacity / 100,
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

  const isCssAmbient = CSS_AMBIENT_ANIMATIONS.has(fx.animation);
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

      {/* Custom Wallpaper Color Tint Overlay (simple opacity layer, zero software blend) */}
      {fx.tintColor && fx.tintOpacity > 0 && (
        <div
          className="absolute inset-0"
          style={{
            backgroundColor: fx.tintColor,
            opacity: (fx.tintOpacity / 100) * 0.52,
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

      {/* Film Grain Overlay (composited directly with opacity — avoids full-screen mix-blend-mode readback) */}
      {!performanceMode && fx.grain > 0 && (
        <div
          className="absolute inset-0"
          style={{
            backgroundImage: GRAIN_SVG_URI,
            backgroundRepeat: 'repeat',
            backgroundSize: '140px 140px',
            opacity: (fx.grain / 100) * 0.42,
          }}
        />
      )}

      {/* Top-Layer Ambient Animation (pure GPU CSS layer or half-res sprite canvas) */}
      {shouldRenderAnimation &&
        (isCssAmbient ? (
          <CssAmbientLayer
            fx={fx}
            isDark={isDark}
            accentColor={accentColor}
            respectReducedMotion={respectReducedMotion}
          />
        ) : (
          <WallpaperAnimationCanvas
            fx={fx}
            isDark={isDark}
            accentColor={accentColor}
            contained={contained}
            respectReducedMotion={respectReducedMotion}
          />
        ))}
    </div>
  );
};
