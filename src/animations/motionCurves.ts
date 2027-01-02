import type {
  MotionCategoryId,
  MotionCurveConfig,
  MotionCurvePresetId,
  MotionCurvesMap,
} from '../types/settings';

export interface MotionCategoryMeta {
  id: MotionCategoryId;
  label: string;
  desc: string;
  defaultDurationMs: number;
  defaultBounce: number;
  defaultPresetId: MotionCurvePresetId;
}

export interface MotionCurvePresetMeta {
  id: MotionCurvePresetId;
  label: string;
  mode: 'spring' | 'curve';
  durationMs: number;
  bounce: number;
  bezier: [number, number, number, number];
}

export const MOTION_DURATION_MIN_MS = 80;
export const MOTION_DURATION_MAX_MS = 1200;
export const MOTION_BOUNCE_MIN = 0;
export const MOTION_BOUNCE_MAX = 60;

export const MOTION_CATEGORIES: MotionCategoryMeta[] = [
  {
    id: 'sheets',
    label: 'Sheets',
    desc: 'Bottom sheets, popovers & dialogs',
    defaultDurationMs: 420,
    defaultBounce: 5,
    defaultPresetId: 'mochy',
  },
  {
    id: 'pages',
    label: 'Pages',
    desc: 'Screen transitions between Home, Note & Settings',
    defaultDurationMs: 380,
    defaultBounce: 0,
    defaultPresetId: 'smooth',
  },
  {
    id: 'cards',
    label: 'Cards',
    desc: 'Note cards entering, lifting & morphing',
    defaultDurationMs: 340,
    defaultBounce: 12,
    defaultPresetId: 'snappy',
  },
  {
    id: 'bars',
    label: 'Bars',
    desc: 'Floating docks & editor toolbars',
    defaultDurationMs: 360,
    defaultBounce: 8,
    defaultPresetId: 'mochy',
  },
  {
    id: 'tabs',
    label: 'Tabs',
    desc: 'Segmented tabs & accordions',
    defaultDurationMs: 260,
    defaultBounce: 10,
    defaultPresetId: 'snappy',
  },
  {
    id: 'taps',
    label: 'Taps',
    desc: 'Button presses & tactile feedback',
    defaultDurationMs: 180,
    defaultBounce: 22,
    defaultPresetId: 'bouncy',
  },
  {
    id: 'fades',
    label: 'Fades',
    desc: 'Backdrops, overlays & color shifts',
    defaultDurationMs: 280,
    defaultBounce: 0,
    defaultPresetId: 'ease',
  },
  {
    id: 'scroll',
    label: 'Scroll',
    desc: 'Item reveals while scrolling notes & feeds',
    defaultDurationMs: 460,
    defaultBounce: 4,
    defaultPresetId: 'gentle',
  },
  {
    id: 'opening',
    label: 'Opening',
    desc: 'App launch splash reveal motion',
    defaultDurationMs: 580,
    defaultBounce: 20,
    defaultPresetId: 'overshoot',
  },
  {
    id: 'newNote',
    label: 'New Note',
    desc: 'Entrance when creating or opening a new note',
    defaultDurationMs: 360,
    defaultBounce: 8,
    defaultPresetId: 'mochy',
  },
];

export const MOTION_CURVE_PRESETS: MotionCurvePresetMeta[] = [
  {
    id: 'mochy',
    label: 'Mochy',
    mode: 'spring',
    durationMs: 420,
    bounce: 5,
    bezier: [0.22, 1.04, 0.36, 1],
  },
  {
    id: 'smooth',
    label: 'Smooth',
    mode: 'spring',
    durationMs: 380,
    bounce: 0,
    bezier: [0.32, 0.72, 0, 1],
  },
  {
    id: 'snappy',
    label: 'Snappy',
    mode: 'spring',
    durationMs: 260,
    bounce: 12,
    bezier: [0.2, 0.9, 0.3, 1],
  },
  {
    id: 'bouncy',
    label: 'Bouncy',
    mode: 'spring',
    durationMs: 480,
    bounce: 32,
    bezier: [0.34, 1.56, 0.64, 1],
  },
  {
    id: 'gentle',
    label: 'Gentle',
    mode: 'curve',
    durationMs: 520,
    bounce: 0,
    bezier: [0.25, 0.85, 0.35, 1],
  },
  {
    id: 'ease',
    label: 'Ease',
    mode: 'curve',
    durationMs: 340,
    bounce: 0,
    bezier: [0.42, 0, 0.58, 1],
  },
  {
    id: 'sharp',
    label: 'Sharp',
    mode: 'curve',
    durationMs: 220,
    bounce: 0,
    bezier: [0.16, 1, 0.3, 1],
  },
  {
    id: 'overshoot',
    label: 'Overshoot',
    mode: 'spring',
    durationMs: 460,
    bounce: 24,
    bezier: [0.22, 1.38, 0.44, 1],
  },
];

