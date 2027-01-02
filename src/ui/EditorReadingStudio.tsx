import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  FilePenLine,
  Hand,
  Image as ImageIcon,
  Keyboard,
  Pin,
  PinOff,
  RotateCcw,
} from 'lucide-react';
import type { ReaderTypographyConfig } from '../types/document';
import type {
  AppSettings,
  CustomFontRecord,
  LightboxGestureSensitivity,
  LightboxGesturesConfig,
  NoteOpenMode,
  ReadingGestureActionId,
  ReadingGesturesConfig,
  ScrollAnimationConfig,
} from '../types/settings';
import {
  READING_GESTURE_ACTION_META,
  SYSTEM_FONTS,
  resolveFontStack,
} from '../editor/syntax';
import {
  DEFAULT_LIGHTBOX_GESTURES,
  DEFAULT_READER_TYPOGRAPHY,
  DEFAULT_READING_GESTURES,
  DEFAULT_SCROLL_ANIMATION,
  DEFAULT_SETTINGS,
} from '../storage/defaults';
import { StudioSlider, useStudioPinPreview } from './StudioSlider';
import {
  ADVANCED_READING_PRESETS,
  detectActiveReadingPresetId,
} from './userProfiles';
import { triggerHaptic } from './utils';

export type EditorReadingCategoryId =
  | 'canvas'
  | 'gestures'
  | 'lightbox'
  | 'writing';

interface EditorReadingStudioProps {
  settings: AppSettings;
  customFonts: CustomFontRecord[];
  initialCategory?: EditorReadingCategoryId;
  onUpdateSettings: (patch: Partial<AppSettings>) => Promise<void>;
}

const EDITOR_READING_CATEGORIES: {
  id: EditorReadingCategoryId;
  label: string;
  desc: string;
}[] = [
  { id: 'canvas', label: 'Reading Canvas', desc: 'Presets, typeface, measure & spacing' },
  { id: 'gestures', label: 'Reading Gestures', desc: 'Swipes, two-finger pinch & sensitivity' },
  { id: 'lightbox', label: 'Lightbox & Media', desc: 'Full-screen poster & image gestures' },
  { id: 'writing', label: 'Writing & Keyboard', desc: 'Editor font, size & keyboard lock' },
];

const READER_FONT_OPTIONS: { id: ReaderTypographyConfig['fontOverride']; label: string }[] = [
  { id: 'theme', label: 'Theme' },
  { id: 'sans', label: 'Sans' },
  { id: 'serif', label: 'Serif' },
  { id: 'mono', label: 'Mono' },
];

