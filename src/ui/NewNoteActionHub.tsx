import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CalendarDays,
  FilePlus2,
  FileText,
  FolderPlus,
  Layers,
  Plus,
  Search,
  Settings,
  SlidersHorizontal,
  StickyNote,
  X,
} from 'lucide-react';
import type {
  NewNoteButtonConfig,
  NewNoteButtonPosition,
  NewNoteGestureActionId,
  NewNoteMorphStyle,
  NewNoteTakeoverStyle,
} from '../types/settings';
import type { FolderRecord } from '../types/document';
import { DEFAULT_NEW_NOTE_BUTTON_CONFIG } from '../storage/defaults';
import { triggerHaptic, useBackHandler } from './utils';

export const NEW_NOTE_GESTURE_ACTION_META: Record<
  NewNoteGestureActionId,
  { label: string; shortLabel: string; desc: string }
> = {
  menu: {
    label: 'Choose Note or Folder',
    shortLabel: 'Choose',
    desc: 'Open the morphing Note / Folder picker',
  },
  note: {
    label: 'Create New Note',
    shortLabel: 'New Note',
    desc: 'Jump straight into a blank note',
  },
  folder: {
    label: 'Create New Folder',
    shortLabel: 'Folder',
    desc: 'Open folder creator immediately',
  },
  daily: {
    label: 'Open Daily Entry',
    shortLabel: 'Daily',
    desc: 'Open today’s Daily log or note',
  },
  scratchpad: {
    label: 'Quick Note Scratchpad',
    shortLabel: 'Quick',
    desc: 'Open floating quick capture',
  },
  templates: {
    label: 'Note Templates',
    shortLabel: 'Templates',
    desc: 'Browse starter note templates',
  },
  search: {
    label: 'Search Notes',
    shortLabel: 'Search',
    desc: 'Jump to instant Home search',
  },
  filters: {
    label: 'Toggle Filters',
    shortLabel: 'Filters',
    desc: 'Show folder & tag filters',
  },
  settings: {
    label: 'Open Settings',
    shortLabel: 'Settings',
    desc: 'Launch TUKRO Settings',
  },
  none: {
    label: 'Disabled',
    shortLabel: 'Off',
    desc: 'Do nothing for this gesture',
  },
};

export const NEW_NOTE_POSITION_META: {
  id: NewNoteButtonPosition;
  label: string;
  desc: string;
}[] = [
  { id: 'bottom-right', label: 'Bottom right', desc: 'Classic thumb corner' },
  { id: 'bottom-center', label: 'Bottom center', desc: 'Centered thumb dock' },
  { id: 'bottom-left', label: 'Bottom left', desc: 'Left-handed thumb corner' },
  { id: 'middle-right', label: 'Side right', desc: 'Floating mid-right edge' },
  { id: 'middle-left', label: 'Side left', desc: 'Floating mid-left edge' },
  { id: 'top-right', label: 'Top right', desc: 'Upper header corner' },
];

type SwipeDirection = 'up' | 'down' | 'left' | 'right';

function actionIcon(action: NewNoteGestureActionId, className = 'h-3.5 w-3.5') {
  switch (action) {
    case 'note':
      return <FileText className={className} aria-hidden="true" />;
    case 'folder':
      return <FolderPlus className={className} aria-hidden="true" />;
    case 'daily':
      return <CalendarDays className={className} aria-hidden="true" />;
    case 'scratchpad':
      return <StickyNote className={className} aria-hidden="true" />;
    case 'templates':
      return <Layers className={className} aria-hidden="true" />;
    case 'search':
      return <Search className={className} aria-hidden="true" />;
    case 'filters':
      return <SlidersHorizontal className={className} aria-hidden="true" />;
    case 'settings':
      return <Settings className={className} aria-hidden="true" />;
    default:
      return <FilePlus2 className={className} aria-hidden="true" />;
  }
}