export const MOTION_PRESET_MAP: Record<MotionCurvePresetId, MotionCurvePresetMeta> =
  Object.fromEntries(MOTION_CURVE_PRESETS.map((p) => [p.id, p])) as Record<
    MotionCurvePresetId,
    MotionCurvePresetMeta
  >;

export const DEFAULT_MOTION_CURVES: MotionCurvesMap = MOTION_CATEGORIES.reduce(
  (acc, cat) => {
    const preset = MOTION_PRESET_MAP[cat.defaultPresetId];
    acc[cat.id] = {
      mode: preset.mode,
      durationMs: cat.defaultDurationMs,
      bounce: cat.defaultBounce,
      bezier: [...preset.bezier] as [number, number, number, number],
      presetId: preset.id,
    };
    return acc;
  },
  {} as MotionCurvesMap,
);

export function clampDurationMs(ms: number): number {
  if (!Number.isFinite(ms)) return 420;
  return Math.round(
    Math.max(MOTION_DURATION_MIN_MS, Math.min(MOTION_DURATION_MAX_MS, ms)),
  );
}

export function clampBounce(bounce: number): number {
  if (!Number.isFinite(bounce)) return 0;
  return Math.round(Math.max(MOTION_BOUNCE_MIN, Math.min(MOTION_BOUNCE_MAX, bounce)));
}

export function clampBezier(
  bezier: [number, number, number, number],
): [number, number, number, number] {
  return [
    Math.max(0, Math.min(1, Number(bezier[0].toFixed(2)))),
    Math.max(-0.4, Math.min(1.6, Number(bezier[1].toFixed(2)))),
    Math.max(0, Math.min(1, Number(bezier[2].toFixed(2)))),
    Math.max(-0.4, Math.min(1.6, Number(bezier[3].toFixed(2)))),
  ];
}

export function getResolvedCategoryCurve(
  category: MotionCategoryId,
  overrides?: Partial<MotionCurvesMap>,
): MotionCurveConfig {
  const base = DEFAULT_MOTION_CURVES[category];
  const custom = overrides?.[category];
  if (!custom) return base;
  return {
    mode: custom.mode === 'curve' ? 'curve' : 'spring',
    durationMs: clampDurationMs(custom.durationMs ?? base.durationMs),
    bounce: clampBounce(custom.bounce ?? base.bounce),
    bezier: Array.isArray(custom.bezier) && custom.bezier.length === 4
      ? clampBezier(custom.bezier as [number, number, number, number])
      : [...base.bezier] as [number, number, number, number],
    presetId: custom.presetId,
  };
}

export function isCurveCustomized(
  category: MotionCategoryId,
  curve: MotionCurveConfig,
): boolean {
  const base = DEFAULT_MOTION_CURVES[category];
  if (curve.mode !== base.mode) return true;
  if (Math.abs(curve.durationMs - base.durationMs) > 2) return true;
  if (curve.mode === 'spring') {
    return Math.abs(curve.bounce - base.bounce) > 0;
  }
  return base.bezier.some((v, idx) => Math.abs(v - curve.bezier[idx]) > 0.01);
}

/**
 * Evaluate a damped harmonic spring at normalized time t in [0, 1].
 * bouncePct in [0, 60] maps smoothly from critically damped (zeta = 1.0)
 * to lively underdamped overshoot (zeta ~ 0.36).
 */
export function evaluateSpringAt(t: number, bouncePct: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const b = clampBounce(bouncePct) / 100; // 0..0.60
  const zeta = Math.max(0.32, 1.0 - b * 1.12);
  // Natural angular frequency chosen so the spring visually settles nicely across [0, 1]
  const omega = 6.2 + b * 6.8;
  const s = t;
  if (zeta >= 0.999) {
    // Critically damped
    const decay = Math.exp(-omega * s);
    return 1 - (1 + omega * s) * decay;
  }
  const omegaD = omega * Math.sqrt(1 - zeta * zeta);
  const decay = Math.exp(-zeta * omega * s);
  const raw =
    1 -
    decay *
      (Math.cos(omegaD * s) +
        ((zeta * omega) / omegaD) * Math.sin(omegaD * s));
  // Blend endpoint cleanly to exact 1 at t=1 so CSS animations never snap
  const endWeight = s * s * s;
  const rawAt1 =
    1 -
    Math.exp(-zeta * omega) *
      (Math.cos(omegaD) + ((zeta * omega) / omegaD) * Math.sin(omegaD));
  return raw + (1 - rawAt1) * endWeight;
}

