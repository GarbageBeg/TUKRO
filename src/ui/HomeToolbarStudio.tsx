import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CalendarDays,
  Check,
  Compass,
  Folder,
  Hand,
  Images,
  LayoutGrid,
  List,
  Pin,
  PinOff,
  Plus,
  RotateCcw,
  Sparkles,
  Wrench,
} from 'lucide-react';
import type {
  AppSettings,
  CustomFontRecord,
  HomeCustomizationConfig,
  HomeFolderLayout,
  HomeLongPressMode,
  HomeSortBy,
  HomeToolbarPosition,
  HomeViewMode,
  NewNoteButtonConfig,
  NewNoteButtonPosition,
  NewNoteGestureActionId,
  NoteOpenMode,
  QuoteItem,
  SwipeActionId,
  ThemeDefinition,
  TitleAlign,
  ToolbarLayoutAddon,
} from '../types/settings';
import { SYSTEM_FONTS } from '../editor/syntax';
import {
  DEFAULT_HOME_CUSTOMIZATION,
  DEFAULT_NEW_NOTE_BUTTON_CONFIG,
  DEFAULT_SETTINGS,
} from '../storage/defaults';
import {
  NEW_NOTE_GESTURE_ACTION_META,
  NEW_NOTE_POSITION_META,
} from './NewNoteActionHub';
import { QuoteManager } from './QuoteManager';
import { StudioSlider, useStudioPinPreview } from './StudioSlider';
import { ToolbarCustomizer } from './ToolbarCustomizer';
import { WidgetsManagerPanel } from './WidgetsSystem';
import {
  ADVANCED_LAYOUT_PRESETS,
  HOME_LAYOUT_PRESETS,
  buildNormalHomeLayoutPatch,
  detectNormalHomeLayoutId,
} from './userProfiles';
import { SWIPE_ACTION_META } from './surfaces';
import { triggerHaptic } from './utils';

export type HomeStudioCategoryId =
  | 'layout'
  | 'button'
  | 'density'
  | 'features'
  | 'toolbar'
  | 'widgets';

interface HomeToolbarStudioProps {
  settings: AppSettings;
  activeTheme: ThemeDefinition;
  customFonts: CustomFontRecord[];
  quotes: QuoteItem[];
  toolbarLayouts: ToolbarLayoutAddon[];
  initialCategory?: HomeStudioCategoryId;
  onUpdateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onSaveQuote: (quote: QuoteItem) => Promise<void>;
  onDeleteQuote: (id: string) => Promise<void>;
  onDailyOrderChange: (order: 'newest' | 'oldest') => Promise<void>;
}

const HOME_STUDIO_CATEGORIES: {
  id: HomeStudioCategoryId;
  label: string;
  desc: string;
}[] = [
  { id: 'layout', label: 'Layout & Views', desc: 'List, cards, gallery, swipes & title bar' },
  { id: 'button', label: 'New Note & Gestures', desc: 'Button position, offsets & 4-way swipes' },
  { id: 'density', label: 'Cards & Density', desc: 'Corner radius, spacing & card fields' },
  { id: 'features', label: 'Folders & Daily', desc: 'Folders, sorting, home banners & Daily mode' },
  { id: 'toolbar', label: 'Toolbar & Dock', desc: 'Classic dock placement, rows & button icons' },
  { id: 'widgets', label: 'Widgets & Quotes', desc: 'Home strip widgets & daily quote deck' },
];

const GESTURE_ACTIONS_ORDER = Object.keys(
  NEW_NOTE_GESTURE_ACTION_META,
) as NewNoteGestureActionId[];

function isHomeBtnCustomized(cfg?: NewNoteButtonConfig): boolean {
  if (!cfg) return false;
  return (
    cfg.position !== DEFAULT_NEW_NOTE_BUTTON_CONFIG.position ||
    cfg.offsetX !== DEFAULT_NEW_NOTE_BUTTON_CONFIG.offsetX ||
    cfg.offsetY !== DEFAULT_NEW_NOTE_BUTTON_CONFIG.offsetY ||
    cfg.longPressAction !== DEFAULT_NEW_NOTE_BUTTON_CONFIG.longPressAction ||
    cfg.swipeUpAction !== DEFAULT_NEW_NOTE_BUTTON_CONFIG.swipeUpAction ||
    cfg.swipeDownAction !== DEFAULT_NEW_NOTE_BUTTON_CONFIG.swipeDownAction ||
    cfg.swipeLeftAction !== DEFAULT_NEW_NOTE_BUTTON_CONFIG.swipeLeftAction ||
    cfg.swipeRightAction !== DEFAULT_NEW_NOTE_BUTTON_CONFIG.swipeRightAction
  );
}

const MiniPositionThumbnail: React.FC<{ position: NewNoteButtonPosition; active: boolean }> = ({
  position,
  active,
}) => {
  const dotPosCls =
    position === 'bottom-left'
      ? 'bottom-1.5 left-1.5'
      : position === 'bottom-center'
        ? 'bottom-1.5 left-1/2 -translate-x-1/2'
        : position === 'top-right'
          ? 'top-1.5 right-1.5'
          : position === 'middle-right'
            ? 'top-1/2 right-1.5 -translate-y-1/2'
            : position === 'middle-left'
              ? 'top-1/2 left-1.5 -translate-y-1/2'
              : 'bottom-1.5 right-1.5';

  return (
    <div
      className={`relative h-12 w-full overflow-hidden rounded-xl border ${
        active
          ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)]'
          : 'border-[var(--nx-border)] bg-[var(--nx-bg)]'
      }`}
    >
      <div className="space-y-1 p-2">
        <div className="h-1 w-6 rounded-full bg-[var(--nx-text-muted)]/40" />
        <div className="h-1 w-10 rounded-full bg-[var(--nx-text-muted)]/25" />
        <div className="h-1 w-8 rounded-full bg-[var(--nx-text-muted)]/25" />
      </div>
      <div
        className={`absolute flex h-3.5 w-3.5 items-center justify-center rounded-md bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)] shadow-sm ${dotPosCls}`}
      >
        <Plus className="h-2.5 w-2.5" strokeWidth={2.8} />
      </div>
    </div>
  );
};

