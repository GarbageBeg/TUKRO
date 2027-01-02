import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Pin, PinOff, Play, RotateCcw } from 'lucide-react';
import type {
  AppSettings,
  MotionCategoryId,
  MotionCurveConfig,
  MotionCurveMode,
  NewNoteAnimationStyle,
  NewNoteMorphStyle,
  NewNoteTakeoverStyle,
  OpeningAnimationConfig,
  OpeningAnimationStyle,
  ScrollAnimationConfig,
} from '../types/settings';
import {
  DEFAULT_OPENING_ANIMATION,
  DEFAULT_SCROLL_ANIMATION,
} from '../storage/defaults';
import { NewNoteTakeoverOverlay } from '../ui/NewNoteActionHub';
import { StudioSlider, useStudioPinPreview } from '../ui/StudioSlider';
import { triggerHaptic } from '../ui/utils';
import { TukroLogo } from '../ui/TukroLogo';
import { SCROLL_ANIMATION_META } from './motion';
import {
  DEFAULT_MOTION_CURVES,
  MOTION_BOUNCE_MAX,
  MOTION_BOUNCE_MIN,
  MOTION_CATEGORIES,
  MOTION_CURVE_PRESETS,
  MOTION_DURATION_MAX_MS,
  MOTION_DURATION_MIN_MS,
  type MotionCurvePresetMeta,
  buildCurveSvgPath,
  clampBezier,
  clampBounce,
  clampDurationMs,
  formatDurationSec,
  getResolvedCategoryCurve,
  getSpringHandlePosition,
  isCurveCustomized,
  resolveCurveCss,
  sampleBezierPoints,
  sampleSpringPoints,
} from './motionCurves';
import { OpeningAnimationOverlay } from './OpeningAnimationOverlay';

interface AnimationStudioProps {
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => Promise<void>;
}

const OPENING_STYLES: { id: OpeningAnimationStyle; label: string }[] = [
  { id: 'morph-icon', label: 'Morph Mark' },
  { id: 'letter-bloom', label: 'Letter Bloom' },
  { id: 'glass-ripple', label: 'Glass Ripple' },
  { id: 'zoom-wipe', label: 'Zoom Wipe' },
  { id: 'none', label: 'Off' },
];

const NEW_NOTE_STYLES: { id: NewNoteAnimationStyle; label: string }[] = [
  { id: 'expand-fade', label: 'Expand & Fade' },
  { id: 'slide-up', label: 'Slide Up' },
  { id: 'scale-pop', label: 'Scale Pop' },
  { id: 'cross-fade', label: 'Cross-Fade' },
  { id: 'off', label: 'Off' },
];

const NEW_NOTE_MORPH_STYLES: { id: NewNoteMorphStyle; label: string }[] = [
  { id: 'pill-bloom', label: 'Pill Bloom' },
  { id: 'icon-pop', label: 'Icon Pop' },
  { id: 'glass-ripple', label: 'Glass Ripple' },
  { id: 'crisp-snap', label: 'Crisp Snap' },
  { id: 'off', label: 'Off' },
];

const NEW_NOTE_TAKEOVER_STYLES: { id: NewNoteTakeoverStyle; label: string }[] = [
  { id: 'radial-bloom', label: 'Radial Bloom' },
  { id: 'sheet-zoom', label: 'Sheet Zoom' },
  { id: 'curtain-wipe', label: 'Curtain Wipe' },
  { id: 'velvet-dissolve', label: 'Velvet Dissolve' },
  { id: 'none', label: 'Off' },
];

const GRAPH_W = 360;
const GRAPH_H = 228;
const GRAPH_PAD_X = 24;
const GRAPH_TOP_Y = 62;
const GRAPH_BOTTOM_Y = 186;

const THUMB_W = 64;
const THUMB_H = 38;

function supportsLinearEasing(): boolean {
  return (
    typeof CSS !== 'undefined' &&
    typeof CSS.supports === 'function' &&
    CSS.supports('animation-timing-function', 'linear(0, 1)')
  );
}

interface CurveMiniPreviewProps {
  category: MotionCategoryId;
  active: boolean;
  durationMs: number;
  easing: string;
  newNoteStyle?: NewNoteAnimationStyle;
  newNoteMorph?: NewNoteMorphStyle;
  newNoteTakeover?: NewNoteTakeoverStyle;
}

