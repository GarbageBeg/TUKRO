import type React from 'react';
import type {
  PosterTextureBlend,
  PosterTextureId,
  PosterTextureTarget,
} from '../types/document';

export interface PosterTextureDef {
  id: Exclude<PosterTextureId, 'custom'>;
  label: string;
  baseTilePx: number;
  dataUri?: string;
}

const svgUri = (svg: string) => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;

export const POSTER_TEXTURES: PosterTextureDef[] = [
  { id: 'none', label: 'None', baseTilePx: 64 },
  {
    id: 'paper-grain',
    label: 'Paper Grain',
    baseTilePx: 140,
    dataUri: svgUri(
      `<svg xmlns='http://www.w3.org/2000/svg' width='140' height='140' viewBox='0 0 140 140'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/></filter><rect width='140' height='140' filter='url(%23n)' opacity='0.65'/></svg>`,
    ),
  },
  {
    id: 'linen',
    label: 'Linen',
    baseTilePx: 12,
    dataUri: svgUri(
      `<svg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12'><path d='M0 3h12M0 9h12M3 0v12M9 0v12' stroke='#000' stroke-opacity='0.35' stroke-width='0.75'/><path d='M0 6h12M6 0v12' stroke='#fff' stroke-opacity='0.28' stroke-width='0.6'/></svg>`,
    ),
  },
  {
    id: 'canvas-weave',
    label: 'Canvas',
    baseTilePx: 16,
    dataUri: svgUri(
      `<svg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 16 16'><rect width='16' height='16' fill='none'/><path d='M0 2h8v2H0zM8 6h8v2H8zM0 10h8v2H0zM8 14h8v2H8z' fill='#000' fill-opacity='0.28'/><path d='M2 0h2v8H2zM6 8h2v8H6zM10 0h2v8h-2zM14 8h2v8h-2z' fill='#fff' fill-opacity='0.24'/></svg>`,
    ),
  },
  {
    id: 'halftone',
    label: 'Halftone',
    baseTilePx: 12,
    dataUri: svgUri(
      `<svg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12'><circle cx='3' cy='3' r='1.35' fill='#000' fill-opacity='0.45'/><circle cx='9' cy='9' r='1.35' fill='#000' fill-opacity='0.45'/></svg>`,
    ),
  },
  {
    id: 'stripes',
    label: 'Diagonal',
    baseTilePx: 14,
    dataUri: svgUri(
      `<svg xmlns='http://www.w3.org/2000/svg' width='14' height='14' viewBox='0 0 14 14'><path d='M-3 14L14 -3M0 17L17 0M-6 7L7 -6' stroke='#000' stroke-opacity='0.34' stroke-width='1.5'/></svg>`,
    ),
  },
  {
    id: 'blueprint',
    label: 'Blueprint',
    baseTilePx: 24,
    dataUri: svgUri(
      `<svg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24'><path d='M24 0H0v24' fill='none' stroke='#000' stroke-opacity='0.36' stroke-width='1'/><path d='M12 0v24M0 12h24' fill='none' stroke='#000' stroke-opacity='0.14' stroke-width='0.6'/></svg>`,
    ),
  },
  {
    id: 'marble',
    label: 'Cloud Noise',
    baseTilePx: 180,
    dataUri: svgUri(
      `<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180' viewBox='0 0 180 180'><filter id='m'><feTurbulence type='turbulence' baseFrequency='0.025' numOctaves='3' stitchTiles='stitch'/><feColorMatrix type='saturate' values='0'/></filter><rect width='180' height='180' filter='url(%23m)' opacity='0.55'/></svg>`,
    ),
  },
];

export interface TextureOverlayInput {
  textureId?: PosterTextureId;
  customTextureUrl?: string | null;
  opacity?: number;
  scale?: number;
  blend?: PosterTextureBlend;
  target?: PosterTextureTarget;
}

export function buildPosterTextureStyle(
  input: TextureOverlayInput,
  layer: 'panel' | 'image',
): React.CSSProperties | null {
  const id = input.textureId ?? 'none';
  if (id === 'none') return null;

  const target = input.target ?? 'both';
  if (target !== 'both' && target !== layer) return null;

  const opacity = Math.min(0.9, Math.max(0.04, (input.opacity ?? 28) / 100));
  const scale = Math.min(2.5, Math.max(0.5, input.scale ?? 1));
  const blend = input.blend ?? 'soft-light';

  if (id === 'custom') {
    if (!input.customTextureUrl) return null;
    const tilePx = Math.round(180 * scale);
    return {
      backgroundImage: `url("${input.customTextureUrl}")`,
      backgroundRepeat: 'repeat',
      backgroundSize: `${tilePx}px auto`,
      opacity,
      mixBlendMode: blend,
    };
  }

  const def = POSTER_TEXTURES.find((t) => t.id === id);
  if (!def || !def.dataUri) return null;
  const tilePx = Math.round(def.baseTilePx * scale);
  return {
    backgroundImage: def.dataUri,
    backgroundRepeat: 'repeat',
    backgroundSize: `${tilePx}px ${tilePx}px`,
    opacity,
    mixBlendMode: blend,
  };
}