export const HomeToolbarStudio: React.FC<HomeToolbarStudioProps> = ({
  settings,
  activeTheme,
  customFonts,
  quotes,
  toolbarLayouts,
  initialCategory = 'layout',
  onUpdateSettings,
  onSaveQuote,
  onDeleteQuote,
  onDailyOrderChange,
}) => {
  const [activeCategory, setActiveCategory] = useState<HomeStudioCategoryId>(initialCategory);
  const [densityTarget, setDensityTarget] = useState<HomeViewMode>(settings.homeView);
  const [previewPulse, setPreviewPulse] = useState(false);
  const [pinPreview, togglePinPreview] = useStudioPinPreview();
  const pulseTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setActiveCategory(initialCategory);
  }, [initialCategory]);

  useEffect(() => {
    setDensityTarget(settings.homeView);
  }, [settings.homeView]);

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

  const hc: HomeCustomizationConfig = {
    ...DEFAULT_HOME_CUSTOMIZATION,
    ...(settings.homeCustomization ?? {}),
  };
  const btnCfg: NewNoteButtonConfig = {
    ...DEFAULT_NEW_NOTE_BUTTON_CONFIG,
    ...(hc.newNoteButton ?? {}),
  };

  const updateHC = (patch: Partial<HomeCustomizationConfig>) => {
    void onUpdateSettings({ homeCustomization: { ...hc, ...patch } });
  };

  const updateBtnCfg = (patch: Partial<NewNoteButtonConfig>) => {
    void onUpdateSettings({
      homeCustomization: {
        ...hc,
        newNoteButton: { ...btnCfg, ...patch },
      },
    });
  };

  const activeSimpleLayout = detectNormalHomeLayoutId(settings);

  const customizedMap = useMemo<Record<HomeStudioCategoryId, boolean>>(
    () => ({
      layout:
        settings.homeView !== DEFAULT_SETTINGS.homeView ||
        settings.defaultNoteMode !== DEFAULT_SETTINGS.defaultNoteMode ||
        settings.swipeLeftAction !== DEFAULT_SETTINGS.swipeLeftAction ||
        settings.swipeRightAction !== DEFAULT_SETTINGS.swipeRightAction ||
        settings.titleBar.text !== DEFAULT_SETTINGS.titleBar.text ||
        settings.titleBar.align !== DEFAULT_SETTINGS.titleBar.align ||
        !settings.titleBar.visible ||
        Boolean(settings.titleBar.color),
      button: isHomeBtnCustomized(btnCfg),
      density:
        settings.list.cornerRadius !== DEFAULT_SETTINGS.list.cornerRadius ||
        settings.list.spacing !== DEFAULT_SETTINGS.list.spacing ||
        settings.cards.cornerRadius !== DEFAULT_SETTINGS.cards.cornerRadius ||
        settings.cards.spacing !== DEFAULT_SETTINGS.cards.spacing ||
        settings.gallery.cornerRadius !== DEFAULT_SETTINGS.gallery.cornerRadius ||
        settings.gallery.spacing !== DEFAULT_SETTINGS.gallery.spacing,
      features:
        hc.showFolders !== DEFAULT_HOME_CUSTOMIZATION.showFolders ||
        hc.folderLayout !== DEFAULT_HOME_CUSTOMIZATION.folderLayout ||
        hc.showEmptyFolders !== DEFAULT_HOME_CUSTOMIZATION.showEmptyFolders ||
        Boolean(hc.minimalFocus) ||
        Boolean(hc.showGreeting) ||
        Boolean(hc.showContinueCard) ||
        Boolean(hc.showQuoteOnHome) ||
        Boolean(hc.showQuickShortcuts) ||
        Boolean(hc.useClassicToolbar) ||
        hc.sortBy !== 'updated' ||
        hc.reverseOrder ||
        settings.dailyMode !== null,
      toolbar:
        settings.homeToolbarPosition !== DEFAULT_SETTINGS.homeToolbarPosition ||
        (settings.toolbarHome.surface ?? 'solid') !== 'solid' ||
        (settings.toolbarHome.buttonSize ?? 'medium') !== 'medium' ||
        Boolean(settings.toolbarHome.compactSpacing) ||
        (settings.toolbarHome.rows ?? 1) !== 1,
      widgets:
        (settings.homeWidgets ?? []).some((w) => w.enabled) ||
        (settings.customWidgets ?? []).length > 0 ||
        !settings.quotes.enabled ||
        settings.quotes.frequency !== 'daily',
    }),
    [btnCfg, hc, settings],
  );

  const customizedCount = useMemo(
    () => Object.values(customizedMap).filter(Boolean).length,
    [customizedMap],
  );

  const resetCategory = (cat: HomeStudioCategoryId) => {
    triggerHaptic('tap');
    triggerPulse();
    switch (cat) {
      case 'layout':
        void onUpdateSettings({
          homeView: DEFAULT_SETTINGS.homeView,
          defaultNoteMode: DEFAULT_SETTINGS.defaultNoteMode,
          swipeLeftAction: DEFAULT_SETTINGS.swipeLeftAction,
          swipeRightAction: DEFAULT_SETTINGS.swipeRightAction,
          titleBar: { ...DEFAULT_SETTINGS.titleBar },
        });
        break;
      case 'button':
        updateHC({ newNoteButton: { ...DEFAULT_NEW_NOTE_BUTTON_CONFIG } });
        break;
      case 'density':
        void onUpdateSettings({
          cards: { ...DEFAULT_SETTINGS.cards },
          list: { ...DEFAULT_SETTINGS.list },
          gallery: { ...DEFAULT_SETTINGS.gallery },
        });
        break;
      case 'features':
        void onUpdateSettings({
          dailyMode: DEFAULT_SETTINGS.dailyMode,
          dailyBoxOrder: DEFAULT_SETTINGS.dailyBoxOrder,
          dailyAutoCreate: DEFAULT_SETTINGS.dailyAutoCreate,
          homeCustomization: {
            ...DEFAULT_HOME_CUSTOMIZATION,
            newNoteButton: btnCfg,
          },
        });
        break;
      case 'toolbar':
        void onUpdateSettings({
          homeToolbarPosition: DEFAULT_SETTINGS.homeToolbarPosition,
          toolbarHome: { ...DEFAULT_SETTINGS.toolbarHome },
          toolbarEditor: { ...DEFAULT_SETTINGS.toolbarEditor },
        });
        break;
      case 'widgets':
        void onUpdateSettings({
          quotes: { ...DEFAULT_SETTINGS.quotes },
        });
        break;
    }
  };

  const resetAllHomeToolbar = () => {
    triggerHaptic('snap');
    triggerPulse();
    void onUpdateSettings({
      homeView: DEFAULT_SETTINGS.homeView,
      homeToolbarPosition: DEFAULT_SETTINGS.homeToolbarPosition,
      defaultNoteMode: DEFAULT_SETTINGS.defaultNoteMode,
      swipeLeftAction: DEFAULT_SETTINGS.swipeLeftAction,
      swipeRightAction: DEFAULT_SETTINGS.swipeRightAction,
      cards: { ...DEFAULT_SETTINGS.cards },
      list: { ...DEFAULT_SETTINGS.list },
      gallery: { ...DEFAULT_SETTINGS.gallery },
      titleBar: { ...DEFAULT_SETTINGS.titleBar },
      toolbarHome: { ...DEFAULT_SETTINGS.toolbarHome },
      toolbarEditor: { ...DEFAULT_SETTINGS.toolbarEditor },
      dailyMode: DEFAULT_SETTINGS.dailyMode,
      dailyBoxOrder: DEFAULT_SETTINGS.dailyBoxOrder,
      dailyAutoCreate: DEFAULT_SETTINGS.dailyAutoCreate,
      quotes: { ...DEFAULT_SETTINGS.quotes },
      homeCustomization: { ...DEFAULT_HOME_CUSTOMIZATION },
    });
  };

  const activeCategoryMeta =
    HOME_STUDIO_CATEGORIES.find((c) => c.id === activeCategory) ?? HOME_STUDIO_CATEGORIES[0];

  const heroHeadline = useMemo(() => {
    switch (activeCategory) {
      case 'layout':
        return settings.homeView === 'list'
          ? 'List'
          : settings.homeView === 'gallery'
            ? 'Gallery'
            : 'Cards';
      case 'button':
        return NEW_NOTE_POSITION_META.find((p) => p.id === btnCfg.position)?.label ?? 'Bottom right';
      case 'density': {
        const cfg =
          densityTarget === 'list'
            ? settings.list
            : densityTarget === 'gallery'
              ? settings.gallery
              : settings.cards;
        return `${cfg.cornerRadius}px`;
      }
      case 'features':
        return hc.showFolders ? 'Folders on' : 'Clean feed';
      case 'toolbar':
        return hc.useClassicToolbar
          ? `${(settings.homeToolbarPosition ?? 'top').replace(/^./, (c) => c.toUpperCase())} dock`
          : 'Clean bar';
      case 'widgets': {
        const enabled = (settings.homeWidgets ?? []).filter((w) => w.enabled).length;
        return `${enabled} active`;
      }
    }
  }, [
    activeCategory,
    btnCfg.position,
    densityTarget,
    hc.showFolders,
    hc.useClassicToolbar,
    settings.cards,
    settings.gallery,
    settings.homeToolbarPosition,
    settings.homeView,
    settings.homeWidgets,
    settings.list,
  ]);

  const heroSubline = useMemo(() => {
    switch (activeCategory) {
      case 'layout':
        return `${settings.defaultNoteMode === 'always-edit' ? 'Opens Edit' : 'Opens Reading'} · Left: ${SWIPE_ACTION_META[settings.swipeLeftAction].label}`;
      case 'button':
        return `↑ ${NEW_NOTE_GESTURE_ACTION_META[btnCfg.swipeUpAction].shortLabel} · ← ${NEW_NOTE_GESTURE_ACTION_META[btnCfg.swipeLeftAction].shortLabel} · Hold ${NEW_NOTE_GESTURE_ACTION_META[btnCfg.longPressAction].shortLabel}`;
      case 'density': {
        const cfg =
          densityTarget === 'list'
            ? settings.list
            : densityTarget === 'gallery'
              ? settings.gallery
              : settings.cards;
        return `${densityTarget} spacing ${cfg.spacing}px · ${cfg.shadow} shadow`;
      }
      case 'features':
        return `Sort: ${hc.sortBy} · Daily: ${settings.dailyMode ?? 'Off'}`;
      case 'toolbar':
        return `${settings.toolbarHome.order.length - settings.toolbarHome.hidden.length} visible tools · ${settings.toolbarHome.buttonSize ?? 'medium'}`;
      case 'widgets':
        return `${quotes.length} quotes (${settings.quotes.enabled ? settings.quotes.frequency : 'Off'})`;
    }
  }, [
    activeCategory,
    btnCfg.longPressAction,
    btnCfg.swipeLeftAction,
    btnCfg.swipeUpAction,
    densityTarget,
    hc.sortBy,
    quotes.length,
    settings.cards,
    settings.dailyMode,
    settings.defaultNoteMode,
    settings.gallery,
    settings.list,
    settings.quotes.enabled,
    settings.quotes.frequency,
    settings.swipeLeftAction,
    settings.toolbarHome.buttonSize,
    settings.toolbarHome.hidden.length,
    settings.toolbarHome.order.length,
  ]);

  const activeDensityConfig =
    densityTarget === 'list'
      ? settings.list
      : densityTarget === 'gallery'
        ? settings.gallery
        : settings.cards;

  const fabDotClass =
    btnCfg.position === 'bottom-left'
      ? 'bottom-2 left-2'
      : btnCfg.position === 'bottom-center'
        ? 'bottom-2 left-1/2 -translate-x-1/2'
        : btnCfg.position === 'top-right'
          ? 'top-2 right-2'
          : btnCfg.position === 'middle-right'
            ? 'top-1/2 right-2 -translate-y-1/2'
            : btnCfg.position === 'middle-left'
              ? 'top-1/2 left-2 -translate-y-1/2'
              : 'bottom-2 right-2';

  const activeDock = settings.homeToolbarPosition ?? 'top';

  return (
    <div className="space-y-4">
      {/* Editorial Header Row */}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2
            style={{ fontFamily: 'var(--nx-font-display)' }}
            className="text-3xl font-bold tracking-tight text-[var(--nx-text)]"
          >
            Home &amp; Toolbar
          </h2>
          {customizedCount > 0 && (
            <button
              type="button"
              onClick={resetAllHomeToolbar}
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
        aria-label="Home and toolbar categories"
      >
        {HOME_STUDIO_CATEGORIES.map((cat) => {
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

      {/* Responsive 2-column desktop / sticky single-column mobile layout */}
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
                  className="truncate text-3xl font-bold leading-none tracking-tight text-[var(--nx-text)] tabular-nums sm:text-[36px]"
                >
                  {heroHeadline}
                </p>
                <p className="mt-1.5 truncate text-xs text-[var(--nx-text-muted)]">
                  {heroSubline}
                </p>
              </button>
            </div>

            {/* Live Mini Home Screen Preview */}
            <button
              type="button"
              onClick={() => {
                triggerHaptic('tap');
                triggerPulse();
              }}
              aria-label={`Pulse ${activeCategoryMeta.label} mini home preview`}
              className="relative h-[132px] w-[124px] shrink-0 overflow-hidden rounded-[22px] border border-[var(--nx-border)] bg-[var(--nx-bg)] text-left cursor-pointer"
            >
              <div
                style={{
                  transform: previewPulse ? 'scale(0.95)' : 'scale(1)',
                  transition: 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
                }}
                className="relative flex h-full w-full flex-col p-2"
              >
                {/* Classic toolbar dock bar indicator if enabled */}
                {hc.useClassicToolbar && activeDock === 'top' && (
                  <div className="mb-1.5 flex h-3.5 w-full items-center justify-between rounded-md bg-[var(--nx-surface)] px-1.5 border border-[var(--nx-border)]">
                    <span className="h-1.5 w-3 rounded-full bg-[var(--nx-accent)]" />
                    <span className="h-1.5 w-4 rounded-full bg-[var(--nx-text-muted)]/35" />
                  </div>
                )}

                {/* Title bar preview */}
                {settings.titleBar.visible && (
                  <div
                    className={`mb-1.5 flex items-center ${
                      settings.titleBar.align === 'center'
                        ? 'justify-center'
                        : settings.titleBar.align === 'right'
                          ? 'justify-end'
                          : 'justify-start'
                    }`}
                  >
                    <span
                      style={{
                        color: settings.titleBar.color || 'var(--nx-text)',
                      }}
                      className="text-[9px] font-bold tracking-tight truncate max-w-[90px]"
                    >
                      {settings.titleBar.text || 'TUKRO'}
                    </span>
                  </div>
                )}

                {/* Folder shelf indicator */}
                {hc.showFolders && (
                  <div className="mb-1.5 flex gap-1">
                    <span className="h-2.5 w-6 rounded-full bg-[var(--nx-accent)]/30" />
                    <span className="h-2.5 w-7 rounded-full bg-[var(--nx-surface-alt)] border border-[var(--nx-border)]" />
                  </div>
                )}

                {/* Mini Note Rows / Cards / Gallery */}
                {(activeCategory === 'density' ? densityTarget : settings.homeView) === 'list' ? (
                  <div
                    className="flex flex-col"
                    style={{ gap: `${Math.max(2, Math.round(settings.list.spacing / 4))}px` }}
                  >
                    {[0, 1, 2].map((i) => (
                      <div
                        key={i}
                        style={{
                          borderRadius: `${Math.min(12, Math.round(settings.list.cornerRadius * 0.55))}px`,
                        }}
                        className="flex items-center justify-between border border-[var(--nx-border)] bg-[var(--nx-surface)] px-2 py-1.5"
                      >
                        <div className="space-y-1">
                          <div className="h-1.5 w-11 rounded-full bg-[var(--nx-text)]/80" />
                          {!hc.minimalFocus && settings.list.showPreview && (
                            <div className="h-1 w-14 rounded-full bg-[var(--nx-text-muted)]/40" />
                          )}
                        </div>
                        {settings.list.showThumbnail && !hc.minimalFocus && (
                          <div className="h-3.5 w-3.5 rounded bg-[var(--nx-accent)]/25" />
                        )}
                      </div>
                    ))}
                  </div>
                ) : (activeCategory === 'density' ? densityTarget : settings.homeView) ===
                  'gallery' ? (
                  <div
                    className="grid grid-cols-2"
                    style={{ gap: `${Math.max(3, Math.round(settings.gallery.spacing / 3))}px` }}
                  >
                    {[0, 1, 2, 3].map((i) => (
                      <div
                        key={i}
                        style={{
                          borderRadius: `${Math.min(12, Math.round(settings.gallery.cornerRadius * 0.5))}px`,
                        }}
                        className="flex h-9 flex-col justify-end border border-[var(--nx-border)] bg-[var(--nx-surface-alt)] p-1"
                      >
                        <div className="h-1 w-6 rounded-full bg-[var(--nx-text)]/65" />
                      </div>
                    ))}
                  </div>
                ) : (
                  <div
                    className="grid grid-cols-2"
                    style={{ gap: `${Math.max(3, Math.round(settings.cards.spacing / 4))}px` }}
                  >
                    {[0, 1, 2, 3].map((i) => (
                      <div
                        key={i}
                        style={{
                          borderRadius: `${Math.min(12, Math.round(settings.cards.cornerRadius * 0.55))}px`,
                        }}
                        className="space-y-1 border border-[var(--nx-border)] bg-[var(--nx-surface)] p-1.5"
                      >
                        <div className="h-1.5 w-7 rounded-full bg-[var(--nx-text)]/80" />
                        {settings.cards.showPreview && (
                          <div className="h-1 w-full rounded-full bg-[var(--nx-text-muted)]/40" />
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {/* Classic dock bottom / left / right indicator */}
                {hc.useClassicToolbar && activeDock === 'bottom' && (
                  <div className="mt-auto flex h-3.5 w-full items-center justify-around rounded-md border border-[var(--nx-border)] bg-[var(--nx-surface)] px-1.5">
                    <span className="h-1.5 w-3 rounded-full bg-[var(--nx-accent)]" />
                    <span className="h-1.5 w-2 rounded-full bg-[var(--nx-text-muted)]/40" />
                    <span className="h-1.5 w-2 rounded-full bg-[var(--nx-text-muted)]/40" />
                  </div>
                )}
                {hc.useClassicToolbar && (activeDock === 'left' || activeDock === 'right') && (
                  <div
                    className={`absolute inset-y-2 w-2.5 rounded-md border border-[var(--nx-border)] bg-[var(--nx-surface)] ${
                      activeDock === 'left' ? 'left-1.5' : 'right-1.5'
                    }`}
                  />
                )}

                {/* Floating New Note Button live preview */}
                {!hc.useClassicToolbar && (
                  <div
                    className={`absolute flex h-5 w-5 items-center justify-center rounded-lg bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)] shadow-md ${fabDotClass}`}
                  >
                    <Plus className="h-3 w-3" strokeWidth={2.7} />
                  </div>
                )}
              </div>
            </button>
          </div>

          {/* LEFT SECONDARY INTERACTIVE STAGE CARD */}
          {activeCategory === 'layout' && (
            <div className="rounded-[28px] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-5 space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-[var(--nx-text)]">Default Home View</h3>
                <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
                  List opens by default for clean scanning, or switch anytime to Cards or Gallery.
                </p>
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                {(
                  [
                    { mode: 'list', label: 'List', Icon: List, sub: 'Clean rows' },
                    { mode: 'cards', label: 'Cards', Icon: LayoutGrid, sub: 'Masonry grid' },
                    { mode: 'gallery', label: 'Gallery', Icon: Images, sub: 'Visual tiles' },
                  ] as const
                ).map(({ mode, label, Icon, sub }) => {
                  const active = settings.homeView === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        triggerHaptic('tap');
                        triggerPulse();
                        void onUpdateSettings({ homeView: mode });
                      }}
                      className={`nx-press flex min-h-[76px] flex-col justify-between rounded-2xl border p-3 text-left transition-all cursor-pointer ${
                        active
                          ? 'border-[var(--nx-accent)] bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)] shadow-sm'
                          : 'border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)] hover:border-[var(--nx-text-muted)]'
                      }`}
                    >
                      <Icon className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
                      <div>
                        <div className="text-sm font-semibold">{label}</div>
                        <div className={`text-[11px] ${active ? 'opacity-85' : 'text-[var(--nx-text-muted)]'}`}>
                          {sub}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="border-t border-[var(--nx-border)] pt-4 space-y-2.5">
                <div className="text-xs font-semibold text-[var(--nx-text)]">
                  One-tap Home Presets
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {HOME_LAYOUT_PRESETS.map((preset) => {
                    const active = activeSimpleLayout === preset.id && settings.homeView !== 'gallery';
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          triggerHaptic('tap');
                          triggerPulse();
                          void onUpdateSettings(buildNormalHomeLayoutPatch(preset.id, hc));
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
                        <p className="mt-1 text-[11px] text-[var(--nx-text-muted)] leading-snug">
                          {preset.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {activeCategory === 'button' && (
            <div className="rounded-[28px] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-[var(--nx-text)]">
                    Button Anchor Position
                  </h3>
                  <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
                    Place the floating + button wherever your thumb naturally rests.
                  </p>
                </div>
                {hc.useClassicToolbar && (
                  <span className="rounded-full border border-[var(--nx-border)] bg-[var(--nx-surface-alt)] px-2.5 py-1 text-[11px] font-medium text-[var(--nx-text-muted)]">
                    Toolbar dock active
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {NEW_NOTE_POSITION_META.map((pos) => {
                  const active = btnCfg.position === pos.id;
                  return (
                    <button
                      key={pos.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        triggerHaptic('tap');
                        triggerPulse();
                        updateBtnCfg({ position: pos.id });
                      }}
                      className={`nx-press flex flex-col gap-2 rounded-2xl border p-2.5 text-left cursor-pointer ${
                        active
                          ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] ring-1 ring-[var(--nx-accent)]'
                          : 'border-[var(--nx-border)] bg-[var(--nx-bg)] hover:border-[var(--nx-text-muted)]'
                      }`}
                    >
                      <MiniPositionThumbnail position={pos.id} active={active} />
                      <div>
                        <div className="text-xs font-semibold text-[var(--nx-text)]">
                          {pos.label}
                        </div>
                        <div className="text-[11px] text-[var(--nx-text-muted)]">{pos.desc}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {activeCategory === 'density' && (
            <div className="rounded-[28px] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-5 space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-[var(--nx-text)]">
                  Editing View Target
                </h3>
                <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
                  Choose which layout’s geometry, shadow, and visible fields to tune.
                </p>
              </div>
              <div className="grid grid-cols-3 gap-2 rounded-full bg-[var(--nx-surface-alt)] p-1">
                {(['list', 'cards', 'gallery'] as HomeViewMode[]).map((mode) => {
                  const active = densityTarget === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => {
                        triggerHaptic('tap');
                        setDensityTarget(mode);
                        triggerPulse();
                      }}
                      className={`nx-press min-h-[40px] rounded-full text-xs font-semibold capitalize transition-colors cursor-pointer ${
                        active
                          ? 'bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)] shadow-sm'
                          : 'text-[var(--nx-text-muted)] hover:text-[var(--nx-text)]'
                      }`}
                    >
                      {mode}
                    </button>
                  );
                })}
              </div>

              <div className="rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-bg)] p-4 space-y-3">
                <span className="text-xs font-semibold text-[var(--nx-text)]">
                  Visible card &amp; row details ({densityTarget})
                </span>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {(densityTarget !== 'gallery'
                    ? ([
                        ['showTitle', 'Show note title'],
                        ['showDate', 'Show date stamp'],
                        ['showPreview', 'Show text snippet'],
                        ['showThumbnail', 'Show image thumbnail'],
                        ['useWallpaperBackground', 'Note wallpaper tint'],
                      ] as const)
                    : ([
                        ['showDate', 'Show date stamp'],
                        ['showPreview', 'Show text snippet'],
                        ['useWallpaperBackground', 'Note wallpaper tint'],
                      ] as const)
                  ).map(([key, label]) => (
                    <label
                      key={key}
                      className="flex min-h-[42px] items-center justify-between gap-2 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] px-3 text-xs font-medium text-[var(--nx-text)] cursor-pointer"
                    >
                      <span>{label}</span>
                      <input
                        type="checkbox"
                        checked={Boolean(
                          activeDensityConfig[key as keyof typeof activeDensityConfig],
                        )}
                        onChange={(e) => {
                          triggerHaptic('tick');
                          if (densityTarget === 'list') {
                            void onUpdateSettings({
                              list: { ...settings.list, [key]: e.target.checked },
                            });
                          } else if (densityTarget === 'cards') {
                            void onUpdateSettings({
                              cards: { ...settings.cards, [key]: e.target.checked },
                            });
                          } else {
                            void onUpdateSettings({
                              gallery: { ...settings.gallery, [key]: e.target.checked },
                            });
                          }
                        }}
                        className="h-4 w-4 accent-[var(--nx-accent)] cursor-pointer"
                      />
                    </label>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeCategory === 'features' && (
            <div className="rounded-[28px] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-5 space-y-3">
              <div>
                <h3 className="text-sm font-semibold text-[var(--nx-text)]">
                  Optional Home Features
                </h3>
                <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
                  Toggle extra shelves, greeting headers, or switch to the classic docked toolbar.
                </p>
              </div>
              <div className="divide-y divide-[var(--nx-border)]">
                {(
                  [
                    {
                      key: 'minimalFocus' as const,
                      label: 'Minimal focus rows',
                      desc: 'Hide snippets and thumbnails for ultra-quiet rows.',
                    },
                    {
                      key: 'showQuickShortcuts' as const,
                      label: 'Quick shortcuts row',
                      desc: 'Pin Quick note, Daily, Templates & Trash below Search.',
                    },
                    {
                      key: 'showGreeting' as const,
                      label: 'Greeting & date header',
                      desc: 'Time-of-day welcome above your notes list.',
                    },
                    {
                      key: 'showContinueCard' as const,
                      label: 'Continue writing card',
                      desc: 'Surface your most recently edited note at the top.',
                    },
                    {
                      key: 'showQuoteOnHome' as const,
                      label: 'Daily quote banner',
                      desc: 'Show rotating quote inspiration on the Home screen.',
                    },
                    {
                      key: 'showDailySetupPrompt' as const,
                      label: 'Daily setup prompt',
                      desc: 'Show Daily reminder card until a Daily mode is chosen.',
                    },
                    {
                      key: 'useClassicToolbar' as const,
                      label: 'Classic docked toolbar',
                      desc: 'Use a persistent customizable dock instead of the search bar & + button.',
                    },
                  ] as const
                ).map((item) => (
                  <label
                    key={item.key}
                    className="flex min-h-[48px] cursor-pointer items-center justify-between gap-3 py-2"
                  >
                    <div>
                      <div className="text-sm font-medium text-[var(--nx-text)]">{item.label}</div>
                      <div className="text-xs text-[var(--nx-text-muted)]">{item.desc}</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={Boolean(hc[item.key])}
                      onChange={(e) => {
                        triggerHaptic('tick');
                        triggerPulse();
                        updateHC({ [item.key]: e.target.checked });
                      }}
                      className="h-5 w-5 shrink-0 accent-[var(--nx-accent)] cursor-pointer"
                    />
                  </label>
                ))}
              </div>
            </div>
          )}

          {activeCategory === 'toolbar' && (
            <div className="rounded-[28px] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-[var(--nx-text)]">
                    Classic Toolbar Dock Mode
                  </h3>
                  <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
                    Enable Classic Docked Toolbar to pin these customized action buttons on Home.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('tap');
                    updateHC({ useClassicToolbar: !hc.useClassicToolbar });
                  }}
                  className={`nx-press min-h-[40px] shrink-0 rounded-full px-3.5 text-xs font-semibold cursor-pointer ${
                    hc.useClassicToolbar
                      ? 'bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)]'
                      : 'border border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)]'
                  }`}
                >
                  {hc.useClassicToolbar ? 'Classic On' : 'Enable Classic'}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {(
                  [
                    ['top', 'Top'],
                    ['bottom', 'Bottom'],
                    ['left', 'Left side'],
                    ['right', 'Right side'],
                  ] as [HomeToolbarPosition, string][]
                ).map(([pos, label]) => {
                  const active = activeDock === pos;
                  return (
                    <button
                      key={pos}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        triggerHaptic('tap');
                        triggerPulse();
                        void onUpdateSettings({ homeToolbarPosition: pos });
                      }}
                      className={`nx-press min-h-[46px] rounded-2xl border px-3 text-xs font-semibold cursor-pointer ${
                        active
                          ? 'border-[var(--nx-accent)] bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)]'
                          : 'border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)]'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {activeCategory === 'widgets' && (
            <div className="rounded-[28px] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[var(--nx-accent)]" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-[var(--nx-text)]">
                  Inspiration Quotes Deck
                </h3>
              </div>
              <QuoteManager
                quotes={quotes}
                settings={settings.quotes}
                onUpdateSettings={(nextQuotes) => void onUpdateSettings({ quotes: nextQuotes })}
                onSaveQuote={onSaveQuote}
                onDeleteQuote={onDeleteQuote}
              />
            </div>
          )}
        </div>

        {/* RIGHT COLUMN */}
        <div className="flex flex-col gap-4">
          {activeCategory === 'layout' && (
            <>
              <div className="rounded-[26px] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-5 space-y-4">
                <div className="flex items-center gap-2">
                  <Compass className="h-4 w-4 text-[var(--nx-accent)]" aria-hidden="true" />
                  <h3 className="text-sm font-semibold text-[var(--nx-text)]">
                    Note Swipes &amp; Opening Mode
                  </h3>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <label className="block">
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                      Open existing note in
                    </span>
                    <select
                      value={settings.defaultNoteMode}
                      onChange={(e) =>
                        void onUpdateSettings({
                          defaultNoteMode: e.target.value as NoteOpenMode,
                        })
                      }
                      className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)]"
                    >
                      <option value="read-non-empty">Reading when non-empty</option>
                      <option value="always-edit">Always Edit mode</option>
                    </select>
                  </label>
                  <label className="block">
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                      Card swipe left
                    </span>
                    <select
                      value={settings.swipeLeftAction}
                      onChange={(e) =>
                        void onUpdateSettings({
                          swipeLeftAction: e.target.value as SwipeActionId,
                        })
                      }
                      className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)]"
                    >
                      {(Object.keys(SWIPE_ACTION_META) as SwipeActionId[]).map((id) => (
                        <option key={id} value={id}>
                          {SWIPE_ACTION_META[id].label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                      Card swipe right
                    </span>
                    <select
                      value={settings.swipeRightAction}
                      onChange={(e) =>
                        void onUpdateSettings({
                          swipeRightAction: e.target.value as SwipeActionId,
                        })
                      }
                      className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)]"
                    >
                      {(Object.keys(SWIPE_ACTION_META) as SwipeActionId[]).map((id) => (
                        <option key={id} value={id}>
                          {SWIPE_ACTION_META[id].label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="border-t border-[var(--nx-border)] pt-3">
                  <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                    Extra Curated Layouts
                  </span>
                  <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {ADVANCED_LAYOUT_PRESETS.filter((p) =>
                      ['adv-layout-gallery', 'adv-layout-folders', 'adv-layout-deck'].includes(
                        p.id,
                      ),
                    ).map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          triggerHaptic('tap');
                          triggerPulse();
                          void onUpdateSettings({
                            ...preset.patch,
                            homeCustomization: {
                              ...hc,
                              ...(preset.patch.homeCustomization ?? {}),
                              useClassicToolbar:
                                preset.id === 'adv-layout-deck'
                                  ? true
                                  : Boolean(hc.useClassicToolbar),
                              minimalFocus: false,
                            },
                          });
                        }}
                        className="nx-press rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-bg)] p-2.5 text-left hover:border-[var(--nx-accent)] cursor-pointer"
                      >
                        <div className="text-xs font-semibold text-[var(--nx-text)]">
                          {preset.label}
                        </div>
                        <div className="mt-0.5 line-clamp-2 text-[11px] text-[var(--nx-text-muted)]">
                          {preset.description}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="rounded-[26px] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-5 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-sm font-semibold text-[var(--nx-text)]">Title Bar</h3>
                  <label className="inline-flex min-h-[38px] items-center gap-2 text-xs font-medium text-[var(--nx-text)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.titleBar.visible}
                      onChange={(e) =>
                        void onUpdateSettings({
                          titleBar: { ...settings.titleBar, visible: e.target.checked },
                        })
                      }
                      className="h-4 w-4 accent-[var(--nx-accent)] cursor-pointer"
                    />
                    <span>Show title bar</span>
                  </label>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="block">
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                      Title text
                    </span>
                    <input
                      type="text"
                      value={settings.titleBar.text}
                      onChange={(e) =>
                        void onUpdateSettings({
                          titleBar: { ...settings.titleBar, text: e.target.value },
                        })
                      }
                      className="mt-1 min-h-[44px] w-full rounded-xl border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-sm text-[var(--nx-text)]"
                    />
                  </label>
                  <label className="block">
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">Font</span>
                    <select
                      value={settings.titleBar.font}
                      onChange={(e) =>
                        void onUpdateSettings({
                          titleBar: { ...settings.titleBar, font: e.target.value },
                        })
                      }
                      className="mt-1 min-h-[44px] w-full rounded-xl border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)]"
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
                  <label className="block">
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                      Alignment
                    </span>
                    <select
                      value={settings.titleBar.align}
                      onChange={(e) =>
                        void onUpdateSettings({
                          titleBar: { ...settings.titleBar, align: e.target.value as TitleAlign },
                        })
                      }
                      className="mt-1 min-h-[44px] w-full rounded-xl border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)]"
                    >
                      <option value="left">Left</option>
                      <option value="center">Center</option>
                      <option value="right">Right</option>
                    </select>
                  </label>
                  <label className="block">
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">Color</span>
                    <div className="mt-1 flex items-center gap-2">
                      <input
                        type="color"
                        value={settings.titleBar.color || activeTheme.colors.text}
                        onChange={(e) =>
                          void onUpdateSettings({
                            titleBar: { ...settings.titleBar, color: e.target.value },
                          })
                        }
                        className="h-11 w-12 rounded-xl border border-[var(--nx-border)] bg-transparent p-0.5 cursor-pointer"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          void onUpdateSettings({
                            titleBar: { ...settings.titleBar, color: '' },
                          })
                        }
                        className="min-h-[44px] rounded-full border border-[var(--nx-border)] px-3 text-xs font-medium text-[var(--nx-text-muted)] hover:text-[var(--nx-text)] cursor-pointer"
                      >
                        Theme Auto
                      </button>
                    </div>
                  </label>
                </div>
              </div>
            </>
          )}

          {activeCategory === 'button' && (
            <>
              <div className="rounded-[24px] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-5 space-y-5">
                <div>
                  <h3 className="text-sm font-semibold text-[var(--nx-text)]">
                    Fine Edge &amp; Vertical Nudge
                  </h3>
                  <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
                    Drag the thumb to adjust the floating + button offset from the screen edge.
                  </p>
                </div>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-[var(--nx-text-muted)]">
                      Horizontal offset
                    </span>
                    <span className="font-semibold text-[var(--nx-text)] tabular-nums">
                      {btnCfg.offsetX > 0 ? `+${btnCfg.offsetX}` : btnCfg.offsetX}px
                    </span>
                  </div>
                  <StudioSlider
                    ariaLabel="Horizontal offset"
                    valueText={`${btnCfg.offsetX > 0 ? `+${btnCfg.offsetX}` : btnCfg.offsetX}px`}
                    min={-24}
                    max={48}
                    step={2}
                    value={btnCfg.offsetX}
                    onChange={(val) => updateBtnCfg({ offsetX: val })}
                  />
                </div>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-[var(--nx-text-muted)]">
                      Vertical offset
                    </span>
                    <span className="font-semibold text-[var(--nx-text)] tabular-nums">
                      {btnCfg.offsetY > 0 ? `+${btnCfg.offsetY}` : btnCfg.offsetY}px
                    </span>
                  </div>
                  <StudioSlider
                    ariaLabel="Vertical offset"
                    valueText={`${btnCfg.offsetY > 0 ? `+${btnCfg.offsetY}` : btnCfg.offsetY}px`}
                    min={-24}
                    max={96}
                    step={2}
                    value={btnCfg.offsetY}
                    onChange={(val) => updateBtnCfg({ offsetY: val })}
                  />
                </div>
              </div>

              <div className="rounded-[24px] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-5 space-y-4">
                <div className="flex items-center gap-2">
                  <Hand className="h-4 w-4 text-[var(--nx-accent)]" aria-hidden="true" />
                  <div>
                    <h3 className="text-sm font-semibold text-[var(--nx-text)]">
                      Button Swipe &amp; Hold Gestures
                    </h3>
                    <p className="text-xs text-[var(--nx-text-muted)]">
                      Tap opens Note or Folder. Customize swiping in any direction or holding.
                    </p>
                  </div>
                </div>

                <div className="space-y-3">
                  {(
                    [
                      {
                        key: 'swipeUpAction' as const,
                        label: 'Swipe Up',
                        Icon: ArrowUp,
                      },
                      {
                        key: 'swipeDownAction' as const,
                        label: 'Swipe Down',
                        Icon: ArrowDown,
                      },
                      {
                        key: 'swipeLeftAction' as const,
                        label: 'Swipe Left',
                        Icon: ArrowLeft,
                      },
                      {
                        key: 'swipeRightAction' as const,
                        label: 'Swipe Right',
                        Icon: ArrowRight,
                      },
                      {
                        key: 'longPressAction' as const,
                        label: 'Hold (Long-press)',
                        Icon: Hand,
                      },
                    ] as const
                  ).map(({ key, label, Icon }) => (
                    <div
                      key={key}
                      className="flex flex-col gap-1.5 rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-bg)] p-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <span className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--nx-text)]">
                        <Icon className="h-3.5 w-3.5 text-[var(--nx-accent)]" aria-hidden="true" />
                        {label}
                      </span>
                      <select
                        aria-label={`${label} action`}
                        value={btnCfg[key]}
                        onChange={(e) =>
                          updateBtnCfg({ [key]: e.target.value as NewNoteGestureActionId })
                        }
                        className="min-h-[40px] rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] px-2.5 text-xs text-[var(--nx-text)] sm:min-w-[180px]"
                      >
                        {GESTURE_ACTIONS_ORDER.map((aid) => (
                          <option key={aid} value={aid}>
                            {NEW_NOTE_GESTURE_ACTION_META[aid].label}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {activeCategory === 'density' && (
            <>
              <div className="rounded-[24px] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-5 space-y-5">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-[var(--nx-text-muted)]">Corner radius</span>
                    <span className="font-semibold text-[var(--nx-text)] tabular-nums">
                      {activeDensityConfig.cornerRadius}px
                    </span>
                  </div>
                  <StudioSlider
                    ariaLabel="Corner radius"
                    valueText={`${activeDensityConfig.cornerRadius}px`}
                    min={0}
                    max={densityTarget === 'list' ? 24 : 28}
                    step={1}
                    value={activeDensityConfig.cornerRadius}
                    onChange={(val) => {
                      if (densityTarget === 'list') {
                        void onUpdateSettings({ list: { ...settings.list, cornerRadius: val } });
                      } else if (densityTarget === 'cards') {
                        void onUpdateSettings({ cards: { ...settings.cards, cornerRadius: val } });
                      } else {
                        void onUpdateSettings({ gallery: { ...settings.gallery, cornerRadius: val } });
                      }
                    }}
                  />
                </div>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-[var(--nx-text-muted)]">
                      {densityTarget === 'list' ? 'Row spacing' : 'Tile spacing'}
                    </span>
                    <span className="font-semibold text-[var(--nx-text)] tabular-nums">
                      {activeDensityConfig.spacing}px
                    </span>
                  </div>
                  <StudioSlider
                    ariaLabel={densityTarget === 'list' ? 'Row spacing' : 'Tile spacing'}
                    valueText={`${activeDensityConfig.spacing}px`}
                    min={densityTarget === 'list' ? 0 : densityTarget === 'cards' ? 6 : 4}
                    max={densityTarget === 'cards' ? 32 : densityTarget === 'gallery' ? 28 : 24}
                    step={1}
                    value={activeDensityConfig.spacing}
                    onChange={(val) => {
                      if (densityTarget === 'list') {
                        void onUpdateSettings({ list: { ...settings.list, spacing: val } });
                      } else if (densityTarget === 'cards') {
                        void onUpdateSettings({ cards: { ...settings.cards, spacing: val } });
                      } else {
                        void onUpdateSettings({ gallery: { ...settings.gallery, spacing: val } });
                      }
                    }}
                  />
                </div>
              </div>

              <div className="rounded-[24px] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-5 space-y-4">
                <h3 className="text-sm font-semibold text-[var(--nx-text)]">
                  Proportions &amp; Elevation ({densityTarget})
                </h3>
                {densityTarget === 'list' && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <label className="block">
                      <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                        Row density
                      </span>
                      <select
                        value={settings.list.rowDensity}
                        onChange={(e) =>
                          void onUpdateSettings({
                            list: {
                              ...settings.list,
                              rowDensity: e.target.value as AppSettings['list']['rowDensity'],
                            },
                          })
                        }
                        className="mt-1 min-h-[44px] w-full rounded-xl border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)]"
                      >
                        <option value="compact">Compact</option>
                        <option value="comfortable">Comfortable</option>
                        <option value="spacious">Spacious</option>
                      </select>
                    </label>
                    <label className="block">
                      <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                        Row shadow
                      </span>
                      <select
                        value={settings.list.shadow}
                        onChange={(e) =>
                          void onUpdateSettings({
                            list: {
                              ...settings.list,
                              shadow: e.target.value as AppSettings['list']['shadow'],
                            },
                          })
                        }
                        className="mt-1 min-h-[44px] w-full rounded-xl border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)]"
                      >
                        <option value="none">None</option>
                        <option value="soft">Soft</option>
                        <option value="lifted">Lifted</option>
                      </select>
                    </label>
                  </div>
                )}

                {densityTarget === 'cards' && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <label className="block">
                      <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                        Card size
                      </span>
                      <select
                        value={settings.cards.size}
                        onChange={(e) =>
                          void onUpdateSettings({
                            cards: {
                              ...settings.cards,
                              size: e.target.value as AppSettings['cards']['size'],
                            },
                          })
                        }
                        className="mt-1 min-h-[44px] w-full rounded-xl border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)]"
                      >
                        <option value="compact">Compact (4 col)</option>
                        <option value="medium">Medium (3 col)</option>
                        <option value="large">Large (2 col)</option>
                      </select>
                    </label>
                    <label className="block">
                      <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                        Card shadow
                      </span>
                      <select
                        value={settings.cards.shadow}
                        onChange={(e) =>
                          void onUpdateSettings({
                            cards: {
                              ...settings.cards,
                              shadow: e.target.value as AppSettings['cards']['shadow'],
                            },
                          })
                        }
                        className="mt-1 min-h-[44px] w-full rounded-xl border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)]"
                      >
                        <option value="none">None</option>
                        <option value="soft">Soft</option>
                        <option value="lifted">Lifted</option>
                      </select>
                    </label>
                  </div>
                )}

                {densityTarget === 'gallery' && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <label className="block">
                      <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                        Columns
                      </span>
                      <select
                        value={settings.gallery.columns}
                        onChange={(e) =>
                          void onUpdateSettings({
                            gallery: {
                              ...settings.gallery,
                              columns: e.target.value as AppSettings['gallery']['columns'],
                            },
                          })
                        }
                        className="mt-1 min-h-[44px] w-full rounded-xl border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)]"
                      >
                        <option value="auto">Auto (responsive)</option>
                        <option value="2">2 columns</option>
                        <option value="3">3 columns</option>
                        <option value="4">4 columns</option>
                      </select>
                    </label>
                    <label className="block">
                      <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                        Tile shape
                      </span>
                      <select
                        value={settings.gallery.aspectRatio}
                        onChange={(e) =>
                          void onUpdateSettings({
                            gallery: {
                              ...settings.gallery,
                              aspectRatio: e.target.value as AppSettings['gallery']['aspectRatio'],
                            },
                          })
                        }
                        className="mt-1 min-h-[44px] w-full rounded-xl border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)]"
                      >
                        <option value="portrait">Portrait (3:4)</option>
                        <option value="tall">Tall (4:5)</option>
                        <option value="square">Square (1:1)</option>
                        <option value="landscape">Landscape (4:3)</option>
                      </select>
                    </label>
                    <label className="block">
                      <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                        Image fit
                      </span>
                      <select
                        value={settings.gallery.imageFit}
                        onChange={(e) =>
                          void onUpdateSettings({
                            gallery: {
                              ...settings.gallery,
                              imageFit: e.target.value as AppSettings['gallery']['imageFit'],
                            },
                          })
                        }
                        className="mt-1 min-h-[44px] w-full rounded-xl border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)]"
                      >
                        <option value="cover">Fill tile (crop)</option>
                        <option value="contain">Fit whole image</option>
                      </select>
                    </label>
                    <label className="block">
                      <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                        Caption style
                      </span>
                      <select
                        value={settings.gallery.captionPlacement}
                        onChange={(e) =>
                          void onUpdateSettings({
                            gallery: {
                              ...settings.gallery,
                              captionPlacement: e.target
                                .value as AppSettings['gallery']['captionPlacement'],
                            },
                          })
                        }
                        className="mt-1 min-h-[44px] w-full rounded-xl border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)]"
                      >
                        <option value="overlay">Overlay on image</option>
                        <option value="below">Below tile</option>
                        <option value="none">Minimal (none)</option>
                      </select>
                    </label>
                    <label className="block sm:col-span-2">
                      <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                        Shadow
                      </span>
                      <select
                        value={settings.gallery.shadow}
                        onChange={(e) =>
                          void onUpdateSettings({
                            gallery: {
                              ...settings.gallery,
                              shadow: e.target.value as AppSettings['gallery']['shadow'],
                            },
                          })
                        }
                        className="mt-1 min-h-[44px] w-full rounded-xl border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)]"
                      >
                        <option value="none">None</option>
                        <option value="soft">Soft</option>
                        <option value="lifted">Lifted</option>
                      </select>
                    </label>
                  </div>
                )}
              </div>
            </>
          )}

          {activeCategory === 'features' && (
            <>
              <div className="rounded-[24px] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-5 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Folder className="h-4 w-4 text-[var(--nx-accent)]" aria-hidden="true" />
                    <h3 className="text-sm font-semibold text-[var(--nx-text)]">
                      Folders &amp; Ordering
                    </h3>
                  </div>
                  <label className="inline-flex min-h-[38px] items-center gap-2 text-xs font-medium text-[var(--nx-text)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={hc.showFolders}
                      onChange={(e) => {
                        triggerHaptic('tick');
                        triggerPulse();
                        updateHC({ showFolders: e.target.checked });
                      }}
                      className="h-4 w-4 accent-[var(--nx-accent)] cursor-pointer"
                    />
                    <span>Show on Home</span>
                  </label>
                </div>

                {hc.showFolders && (
                  <div className="space-y-3 border-t border-[var(--nx-border)] pt-3">
                    <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5">
                      {(
                        [
                          ['bar', 'Bar'],
                          ['cards', 'Cards'],
                          ['grouped', 'Grouped'],
                          ['grid', 'In grid'],
                          ['index', 'Index'],
                        ] as [HomeFolderLayout, string][]
                      ).map(([layout, label]) => (
                        <button
                          key={layout}
                          type="button"
                          aria-pressed={hc.folderLayout === layout}
                          onClick={() => updateHC({ folderLayout: layout })}
                          className={`nx-press min-h-[40px] rounded-xl border px-2 text-xs font-semibold cursor-pointer ${
                            hc.folderLayout === layout
                              ? 'border-[var(--nx-accent)] bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)]'
                              : 'border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)]'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>

                    <div className="flex flex-wrap gap-x-5 gap-y-2">
                      <label className="inline-flex min-h-[38px] items-center gap-2 text-xs text-[var(--nx-text)] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={hc.showFolderCounts}
                          onChange={(e) => updateHC({ showFolderCounts: e.target.checked })}
                          className="h-4 w-4 accent-[var(--nx-accent)] cursor-pointer"
                        />
                        <span>Show note counts</span>
                      </label>
                      <label className="inline-flex min-h-[38px] items-center gap-2 text-xs text-[var(--nx-text)] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={hc.showEmptyFolders}
                          onChange={(e) => updateHC({ showEmptyFolders: e.target.checked })}
                          className="h-4 w-4 accent-[var(--nx-accent)] cursor-pointer"
                        />
                        <span>Include empty folders</span>
                      </label>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3 border-t border-[var(--nx-border)] pt-3 sm:grid-cols-3">
                  <label className="block">
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                      Sort notes by
                    </span>
                    <select
                      value={hc.sortBy}
                      onChange={(e) => updateHC({ sortBy: e.target.value as HomeSortBy })}
                      className="mt-1 min-h-[44px] w-full rounded-xl border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)]"
                    >
                      <option value="updated">Last edited</option>
                      <option value="created">Date created</option>
                      <option value="title">Title (A–Z)</option>
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                      Scroll layout
                    </span>
                    <select
                      value={hc.scrollDirection}
                      onChange={(e) =>
                        updateHC({ scrollDirection: e.target.value as 'vertical' | 'horizontal' })
                      }
                      className="mt-1 min-h-[44px] w-full rounded-xl border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)]"
                    >
                      <option value="vertical">Vertical list/grid</option>
                      <option value="horizontal">Horizontal shelf</option>
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                      Card long-press
                    </span>
                    <select
                      value={hc.longPressMode}
                      onChange={(e) =>
                        updateHC({ longPressMode: e.target.value as HomeLongPressMode })
                      }
                      className="mt-1 min-h-[44px] w-full rounded-xl border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)]"
                    >
                      <option value="menu">Quick action sheet</option>
                      <option value="select">Multi-select batch</option>
                      <option value="pin">Pin / Unpin note</option>
                      <option value="folder">Move to folder</option>
                      <option value="tags">Edit tags</option>
                      <option value="edit">Open in Edit mode</option>
                      <option value="delete">Move to trash</option>
                      <option value="none">Do nothing</option>
                    </select>
                  </label>
                </div>

                <div className="flex flex-wrap gap-x-5 gap-y-2">
                  <label className="inline-flex min-h-[38px] items-center gap-2 text-xs text-[var(--nx-text)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={hc.reverseOrder}
                      onChange={(e) => updateHC({ reverseOrder: e.target.checked })}
                      className="h-4 w-4 accent-[var(--nx-accent)] cursor-pointer"
                    />
                    <span>Reverse note order</span>
                  </label>
                  <label className="inline-flex min-h-[38px] items-center gap-2 text-xs text-[var(--nx-text)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={hc.pinnedFirst}
                      onChange={(e) => updateHC({ pinnedFirst: e.target.checked })}
                      className="h-4 w-4 accent-[var(--nx-accent)] cursor-pointer"
                    />
                    <span>Pinned notes first</span>
                  </label>
                  <label className="inline-flex min-h-[38px] items-center gap-2 text-xs text-[var(--nx-text)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={hc.startAtEnd}
                      onChange={(e) => updateHC({ startAtEnd: e.target.checked })}
                      className="h-4 w-4 accent-[var(--nx-accent)] cursor-pointer"
                    />
                    <span>Start scrolled at end</span>
                  </label>
                </div>
              </div>

              <div className="rounded-[24px] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-5 space-y-4">
                <div className="flex items-center gap-2">
                  <CalendarDays className="h-4 w-4 text-[var(--nx-accent)]" aria-hidden="true" />
                  <h3 className="text-sm font-semibold text-[var(--nx-text)]">Daily Notes</h3>
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  {(
                    [
                      { id: null, label: 'Off', desc: 'Ask when tapped' },
                      { id: 'box', label: 'Log Box', desc: 'One running dated log' },
                      { id: 'note', label: 'Daily Note', desc: 'Note per calendar day' },
                    ] as { id: AppSettings['dailyMode']; label: string; desc: string }[]
                  ).map((opt) => {
                    const active = settings.dailyMode === opt.id;
                    return (
                      <button
                        key={String(opt.id)}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          triggerHaptic('tap');
                          void onUpdateSettings({ dailyMode: opt.id });
                        }}
                        className={`nx-press min-h-[60px] rounded-2xl border p-3 text-left cursor-pointer ${
                          active
                            ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] ring-1 ring-[var(--nx-accent)]'
                            : 'border-[var(--nx-border)] bg-[var(--nx-bg)]'
                        }`}
                      >
                        <div className="text-xs font-semibold text-[var(--nx-text)]">{opt.label}</div>
                        <div className="mt-0.5 text-[11px] text-[var(--nx-text-muted)]">{opt.desc}</div>
                      </button>
                    );
                  })}
                </div>

                {settings.dailyMode === 'box' && (
                  <label className="block max-w-xs">
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                      Daily Log box order
                    </span>
                    <select
                      value={settings.dailyBoxOrder}
                      onChange={(e) =>
                        void onDailyOrderChange(e.target.value as 'newest' | 'oldest')
                      }
                      className="mt-1 min-h-[44px] w-full rounded-xl border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-xs text-[var(--nx-text)]"
                    >
                      <option value="newest">Newest day first</option>
                      <option value="oldest">Oldest day first</option>
                    </select>
                  </label>
                )}

                <label className="flex min-h-[44px] cursor-pointer items-center justify-between gap-3 border-t border-[var(--nx-border)] pt-3">
                  <div>
                    <div className="text-xs font-semibold text-[var(--nx-text)]">
                      Auto-create today’s entry on launch
                    </div>
                    <div className="text-[11px] text-[var(--nx-text-muted)]">
                      When off, today’s entry is created when you open Daily.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.dailyAutoCreate}
                    onChange={(e) => void onUpdateSettings({ dailyAutoCreate: e.target.checked })}
                    className="h-4 w-4 accent-[var(--nx-accent)] cursor-pointer"
                  />
                </label>
              </div>
            </>
          )}

          {activeCategory === 'toolbar' && (
            <div className="rounded-[24px] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-5 space-y-4">
              <div className="flex items-center gap-2">
                <Wrench className="h-4 w-4 text-[var(--nx-accent)]" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-[var(--nx-text)]">
                  Buttons, Rows &amp; Icons
                </h3>
              </div>
              <ToolbarCustomizer
                homeConfig={settings.toolbarHome}
                editorConfig={settings.toolbarEditor}
                addonLayouts={toolbarLayouts}
                homePosition={activeDock}
                onChangeHomePosition={(homeToolbarPosition) =>
                  void onUpdateSettings({ homeToolbarPosition })
                }
                onChangeHome={(toolbarHome) => void onUpdateSettings({ toolbarHome })}
                onChangeEditor={(toolbarEditor) => void onUpdateSettings({ toolbarEditor })}
              />
            </div>
          )}

          {activeCategory === 'widgets' && (
            <div className="rounded-[24px] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-5">
              <WidgetsManagerPanel
                settings={settings}
                activeTheme={activeTheme}
                onUpdateSettings={onUpdateSettings}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