export function getFloatingButtonPositionStyle(
  config?: NewNoteButtonConfig,
): React.CSSProperties {
  const cfg = { ...DEFAULT_NEW_NOTE_BUTTON_CONFIG, ...(config ?? {}) };
  const ox = Math.max(-24, Math.min(48, Math.round(cfg.offsetX || 0)));
  const oy = Math.max(-24, Math.min(96, Math.round(cfg.offsetY || 0)));

  switch (cfg.position) {
    case 'bottom-left':
      return {
        left: `calc(max(var(--safe-left), 20px) + ${ox}px)`,
        bottom: `calc(max(var(--safe-bottom), 20px) + ${oy}px)`,
      };
    case 'bottom-center':
      return {
        left: '50%',
        bottom: `calc(max(var(--safe-bottom), 20px) + ${oy}px)`,
        transform: `translate3d(calc(-50% + ${ox}px), 0, 0)`,
      };
    case 'top-right':
      return {
        right: `calc(max(var(--safe-right), 20px) + ${ox}px)`,
        top: `calc(max(var(--safe-top), 84px) + ${oy}px)`,
      };
    case 'middle-right':
      return {
        right: `calc(max(var(--safe-right), 16px) + ${ox}px)`,
        top: `calc(50% - ${oy}px)`,
        transform: 'translate3d(0, -50%, 0)',
      };
    case 'middle-left':
      return {
        left: `calc(max(var(--safe-left), 16px) + ${ox}px)`,
        top: `calc(50% - ${oy}px)`,
        transform: 'translate3d(0, -50%, 0)',
      };
    case 'bottom-right':
    default:
      return {
        right: `calc(max(var(--safe-right), 20px) + ${ox}px)`,
        bottom: `calc(max(var(--safe-bottom), 20px) + ${oy}px)`,
      };
  }
}

interface NewNoteActionButtonProps {
  config?: NewNoteButtonConfig;
  isMenuOpen: boolean;
  label?: string;
  ariaLabel?: string;
  variant: 'floating' | 'toolbar';
  buttonStyle?: React.CSSProperties;
  buttonClassName?: string;
  iconSlot?: React.ReactNode;
  textSlot?: React.ReactNode;
  onTriggerAction: (action: NewNoteGestureActionId, originRect?: DOMRect) => void;
}

const SWIPE_TRIGGER_PX = 18;
const HOLD_JITTER_PX = 10;
const HOLD_DELAY_MS = 420;