export const EditorReadingStudio: React.FC<EditorReadingStudioProps> = ({
  settings,
  customFonts,
  initialCategory = 'canvas',
  onUpdateSettings,
}) => {
  const [activeCategory, setActiveCategory] =
    useState<EditorReadingCategoryId>(initialCategory);
  const [previewPulse, setPreviewPulse] = useState(false);
  const [pinPreview, togglePinPreview] = useStudioPinPreview();
  const pulseTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setActiveCategory(initialCategory);
  }, [initialCategory]);

  useEffect(() => {
    return () => {
      if (pulseTimerRef.current !== null) window.clearTimeout(pulseTimerRef.current);
    };
  }, []);

  const triggerPulse = useCallback(() => {
    if (pulseTimerRef.current !== null) window.clearTimeout(pulseTimerRef.current);
    setPreviewPulse(false);
    requestAnimationFrame(() => {
      setPreviewPulse(true);
      pulseTimerRef.current = window.setTimeout(() => setPreviewPulse(false), 380);
    });
  }, []);

  const rt: ReaderTypographyConfig = {
    ...DEFAULT_READER_TYPOGRAPHY,
    ...(settings.readerTypography ?? {}),
  };
  const rg: ReadingGesturesConfig = {
    ...DEFAULT_READING_GESTURES,
    ...(settings.readingGestures ?? {}),
    swipeLeft: {
      ...DEFAULT_READING_GESTURES.swipeLeft,
      ...(settings.readingGestures?.swipeLeft ?? {}),
    },
    swipeRight: {
      ...DEFAULT_READING_GESTURES.swipeRight,
      ...(settings.readingGestures?.swipeRight ?? {}),
    },
    pinch: {
      ...DEFAULT_READING_GESTURES.pinch,
      ...(settings.readingGestures?.pinch ?? {}),
    },
  };
  const sa: ScrollAnimationConfig = {
    ...DEFAULT_SCROLL_ANIMATION,
    ...(settings.scrollAnimation ?? {}),
  };
  const lg: LightboxGesturesConfig = {
    ...DEFAULT_LIGHTBOX_GESTURES,
    ...(settings.lightboxGestures ?? {}),
  };

  const updateRT = (patch: Partial<ReaderTypographyConfig>) =>
    void onUpdateSettings({ readerTypography: { ...rt, ...patch } });
  const updateRG = (patch: Partial<ReadingGesturesConfig>) =>
    void onUpdateSettings({ readingGestures: { ...rg, ...patch } });
  const updateSA = (patch: Partial<ScrollAnimationConfig>) =>
    void onUpdateSettings({ scrollAnimation: { ...sa, ...patch } });
  const updateLG = (patch: Partial<LightboxGesturesConfig>) =>
    void onUpdateSettings({ lightboxGestures: { ...lg, ...patch } });

  const customizedMap = useMemo<Record<EditorReadingCategoryId, boolean>>(
    () => ({
      canvas:
        rt.lineHeight !== DEFAULT_READER_TYPOGRAPHY.lineHeight ||
        rt.letterSpacing !== DEFAULT_READER_TYPOGRAPHY.letterSpacing ||
        rt.pageWidth !== DEFAULT_READER_TYPOGRAPHY.pageWidth ||
        rt.fontOverride !== DEFAULT_READER_TYPOGRAPHY.fontOverride ||
        settings.defaultNoteMode !== DEFAULT_SETTINGS.defaultNoteMode ||
        sa.progressBar !== DEFAULT_SCROLL_ANIMATION.progressBar ||
        sa.smoothScroll !== DEFAULT_SCROLL_ANIMATION.smoothScroll,
      gestures:
        rg.enabled !== DEFAULT_READING_GESTURES.enabled ||
        rg.swipeLeft.enabled !== DEFAULT_READING_GESTURES.swipeLeft.enabled ||
        rg.swipeLeft.action !== DEFAULT_READING_GESTURES.swipeLeft.action ||
        rg.swipeRight.enabled !== DEFAULT_READING_GESTURES.swipeRight.enabled ||
        rg.swipeRight.action !== DEFAULT_READING_GESTURES.swipeRight.action ||
        rg.pinch.enabled !== DEFAULT_READING_GESTURES.pinch.enabled ||
        rg.pinch.action !== DEFAULT_READING_GESTURES.pinch.action ||
        rg.sensitivity !== DEFAULT_READING_GESTURES.sensitivity ||
        rg.showHints !== DEFAULT_READING_GESTURES.showHints,
      lightbox:
        lg.swipeNavigate !== DEFAULT_LIGHTBOX_GESTURES.swipeNavigate ||
        lg.swipeDownClose !== DEFAULT_LIGHTBOX_GESTURES.swipeDownClose ||
        lg.pinchDoubleTapZoom !== DEFAULT_LIGHTBOX_GESTURES.pinchDoubleTapZoom ||
        lg.edgeTapNavigate !== DEFAULT_LIGHTBOX_GESTURES.edgeTapNavigate ||
        lg.sensitivity !== DEFAULT_LIGHTBOX_GESTURES.sensitivity,
      writing:
        settings.editorFont !== DEFAULT_SETTINGS.editorFont ||
        settings.editorFontSize !== DEFAULT_SETTINGS.editorFontSize ||
        Boolean(settings.keepKeyboardOpen) !== Boolean(DEFAULT_SETTINGS.keepKeyboardOpen),
    }),
    [lg, rg, rt, sa, settings.defaultNoteMode, settings.editorFont, settings.editorFontSize, settings.keepKeyboardOpen],
  );

  const customizedCount = useMemo(
    () => Object.values(customizedMap).filter(Boolean).length,
    [customizedMap],
  );

  const resetCategory = (cat: EditorReadingCategoryId) => {
    triggerHaptic('tap');
    triggerPulse();
    switch (cat) {
      case 'canvas':
        void onUpdateSettings({
          defaultNoteMode: DEFAULT_SETTINGS.defaultNoteMode,
          readerTypography: { ...DEFAULT_READER_TYPOGRAPHY },
          scrollAnimation: {
            ...sa,
            progressBar: DEFAULT_SCROLL_ANIMATION.progressBar,
            smoothScroll: DEFAULT_SCROLL_ANIMATION.smoothScroll,
          },
        });
        break;
      case 'gestures':
        void onUpdateSettings({
          readingGestures: { ...DEFAULT_READING_GESTURES },
        });
        break;
      case 'lightbox':
        void onUpdateSettings({
          lightboxGestures: { ...DEFAULT_LIGHTBOX_GESTURES },
        });
        break;
      case 'writing':
        void onUpdateSettings({
          editorFont: DEFAULT_SETTINGS.editorFont,
          editorFontSize: DEFAULT_SETTINGS.editorFontSize,
          keepKeyboardOpen: false,
        });
        break;
    }
  };

  const resetAllEditorReading = () => {
    triggerHaptic('snap');
    triggerPulse();
    void onUpdateSettings({
      defaultNoteMode: DEFAULT_SETTINGS.defaultNoteMode,
      readerTypography: { ...DEFAULT_READER_TYPOGRAPHY },
      readingGestures: { ...DEFAULT_READING_GESTURES },
      lightboxGestures: { ...DEFAULT_LIGHTBOX_GESTURES },
      scrollAnimation: {
        ...sa,
        progressBar: DEFAULT_SCROLL_ANIMATION.progressBar,
        smoothScroll: DEFAULT_SCROLL_ANIMATION.smoothScroll,
      },
      editorFont: DEFAULT_SETTINGS.editorFont,
      editorFontSize: DEFAULT_SETTINGS.editorFontSize,
      keepKeyboardOpen: false,
    });
  };

  const activeCategoryMeta =
    EDITOR_READING_CATEGORIES.find((c) => c.id === activeCategory) ??
    EDITOR_READING_CATEGORIES[0];

  const activeReadingPresetId = detectActiveReadingPresetId(settings);
  const actionKeys = Object.keys(READING_GESTURE_ACTION_META) as ReadingGestureActionId[];
  const sensLabel =
    rg.sensitivity <= 0.7 ? 'Gentle' : rg.sensitivity >= 1.3 ? 'Firm' : 'Balanced';

  const activeFontLabel =
    SYSTEM_FONTS.find((f) => f.id === settings.editorFont)?.label.split(' (')[0] ??
    customFonts.find((f) => f.id === settings.editorFont)?.name ??
    'System Sans';

  const editorFontStack = resolveFontStack(settings.editorFont || 'system-sans', customFonts);
  const previewFont =
    rt.fontOverride === 'serif'
      ? 'Georgia, "Iowan Old Style", serif'
      : rt.fontOverride === 'mono'
        ? 'ui-monospace, Menlo, monospace'
        : rt.fontOverride === 'sans'
          ? 'ui-sans-serif, system-ui, sans-serif'
          : editorFontStack;

  const activeLightboxCount = [
    lg.swipeNavigate,
    lg.swipeDownClose,
    lg.pinchDoubleTapZoom,
    lg.edgeTapNavigate,
  ].filter(Boolean).length;

  const heroHeadline = useMemo(() => {
    switch (activeCategory) {
      case 'canvas':
        return `${rt.lineHeight.toFixed(2)}×`;
      case 'gestures':
        return rg.enabled ? `${rg.sensitivity.toFixed(1)}×` : 'Off';
      case 'lightbox':
        return `${activeLightboxCount}/4 on`;
      case 'writing':
        return `${settings.editorFontSize}px`;
    }
  }, [activeCategory, activeLightboxCount, rg.enabled, rg.sensitivity, rt.lineHeight, settings.editorFontSize]);

  const heroSubline = useMemo(() => {
    switch (activeCategory) {
      case 'canvas':
        return `${rt.pageWidth} width · ${rt.fontOverride} · ${rt.letterSpacing.toFixed(2)}em tracking`;
      case 'gestures':
        return rg.enabled
          ? `Left: ${READING_GESTURE_ACTION_META[rg.swipeLeft.action].label}`
          : 'Reading swipe & pinch gestures disabled';
      case 'lightbox':
        return `Swipe sensitivity: ${lg.sensitivity}`;
      case 'writing':
        return `${activeFontLabel} · Keyboard lock ${settings.keepKeyboardOpen ? 'On' : 'Off'}`;
    }
  }, [
    activeCategory,
    activeFontLabel,
    lg.sensitivity,
    rg.enabled,
    rg.swipeLeft.action,
    rt.fontOverride,
    rt.letterSpacing,
    rt.pageWidth,
    settings.keepKeyboardOpen,
  ]);

  return (
    <div className="space-y-4">
      {/* Editorial Header Row */}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2
            style={{ fontFamily: 'var(--nx-font-display)' }}
            className="text-3xl font-bold tracking-tight text-[var(--nx-text)]"
          >
            Editor &amp; Reading
          </h2>
          {customizedCount > 0 && (
            <button
              type="button"
              onClick={resetAllEditorReading}
              className="mt-1 text-xs font-medium text-[var(--nx-text-muted)] underline-offset-4 hover:text-[var(--nx-text)] hover:underline cursor-pointer"
            >
              Reset all ({customizedCount} customized)
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={() => resetCategory(activeCategory)}
          title={`Reset ${activeCategoryMeta.label} to default`}
          aria-label={`Reset ${activeCategoryMeta.label}`}
          className="nx-press flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[var(--nx-border)] bg-[var(--nx-surface)] text-[var(--nx-text)] hover:bg-[var(--nx-surface-alt)] cursor-pointer"
        >
          <RotateCcw className="h-4.5 w-4.5" />
        </button>
      </div>

      {/* Scrollable Category Pills */}
      <div
        className="-mx-1 flex items-center gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        role="tablist"
        aria-label="Editor and reading categories"
      >
        {EDITOR_READING_CATEGORIES.map((cat) => {
          const isActive = cat.id === activeCategory;
          const isCustom = customizedMap[cat.id];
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
              className={`nx-press inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-4 text-sm font-semibold transition-colors cursor-pointer ${
                isActive
                  ? 'bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)] shadow-sm'
                  : 'border border-[var(--nx-border)] bg-[var(--nx-surface)] text-[var(--nx-text-muted)] hover:text-[var(--nx-text)]'
              }`}
            >
              <span>{cat.label}</span>
              {isCustom && (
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

      {/* 2-Column Studio Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.04fr)_minmax(0,0.96fr)] lg:items-stretch">
        {/* LEFT COLUMN */}
        <div className="contents lg:flex lg:flex-col lg:gap-4">
          {/* Pinned Hero Live Preview Card */}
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
                    triggerPulse();
                  }}
                  aria-label={`Refresh ${activeCategoryMeta.label} preview`}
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
                  triggerPulse();
                }}
                className="text-left cursor-pointer"
              >
                <p
                  style={{ fontFamily: 'var(--nx-font-display)' }}
                  className="truncate text-3xl font-bold leading-none tracking-tight text-[var(--nx-text)] tabular-nums sm:text-[38px]"
                >
                  {heroHeadline}
                </p>
                <p className="mt-1.5 truncate text-xs text-[var(--nx-text-muted)]">
                  {heroSubline}
                </p>
              </button>
            </div>

            {/* Live Mini Page Preview */}
            <button
              type="button"
              onClick={() => {
                triggerHaptic('tap');
                triggerPulse();
              }}
              aria-label={`Pulse ${activeCategoryMeta.label} mini canvas`}
              className="relative h-[132px] w-[124px] shrink-0 overflow-hidden rounded-[22px] border border-[var(--nx-border)] bg-[var(--nx-bg)] text-left cursor-pointer"
            >
              <div
                style={{
                  transform: previewPulse ? 'scale(0.95)' : 'scale(1)',
                  transition: 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
                }}
                className="relative flex h-full w-full flex-col justify-between p-2.5"
              >
                {sa.progressBar && (
                  <div className="absolute inset-x-0 top-0 h-1 bg-[var(--nx-border)]">
                    <div className="h-full w-2/3 bg-[var(--nx-accent)]" />
                  </div>
                )}

                {activeCategory === 'lightbox' ? (
                  <div className="mt-1 flex flex-1 flex-col items-center justify-center gap-2 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface-alt)] p-2">
                    <ImageIcon className="h-6 w-6 text-[var(--nx-accent)]" />
                    <div className="flex items-center gap-1">
                      <span className="h-1 w-3 rounded-full bg-[var(--nx-accent)]" />
                      <span className="h-1 w-3 rounded-full bg-[var(--nx-text-muted)]/35" />
                      <span className="h-1 w-3 rounded-full bg-[var(--nx-text-muted)]/35" />
                    </div>
                  </div>
                ) : (
                  <div
                    className={`mt-1 flex flex-1 flex-col justify-center overflow-hidden rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] p-2 ${
                      rt.pageWidth === 'narrow'
                        ? 'mx-2'
                        : rt.pageWidth === 'balanced'
                          ? 'mx-0.5'
                          : ''
                    }`}
                  >
                    <p
                      style={{
                        fontFamily: previewFont,
                        fontSize: `${Math.max(8, Math.min(13, Math.round(settings.editorFontSize * 0.56)))}px`,
                        lineHeight: rt.lineHeight,
                        letterSpacing: `${rt.letterSpacing}em`,
                      }}
                      className="font-medium text-[var(--nx-text)] line-clamp-5"
                    >
                      A calm page lets ideas settle cleanly as you write and read notes.
                    </p>
                  </div>
                )}

                {activeCategory === 'gestures' && rg.enabled && (
                  <div className="mt-1 flex items-center justify-between text-[9px] font-semibold text-[var(--nx-accent)]">
                    <span>← Prev</span>
                    <span>Next →</span>
                  </div>
                )}
                {activeCategory === 'writing' && (
                  <div className="mt-1 flex items-center justify-center gap-1 rounded-md border border-[var(--nx-border)] bg-[var(--nx-surface-alt)] py-0.5">
                    <span className="h-1.5 w-3 rounded-sm bg-[var(--nx-text-muted)]/45" />
                    <span className="h-1.5 w-5 rounded-sm bg-[var(--nx-accent)]/60" />
                    <span className="h-1.5 w-3 rounded-sm bg-[var(--nx-text-muted)]/45" />
                  </div>
                )}
              </div>
            </button>
          </div>

          {/* LEFT SECONDARY LIVE READING SPECIMEN / STAGE CARD */}
          {activeCategory === 'canvas' && (
            <div className="rounded-[28px] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-5 space-y-4">
              <div className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-[var(--nx-accent)]" aria-hidden="true" />
                <div>
                  <h3 className="text-sm font-semibold text-[var(--nx-text)]">
                    Live Reading Specimen
                  </h3>
                  <p className="text-xs text-[var(--nx-text-muted)]">
                    Preview line rhythm, column measure, and reader typeface in real time.
                  </p>
                </div>
              </div>

              <div className="rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-bg)] p-4">
                <div
                  className="mx-auto text-sm text-[var(--nx-text)] transition-all"
                  style={{
                    fontFamily: previewFont,
                    lineHeight: rt.lineHeight,
                    letterSpacing: `${rt.letterSpacing}em`,
                    maxWidth:
                      rt.pageWidth === 'narrow'
                        ? '42ch'
                        : rt.pageWidth === 'wide'
                          ? '100%'
                          : '56ch',
                  }}
                >
                  A calm page lets ideas settle cleanly. Adjust spacing, column width, and reader typeface until long notes feel effortless on your eyes.
                </div>
              </div>

              <div className="border-t border-[var(--nx-border)] pt-3 space-y-2.5">
                <span className="text-xs font-semibold text-[var(--nx-text)]">
                  Curated Reading Presets
                </span>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {ADVANCED_READING_PRESETS.map((preset) => {
                    const active = activeReadingPresetId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          triggerHaptic('tap');
                          triggerPulse();
                          void onUpdateSettings(preset.patch);
                        }}
                        className={`nx-press rounded-2xl border p-3 text-left cursor-pointer ${
                          active
                            ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] ring-1 ring-[var(--nx-accent)]'
                            : 'border-[var(--nx-border)] bg-[var(--nx-bg)] hover:border-[var(--nx-text-muted)]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-semibold text-[var(--nx-text)]">
                            {preset.label}
                          </span>
                          {active && <Check className="h-3.5 w-3.5 text-[var(--nx-accent)]" />}
                        </div>
                        <p className="mt-0.5 text-[11px] text-[var(--nx-text-muted)]">
                          {preset.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {activeCategory === 'gestures' && (
            <div className="rounded-[28px] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Hand className="h-4 w-4 text-[var(--nx-accent)]" aria-hidden="true" />
                  <div>
                    <h3 className="text-sm font-semibold text-[var(--nx-text)]">
                      Reading Mode Gestures
                    </h3>
                    <p className="text-xs text-[var(--nx-text-muted)]">
                      Switch between notes or jump straight into editing without leaving Reading view.
                    </p>
                  </div>
                </div>
                <label className="inline-flex min-h-[38px] shrink-0 items-center gap-2 text-xs font-semibold text-[var(--nx-text)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rg.enabled}
                    onChange={(e) => {
                      triggerHaptic('tick');
                      updateRG({ enabled: e.target.checked });
                    }}
                    className="h-4 w-4 accent-[var(--nx-accent)] cursor-pointer"
                  />
                  <span>{rg.enabled ? 'On' : 'Off'}</span>
                </label>
              </div>

              <div className={`space-y-3 ${rg.enabled ? '' : 'opacity-50 pointer-events-none'}`}>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-[var(--nx-text-muted)]">
                      Gesture sensitivity ({sensLabel})
                    </span>
                    <span className="font-semibold text-[var(--nx-text)] tabular-nums">
                      {rg.sensitivity.toFixed(1)}×
                    </span>
                  </div>
                  <StudioSlider
                    ariaLabel="Gesture sensitivity"
                    valueText={`${rg.sensitivity.toFixed(1)}×`}
                    min={0.4}
                    max={1.6}
                    step={0.1}
                    value={rg.sensitivity}
                    onChange={(val) => updateRG({ sensitivity: val })}
                  />
                </div>
                <div className="flex justify-between text-[11px] text-[var(--nx-text-muted)]">
                  <span>Easier trigger</span>
                  <span>More deliberate</span>
                </div>

                <label className="flex min-h-[44px] items-center justify-between gap-3 border-t border-[var(--nx-border)] pt-3 text-xs font-medium text-[var(--nx-text)] cursor-pointer">
                  <span>Show edge indicator badge while gesturing</span>
                  <input
                    type="checkbox"
                    checked={rg.showHints}
                    onChange={(e) => updateRG({ showHints: e.target.checked })}
                    className="h-4 w-4 accent-[var(--nx-accent)] cursor-pointer"
                  />
                </label>
              </div>
            </div>
          )}

          {activeCategory === 'lightbox' && (
            <div className="rounded-[28px] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-5 space-y-4">
              <div className="flex items-center gap-2">
                <ImageIcon className="h-4 w-4 text-[var(--nx-accent)]" aria-hidden="true" />
                <div>
                  <h3 className="text-sm font-semibold text-[var(--nx-text)]">
                    Lightbox Sensitivity
                  </h3>
                  <p className="text-xs text-[var(--nx-text-muted)]">
                    Fine-tune full-screen Box, Poster &amp; Image viewer swipe responsiveness.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    ['gentle', 'Gentle', 'Quick flicks'],
                    ['balanced', 'Balanced', 'Default feel'],
                    ['firm', 'Firm', 'Prevent accidental swipes'],
                  ] as [LightboxGestureSensitivity, string, string][]
                ).map(([val, label, sub]) => {
                  const active = lg.sensitivity === val;
                  return (
                    <button
                      key={val}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        triggerHaptic('tap');
                        updateLG({ sensitivity: val });
                      }}
                      className={`nx-press min-h-[68px] rounded-2xl border p-3 text-left cursor-pointer ${
                        active
                          ? 'border-[var(--nx-accent)] bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)]'
                          : 'border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)]'
                      }`}
                    >
                      <div className="text-xs font-semibold">{label}</div>
                      <div className={`mt-1 text-[11px] leading-tight ${active ? 'opacity-85' : 'text-[var(--nx-text-muted)]'}`}>
                        {sub}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {activeCategory === 'writing' && (
            <div className="rounded-[28px] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-5 space-y-4">
              <div className="flex items-center gap-2">
                <FilePenLine className="h-4 w-4 text-[var(--nx-accent)]" aria-hidden="true" />
                <div>
                  <h3 className="text-sm font-semibold text-[var(--nx-text)]">
                    Live Writing Specimen
                  </h3>
                  <p className="text-xs text-[var(--nx-text-muted)]">
                    Preview your writing font face &amp; base size ({settings.editorFontSize}px).
                  </p>
                </div>
              </div>
              <div className="rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-bg)] p-4">
                <p
                  style={{
                    fontFamily: editorFontStack,
                    fontSize: `${settings.editorFontSize}px`,
                    lineHeight: 1.55,
                  }}
                  className="text-[var(--nx-text)]"
                >
                  Markdown blocks, ==highlights==, math $E = mc^2$, and inline color(tags) render smoothly in {activeFontLabel}.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* RIGHT COLUMN */}
        <div className="flex flex-col gap-4">
          {activeCategory === 'canvas' && (
            <>
              <div className="rounded-[24px] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-5 space-y-5">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-[var(--nx-text-muted)]">Line height</span>
                    <span className="font-semibold text-[var(--nx-text)] tabular-nums">
                      {rt.lineHeight.toFixed(2)}×
                    </span>
                  </div>
                  <StudioSlider
                    ariaLabel="Line height"
                    valueText={`${rt.lineHeight.toFixed(2)}×`}
                    min={1.35}
                    max={2.0}
                    step={0.05}
                    value={rt.lineHeight}
                    onChange={(val) => updateRT({ lineHeight: Number(val.toFixed(2)) })}
                  />
                </div>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-[var(--nx-text-muted)]">Letter spacing</span>
                    <span className="font-semibold text-[var(--nx-text)] tabular-nums">
                      {rt.letterSpacing.toFixed(2)}em
                    </span>
                  </div>
                  <StudioSlider
                    ariaLabel="Letter spacing"
                    valueText={`${rt.letterSpacing.toFixed(2)}em`}
                    min={-0.02}
                    max={0.06}
                    step={0.01}
                    value={rt.letterSpacing}
                    onChange={(val) => updateRT({ letterSpacing: Number(val.toFixed(2)) })}
                  />
                </div>
              </div>

              <div className="rounded-[24px] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-5 space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                      Column width
                    </span>
                    <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                      {(['narrow', 'balanced', 'wide'] as const).map((w) => {
                        const active = rt.pageWidth === w;
                        return (
                          <button
                            key={w}
                            type="button"
                            aria-pressed={active}
                            onClick={() => {
                              triggerHaptic('tap');
                              updateRT({ pageWidth: w });
                            }}
                            className={`nx-press min-h-[42px] rounded-xl border text-xs font-semibold capitalize cursor-pointer ${
                              active
                                ? 'border-[var(--nx-accent)] bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)]'
                                : 'border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)]'
                            }`}
                          >
                            {w}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                      Reader font face
                    </span>
                    <div className="mt-1.5 grid grid-cols-4 gap-1.5">
                      {READER_FONT_OPTIONS.map((f) => {
                        const active = rt.fontOverride === f.id;
                        return (
                          <button
                            key={f.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() => {
                              triggerHaptic('tap');
                              updateRT({ fontOverride: f.id });
                            }}
                            className={`nx-press min-h-[42px] rounded-xl border text-xs font-semibold cursor-pointer ${
                              active
                                ? 'border-[var(--nx-accent)] bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)]'
                                : 'border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)]'
                            }`}
                          >
                            {f.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="border-t border-[var(--nx-border)] pt-3 space-y-2.5">
                  <label className="block">
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                      Default note opening mode
                    </span>
                    <select
                      value={settings.defaultNoteMode}
                      onChange={(e) =>
                        void onUpdateSettings({
                          defaultNoteMode: e.target.value as NoteOpenMode,
                        })
                      }
                      className="mt-1 min-h-[44px] w-full rounded-xl border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-xs text-[var(--nx-text)]"
                    >
                      <option value="read-non-empty">Reading mode when non-empty</option>
                      <option value="always-edit">Always open in Edit mode</option>
                    </select>
                  </label>

                  <label className="flex min-h-[42px] items-center justify-between gap-3 text-xs font-medium text-[var(--nx-text)] cursor-pointer">
                    <span>Show reading progress hairline along top edge</span>
                    <input
                      type="checkbox"
                      checked={sa.progressBar}
                      onChange={(e) => updateSA({ progressBar: e.target.checked })}
                      className="h-4 w-4 accent-[var(--nx-accent)] cursor-pointer"
                    />
                  </label>
                  <label className="flex min-h-[42px] items-center justify-between gap-3 text-xs font-medium text-[var(--nx-text)] cursor-pointer">
                    <span>Smooth scrolling inside notes</span>
                    <input
                      type="checkbox"
                      checked={sa.smoothScroll}
                      onChange={(e) => updateSA({ smoothScroll: e.target.checked })}
                      className="h-4 w-4 accent-[var(--nx-accent)] cursor-pointer"
                    />
                  </label>
                </div>
              </div>
            </>
          )}

          {activeCategory === 'gestures' && (
            <div
              className={`rounded-[24px] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-5 space-y-3 ${
                rg.enabled ? '' : 'opacity-55 pointer-events-none'
              }`}
            >
              <h3 className="text-sm font-semibold text-[var(--nx-text)]">
                Remap Reading Gestures
              </h3>
              {(
                [
                  {
                    key: 'swipeLeft' as const,
                    title: 'Swipe left',
                    hint: 'Drag across note toward left edge',
                    binding: rg.swipeLeft,
                  },
                  {
                    key: 'swipeRight' as const,
                    title: 'Swipe right',
                    hint: 'Drag across note toward right edge',
                    binding: rg.swipeRight,
                  },
                  {
                    key: 'pinch' as const,
                    title: 'Two-finger pinch',
                    hint: 'Pinch in or spread out with two fingers',
                    binding: rg.pinch,
                  },
                ] as const
              ).map((row) => (
                <div
                  key={row.key}
                  className="flex flex-col gap-2 rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-bg)] p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[var(--nx-text)]">{row.title}</div>
                    <div className="text-[11px] text-[var(--nx-text-muted)]">{row.hint}</div>
                  </div>
                  <div className="flex items-center gap-2.5 sm:shrink-0">
                    <label className="inline-flex min-h-[38px] items-center gap-1.5 text-xs text-[var(--nx-text)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={row.binding.enabled}
                        onChange={(e) =>
                          updateRG({
                            [row.key]: { ...row.binding, enabled: e.target.checked },
                          })
                        }
                        className="h-4 w-4 accent-[var(--nx-accent)] cursor-pointer"
                      />
                      <span>On</span>
                    </label>
                    <select
                      aria-label={`${row.title} action`}
                      value={row.binding.action}
                      disabled={!row.binding.enabled}
                      onChange={(e) =>
                        updateRG({
                          [row.key]: {
                            ...row.binding,
                            action: e.target.value as ReadingGestureActionId,
                          },
                        })
                      }
                      className="min-h-[40px] min-w-[160px] rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] px-2.5 text-xs text-[var(--nx-text)] disabled:opacity-50"
                    >
                      {actionKeys.map((aid) => (
                        <option key={aid} value={aid}>
                          {READING_GESTURE_ACTION_META[aid].label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ))}
            </div>
          )}

          {activeCategory === 'lightbox' && (
            <div className="rounded-[24px] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-5 space-y-3">
              <h3 className="text-sm font-semibold text-[var(--nx-text)]">
                Full-Screen Box &amp; Poster Gestures
              </h3>
              <p className="text-xs text-[var(--nx-text-muted)]">
                Toggle touch navigation controls inside full-screen note previews.
              </p>
              <div className="space-y-2">
                {(
                  [
                    ['swipeNavigate', 'Swipe left / right between items'],
                    ['swipeDownClose', 'Swipe down to close full screen'],
                    ['pinchDoubleTapZoom', 'Pinch & double-tap to zoom'],
                    ['edgeTapNavigate', 'Tap left / right screen edges to step'],
                  ] as [keyof Omit<LightboxGesturesConfig, 'sensitivity'>, string][]
                ).map(([key, label]) => (
                  <label
                    key={key}
                    className="flex min-h-[46px] items-center justify-between gap-3 rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3.5 text-xs font-medium text-[var(--nx-text)] cursor-pointer"
                  >
                    <span>{label}</span>
                    <input
                      type="checkbox"
                      checked={Boolean(lg[key])}
                      onChange={(e) => {
                        triggerHaptic('tick');
                        updateLG({ [key]: e.target.checked });
                      }}
                      className="h-4 w-4 accent-[var(--nx-accent)] cursor-pointer"
                    />
                  </label>
                ))}
              </div>
            </div>
          )}

          {activeCategory === 'writing' && (
            <>
              <div className="rounded-[24px] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-5 space-y-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-[var(--nx-text-muted)]">
                      Base writing &amp; reading size
                    </span>
                    <span className="font-semibold text-[var(--nx-text)] tabular-nums">
                      {settings.editorFontSize}px
                    </span>
                  </div>
                  <StudioSlider
                    ariaLabel="Base writing & reading size"
                    valueText={`${settings.editorFontSize}px`}
                    min={13}
                    max={24}
                    step={1}
                    value={settings.editorFontSize}
                    onChange={(val) => void onUpdateSettings({ editorFontSize: val })}
                  />
                </div>

                <label className="block border-t border-[var(--nx-border)] pt-3">
                  <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                    Editor typeface
                  </span>
                  <select
                    value={settings.editorFont}
                    onChange={(e) => void onUpdateSettings({ editorFont: e.target.value })}
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-sm text-[var(--nx-text)]"
                  >
                    {SYSTEM_FONTS.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.label}
                      </option>
                    ))}
                    {customFonts.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name} (Custom)
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="rounded-[24px] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-5 space-y-3">
                <label className="flex items-center justify-between gap-4 cursor-pointer">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <Keyboard className="mt-0.5 h-4 w-4 shrink-0 text-[var(--nx-accent)]" aria-hidden="true" />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[var(--nx-text)]">
                        Keep keyboard always visible
                      </div>
                      <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
                        Prevents toolbar formatting buttons from dismissing your on-screen keyboard while typing.
                      </p>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(settings.keepKeyboardOpen)}
                    onChange={(e) => {
                      triggerHaptic('tick');
                      void onUpdateSettings({ keepKeyboardOpen: e.target.checked });
                    }}
                    className="h-5 w-5 shrink-0 accent-[var(--nx-accent)] cursor-pointer"
                  />
                </label>

                <p className="border-t border-[var(--nx-border)] pt-3 text-xs leading-relaxed text-[var(--nx-text-muted)]">
                  Notes autosave locally to IndexedDB ~500 ms after your last edit. Use Ctrl+Z and Ctrl+Y (or Ctrl+Shift+Z) for grouped undo and redo.
                </p>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
