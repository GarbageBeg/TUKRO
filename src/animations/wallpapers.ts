import type { WallpaperAnimationId, WallpaperEffectsConfig } from '../types/settings';

export const DEFAULT_WALLPAPER_EFFECTS: WallpaperEffectsConfig = {
  blur: 0,
  brightness: 100,
  contrast: 100,
  saturation: 100,
  vignette: 0,
  grain: 0,
  tintColor: '',
  tintOpacity: 0,
  animation: 'none',
  animOpacity: 60,
  animSpeed: 1,
  animDensity: 1,
  animBlur: 0,
  animColor: '',
  showAnimWithoutWallpaper: true,
};

export const WALLPAPER_ANIMATION_OPTIONS: {
  id: WallpaperAnimationId;
  label: string;
  desc: string;
}[] = [
  { id: 'none', label: 'Off', desc: 'Static wallpaper' },
  { id: 'bokeh', label: 'Bokeh', desc: 'Soft floating glow orbs' },
  { id: 'rain', label: 'Rain', desc: 'Crisp falling streaks' },
  { id: 'snow', label: 'Snow', desc: 'Drifting winter flakes' },
  { id: 'grid', label: 'Grid', desc: 'Scrolling luminous mesh' },
  { id: 'aurora', label: 'Aurora', desc: 'Flowing atmospheric waves' },
  { id: 'fireflies', label: 'Fireflies', desc: 'Wandering glowing sparks' },
  { id: 'starfield', label: 'Starfield', desc: 'Twinkling cosmic drift' },
  { id: 'waves', label: 'Silk Waves', desc: 'Layered flowing ribbons' },
  { id: 'confetti', label: 'Soft Petals', desc: 'Gentle tumbling shapes' },
  { id: 'nebula', label: 'Nebula Drift', desc: 'GPU color cloud veil' },
  { id: 'sunbeams', label: 'Light Rays', desc: 'GPU diagonal sunbeams' },
  { id: 'embers', label: 'Floating Embers', desc: 'Warm rising glow sparks' },
  { id: 'constellation', label: 'Constellations', desc: 'Linked drifting stars' },
  { id: 'dust', label: 'Dust Motes', desc: 'Quiet backlit specks' },
  { id: 'ripples', label: 'Ocean Ripples', desc: 'Expanding water rings' },
  { id: 'matrix', label: 'Matrix Rain', desc: 'Falling accent glyphs' },
  { id: 'shootingStars', label: 'Shooting Stars', desc: 'Twilight meteor trails' },
];

/** Ambient wallpaper layers rendered strictly with GPU-composited CSS keyframes (zero JS frame loop). */
export const CSS_AMBIENT_ANIMATIONS: ReadonlySet<WallpaperAnimationId> = new Set([
  'nebula',
  'sunbeams',
]);

export function normalizeWallpaperEffects(
  raw?: Partial<WallpaperEffectsConfig> | null,
): WallpaperEffectsConfig {
  return {
    ...DEFAULT_WALLPAPER_EFFECTS,
    ...(raw ?? {}),
    blur: clampNum(raw?.blur, 0, 24, 0),
    brightness: clampNum(raw?.brightness, 50, 140, 100),
    contrast: clampNum(raw?.contrast, 70, 140, 100),
    saturation: clampNum(raw?.saturation, 0, 180, 100),
    vignette: clampNum(raw?.vignette, 0, 80, 0),
    grain: clampNum(raw?.grain, 0, 40, 0),
    tintColor: typeof raw?.tintColor === 'string' ? raw.tintColor : '',
    tintOpacity: clampNum(raw?.tintOpacity, 0, 65, 0),
    animation: raw?.animation ?? 'none',
    animOpacity: clampNum(raw?.animOpacity, 10, 100, 60),
    animSpeed: clampNum(raw?.animSpeed, 0.3, 2.5, 1),
    animDensity: clampNum(raw?.animDensity, 0.3, 2.0, 1),
    animBlur: clampNum(raw?.animBlur, 0, 16, 0),
    animColor: typeof raw?.animColor === 'string' ? raw.animColor : '',
    showAnimWithoutWallpaper: raw?.showAnimWithoutWallpaper !== false,
  };
}

export function computeWallpaperImageFilter(fx: WallpaperEffectsConfig): string {
  const parts: string[] = [];
  if (fx.blur > 0) parts.push(`blur(${fx.blur}px)`);
  if (fx.brightness !== 100) parts.push(`brightness(${fx.brightness}%)`);
  if (fx.contrast !== 100) parts.push(`contrast(${fx.contrast}%)`);
  if (fx.saturation !== 100) parts.push(`saturate(${fx.saturation}%)`);
  return parts.length > 0 ? parts.join(' ') : 'none';
}

function clampNum(val: number | undefined, min: number, max: number, fallback: number): number {
  if (typeof val !== 'number' || Number.isNaN(val)) return fallback;
  return Math.min(max, Math.max(min, val));
}