export const NewNoteActionButton: React.FC<NewNoteActionButtonProps> = ({
  config,
  isMenuOpen,
  ariaLabel = 'New note or folder',
  variant,
  buttonStyle,
  buttonClassName,
  iconSlot,
  textSlot,
  onTriggerAction,
}) => {
  const cfg = useMemo(
    () => ({ ...DEFAULT_NEW_NOTE_BUTTON_CONFIG, ...(config ?? {}) }),
    [config],
  );
  const btnRef = useRef<HTMLButtonElement>(null);
  const actionCallbackRef = useRef(onTriggerAction);
  actionCallbackRef.current = onTriggerAction;

  const stateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    longPressTimer: number | null;
    longPressFired: boolean;
    moved: boolean;
    cleanupWindow: (() => void) | null;
  } | null>(null);
  const lastHudDirRef = useRef<SwipeDirection | null>(null);
  const lastPointerHandledAtRef = useRef(0);

  const [dragState, setDragState] = useState<{
    dir: SwipeDirection | null;
    dx: number;
    dy: number;
  }>({ dir: null, dx: 0, dy: 0 });

  const actionForDir = useCallback(
    (dir: SwipeDirection): NewNoteGestureActionId => {
      switch (dir) {
        case 'up':
          return cfg.swipeUpAction;
        case 'down':
          return cfg.swipeDownAction;
        case 'left':
          return cfg.swipeLeftAction;
        case 'right':
          return cfg.swipeRightAction;
      }
    },
    [cfg.swipeDownAction, cfg.swipeLeftAction, cfg.swipeRightAction, cfg.swipeUpAction],
  );

  const actionForDirRef = useRef(actionForDir);
  actionForDirRef.current = actionForDir;

  const clearActiveGesture = useCallback(() => {
    const st = stateRef.current;
    if (!st) return;
    if (st.longPressTimer != null) {
      window.clearTimeout(st.longPressTimer);
      st.longPressTimer = null;
    }
    if (st.cleanupWindow) {
      st.cleanupWindow();
      st.cleanupWindow = null;
    }
    stateRef.current = null;
    lastHudDirRef.current = null;
  }, []);

  useEffect(() => () => clearActiveGesture(), [clearActiveGesture]);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    clearActiveGesture();

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Fallback window listeners handle tracking cleanly
    }

    const pointerId = e.pointerId;
    const startX = e.clientX;
    const startY = e.clientY;

    const longPressTimer = window.setTimeout(() => {
      const st = stateRef.current;
      if (!st || st.pointerId !== pointerId || st.moved) return;
      st.longPressFired = true;
      lastPointerHandledAtRef.current = Date.now();
      if (cfg.longPressAction !== 'none') {
        triggerHaptic('snap');
        const rect = btnRef.current?.getBoundingClientRect();
        actionCallbackRef.current(cfg.longPressAction, rect);
      }
    }, HOLD_DELAY_MS);

    const onWinMove = (ev: PointerEvent) => {
      const st = stateRef.current;
      if (!st || ev.pointerId !== st.pointerId) return;

      const dx = ev.clientX - st.startX;
      const dy = ev.clientY - st.startY;
      const dist = Math.hypot(dx, dy);

      if (dist > HOLD_JITTER_PX && !st.moved) {
        st.moved = true;
        if (st.longPressTimer != null) {
          window.clearTimeout(st.longPressTimer);
          st.longPressTimer = null;
        }
      }

      if (st.longPressFired) return;

      if (dist >= SWIPE_TRIGGER_PX) {
        const dir: SwipeDirection =
          Math.abs(dx) > Math.abs(dy)
            ? dx < 0
              ? 'left'
              : 'right'
            : dy < 0
              ? 'up'
              : 'down';
        const clampShift = (v: number) => Math.max(-10, Math.min(10, v * 0.18));
        if (lastHudDirRef.current !== dir) {
          lastHudDirRef.current = dir;
          if (actionForDirRef.current(dir) !== 'none') {
            triggerHaptic('tick');
          }
        }
        setDragState({ dir, dx: clampShift(dx), dy: clampShift(dy) });
      } else if (lastHudDirRef.current !== null) {
        lastHudDirRef.current = null;
        setDragState({ dir: null, dx: 0, dy: 0 });
      }
    };

    const finishFromWindow = (ev: PointerEvent, cancelled: boolean) => {
      const st = stateRef.current;
      if (!st || ev.pointerId !== st.pointerId) return;

      const dx = ev.clientX - st.startX;
      const dy = ev.clientY - st.startY;
      const dist = Math.hypot(dx, dy);
      const wasLongPress = st.longPressFired;

      clearActiveGesture();
      setDragState({ dir: null, dx: 0, dy: 0 });
      lastPointerHandledAtRef.current = Date.now();

      try {
        if (btnRef.current?.hasPointerCapture(ev.pointerId)) {
          btnRef.current.releasePointerCapture(ev.pointerId);
        }
      } catch {
        // ignore
      }

      if (cancelled || wasLongPress) return;

      const rect = btnRef.current?.getBoundingClientRect();
      if (dist >= SWIPE_TRIGGER_PX) {
        const dir: SwipeDirection =
          Math.abs(dx) > Math.abs(dy)
            ? dx < 0
              ? 'left'
              : 'right'
            : dy < 0
              ? 'up'
              : 'down';
        const action = actionForDirRef.current(dir);
        if (action !== 'none') {
          triggerHaptic('tap');
          actionCallbackRef.current(action, rect);
        }
        return;
      }

      triggerHaptic('tap');
      actionCallbackRef.current('menu', rect);
    };

    const onWinUp = (ev: PointerEvent) => finishFromWindow(ev, false);
    const onWinCancel = (ev: PointerEvent) => finishFromWindow(ev, true);

    window.addEventListener('pointermove', onWinMove);
    window.addEventListener('pointerup', onWinUp);
    window.addEventListener('pointercancel', onWinCancel);

    stateRef.current = {
      pointerId,
      startX,
      startY,
      longPressTimer,
      longPressFired: false,
      moved: false,
      cleanupWindow: () => {
        window.removeEventListener('pointermove', onWinMove);
        window.removeEventListener('pointerup', onWinUp);
        window.removeEventListener('pointercancel', onWinCancel);
      },
    };
    lastHudDirRef.current = null;
    setDragState({ dir: null, dx: 0, dy: 0 });
  };

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (e.detail === 0 && Date.now() - lastPointerHandledAtRef.current > 600) {
      triggerHaptic('tap');
      onTriggerAction('menu', e.currentTarget.getBoundingClientRect());
      return;
    }
    e.preventDefault();
  };

  const activeSwipeAction = dragState.dir ? actionForDir(dragState.dir) : null;
  const showSwipeHud = Boolean(dragState.dir && activeSwipeAction && activeSwipeAction !== 'none');
  const isDragging = dragState.dx !== 0 || dragState.dy !== 0;

  const buttonCore = (
    <button
      ref={btnRef}
      type="button"
      draggable={false}
      onPointerDown={handlePointerDown}
      onContextMenu={(e) => e.preventDefault()}
      onDragStart={(e) => e.preventDefault()}
      onClick={handleClick}
      aria-label={ariaLabel}
      aria-expanded={isMenuOpen}
      style={{
        ...buttonStyle,
        touchAction: 'none',
        userSelect: 'none',
        WebkitUserSelect: 'none',
        WebkitTouchCallout: 'none',
        transition: isDragging ? 'none' : 'transform 140ms ease-out',
        transform: isDragging
          ? `translate3d(${dragState.dx}px, ${dragState.dy}px, 0) scale(1.04)`
          : undefined,
      }}
      className={
        variant === 'floating'
          ? `relative flex h-14 w-14 touch-none select-none items-center justify-center rounded-2xl bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)] shadow-lg cursor-pointer ${
              isMenuOpen ? 'ring-2 ring-[var(--nx-accent)]/35' : ''
            }`
          : `touch-none select-none ${buttonClassName ?? ''}`
      }
    >
      {variant === 'floating' ? (
        <span className="inline-flex items-center justify-center">
          <Plus className="h-6 w-6" aria-hidden="true" />
        </span>
      ) : (
        <>
          <span className="inline-flex items-center justify-center">
            {iconSlot ?? <Plus className="h-4 w-4" aria-hidden="true" />}
          </span>
          {textSlot}
        </>
      )}
    </button>
  );

  if (variant === 'toolbar') {
    return (
      <div className="relative inline-flex shrink-0">
        {buttonCore}
        {showSwipeHud && activeSwipeAction && (
          <div
            role="status"
            aria-live="polite"
            className="pointer-events-none fixed bottom-24 left-1/2 z-[75] flex -translate-x-1/2 items-center gap-2 rounded-full border border-[var(--nx-border)] bg-[var(--nx-surface)]/95 px-3.5 py-2 text-xs font-semibold text-[var(--nx-text)] shadow-xl backdrop-blur-md"
          >
            {actionIcon(activeSwipeAction, 'h-3.5 w-3.5 text-[var(--nx-accent)]')}
            <span>{NEW_NOTE_GESTURE_ACTION_META[activeSwipeAction].label}</span>
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      className="fixed z-30"
      style={getFloatingButtonPositionStyle(cfg)}
    >
      {showSwipeHud && activeSwipeAction && (
        <div
          role="status"
          aria-live="polite"
          className={`pointer-events-none absolute z-40 flex items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--nx-border)] bg-[var(--nx-surface)]/95 px-3 py-1.5 text-xs font-semibold text-[var(--nx-text)] shadow-xl backdrop-blur-md ${
            cfg.position.includes('top') ? 'top-[calc(100%+10px)]' : 'bottom-[calc(100%+12px)]'
          } ${
            cfg.position.includes('left')
              ? 'left-0'
              : cfg.position.includes('center')
                ? 'left-1/2 -translate-x-1/2'
                : 'right-0'
          }`}
        >
          {dragState.dir === 'up' && <ArrowUp className="h-3 w-3 text-[var(--nx-accent)]" />}
          {dragState.dir === 'down' && <ArrowDown className="h-3 w-3 text-[var(--nx-accent)]" />}
          {dragState.dir === 'left' && <ArrowLeft className="h-3 w-3 text-[var(--nx-accent)]" />}
          {dragState.dir === 'right' && <ArrowRight className="h-3 w-3 text-[var(--nx-accent)]" />}
          {actionIcon(activeSwipeAction, 'h-3.5 w-3.5 text-[var(--nx-accent)]')}
          <span>{NEW_NOTE_GESTURE_ACTION_META[activeSwipeAction].shortLabel}</span>
        </div>
      )}
      {buttonCore}
    </div>
  );
};

interface NewNoteSelectionOverlayProps {
  open: boolean;
  morphStyle: NewNoteMorphStyle;
  config?: NewNoteButtonConfig;
  activeFolderName?: string;
  onClose: () => void;
  onSelectNote: (originRect?: DOMRect) => void;
  onSelectFolder: (originRect?: DOMRect) => void;
}

export const NewNoteSelectionOverlay: React.FC<NewNoteSelectionOverlayProps> = ({
  open,
  morphStyle,
  config,
  activeFolderName,
  onClose,
  onSelectNote,
  onSelectFolder,
}) => {
  const cfg = { ...DEFAULT_NEW_NOTE_BUTTON_CONFIG, ...(config ?? {}) };
  useBackHandler(open, onClose);

  if (!open) return null;

  const gestureHints: { dir: string; action: NewNoteGestureActionId }[] = (
    [
      { dir: '↑', action: cfg.swipeUpAction },
      { dir: '↓', action: cfg.swipeDownAction },
      { dir: '←', action: cfg.swipeLeftAction },
      { dir: '→', action: cfg.swipeRightAction },
      { dir: 'Hold', action: cfg.longPressAction },
    ] as const
  ).filter((g) => g.action !== 'none' && g.action !== 'menu');

  const isTop = cfg.position === 'top-right';
  const alignClass = isTop
    ? 'items-start justify-end pt-24 sm:pt-24'
    : 'items-end justify-center sm:items-center';

  return (
    <div
      className={`nx-backdrop-enter fixed inset-0 z-50 flex bg-black/45 p-4 backdrop-blur-[3px] ${alignClass}`}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Create note or folder"
    >
      <div
        data-morph-style={morphStyle}
        onClick={(e) => e.stopPropagation()}
        style={{
          marginBottom: !isTop ? 'max(var(--safe-bottom), 14px)' : undefined,
        }}
        className="nx-new-note-sheet-morph nx-surface-card w-full max-w-md overflow-hidden rounded-[28px] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-5 shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--nx-accent)]">
              Create
            </p>
            <h2
              style={{ fontFamily: 'var(--nx-font-display)' }}
              className="mt-0.5 text-xl font-bold tracking-tight text-[var(--nx-text)]"
            >
              What would you like to start?
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close create screen"
            className="nx-press flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text-muted)] hover:text-[var(--nx-text)] cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={(e) => {
              triggerHaptic('tap');
              onSelectNote(e.currentTarget.getBoundingClientRect());
            }}
            className="nx-press group flex min-h-[118px] flex-col justify-between rounded-[22px] border border-[var(--nx-accent)]/35 bg-[var(--nx-accent)] p-4 text-left text-[var(--nx-accent-contrast)] shadow-md transition-transform hover:scale-[1.015] cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--nx-accent-contrast)]/18">
                <FilePlus2 className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="rounded-full bg-[var(--nx-accent-contrast)]/15 px-2.5 py-0.5 text-[11px] font-semibold">
                {activeFolderName ? `In ${activeFolderName}` : 'Blank page'}
              </span>
            </div>
            <div className="mt-3">
              <div className="text-base font-bold leading-snug">New Note</div>
              <div className="mt-0.5 text-xs opacity-85">
                Start writing, sketch boxes &amp; posters
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={(e) => {
              triggerHaptic('tap');
              onSelectFolder(e.currentTarget.getBoundingClientRect());
            }}
            className="nx-press group flex min-h-[118px] flex-col justify-between rounded-[22px] border border-[var(--nx-border)] bg-[var(--nx-surface-alt)] p-4 text-left text-[var(--nx-text)] transition-transform hover:scale-[1.015] hover:border-[var(--nx-accent)] cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--nx-accent)]/15 text-[var(--nx-accent)]">
                <FolderPlus className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="rounded-full border border-[var(--nx-border)] bg-[var(--nx-surface)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--nx-text-muted)]">
                Collection
              </span>
            </div>
            <div className="mt-3">
              <div className="text-base font-bold leading-snug">New Folder</div>
              <div className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
                Create an empty folder in your Home bar
              </div>
            </div>
          </button>
        </div>

        {gestureHints.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-[var(--nx-border)] pt-3">
            <span className="mr-1 text-[11px] font-medium text-[var(--nx-text-muted)]">
              Shortcuts:
            </span>
            {gestureHints.map((g, idx) => (
              <span
                key={`${g.dir}-${idx}`}
                className="inline-flex items-center gap-1 rounded-full border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 py-0.5 text-[11px] text-[var(--nx-text-muted)]"
              >
                <span className="font-semibold text-[var(--nx-accent)]">{g.dir}</span>
                <span>{NEW_NOTE_GESTURE_ACTION_META[g.action].shortLabel}</span>
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export interface TakeoverOrigin {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface NewNoteTakeoverOverlayProps {
  kind: 'note' | 'folder';
  style: NewNoteTakeoverStyle;
  durationMs: number;
  origin?: TakeoverOrigin;
  onCommit: () => void;
  onFinish: () => void;
}

export const NewNoteTakeoverOverlay: React.FC<NewNoteTakeoverOverlayProps> = ({
  kind,
  style,
  durationMs,
  origin,
  onCommit,
  onFinish,
}) => {
  const committedRef = useRef(false);
  const finishedRef = useRef(false);
  const onCommitRef = useRef(onCommit);
  const onFinishRef = useRef(onFinish);
  onCommitRef.current = onCommit;
  onFinishRef.current = onFinish;

  useEffect(() => {
    if (style === 'none') {
      if (!committedRef.current) {
        committedRef.current = true;
        onCommitRef.current();
      }
      if (!finishedRef.current) {
        finishedRef.current = true;
        onFinishRef.current();
      }
      return;
    }

    const effectiveDuration = Math.max(180, Math.min(900, durationMs));
    const commitDelay = Math.round(effectiveDuration * 0.92);
    const finishDelay = effectiveDuration + 70;

    const commitTimer = window.setTimeout(() => {
      if (!committedRef.current) {
        committedRef.current = true;
        onCommitRef.current();
      }
    }, commitDelay);

    const finishTimer = window.setTimeout(() => {
      if (!finishedRef.current) {
        finishedRef.current = true;
        onFinishRef.current();
      }
    }, finishDelay);

    return () => {
      window.clearTimeout(commitTimer);
      window.clearTimeout(finishTimer);
    };
  }, [durationMs, style]);

  if (style === 'none') return null;

  const vw = typeof window !== 'undefined' ? window.innerWidth : 390;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 844;
  const cx = origin ? origin.left + origin.width / 2 : vw * 0.85;
  const cy = origin ? origin.top + origin.height / 2 : vh * 0.86;
  const dx = cx - vw / 2;
  const dy = cy - vh / 2;

  const animClass =
    style === 'sheet-zoom'
      ? 'nx-new-note-takeover-sheet-zoom'
      : style === 'curtain-wipe'
        ? 'nx-new-note-takeover-curtain-wipe'
        : style === 'velvet-dissolve'
          ? 'nx-new-note-takeover-velvet-dissolve'
          : 'nx-new-note-takeover-radial-bloom';

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-auto fixed inset-0 z-[80] flex flex-col items-center justify-center bg-[var(--nx-bg)] text-[var(--nx-text)] ${animClass}`}
      style={
        {
          '--nx-takeover-x': `${Math.round(cx)}px`,
          '--nx-takeover-y': `${Math.round(cy)}px`,
          '--nx-takeover-dx': `${Math.round(dx)}px`,
          '--nx-takeover-dy': `${Math.round(dy)}px`,
          '--nx-motion-newNote-duration': `${Math.max(180, Math.min(900, durationMs))}ms`,
        } as React.CSSProperties
      }
    >
      <div className="flex flex-col items-center gap-3 px-6 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)] shadow-xl">
          {kind === 'folder' ? (
            <FolderPlus className="h-8 w-8" />
          ) : (
            <FilePlus2 className="h-8 w-8" />
          )}
        </div>
        <p
          style={{ fontFamily: 'var(--nx-font-display)' }}
          className="text-xl font-bold tracking-tight text-[var(--nx-text)]"
        >
          {kind === 'folder' ? 'New Folder' : 'New Note'}
        </p>
      </div>
    </div>
  );
};

interface QuickCreateFolderModalProps {
  open: boolean;
  onClose: () => void;
  onCreateFolder: (name: string) => Promise<FolderRecord | null>;
  onCreated?: (folder: FolderRecord) => void;
}

export const QuickCreateFolderModal: React.FC<QuickCreateFolderModalProps> = ({
  open,
  onClose,
  onCreateFolder,
  onCreated,
}) => {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  useBackHandler(open, onClose);

  useEffect(() => {
    if (open) {
      setName('');
      window.setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [open]);

  if (!open) return null;

  const submit = async () => {
    const clean = name.trim();
    if (!clean || busy) return;
    setBusy(true);
    try {
      const created = await onCreateFolder(clean);
      if (created) {
        triggerHaptic('snap');
        onClose();
        onCreated?.(created);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="nx-backdrop-enter fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[3px]"
      role="dialog"
      aria-modal="true"
      aria-label="Create new folder"
      onClick={onClose}
    >
      <div
        className="nx-popover-enter nx-surface-card w-full max-w-sm rounded-[26px] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 border-b border-[var(--nx-border)] pb-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--nx-accent)]/15 text-[var(--nx-accent)]">
              <FolderPlus className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <h2
              style={{ fontFamily: 'var(--nx-font-display)' }}
              className="text-lg font-bold text-[var(--nx-text)]"
            >
              New folder
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-10 w-10 items-center justify-center rounded-full text-[var(--nx-text-muted)] hover:bg-[var(--nx-surface-alt)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
          className="mt-4 space-y-4"
        >
          <label className="block">
            <span className="text-xs font-medium text-[var(--nx-text-muted)]">
              Folder name
            </span>
            <input
              ref={inputRef}
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Reading Notes, Projects…"
              className="mt-1.5 min-h-[46px] w-full rounded-xl border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3.5 text-sm text-[var(--nx-text)] focus:border-[var(--nx-accent)] focus:outline-none"
            />
          </label>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="nx-press min-h-[44px] rounded-full border border-[var(--nx-border)] bg-[var(--nx-surface-alt)] px-4 text-xs font-semibold text-[var(--nx-text)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!name.trim() || busy}
              className="nx-press min-h-[44px] rounded-full bg-[var(--nx-accent)] px-5 text-xs font-semibold text-[var(--nx-accent-contrast)] disabled:opacity-45 cursor-pointer"
            >
              {busy ? 'Creating…' : 'Create folder'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