function cubicCoord(p0: number, p1: number, p2: number, p3: number, u: number): number {
  const inv = 1 - u;
  return (
    inv * inv * inv * p0 +
    3 * inv * inv * u * p1 +
    3 * inv * u * u * p2 +
    u * u * u * p3
  );
}

/**
 * Sample a CSS cubic-bezier(x1, y1, x2, y2) into normalized [x, y] pairs.
 */
export function sampleBezierPoints(
  bezier: [number, number, number, number],
  samples = 36,
): [number, number][] {
  const [x1, y1, x2, y2] = clampBezier(bezier);
  const pts: [number, number][] = [];
  for (let i = 0; i <= samples; i++) {
    const u = i / samples;
    pts.push([
      cubicCoord(0, x1, x2, 1, u),
      cubicCoord(0, y1, y2, 1, u),
    ]);
  }
  return pts;
}

/**
 * Sample a damped spring curve into normalized [t, y] pairs.
 */
export function sampleSpringPoints(
  bouncePct: number,
  samples = 36,
): [number, number][] {
  const pts: [number, number][] = [];
  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    pts.push([t, evaluateSpringAt(t, bouncePct)]);
  }
  return pts;
}

/**
 * Return a fallback cubic-bezier approximation for a spring bounce percentage.
 */
export function springToApproxBezier(bouncePct: number): string {
  const b = clampBounce(bouncePct);
  if (b <= 3) return 'cubic-bezier(0.22, 1, 0.36, 1)';
  if (b <= 12) return 'cubic-bezier(0.22, 1.08, 0.36, 1)';
  const y1 = Math.min(1.62, 1.08 + (b / 60) * 0.54);
  return `cubic-bezier(0.28, ${y1.toFixed(2)}, 0.42, 1)`;
}

/**
 * Convert a MotionCurveConfig into CSS duration + timing function strings.
 * Spring mode generates a 24-stop CSS linear(...) timing function for exact
 * parity between the SVG preview graph and live app animations.
 */
export function resolveCurveCss(curve: MotionCurveConfig): {
  durationCss: string;
  easingCss: string;
  fallbackBezier: string;
  bezierLabel: string;
} {
  const durationMs = clampDurationMs(curve.durationMs);
  const durationCss = `${durationMs}ms`;

  if (curve.mode === 'curve') {
    const [x1, y1, x2, y2] = clampBezier(curve.bezier);
    const bezierStr = `cubic-bezier(${x1}, ${y1}, ${x2}, ${y2})`;
    return {
      durationCss,
      easingCss: bezierStr,
      fallbackBezier: bezierStr,
      bezierLabel: `${x1}, ${y1}, ${x2}, ${y2}`,
    };
  }

  const pts = sampleSpringPoints(curve.bounce, 24);
  const stops = pts.map(([, y], idx) => {
    if (idx === 0) return '0';
    if (idx === pts.length - 1) return '1';
    return Number(y.toFixed(3)).toString();
  });
  const fallbackBezier = springToApproxBezier(curve.bounce);
  const [x1, y1, x2, y2] = clampBezier(curve.bezier);

  return {
    durationCss,
    easingCss: `linear(${stops.join(', ')})`,
    fallbackBezier,
    bezierLabel: `${x1}, ${y1}, ${x2}, ${y2}`,
  };
}

export function formatDurationSec(durationMs: number): string {
  return `${(clampDurationMs(durationMs) / 1000).toFixed(2)}s`;
}

/**
 * Return the settle handle coordinates [t, y] in normalized graph space [0..1, y]
 * for the interactive Spring curve graph.
 */
export function getSpringHandlePosition(curve: MotionCurveConfig): [number, number] {
  const normX =
    (clampDurationMs(curve.durationMs) - MOTION_DURATION_MIN_MS) /
    (MOTION_DURATION_MAX_MS - MOTION_DURATION_MIN_MS);
  // Display the handle nicely around the upper settle region matching the UI reference
  const t = 0.22 + normX * 0.62;
  const overshootY = 1 + (clampBounce(curve.bounce) / 60) * 0.26;
  return [t, overshootY];
}

export function buildCurveSvgPath(
  points: [number, number][],
  width: number,
  height: number,
  padX: number,
  topY: number,
  bottomY: number,
): string {
  if (points.length === 0) return '';
  const usableW = width - padX * 2;
  const spanY = bottomY - topY;
  return points
    .map(([t, y], i) => {
      const px = padX + t * usableW;
      const py = bottomY - y * spanY;
      return `${i === 0 ? 'M' : 'L'} ${px.toFixed(2)} ${py.toFixed(2)}`;
    })
    .join(' ');
}