const CurveMiniPreview: React.FC<CurveMiniPreviewProps> = ({
  category,
  active,
  durationMs,
  easing,
  newNoteStyle = 'expand-fade',
  newNoteMorph = 'pill-bloom',
  newNoteTakeover = 'radial-bloom',
}) => {
  const transitionStyle: React.CSSProperties = {
    transitionProperty: 'transform, opacity',
    transitionDuration: active ? `${durationMs}ms` : '0ms',
    transitionTimingFunction: easing,
  };

  if (category === 'sheets') {
    return (
      <div className="relative h-[132px] w-[124px] overflow-hidden rounded-[22px] border border-[var(--nx-border)] bg-[var(--nx-surface-alt)] p-2.5">
        <div
          style={{
            ...transitionStyle,
            transform: active ? 'translate3d(0, 0, 0)' : 'translate3d(0, 44px, 0)',
            opacity: active ? 1 : 0.35,
          }}
          className="h-full w-full space-y-2.5"
        >
          <div className="mx-auto h-1.5 w-12 rounded-full bg-[var(--nx-text)]" />
          <div className="grid grid-cols-2 gap-1.5">
            <div className="h-9 rounded-lg bg-[var(--nx-text-muted)]/35" />
            <div className="h-9 rounded-lg bg-[var(--nx-text-muted)]/35" />
          </div>
          <div className="h-1.5 w-10 rounded-full bg-[var(--nx-text-muted)]/30" />
          <div className="grid grid-cols-2 gap-1.5">
            <div className="h-9 rounded-lg bg-[var(--nx-text-muted)]/28" />
            <div className="h-9 rounded-lg bg-[var(--nx-text-muted)]/28" />
          </div>
        </div>
      </div>
    );
  }

  if (category === 'pages') {
    return (
      <div className="relative flex h-[132px] w-[124px] items-center justify-center overflow-hidden rounded-[22px] border border-[var(--nx-border)] bg-[var(--nx-surface-alt)] p-3">
        <div className="absolute inset-3 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)]/55" />
        <div
          style={{
            ...transitionStyle,
            transform: active
              ? 'translate3d(0, 0, 0) scale(1)'
              : 'translate3d(34px, 0, 0) scale(0.95)',
            opacity: active ? 1 : 0.25,
          }}
          className="relative z-10 flex h-full w-full flex-col justify-between rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] p-2.5 shadow-sm"
        >
          <div className="h-2 w-12 rounded-full bg-[var(--nx-text)]" />
          <div className="space-y-1.5">
            <div className="h-1.5 w-full rounded-full bg-[var(--nx-text-muted)]/40" />
            <div className="h-1.5 w-4/5 rounded-full bg-[var(--nx-text-muted)]/30" />
            <div className="h-1.5 w-3/5 rounded-full bg-[var(--nx-text-muted)]/25" />
          </div>
          <div className="h-5 w-full rounded-md bg-[var(--nx-accent)]/20" />
        </div>
      </div>
    );
  }

  if (category === 'cards') {
    return (
      <div className="relative flex h-[132px] w-[124px] flex-col justify-center gap-2 overflow-hidden rounded-[22px] border border-[var(--nx-border)] bg-[var(--nx-surface-alt)] p-3">
        {[0, 1].map((idx) => (
          <div
            key={idx}
            style={{
              ...transitionStyle,
              transitionDelay: active ? `${idx * 45}ms` : '0ms',
              transform: active
                ? 'translate3d(0, 0, 0) scale(1)'
                : `translate3d(0, ${26 + idx * 10}px, 0) scale(0.88)`,
              opacity: active ? 1 : 0.25,
            }}
            className="flex flex-col gap-1.5 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] p-2.5"
          >
            <div className={`h-2 rounded-full ${idx === 0 ? 'w-14 bg-[var(--nx-text)]' : 'w-10 bg-[var(--nx-text-muted)]/70'}`} />
            <div className="h-1.5 w-full rounded-full bg-[var(--nx-text-muted)]/30" />
          </div>
        ))}
      </div>
    );
  }

  if (category === 'bars') {
    return (
      <div className="relative flex h-[132px] w-[124px] flex-col items-center justify-end overflow-hidden rounded-[22px] border border-[var(--nx-border)] bg-[var(--nx-surface-alt)] p-3">
        <div
          style={{
            ...transitionStyle,
            transform: active
              ? 'translate3d(0, 0, 0) scale(1)'
              : 'translate3d(0, 32px, 0) scale(0.9)',
            opacity: active ? 1 : 0.3,
          }}
          className="flex h-11 w-full items-center justify-between rounded-full border border-[var(--nx-border)] bg-[var(--nx-surface)] px-2.5 shadow-sm"
        >
          <div className="h-4 w-4 rounded-full bg-[var(--nx-text-muted)]/35" />
          <div className="h-4 w-4 rounded-full bg-[var(--nx-text-muted)]/35" />
          <div className="h-6 w-8 rounded-full bg-[var(--nx-accent)]" />
        </div>
      </div>
    );
  }

  if (category === 'tabs') {
    return (
      <div className="relative flex h-[132px] w-[124px] flex-col items-center justify-center gap-3 overflow-hidden rounded-[22px] border border-[var(--nx-border)] bg-[var(--nx-surface-alt)] p-3">
        <div className="relative flex h-9 w-full items-center rounded-full border border-[var(--nx-border)] bg-[var(--nx-surface)] p-1">
          <div
            style={{
              ...transitionStyle,
              transform: active ? 'translate3d(48px, 0, 0)' : 'translate3d(0, 0, 0)',
            }}
            className="h-full w-[44px] rounded-full bg-[var(--nx-accent)]"
          />
        </div>
        <div className="w-full space-y-1.5 px-1">
          <div
            style={{
              ...transitionStyle,
              transform: active ? 'translate3d(0, 0, 0)' : 'translate3d(-12px, 0, 0)',
              opacity: active ? 1 : 0.3,
            }}
            className="h-2 w-14 rounded-full bg-[var(--nx-text)]/80"
          />
          <div className="h-1.5 w-full rounded-full bg-[var(--nx-text-muted)]/30" />
        </div>
      </div>
    );
  }

  if (category === 'taps') {
    return (
      <div className="relative flex h-[132px] w-[124px] items-center justify-center overflow-hidden rounded-[22px] border border-[var(--nx-border)] bg-[var(--nx-surface-alt)] p-3">
        <div
          style={{
            ...transitionStyle,
            transform: active ? 'scale(1)' : 'scale(0.84)',
          }}
          className="flex h-14 w-20 items-center justify-center rounded-2xl bg-[var(--nx-accent)] text-xs font-semibold text-[var(--nx-accent-contrast)] shadow-md"
        >
          Tap
        </div>
      </div>
    );
  }

  if (category === 'fades') {
    return (
      <div className="relative flex h-[132px] w-[124px] items-center justify-center overflow-hidden rounded-[22px] border border-[var(--nx-border)] bg-[var(--nx-surface-alt)] p-3">
        <div
          style={{
            transitionProperty: 'opacity',
            transitionDuration: active ? `${durationMs}ms` : '0ms',
            transitionTimingFunction: easing,
            opacity: active ? 1 : 0.12,
          }}
          className="flex h-full w-full flex-col justify-center gap-2 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] p-3"
        >
          <div className="h-2.5 w-12 rounded-full bg-[var(--nx-text)]" />
          <div className="h-1.5 w-full rounded-full bg-[var(--nx-text-muted)]/45" />
          <div className="h-1.5 w-3/4 rounded-full bg-[var(--nx-text-muted)]/35" />
        </div>
      </div>
    );
  }

  if (category === 'scroll') {
    return (
      <div className="relative flex h-[132px] w-[124px] flex-col justify-center gap-1.5 overflow-hidden rounded-[22px] border border-[var(--nx-border)] bg-[var(--nx-surface-alt)] p-3">
        {[0, 1, 2].map((idx) => (
          <div
            key={idx}
            style={{
              ...transitionStyle,
              transitionDelay: active ? `${idx * 55}ms` : '0ms',
              transform: active
                ? 'translate3d(0, 0, 0)'
                : `translate3d(0, ${20 + idx * 8}px, 0)`,
              opacity: active ? 1 : 0.18,
            }}
            className="h-6 w-full rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface)] px-2 flex items-center"
          >
            <div className={`h-1.5 rounded-full bg-[var(--nx-text-muted)]/55 ${idx === 0 ? 'w-12' : idx === 1 ? 'w-16' : 'w-9'}`} />
          </div>
        ))}
      </div>
    );
  }

  if (category === 'newNote') {
    const startTransform =
      newNoteTakeover === 'sheet-zoom'
        ? 'translate3d(20px, 24px, 0) scale(0.35)'
        : newNoteTakeover === 'curtain-wipe'
          ? 'translate3d(0, 42px, 0) scale(0.95)'
          : newNoteStyle === 'slide-up'
            ? 'translate3d(0, 32px, 0)'
            : newNoteStyle === 'scale-pop'
              ? 'scale(0.76)'
              : newNoteStyle === 'cross-fade' || (newNoteStyle === 'off' && newNoteTakeover === 'none')
                ? 'none'
                : 'scale(0.82) translate3d(0, 14px, 0)';
    const startOpacity = newNoteStyle === 'off' && newNoteTakeover === 'none' ? 1 : 0.12;
    return (
      <div className="relative flex h-[132px] w-[124px] items-center justify-center overflow-hidden rounded-[22px] border border-[var(--nx-border)] bg-[var(--nx-surface-alt)] p-3">
        <div
          style={{
            ...transitionStyle,
            transitionDuration:
              newNoteStyle === 'off' && newNoteTakeover === 'none'
                ? '0ms'
                : transitionStyle.transitionDuration,
            transform: active ? 'translate3d(0, 0, 0) scale(1)' : startTransform,
            opacity: active ? 1 : startOpacity,
          }}
          className="flex h-full w-full flex-col gap-2 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] p-2.5 shadow-sm"
        >
          <div className="flex items-center justify-between">
            <div className="h-2.5 w-11 rounded-full bg-[var(--nx-text)]" />
            <div
              style={{
                ...transitionStyle,
                transform: active
                  ? newNoteMorph === 'off'
                    ? 'scale(1)'
                    : 'scale(1) rotate(45deg)'
                  : 'scale(0.8)',
              }}
              className="h-3.5 w-3.5 rounded-full bg-[var(--nx-accent)]"
            />
          </div>
          <div className="h-px w-full bg-[var(--nx-border)]" />
          <div className="grid grid-cols-2 gap-1.5 pt-0.5">
            <div className="h-7 rounded-lg bg-[var(--nx-accent)]/85" />
            <div className="h-7 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-surface-alt)]" />
          </div>
          <div className="mt-auto h-1.5 w-10 rounded-full bg-[var(--nx-text-muted)]/35" />
        </div>
      </div>
    );
  }

  // Opening splash monogram preview
  return (
    <div className="relative flex h-[132px] w-[124px] flex-col items-center justify-center gap-2 overflow-hidden rounded-[22px] border border-[var(--nx-border)] bg-[var(--nx-surface-alt)] p-3">
      <div
        style={{
          ...transitionStyle,
          transform: active ? 'scale(1) rotate(0deg)' : 'scale(0.55) rotate(-14deg)',
          opacity: active ? 1 : 0.2,
        }}
        className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)] shadow-sm"
      >
        <TukroLogo size={28} />
      </div>
      <div
        style={{
          ...transitionStyle,
          transform: active ? 'translate3d(0, 0, 0)' : 'translate3d(0, 10px, 0)',
          opacity: active ? 1 : 0,
        }}
        className="text-[11px] font-semibold tracking-[0.16em] text-[var(--nx-text)]"
      >
        TUKRO
      </div>
    </div>
  );
};

export const AnimationStudio: React.FC<AnimationStudioProps> = ({
  settings,
  onUpdateSettings,
}) => {
  const [activeCategory, setActiveCategory] = useState<MotionCategoryId>('sheets');
  const [animActive, setAnimActive] = useState(true);
  const [copiedBezier, setCopiedBezier] = useState(false);
  const [replayOpeningKey, setReplayOpeningKey] = useState<number | null>(null);
  const [previewTakeoverKey, setPreviewTakeoverKey] = useState<number | null>(null);
  const [dragTarget, setDragTarget] = useState<'spring' | 'p1' | 'p2' | null>(null);
  const [pinPreview, togglePinPreview] = useStudioPinPreview();
  const svgRef = useRef<SVGSVGElement | null>(null);
  const replayRafRef = useRef<number | null>(null);
  const pendingPatchRef = useRef<Partial<Record<MotionCategoryId, MotionCurveConfig>> | null>(null);
  const saveTimerRef = useRef<number | null>(null);

  const [localCurves, setLocalCurves] = useState<Partial<Record<MotionCategoryId, MotionCurveConfig>>>(
    () => settings.motionCurves ?? {},
  );

  // Sync external updates (e.g. backup import or profile switch)
  useEffect(() => {
    setLocalCurves(settings.motionCurves ?? {});
  }, [settings.motionCurves]);

  const currentCurve = useMemo(
    () => getResolvedCategoryCurve(activeCategory, localCurves),
    [activeCategory, localCurves],
  );

  const activeCategoryMeta = useMemo(
    () => MOTION_CATEGORIES.find((c) => c.id === activeCategory) ?? MOTION_CATEGORIES[0],
    [activeCategory],
  );

  const customizedCount = useMemo(
    () =>
      MOTION_CATEGORIES.filter((cat) =>
        isCurveCustomized(cat.id, getResolvedCategoryCurve(cat.id, localCurves)),
      ).length,
    [localCurves],
  );

  const resolvedCss = useMemo(() => resolveCurveCss(currentCurve), [currentCurve]);
  const effectiveEasing = useMemo(
    () => (supportsLinearEasing() ? resolvedCss.easingCss : resolvedCss.fallbackBezier),
    [resolvedCss],
  );

  const opening = settings.openingAnimation ?? DEFAULT_OPENING_ANIMATION;
  const scrollAnim = settings.scrollAnimation ?? DEFAULT_SCROLL_ANIMATION;

  const triggerReplay = useCallback(() => {
    if (replayRafRef.current !== null) {
      cancelAnimationFrame(replayRafRef.current);
    }
    setAnimActive(false);
    replayRafRef.current = requestAnimationFrame(() => {
      replayRafRef.current = requestAnimationFrame(() => {
        setAnimActive(true);
        replayRafRef.current = null;
      });
    });
  }, []);

  useEffect(() => {
    triggerReplay();
  }, [activeCategory, triggerReplay]);

  useEffect(() => {
    return () => {
      if (replayRafRef.current !== null) cancelAnimationFrame(replayRafRef.current);
      if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current);
    };
  }, []);

  const persistCurves = useCallback(
    (nextMap: Partial<Record<MotionCategoryId, MotionCurveConfig>>, immediate = false) => {
      setLocalCurves(nextMap);
      pendingPatchRef.current = nextMap;
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      if (immediate) {
        const snapshot = pendingPatchRef.current;
        pendingPatchRef.current = null;
        void onUpdateSettings({ motionCurves: snapshot ?? {} });
        return;
      }
      saveTimerRef.current = window.setTimeout(() => {
        const snapshot = pendingPatchRef.current;
        pendingPatchRef.current = null;
        saveTimerRef.current = null;
        if (snapshot) {
          void onUpdateSettings({ motionCurves: snapshot });
        }
      }, 90);
    },
    [onUpdateSettings],
  );

  const updateCurrentCurve = useCallback(
    (patch: Partial<MotionCurveConfig>, { replay = false, immediate = false } = {}) => {
      const merged: MotionCurveConfig = {
        ...currentCurve,
        ...patch,
        presetId: patch.presetId,
      };
      merged.durationMs = clampDurationMs(merged.durationMs);
      merged.bounce = clampBounce(merged.bounce);
      merged.bezier = clampBezier(merged.bezier);
      const nextMap = { ...localCurves, [activeCategory]: merged };
      persistCurves(nextMap, immediate);
      if (replay) triggerReplay();
    },
    [activeCategory, currentCurve, localCurves, persistCurves, triggerReplay],
  );

  const handleSelectPreset = (preset: MotionCurvePresetMeta) => {
    triggerHaptic('tap');
    updateCurrentCurve(
      {
        mode: preset.mode,
        durationMs: preset.durationMs,
        bounce: preset.bounce,
        bezier: [...preset.bezier] as [number, number, number, number],
        presetId: preset.id,
      },
      { replay: true, immediate: true },
    );
  };

  const handleSwitchMode = (mode: MotionCurveMode) => {
    if (currentCurve.mode === mode) return;
    triggerHaptic('tap');
    updateCurrentCurve({ mode, presetId: undefined }, { replay: true, immediate: true });
  };

  const handleResetActive = () => {
    triggerHaptic('snap');
    const nextMap = { ...localCurves };
    delete nextMap[activeCategory];
    persistCurves(nextMap, true);
    triggerReplay();
  };

  const handleResetAll = () => {
    triggerHaptic('snap');
    persistCurves({}, true);
    triggerReplay();
  };

  const handleCopyBezier = async () => {
    try {
      await navigator.clipboard.writeText(`cubic-bezier(${resolvedCss.bezierLabel})`);
      setCopiedBezier(true);
      triggerHaptic('tap');
      window.setTimeout(() => setCopiedBezier(false), 1400);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  const updateOpening = (patch: Partial<OpeningAnimationConfig>) => {
    void onUpdateSettings({ openingAnimation: { ...opening, ...patch } });
  };

  const updateScrollAnim = (patch: Partial<ScrollAnimationConfig>) => {
    void onUpdateSettings({ scrollAnimation: { ...scrollAnim, ...patch } });
  };

  // Interactive SVG graph coordinates
  const graphPoints = useMemo(
    () =>
      currentCurve.mode === 'spring'
        ? sampleSpringPoints(currentCurve.bounce, 44)
        : sampleBezierPoints(currentCurve.bezier, 44),
    [currentCurve.bezier, currentCurve.bounce, currentCurve.mode],
  );

  const curvePath = useMemo(
    () => buildCurveSvgPath(graphPoints, GRAPH_W, GRAPH_H, GRAPH_PAD_X, GRAPH_TOP_Y, GRAPH_BOTTOM_Y),
    [graphPoints],
  );

  const usableW = GRAPH_W - GRAPH_PAD_X * 2;
  const spanY = GRAPH_BOTTOM_Y - GRAPH_TOP_Y;

  const toGraphPx = (x: number, y: number): [number, number] => [
    GRAPH_PAD_X + x * usableW,
    GRAPH_BOTTOM_Y - y * spanY,
  ];

  const [springHandleT, springHandleY] = getSpringHandlePosition(currentCurve);
  const [springHx, springHy] = toGraphPx(springHandleT, springHandleY);
  const [p1x, p1y] = toGraphPx(currentCurve.bezier[0], currentCurve.bezier[1]);
  const [p2x, p2y] = toGraphPx(currentCurve.bezier[2], currentCurve.bezier[3]);
  const [startX, startY] = toGraphPx(0, 0);
  const [endX, endY] = toGraphPx(1, 1);

  const pointerToNormalized = (clientX: number, clientY: number): [number, number] | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const vx = ((clientX - rect.left) / rect.width) * GRAPH_W;
    const vy = ((clientY - rect.top) / rect.height) * GRAPH_H;
    const nx = (vx - GRAPH_PAD_X) / usableW;
    const ny = (GRAPH_BOTTOM_Y - vy) / spanY;
    return [nx, ny];
  };

  const applyGraphDrag = (target: 'spring' | 'p1' | 'p2', clientX: number, clientY: number) => {
    const norm = pointerToNormalized(clientX, clientY);
    if (!norm) return;
    const [nx, ny] = norm;
    if (target === 'spring') {
      const durRatio = Math.max(0, Math.min(1, (nx - 0.22) / 0.62));
      const nextDuration =
        MOTION_DURATION_MIN_MS + durRatio * (MOTION_DURATION_MAX_MS - MOTION_DURATION_MIN_MS);
      const bounceRatio = Math.max(0, Math.min(1, (ny - 1) / 0.28));
      const nextBounce = bounceRatio * MOTION_BOUNCE_MAX;
      updateCurrentCurve({
        mode: 'spring',
        durationMs: nextDuration,
        bounce: nextBounce,
        presetId: undefined,
      });
      return;
    }

    const nextBezier: [number, number, number, number] = [...currentCurve.bezier];
    if (target === 'p1') {
      nextBezier[0] = nx;
      nextBezier[1] = ny;
    } else {
      nextBezier[2] = nx;
      nextBezier[3] = ny;
    }
    updateCurrentCurve({
      mode: 'curve',
      bezier: nextBezier,
      presetId: undefined,
    });
  };

  const handleGraphPointerDown = (
    e: React.PointerEvent<SVGSVGElement>,
  ) => {
    const norm = pointerToNormalized(e.clientX, e.clientY);
    if (!norm) return;
    let target: 'spring' | 'p1' | 'p2' = 'spring';
    if (currentCurve.mode === 'curve') {
      const d1 = Math.hypot(norm[0] - currentCurve.bezier[0], norm[1] - currentCurve.bezier[1]);
      const d2 = Math.hypot(norm[0] - currentCurve.bezier[2], norm[1] - currentCurve.bezier[3]);
      target = d1 <= d2 ? 'p1' : 'p2';
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragTarget(target);
    applyGraphDrag(target, e.clientX, e.clientY);
  };

  const handleGraphPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragTarget) return;
    applyGraphDrag(dragTarget, e.clientX, e.clientY);
  };

  const handleGraphPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragTarget) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setDragTarget(null);
    persistCurves(localCurves, true);
    triggerReplay();
  };

  return (
    <div className="space-y-4">
      {/* Header row matching reference screenshot */}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2
            style={{ fontFamily: 'var(--nx-font-display)' }}
            className="text-3xl font-bold tracking-tight text-[var(--nx-text)]"
          >
            Animation curves
          </h2>
          {customizedCount > 0 && (
            <button
              type="button"
              onClick={handleResetAll}
              className="mt-1 text-xs font-medium text-[var(--nx-text-muted)] underline-offset-4 hover:text-[var(--nx-text)] hover:underline"
            >
              Reset all ({customizedCount} customized)
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={handleResetActive}
          title={`Reset ${activeCategoryMeta.label} to default`}
          aria-label={`Reset ${activeCategoryMeta.label} curve`}
          className="nx-press flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[var(--nx-border)] bg-[var(--nx-surface)] text-[var(--nx-text)] hover:bg-[var(--nx-surface-alt)]"
        >
          <RotateCcw className="h-4.5 w-4.5" />
        </button>
      </div>

      {/* Scrollable category pills */}
      <div
        className="-mx-1 flex items-center gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        role="tablist"
        aria-label="Animation categories"
      >
        {MOTION_CATEGORIES.map((cat) => {
          const isActive = cat.id === activeCategory;
          const customized = isCurveCustomized(
            cat.id,
            getResolvedCategoryCurve(cat.id, localCurves),
          );
          return (
            <button
              key={cat.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => {
                triggerHaptic('tap');
                setActiveCategory(cat.id);
              }}
              className={`nx-press inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-4 text-sm font-semibold transition-colors ${
                isActive
                  ? 'bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)] shadow-sm'
                  : 'border border-[var(--nx-border)] bg-[var(--nx-surface)] text-[var(--nx-text-muted)] hover:text-[var(--nx-text)]'
              }`}
            >
              <span>{cat.label}</span>
              {customized && (
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    isActive
                      ? 'bg-[var(--nx-accent-contrast)]'
                      : 'bg-[var(--nx-text-muted)]'
                  }`}
                  aria-label="Customized"
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Responsive 2-column desktop / single-column mobile layout */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.04fr)_minmax(0,0.96fr)] lg:items-stretch">
        {/* Left column wrapper uses display:contents on mobile so pinned preview stays sticky across all cards */}
        <div className="contents lg:flex lg:flex-col lg:gap-4">
          {/* Hero Live Preview Card */}
          <div
            className={`flex min-h-[164px] items-stretch justify-between gap-3 rounded-[28px] border border-[var(--nx-border)] bg-[var(--nx-surface)]/95 p-4 backdrop-blur-md transition-colors hover:border-[var(--nx-text-muted)]/40 sm:p-5 ${
              pinPreview
                ? 'sticky top-[calc(var(--nx-settings-bar-h,76px)+6px)] z-20 shadow-[0_12px_28px_-14px_rgba(0,0,0,0.45)]'
                : ''
            }`}
          >
            <div className="flex min-w-0 flex-1 flex-col justify-between">
              <div className="flex items-center justify-between gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('tap');
                    triggerReplay();
                  }}
                  aria-label={`Replay ${activeCategoryMeta.label} preview animation`}
                  className="group inline-flex min-h-[40px] min-w-0 items-center gap-1.5 rounded-full pr-1 text-left cursor-pointer"
                >
                  <span className="truncate text-base font-semibold text-[var(--nx-text)]">
                    {activeCategoryMeta.label}
                  </span>
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--nx-text-muted)] transition-transform group-hover:rotate-[-25deg] group-hover:text-[var(--nx-text)]">
                    <RotateCcw className="h-3.5 w-3.5" />
                  </span>
                </button>

                <button
                  type="button"
                  aria-pressed={pinPreview}
                  onClick={togglePinPreview}
                  title={pinPreview ? 'Unpin preview card' : 'Keep preview card always visible'}
                  aria-label={pinPreview ? 'Unpin preview card' : 'Always show preview card'}
                  className={`nx-press inline-flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center gap-1 rounded-full px-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                    pinPreview
                      ? 'bg-[var(--nx-accent)]/15 text-[var(--nx-accent)]'
                      : 'text-[var(--nx-text-muted)] hover:bg-[var(--nx-surface-alt)] hover:text-[var(--nx-text)]'
                  }`}
                >
                  {pinPreview ? (
                    <Pin className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <PinOff className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span className="hidden sm:inline whitespace-nowrap">
                    {pinPreview ? 'Pinned' : 'Pin'}
                  </span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  triggerHaptic('tap');
                  triggerReplay();
                }}
                aria-label={`Replay ${activeCategoryMeta.label} duration preview`}
                className="text-left cursor-pointer"
              >
                <p
                  style={{ fontFamily: 'var(--nx-font-display)' }}
                  className="text-4xl font-bold leading-none tracking-tight text-[var(--nx-text)] tabular-nums sm:text-[42px]"
                >
                  {formatDurationSec(currentCurve.durationMs)}
                </p>
                <p className="mt-1.5 text-xs text-[var(--nx-text-muted)]">
                  {activeCategoryMeta.desc}
                </p>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                triggerHaptic('tap');
                triggerReplay();
              }}
              aria-label={`Replay ${activeCategoryMeta.label} mini preview`}
              className="flex shrink-0 items-center justify-center cursor-pointer"
            >
              <CurveMiniPreview
                category={activeCategory}
                active={animActive}
                durationMs={currentCurve.durationMs}
                easing={effectiveEasing}
                newNoteStyle={settings.newNoteAnimation ?? 'expand-fade'}
                newNoteMorph={settings.newNoteMorph ?? 'pill-bloom'}
                newNoteTakeover={settings.newNoteTakeover ?? 'radial-bloom'}
              />
            </button>
          </div>

          {/* Interactive Curve Graph Card */}
          <div className="rounded-[28px] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-4">
            {/* Spring | Curve segmented toggle */}
            <div className="grid grid-cols-2 rounded-full bg-[var(--nx-surface-alt)] p-1">
              {(['spring', 'curve'] as const).map((mode) => {
                const selected = currentCurve.mode === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => handleSwitchMode(mode)}
                    className={`nx-press min-h-[40px] rounded-full text-sm font-semibold capitalize transition-colors ${
                      selected
                        ? 'bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)] shadow-sm'
                        : 'text-[var(--nx-text-muted)] hover:text-[var(--nx-text)]'
                    }`}
                  >
                    {mode}
                  </button>
                );
              })}
            </div>

            {/* Interactive SVG graph */}
            <div className="mt-3 overflow-hidden rounded-2xl bg-[var(--nx-surface-alt)]/45">
              <svg
                ref={svgRef}
                viewBox={`0 0 ${GRAPH_W} ${GRAPH_H}`}
                onPointerDown={handleGraphPointerDown}
                onPointerMove={handleGraphPointerMove}
                onPointerUp={handleGraphPointerUp}
                onPointerCancel={handleGraphPointerUp}
                className="block h-auto w-full touch-none select-none cursor-crosshair"
                role="img"
                aria-label={`${currentCurve.mode === 'spring' ? 'Spring' : 'Cubic bezier'} animation curve editor`}
              >
                {/* Vertical quarter gridlines */}
                {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                  const x = GRAPH_PAD_X + t * usableW;
                  return (
                    <line
                      key={t}
                      x1={x}
                      y1={16}
                      x2={x}
                      y2={GRAPH_H - 16}
                      stroke="var(--nx-border)"
                      strokeWidth="1"
                    />
                  );
                })}

                {/* Dashed 100% and 0% horizontal baselines */}
                <line
                  x1={GRAPH_PAD_X}
                  y1={GRAPH_TOP_Y}
                  x2={GRAPH_W - GRAPH_PAD_X}
                  y2={GRAPH_TOP_Y}
                  stroke="var(--nx-text-muted)"
                  strokeOpacity="0.4"
                  strokeWidth="1.2"
                  strokeDasharray="4 5"
                />
                <line
                  x1={GRAPH_PAD_X}
                  y1={GRAPH_BOTTOM_Y}
                  x2={GRAPH_W - GRAPH_PAD_X}
                  y2={GRAPH_BOTTOM_Y}
                  stroke="var(--nx-text-muted)"
                  strokeOpacity="0.4"
                  strokeWidth="1.2"
                  strokeDasharray="4 5"
                />

                {/* Bezier tangent guide lines */}
                {currentCurve.mode === 'curve' && (
                  <>
                    <line
                      x1={startX}
                      y1={startY}
                      x2={p1x}
                      y2={p1y}
                      stroke="var(--nx-text-muted)"
                      strokeOpacity="0.65"
                      strokeWidth="1.4"
                    />
                    <line
                      x1={endX}
                      y1={endY}
                      x2={p2x}
                      y2={p2y}
                      stroke="var(--nx-text-muted)"
                      strokeOpacity="0.65"
                      strokeWidth="1.4"
                    />
                  </>
                )}

                {/* Main curve path */}
                <path
                  d={curvePath}
                  fill="none"
                  stroke="var(--nx-text)"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />

                {/* Draggable handle(s) */}
                {currentCurve.mode === 'spring' ? (
                  <g>
                    <circle
                      cx={springHx}
                      cy={springHy}
                      r={dragTarget === 'spring' ? 16 : 12}
                      fill="var(--nx-text)"
                      fillOpacity="0.16"
                    />
                    <circle
                      cx={springHx}
                      cy={springHy}
                      r="5.5"
                      fill="var(--nx-text)"
                      stroke="var(--nx-surface)"
                      strokeWidth="1.5"
                    />
                  </g>
                ) : (
                  <>
                    <g>
                      <circle
                        cx={p1x}
                        cy={p1y}
                        r={dragTarget === 'p1' ? 15 : 11}
                        fill="var(--nx-accent)"
                        fillOpacity="0.22"
                      />
                      <circle
                        cx={p1x}
                        cy={p1y}
                        r="6"
                        fill="var(--nx-accent)"
                        stroke="var(--nx-surface)"
                        strokeWidth="2"
                      />
                    </g>
                    <g>
                      <circle
                        cx={p2x}
                        cy={p2y}
                        r={dragTarget === 'p2' ? 15 : 11}
                        fill="var(--nx-text)"
                        fillOpacity="0.2"
                      />
                      <circle
                        cx={p2x}
                        cy={p2y}
                        r="6"
                        fill="var(--nx-text)"
                        stroke="var(--nx-surface)"
                        strokeWidth="2"
                      />
                    </g>
                  </>
                )}
              </svg>
            </div>
          </div>
        </div>

        {/* Right column: Sliders + 4x2 Preset Grid + contextual inline strip */}
        <div className="space-y-3.5">
          {/* Length slider card */}
          <div className="rounded-[26px] border border-[var(--nx-border)] bg-[var(--nx-surface)] px-5 py-4">
            <div className="flex items-center justify-between gap-2">
              <span
                id="curve-length-label"
                className="text-base font-semibold text-[var(--nx-text)]"
              >
                Length
              </span>
              <span className="text-sm font-semibold text-[var(--nx-text)] tabular-nums">
                {formatDurationSec(currentCurve.durationMs)}
              </span>
            </div>
            <StudioSlider
              id="curve-length-slider"
              ariaLabelledBy="curve-length-label"
              min={MOTION_DURATION_MIN_MS}
              max={MOTION_DURATION_MAX_MS}
              step={10}
              value={currentCurve.durationMs}
              valueText={formatDurationSec(currentCurve.durationMs)}
              onChange={(next) =>
                updateCurrentCurve({
                  durationMs: next,
                  presetId: undefined,
                })
              }
              onCommit={() => {
                persistCurves(localCurves, true);
                triggerReplay();
              }}
              className="mt-1.5"
            />
            <div className="mt-1 flex items-center justify-between text-xs text-[var(--nx-text-muted)]">
              <span>faster</span>
              <span>slower</span>
            </div>
          </div>

          {/* Bounce slider (Spring mode) OR cubic-bezier readout (Curve mode) */}
          {currentCurve.mode === 'spring' ? (
            <div className="rounded-[26px] border border-[var(--nx-border)] bg-[var(--nx-surface)] px-5 py-4">
              <div className="flex items-center justify-between gap-2">
                <span
                  id="curve-bounce-label"
                  className="text-base font-semibold text-[var(--nx-text)]"
                >
                  Bounce
                </span>
                <span className="text-sm font-semibold text-[var(--nx-text)] tabular-nums">
                  {currentCurve.bounce}%
                </span>
              </div>
              <StudioSlider
                id="curve-bounce-slider"
                ariaLabelledBy="curve-bounce-label"
                min={MOTION_BOUNCE_MIN}
                max={MOTION_BOUNCE_MAX}
                step={1}
                value={currentCurve.bounce}
                valueText={`${currentCurve.bounce}%`}
                onChange={(next) =>
                  updateCurrentCurve({
                    bounce: next,
                    presetId: undefined,
                  })
                }
                onCommit={() => {
                  persistCurves(localCurves, true);
                  triggerReplay();
                }}
                className="mt-1.5"
              />
              <div className="mt-1 flex items-center justify-between text-xs text-[var(--nx-text-muted)]">
                <span>calm</span>
                <span>bouncy</span>
              </div>
            </div>
          ) : (
            <div className="rounded-[26px] border border-[var(--nx-border)] bg-[var(--nx-surface)] px-5 py-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-base font-semibold text-[var(--nx-text)]">
                  Bezier curve
                </span>
                <button
                  type="button"
                  onClick={handleCopyBezier}
                  className="nx-press inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-[var(--nx-border)] bg-[var(--nx-surface-alt)] px-3 text-xs font-medium text-[var(--nx-text)]"
                >
                  {copiedBezier ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedBezier ? 'Copied' : 'Copy'}
                </button>
              </div>
              <p className="mt-2.5 rounded-xl bg-[var(--nx-surface-alt)] px-3 py-2 font-mono text-xs text-[var(--nx-text)] tabular-nums">
                cubic-bezier({resolvedCss.bezierLabel})
              </p>
            </div>
          )}

          {/* 4 x 2 Preset Curve Grid */}
          <div className="grid grid-cols-4 gap-2.5 pt-0.5">
            {MOTION_CURVE_PRESETS.map((preset) => {
              const isSelected = currentCurve.presetId === preset.id;
              const thumbPts =
                preset.mode === 'spring'
                  ? sampleSpringPoints(preset.bounce, 20)
                  : sampleBezierPoints(preset.bezier, 20);
              const thumbPath = buildCurveSvgPath(
                thumbPts,
                THUMB_W,
                THUMB_H,
                8,
                10,
                THUMB_H - 6,
              );
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleSelectPreset(preset)}
                  className={`nx-press flex min-h-[84px] flex-col items-center justify-center gap-1.5 rounded-[22px] px-1.5 py-2.5 transition-colors ${
                    isSelected
                      ? 'bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)] shadow-sm'
                      : 'border border-[var(--nx-border)] bg-[var(--nx-surface)] text-[var(--nx-text)] hover:bg-[var(--nx-surface-alt)]'
                  }`}
                >
                  <svg
                    viewBox={`0 0 ${THUMB_W} ${THUMB_H}`}
                    className="h-8 w-14 overflow-visible"
                    aria-hidden="true"
                  >
                    <path
                      d={thumbPath}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="3.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <span className="max-w-full truncate text-xs font-semibold">
                    {preset.label}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Contextual inline options ONLY for Opening & Scroll categories */}
          {activeCategory === 'opening' && (
            <div className="rounded-[24px] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--nx-text)]">
                  Splash style
                </span>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('snap');
                    setReplayOpeningKey(Date.now());
                  }}
                  className="nx-press inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-[var(--nx-accent)] px-3.5 text-xs font-semibold text-[var(--nx-accent-contrast)]"
                >
                  <Play className="h-3 w-3 fill-current" />
                  Test splash
                </button>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {OPENING_STYLES.map((opt) => {
                  const selected = opening.style === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        triggerHaptic('tap');
                        updateOpening({ style: opt.id });
                      }}
                      className={`nx-press min-h-[36px] rounded-full px-3 text-xs font-medium transition-colors ${
                        selected
                          ? 'bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)]'
                          : 'border border-[var(--nx-border)] bg-[var(--nx-surface-alt)] text-[var(--nx-text-muted)] hover:text-[var(--nx-text)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {activeCategory === 'scroll' && (
            <div className="rounded-[24px] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-4">
              <span className="text-xs font-semibold text-[var(--nx-text)]">
                Scroll reveal style
              </span>
              <div className="mt-3 flex flex-wrap gap-2">
                {SCROLL_ANIMATION_META.map((opt) => {
                  const selected = scrollAnim.style === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        triggerHaptic('tap');
                        updateScrollAnim({ style: opt.id });
                        triggerReplay();
                      }}
                      className={`nx-press min-h-[36px] rounded-full px-3 text-xs font-medium transition-colors ${
                        selected
                          ? 'bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)]'
                          : 'border border-[var(--nx-border)] bg-[var(--nx-surface-alt)] text-[var(--nx-text-muted)] hover:text-[var(--nx-text)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {activeCategory === 'newNote' && (
            <div className="rounded-[24px] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-semibold text-[var(--nx-text)]">
                    Button morphing &amp; takeover transitions
                  </span>
                  <p className="mt-0.5 text-[11px] text-[var(--nx-text-muted)]">
                    Customize the + button morph, full-screen expansion, and editor entrance.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('tap');
                    setPreviewTakeoverKey((k) => (k ?? 0) + 1);
                  }}
                  className="nx-press inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[var(--nx-accent)] px-3.5 text-xs font-semibold text-[var(--nx-accent-contrast)] cursor-pointer"
                >
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Preview takeover</span>
                </button>
              </div>

              <div>
                <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                  Button &amp; selection sheet morph
                </span>
                <div className="mt-2 flex flex-wrap gap-2">
                  {NEW_NOTE_MORPH_STYLES.map((opt) => {
                    const selected = (settings.newNoteMorph ?? 'pill-bloom') === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          triggerHaptic('tap');
                          void onUpdateSettings({ newNoteMorph: opt.id });
                          triggerReplay();
                        }}
                        className={`nx-press min-h-[36px] rounded-full px-3 text-xs font-medium transition-colors cursor-pointer ${
                          selected
                            ? 'bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)]'
                            : 'border border-[var(--nx-border)] bg-[var(--nx-surface-alt)] text-[var(--nx-text-muted)] hover:text-[var(--nx-text)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="border-t border-[var(--nx-border)] pt-3">
                <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                  Full-screen takeover animation
                </span>
                <div className="mt-2 flex flex-wrap gap-2">
                  {NEW_NOTE_TAKEOVER_STYLES.map((opt) => {
                    const selected = (settings.newNoteTakeover ?? 'radial-bloom') === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          triggerHaptic('tap');
                          void onUpdateSettings({ newNoteTakeover: opt.id });
                          triggerReplay();
                        }}
                        className={`nx-press min-h-[36px] rounded-full px-3 text-xs font-medium transition-colors cursor-pointer ${
                          selected
                            ? 'bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)]'
                            : 'border border-[var(--nx-border)] bg-[var(--nx-surface-alt)] text-[var(--nx-text-muted)] hover:text-[var(--nx-text)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="border-t border-[var(--nx-border)] pt-3">
                <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                  Editor canvas entrance
                </span>
                <div className="mt-2 flex flex-wrap gap-2">
                  {NEW_NOTE_STYLES.map((opt) => {
                    const selected = (settings.newNoteAnimation ?? 'expand-fade') === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          triggerHaptic('tap');
                          void onUpdateSettings({ newNoteAnimation: opt.id });
                          triggerReplay();
                        }}
                        className={`nx-press min-h-[36px] rounded-full px-3 text-xs font-medium transition-colors cursor-pointer ${
                          selected
                            ? 'bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)]'
                            : 'border border-[var(--nx-border)] bg-[var(--nx-surface-alt)] text-[var(--nx-text-muted)] hover:text-[var(--nx-text)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Full-screen opening splash tester */}
      {replayOpeningKey !== null && (
        <OpeningAnimationOverlay
          key={replayOpeningKey}
          config={{
            ...opening,
            style: opening.style === 'none' ? 'morph-icon' : opening.style,
          }}
          performanceMode={false}
          canExit={true}
          onComplete={() => setReplayOpeningKey(null)}
          label="Previewing TUKRO opening animation"
        />
      )}

      {/* Full-screen New Note takeover tester */}
      {previewTakeoverKey !== null && (
        <NewNoteTakeoverOverlay
          key={previewTakeoverKey}
          kind="note"
          style={
            (settings.newNoteTakeover ?? 'radial-bloom') === 'none'
              ? 'radial-bloom'
              : (settings.newNoteTakeover ?? 'radial-bloom')
          }
          durationMs={currentCurve.durationMs}
          onCommit={() => undefined}
          onFinish={() => setPreviewTakeoverKey(null)}
        />
      )}
    </div>
  );
};

// Re-export defaults reference for callers
export { DEFAULT_MOTION_CURVES };
