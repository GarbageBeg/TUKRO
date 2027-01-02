import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignLeft,
  ChevronDown,
  ChevronRight,
  FilePlus2,
  FileText,
  Folder,
  LayoutGrid,
  List,
  Lock,
  MoreVertical,
  Pin,
  Plus,
  Search,
  Settings,
  SlidersHorizontal,
  StickyNote,
  SunMedium,
  Trash2,
  X,
} from 'lucide-react';
import type { FolderRecord, NoteDocument } from '../types/document';
import type {
  AppSettings,
  CustomFontRecord,
  HomeToolbarItemId,
  HomeViewMode,
  NewNoteGestureActionId,
  QuoteItem,
  SwipeActionId,
  ThemeDefinition,
} from '../types/settings';
import { ScrollProgressBar } from '../animations/ScrollProgressBar';
import { useScrollMotion } from '../animations/motion';
import { getResolvedCategoryCurve } from '../animations/motionCurves';
import { resolveFontStack } from '../editor/syntax';
import {
  collectNoteAllTags,
  extractNotePlainText,
  extractNotePreview,
  isNoteEmpty,
} from '../storage/db';
import {
  DEFAULT_HOME_CUSTOMIZATION,
  DEFAULT_SCROLL_ANIMATION,
  DEFAULT_UI_TEXT,
} from '../storage/defaults';
import { NoteCardOrRow, NoteGalleryTile } from './HomeNoteItems';
import { HomeOverlays } from './HomeOverlays';
import {
  NewNoteActionButton,
  NewNoteSelectionOverlay,
  NewNoteTakeoverOverlay,
  QuickCreateFolderModal,
  type TakeoverOrigin,
} from './NewNoteActionHub';
import { PWAInstallButton } from './PWAInstallButton';
import { HomeWidgetStrip } from './WidgetsSystem';
import { HomeToolbarButtonIconView } from './toolbarIcons';
import {
  HOME_TOOLBAR_META,
  formatMonthHeading,
  formatRelativeTime,
  formatShortDate,
  getMonthKey,
  triggerHaptic,
  useBackHandler,
} from './utils';
import {
  buildNormalHomeLayoutPatch,
  detectNormalHomeLayoutId,
  type NormalHomeLayoutId,
} from './userProfiles';
import { VirtualList } from './VirtualList';

interface HomeScreenProps {
  notes: NoteDocument[];
  folders: FolderRecord[];
  allTags: string[];
  settings: AppSettings;
  activeTheme: ThemeDefinition;
  customFonts: CustomFontRecord[];
  dailyQuote: QuoteItem | null;
  onCreateNote: (folderId?: string) => void;
  onOpenNote: (noteId: string, initialMode?: 'read' | 'edit') => void;
  onDeleteNote: (noteId: string) => void;
  onRestoreNote: (note: NoteDocument) => Promise<void>;
  onTogglePin: (noteId: string) => Promise<void>;
  onCreateFolder: (name: string) => Promise<FolderRecord | null>;
  onDeleteFolder: (folderId: string) => Promise<void>;
  onAssignFolder: (noteId: string, folderId: string | undefined) => Promise<void>;
  onSaveTags: (noteId: string, tags: string[]) => Promise<void>;
  onOpenDaily: () => void;
  onChooseDailyMode: (mode: 'box' | 'note') => void;
  onToggleView: (mode: HomeViewMode) => void;
  onUpdateSettings?: (patch: Partial<AppSettings>) => Promise<void>;
  onOpenSettings: () => void;
  trashedCount?: number;
  hasPinVault?: boolean;
  isVaultUnlocked?: boolean;
  onOpenScratchpad?: () => void;
  onOpenTemplates?: () => void;
  onOpenTrash?: () => void;
  onLockVault?: () => void;
  initialSearchOpen?: boolean;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  notes,
  folders,
  allTags,
  settings,
  activeTheme,
  customFonts,
  dailyQuote,
  onCreateNote,
  onOpenNote,
  onDeleteNote,
  onRestoreNote,
  onTogglePin,
  onCreateFolder,
  onDeleteFolder,
  onAssignFolder,
  onSaveTags,
  onOpenDaily,
  onChooseDailyMode,
  onToggleView,
  onUpdateSettings,
  onOpenSettings,
  trashedCount = 0,
  hasPinVault = false,
  isVaultUnlocked = true,
  onOpenScratchpad,
  onOpenTemplates,
  onOpenTrash,
  onLockVault,
  initialSearchOpen = false,
}) => {
  const [searchOpen, setSearchOpen] = useState(initialSearchOpen);
  const [query, setQuery] = useState('');
  const [activeFolderFilter, setActiveFolderFilter] = useState<string>('__all__');
  const [activeTagFilter, setActiveTagFilter] = useState<string | null>(null);
  const [viewMenuOpen, setViewMenuOpen] = useState(false);
  const [viewMenuPos, setViewMenuPos] = useState<{ top?: number; bottom?: number; left?: number; right?: number }>({});
  const [filtersMenuOpen, setFiltersMenuOpen] = useState(false);
  const [filtersMenuPos, setFiltersMenuPos] = useState<{ top?: number; bottom?: number; left?: number; right?: number }>({});
  const [folderModalNoteId, setFolderModalNoteId] = useState<string | null>(null);
  const [tagModalNoteId, setTagModalNoteId] = useState<string | null>(null);
  const [manageFoldersOpen, setManageFoldersOpen] = useState(false);
  const [undoToast, setUndoToast] = useState<{ note: NoteDocument; timer: number } | null>(null);
  const [quickActionNoteId, setQuickActionNoteId] = useState<string | null>(null);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [batchFolderOpen, setBatchFolderOpen] = useState(false);
  const [batchTagOpen, setBatchTagOpen] = useState(false);
  const [batchTagDraft, setBatchTagDraft] = useState('');
  const [collapsedFolders, setCollapsedFolders] = useState<Set<string>>(() => new Set());
  const [indexExpanded, setIndexExpanded] = useState(true);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [simpleFiltersOpen, setSimpleFiltersOpen] = useState(false);
  const [newNoteMenuOpen, setNewNoteMenuOpen] = useState(false);
  const [quickFolderModalOpen, setQuickFolderModalOpen] = useState(false);
  const [takeoverState, setTakeoverState] = useState<{
    kind: 'note' | 'folder';
    origin?: TakeoverOrigin;
  } | null>(null);
  const viewBtnRef = React.useRef<HTMLButtonElement>(null);
  const filtersBtnRef = React.useRef<HTMLButtonElement>(null);
  const notesScrollRef = React.useRef<HTMLDivElement>(null);
  const simpleSearchInputRef = React.useRef<HTMLInputElement>(null);

  const hc = settings.homeCustomization ?? DEFAULT_HOME_CUSTOMIZATION;
  const isSimpleHome = !Boolean(hc.useClassicToolbar);
  const isHorizontal = !isSimpleHome && hc.scrollDirection === 'horizontal';
  const activeSimpleLayout = detectNormalHomeLayoutId(settings);
  const newNoteMorph = settings.performanceMode
    ? 'off'
    : (settings.newNoteMorph ?? 'pill-bloom');
  const newNoteTakeover = settings.performanceMode
    ? 'none'
    : (settings.newNoteTakeover ?? 'radial-bloom');
  const newNoteDurationMs = getResolvedCategoryCurve('newNote', settings.motionCurves).durationMs;

  const defaultNewNoteFolder =
    activeFolderFilter !== '__all__' &&
    activeFolderFilter !== '__pinned__' &&
    activeFolderFilter !== '__unfiled__'
      ? activeFolderFilter
      : undefined;

  const activeFolderName = defaultNewNoteFolder
    ? folders.find((f) => f.id === defaultNewNoteFolder)?.name
    : undefined;

  const launchTakeover = (kind: 'note' | 'folder', rect?: DOMRect) => {
    setNewNoteMenuOpen(false);
    if (kind === 'folder') {
      setQuickFolderModalOpen(true);
      return;
    }
    const origin: TakeoverOrigin | undefined = rect
      ? { left: rect.left, top: rect.top, width: rect.width, height: rect.height }
      : undefined;
    if (newNoteTakeover === 'none') {
      onCreateNote(defaultNewNoteFolder);
      return;
    }
    setTakeoverState({ kind: 'note', origin });
  };

  const handleTriggerNewNoteAction = (
    action: NewNoteGestureActionId,
    originRect?: DOMRect,
  ) => {
    if (action !== 'menu') {
      setNewNoteMenuOpen(false);
    }
    switch (action) {
      case 'none':
        return;
      case 'menu':
        setNewNoteMenuOpen((v) => !v);
        return;
      case 'note':
        launchTakeover('note', originRect);
        return;
      case 'folder':
        setQuickFolderModalOpen(true);
        return;
      case 'daily':
        onOpenDaily();
        return;
      case 'scratchpad':
        if (onOpenScratchpad) onOpenScratchpad();
        else launchTakeover('note', originRect);
        return;
      case 'templates':
        if (onOpenTemplates) onOpenTemplates();
        else launchTakeover('note', originRect);
        return;
      case 'search':
        if (isSimpleHome) {
          window.scrollTo({ top: 0, behavior: 'smooth' });
          window.setTimeout(() => {
            simpleSearchInputRef.current?.focus();
          }, 60);
        } else {
          setSearchOpen(true);
        }
        return;
      case 'filters':
        if (isSimpleHome) setSimpleFiltersOpen((v) => !v);
        else setFiltersMenuOpen((v) => !v);
        return;
      case 'settings':
        onOpenSettings();
        return;
    }
  };

  const showGreeting = isSimpleHome ? Boolean(hc.showGreeting) : true;
  const showQuoteBanner = isSimpleHome ? Boolean(hc.showQuoteOnHome) : true;
  const showContinueBanner = isSimpleHome ? Boolean(hc.showContinueCard) : true;
  const showDailyBanner = isSimpleHome ? Boolean(hc.showDailySetupPrompt) : true;
  const showSimpleShortcuts = isSimpleHome && Boolean(hc.showQuickShortcuts);

  const cycleSimpleLayout = () => {
    triggerHaptic('tap');
    const order: NormalHomeLayoutId[] = ['clean-list', 'simple-cards', 'minimal-focus'];
    const nextIdx = (order.indexOf(activeSimpleLayout) + 1) % order.length;
    const nextLayout = order[nextIdx];
    const patch = buildNormalHomeLayoutPatch(nextLayout, hc);
    if (onUpdateSettings) {
      void onUpdateSettings(patch);
    } else if (patch.homeView) {
      onToggleView(patch.homeView);
    }
  };

  useBackHandler(moreMenuOpen, () => setMoreMenuOpen(false));
  useBackHandler(simpleFiltersOpen, () => setSimpleFiltersOpen(false));
  useBackHandler(searchOpen, () => {
    setSearchOpen(false);
    setQuery('');
  });
  useBackHandler(viewMenuOpen, () => setViewMenuOpen(false));
  useBackHandler(filtersMenuOpen, () => setFiltersMenuOpen(false));
  useBackHandler(Boolean(quickActionNoteId), () => setQuickActionNoteId(null));
  useBackHandler(batchFolderOpen, () => setBatchFolderOpen(false));
  useBackHandler(batchTagOpen, () => setBatchTagOpen(false));
  useBackHandler(selectMode && !batchFolderOpen && !batchTagOpen, () => {
    setSelectMode(false);
    setSelectedIds(new Set());
  });

  const folderMap = useMemo(
    () => new Map(folders.map((f) => [f.id, f.name])),
    [folders],
  );

  const toggleSelectNote = (noteId: string) => {
    triggerHaptic('tick');
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(noteId)) next.delete(noteId);
      else next.add(noteId);
      return next;
    });
  };

  const triggerDeleteWithUndo = (noteId: string) => {
    const target = notes.find((n) => n.id === noteId);
    if (undoToast) window.clearTimeout(undoToast.timer);
    onDeleteNote(noteId);
    if (target) {
      const timer = window.setTimeout(() => setUndoToast(null), 5000);
      setUndoToast({ note: target, timer });
    }
  };

  const handleCardLongPress = (note: NoteDocument) => {
    if (selectMode) {
      toggleSelectNote(note.id);
      return;
    }
    const mode = hc.longPressMode;
    if (mode === 'none') return;
    triggerHaptic('snap');
    switch (mode) {
      case 'menu':
        setQuickActionNoteId(note.id);
        break;
      case 'select':
        setSelectMode(true);
        setSelectedIds(new Set([note.id]));
        break;
      case 'pin':
        void onTogglePin(note.id);
        break;
      case 'folder':
        setFolderModalNoteId(note.id);
        break;
      case 'tags':
        setTagModalNoteId(note.id);
        break;
      case 'edit':
        onOpenNote(note.id, 'edit');
        break;
      case 'delete':
        triggerDeleteWithUndo(note.id);
        break;
      default:
        break;
    }
  };

  const openNoteSmart = (noteId: string, forcedMode?: 'read' | 'edit') => {
    if (selectMode && !forcedMode) {
      toggleSelectNote(noteId);
      return;
    }
    triggerHaptic('tap');
    if (forcedMode) {
      onOpenNote(noteId, forcedMode);
      return;
    }
    const target = notes.find((n) => n.id === noteId);
    if (target && settings.defaultNoteMode === 'read-non-empty' && !isNoteEmpty(target)) {
      onOpenNote(noteId, 'read');
    } else {
      onOpenNote(noteId, 'edit');
    }
  };

  const handleSwipeAction = (note: NoteDocument, action: SwipeActionId) => {
    switch (action) {
      case 'delete':
        triggerDeleteWithUndo(note.id);
        break;
      case 'pin':
        void onTogglePin(note.id);
        break;
      case 'folder':
        setFolderModalNoteId(note.id);
        break;
      case 'tags':
        setTagModalNoteId(note.id);
        break;
      case 'edit':
        onOpenNote(note.id, 'edit');
        break;
      case 'read':
        onOpenNote(note.id, 'read');
        break;
      default:
        break;
    }
  };

  const dockPos = settings.homeToolbarPosition ?? 'top';
  const isSide = dockPos === 'left' || dockPos === 'right';
  const isBottom = dockPos === 'bottom';
  const bottomDockRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (!isBottom) {
      root.style.setProperty('--nx-home-bottom-dock', '0px');
      return;
    }
    const el = bottomDockRef.current;
    if (!el) return;
    const sync = () => {
      root.style.setProperty('--nx-home-bottom-dock', `${Math.ceil(el.getBoundingClientRect().height)}px`);
    };
    sync();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(sync) : null;
    ro?.observe(el);
    return () => {
      ro?.disconnect();
      root.style.setProperty('--nx-home-bottom-dock', '0px');
    };
  }, [isBottom, settings.toolbarHome]);

  const openViewMenu = () => {
    if (viewMenuOpen) {
      setViewMenuOpen(false);
      return;
    }
    const rect = viewBtnRef.current?.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const menuWidth = 168;
    if (rect) {
      if (dockPos === 'bottom') {
        const clampedLeft = Math.min(Math.max(12, rect.left + rect.width / 2 - menuWidth / 2), vw - menuWidth - 12);
        setViewMenuPos({ bottom: vh - rect.top + 10, left: clampedLeft });
      } else if (dockPos === 'left') {
        const clampedTop = Math.min(Math.max(12, rect.top), vh - 180);
        setViewMenuPos({ top: clampedTop, left: rect.right + 10 });
      } else if (dockPos === 'right') {
        const clampedTop = Math.min(Math.max(12, rect.top), vh - 180);
        setViewMenuPos({ top: clampedTop, right: vw - rect.left + 10 });
      } else {
        const clampedLeft = Math.min(Math.max(12, rect.left), vw - menuWidth - 12);
        setViewMenuPos({ top: rect.bottom + 8, left: clampedLeft });
      }
    }
    setViewMenuOpen(true);
  };

  const openFiltersMenu = () => {
    if (filtersMenuOpen) {
      setFiltersMenuOpen(false);
      return;
    }
    setViewMenuOpen(false);
    const rect = filtersBtnRef.current?.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const menuWidth = Math.min(316, vw - 24);
    if (rect) {
      if (dockPos === 'bottom') {
        const clampedLeft = Math.min(Math.max(12, rect.left + rect.width / 2 - menuWidth / 2), vw - menuWidth - 12);
        setFiltersMenuPos({ bottom: vh - rect.top + 10, left: clampedLeft });
      } else if (dockPos === 'left') {
        const clampedTop = Math.min(Math.max(12, rect.top), Math.max(12, vh - 380));
        setFiltersMenuPos({ top: clampedTop, left: rect.right + 10 });
      } else if (dockPos === 'right') {
        const clampedTop = Math.min(Math.max(12, rect.top), Math.max(12, vh - 380));
        setFiltersMenuPos({ top: clampedTop, right: vw - rect.left + 10 });
      } else {
        const clampedLeft = Math.min(Math.max(12, rect.left), vw - menuWidth - 12);
        setFiltersMenuPos({ top: rect.bottom + 8, left: clampedLeft });
      }
    }
    setFiltersMenuOpen(true);
  };

  const handleBottomWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      e.currentTarget.scrollLeft += e.deltaY;
    }
  };

  const filteredNotes = useMemo(() => {
    const q = query.trim().toLowerCase();
    const sorted = [...notes].sort((a, b) => {
      if (hc.pinnedFirst && Boolean(a.pinned) !== Boolean(b.pinned)) {
        return a.pinned ? -1 : 1;
      }
      let cmp = 0;
      if (hc.sortBy === 'created') {
        cmp = (b.createdAt ?? b.updatedAt) - (a.createdAt ?? a.updatedAt);
      } else if (hc.sortBy === 'title') {
        cmp = (a.title || 'Untitled').localeCompare(b.title || 'Untitled');
      } else {
        cmp = b.updatedAt - a.updatedAt;
      }
      return hc.reverseOrder ? -cmp : cmp;
    });
    return sorted.filter((n) => {
      if (activeFolderFilter === '__pinned__' && !n.pinned) return false;
      if (activeFolderFilter === '__unfiled__' && n.folderId) return false;
      if (
        activeFolderFilter !== '__all__' &&
        activeFolderFilter !== '__pinned__' &&
        activeFolderFilter !== '__unfiled__' &&
        n.folderId !== activeFolderFilter
      ) {
        return false;
      }
      const combinedTags = collectNoteAllTags(n);
      if (activeTagFilter && !combinedTags.includes(activeTagFilter)) return false;
      if (!q) return true;
      if (n.title.toLowerCase().includes(q)) return true;
      if (combinedTags.some((t) => t.toLowerCase().includes(q))) return true;
      if (n.locked && !isVaultUnlocked) return false;
      return extractNotePlainText(n).toLowerCase().includes(q);
    });
  }, [
    activeFolderFilter,
    activeTagFilter,
    hc.pinnedFirst,
    hc.reverseOrder,
    hc.sortBy,
    isVaultUnlocked,
    notes,
    query,
  ]);

  const visibleHomeFolders = useMemo(() => {
    if (!hc.showFolders) return [] as { folder: FolderRecord; count: number }[];
    const rows = folders.map((folder) => ({
      folder,
      count: notes.filter((n) => n.folderId === folder.id).length,
    }));
    return hc.showEmptyFolders ? rows : rows.filter((r) => r.count > 0);
  }, [folders, hc.showEmptyFolders, hc.showFolders, notes]);

  useEffect(() => {
    if (!hc.startAtEnd) return;
    const id = window.requestAnimationFrame(() => {
      if (isHorizontal && notesScrollRef.current) {
        notesScrollRef.current.scrollLeft = notesScrollRef.current.scrollWidth;
      } else if (!isHorizontal) {
        window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'auto' });
      }
    });
    return () => window.cancelAnimationFrame(id);
  }, [hc.startAtEnd, isHorizontal, activeFolderFilter, activeTagFilter, notes.length]);

  const { regularNotes, dailyGroups } = useMemo(() => {
    if (settings.dailyMode !== 'note') {
      return {
        regularNotes: filteredNotes,
        dailyGroups: [] as { monthKey: string; notes: NoteDocument[] }[],
      };
    }
    const daily: NoteDocument[] = [];
    const regular: NoteDocument[] = [];
    for (const note of filteredNotes) {
      if (note.dailyDate) daily.push(note);
      else regular.push(note);
    }
    const map = new Map<string, NoteDocument[]>();
    for (const d of daily) {
      const mk = getMonthKey(d.dailyDate!);
      const bucket = map.get(mk) ?? [];
      bucket.push(d);
      map.set(mk, bucket);
    }
    const groups = Array.from(map.entries())
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([monthKey, items]) => ({
        monthKey,
        notes: items.sort((a, b) => (b.dailyDate || '').localeCompare(a.dailyDate || '')),
      }));
    return { regularNotes: regular, dailyGroups: groups };
  }, [filteredNotes, settings.dailyMode]);

  const titleFont = resolveFontStack(settings.titleBar.font, customFonts);
  const titleAlignClass =
    settings.titleBar.align === 'center'
      ? 'text-center justify-center'
      : settings.titleBar.align === 'right'
        ? 'text-right justify-end'
        : 'text-left justify-start';

  const cardGridCols =
    settings.cards.size === 'compact'
      ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
      : settings.cards.size === 'large'
        ? 'grid-cols-1 md:grid-cols-2'
        : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3';

  const galleryGridCols =
    settings.gallery.columns === '2'
      ? 'grid-cols-2'
      : settings.gallery.columns === '3'
        ? 'grid-cols-3'
        : settings.gallery.columns === '4'
          ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4'
          : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4';

  const estimatedRowHeight =
    settings.list.rowDensity === 'compact'
      ? 72
      : settings.list.rowDensity === 'spacious'
        ? 104
        : 88;

  const visibleToolbar = useMemo(
    () =>
      settings.toolbarHome.order.filter(
        (id) => !settings.toolbarHome.hidden.includes(id),
      ),
    [settings.toolbarHome],
  );

  const tb = settings.toolbarHome;
  const tbSize = tb.buttonSize ?? 'medium';
  const tbShowLabels = tb.showLabels !== false;
  const tbSurface = tb.surface ?? 'solid';
  const tbOpacity = Math.min(100, Math.max(40, tb.opacity ?? 96));
  const tbCompact = Boolean(tb.compactSpacing);
  const tbRows = Math.min(3, Math.max(1, tb.rows ?? 1));
  const tbCols = tb.columns ?? 'auto';
  const tbItems = tb.items ?? {};
  const tbIconCls = tbSize === 'compact' ? 'h-3.5 w-3.5' : tbSize === 'large' ? 'h-5 w-5' : 'h-4 w-4';
  const tbGapCls = tbCompact ? 'gap-1' : isBottom ? 'gap-2' : 'gap-2.5';

  const dockSurfaceStyle: React.CSSProperties =
    tbSurface === 'minimal'
      ? { backgroundColor: 'transparent', borderColor: 'transparent', boxShadow: 'none' }
      : tbSurface === 'tinted'
        ? {
            backgroundColor: `color-mix(in srgb, var(--nx-surface-alt) ${tbOpacity}%, transparent)`,
          }
        : tbSurface === 'frosted'
          ? {
              backgroundColor: `color-mix(in srgb, var(--nx-bg) ${Math.min(82, tbOpacity)}%, transparent)`,
            }
          : {
              backgroundColor: `color-mix(in srgb, var(--nx-bg) ${tbOpacity}%, transparent)`,
            };

  const renderToolbarItem = (id: HomeToolbarItemId) => {
    const custom = tbItems[id];
    const defaultLabel = HOME_TOOLBAR_META[id]?.label ?? id;
    const defaultShort = HOME_TOOLBAR_META[id]?.shortLabel ?? defaultLabel;

    const compactLabelCls = isSide
      ? 'text-[10px] leading-tight tracking-tight'
      : isBottom
        ? tbSize === 'compact'
          ? 'text-[10px] leading-tight sm:text-xs'
          : tbSize === 'large'
            ? 'text-xs leading-tight sm:text-sm'
            : 'text-[11px] leading-tight sm:text-sm'
        : tbSize === 'compact'
          ? 'text-xs'
          : tbSize === 'large'
            ? 'text-base'
            : 'text-sm';

    const sizePadCls = isSide
      ? tbSize === 'compact'
        ? 'min-h-[42px] px-1 py-1'
        : tbSize === 'large'
          ? 'min-h-[54px] px-1.5 py-2'
          : 'min-h-[48px] px-1 py-1.5'
      : isBottom
        ? tbSize === 'compact'
          ? 'min-h-[40px] px-2.5 py-1'
          : tbSize === 'large'
            ? 'min-h-[54px] px-4 py-2'
            : 'min-h-[48px] px-3 py-1.5'
        : tbSize === 'compact'
          ? 'min-h-[38px] px-2.5 py-1.5'
          : tbSize === 'large'
            ? 'min-h-[50px] px-4 py-2.5'
            : 'min-h-[44px] px-3.5 py-2';

    const btnBase = isSide
      ? `nx-press flex w-full flex-col items-center justify-center gap-0.5 rounded-[var(--nx-radius)] font-medium cursor-pointer select-none ${sizePadCls}`
      : isBottom
        ? `nx-press flex shrink-0 flex-col items-center justify-center gap-0.5 rounded-[var(--nx-radius)] font-medium whitespace-nowrap cursor-pointer select-none sm:flex-row sm:gap-2 ${sizePadCls}`
        : `nx-press inline-flex items-center justify-center gap-2 rounded-[var(--nx-radius)] font-medium whitespace-nowrap shrink-0 cursor-pointer select-none ${sizePadCls}`;

    const customStyle: React.CSSProperties = {
      backgroundColor: custom?.bgColor || undefined,
      color: custom?.textColor || undefined,
      borderColor: custom?.borderColor || undefined,
    };

    const resolveLabel = (fallbackFull: string, fallbackShort: string) => {
      if (!tbShowLabels) return '';
      if (custom?.label !== undefined) return custom.label;
      return isSide ? fallbackShort : fallbackFull;
    };

    switch (id) {
      case 'newNote': {
        const label = resolveLabel('New note', 'New');
        return (
          <NewNoteActionButton
            key={id}
            variant="toolbar"
            config={hc.newNoteButton}
            isMenuOpen={newNoteMenuOpen}
            ariaLabel={defaultLabel}
            buttonStyle={customStyle}
            buttonClassName={`${btnBase} border border-transparent bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)]`}
            iconSlot={<HomeToolbarButtonIconView itemId={id} custom={custom} iconClass={tbIconCls} />}
            textSlot={label ? <span className={compactLabelCls}>{label}</span> : null}
            onTriggerAction={handleTriggerNewNoteAction}
          />
        );
      }
      case 'daily': {
        const label = resolveLabel('Daily', 'Daily');
        return (
          <button
            key={id}
            type="button"
            onClick={onOpenDaily}
            aria-label={defaultLabel}
            title={defaultLabel}
            style={customStyle}
            className={`${btnBase} border border-[var(--nx-border)] bg-[var(--nx-surface)] text-[var(--nx-text)]`}
          >
            <HomeToolbarButtonIconView itemId={id} custom={custom} iconClass={tbIconCls} />
            {label && <span className={compactLabelCls}>{label}</span>}
          </button>
        );
      }
      case 'viewToggle': {
        const currentLabel =
          settings.homeView === 'list'
            ? { label: 'List', short: 'List' }
            : settings.homeView === 'gallery'
              ? { label: 'Gallery', short: 'Gal' }
              : { label: 'Cards', short: 'Cards' };
        const label = resolveLabel(currentLabel.label, currentLabel.short.slice(0, 4));
        return (
          <button
            key={id}
            ref={viewBtnRef}
            type="button"
            onClick={openViewMenu}
            aria-haspopup="menu"
            aria-expanded={viewMenuOpen}
            aria-label={`View mode: ${currentLabel.label}. Tap to switch`}
            title={`View mode: ${currentLabel.label}`}
            style={{
              ...customStyle,
              borderColor: viewMenuOpen ? 'var(--nx-accent)' : custom?.borderColor || undefined,
            }}
            className={`${btnBase} border ${
              viewMenuOpen
                ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                : 'border-[var(--nx-border)] bg-[var(--nx-surface)] text-[var(--nx-text)]'
            }`}
          >
            <HomeToolbarButtonIconView
              itemId={id}
              custom={custom}
              iconClass={tbIconCls}
            />
            {label && (
              <span className={`inline-flex items-center gap-0.5 ${compactLabelCls}`}>
                {label}
                {!isSide && (
                  <ChevronDown
                    className={`h-3.5 w-3.5 shrink-0 nx-transition ${viewMenuOpen ? 'rotate-180' : ''}`}
                    aria-hidden="true"
                  />
                )}
              </span>
            )}
          </button>
        );
      }
      case 'search': {
        const label = resolveLabel('Search', 'Search');
        return (
          <button
            key={id}
            type="button"
            onClick={() => setSearchOpen((v) => !v)}
            aria-label="Search notes"
            title="Search notes"
            aria-expanded={searchOpen}
            style={{
              ...customStyle,
              borderColor: searchOpen ? 'var(--nx-accent)' : custom?.borderColor || undefined,
            }}
            className={`${btnBase} border ${
              searchOpen
                ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                : 'border-[var(--nx-border)] bg-[var(--nx-surface)] text-[var(--nx-text)]'
            }`}
          >
            <HomeToolbarButtonIconView itemId={id} custom={custom} iconClass={tbIconCls} />
            {label && <span className={compactLabelCls}>{label}</span>}
          </button>
        );
      }
      case 'filters': {
        const activeFilterCount =
          (activeFolderFilter !== '__all__' ? 1 : 0) + (activeTagFilter ? 1 : 0);
        const isFiltered = activeFilterCount > 0;
        const label = resolveLabel(
          isFiltered ? `Filters (${activeFilterCount})` : 'Filters',
          isFiltered ? `${activeFilterCount}` : 'Filter',
        );
        return (
          <button
            key={id}
            ref={filtersBtnRef}
            type="button"
            onClick={() => {
              triggerHaptic('tap');
              openFiltersMenu();
            }}
            aria-label="Filter notes by folder, pinned, or tag"
            title="Filters (All, Pinned, Folders, Tags)"
            aria-haspopup="menu"
            aria-expanded={filtersMenuOpen}
            style={{
              ...customStyle,
              borderColor: filtersMenuOpen || isFiltered ? 'var(--nx-accent)' : custom?.borderColor || undefined,
            }}
            className={`${btnBase} border ${
              filtersMenuOpen || isFiltered
                ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                : 'border-[var(--nx-border)] bg-[var(--nx-surface)] text-[var(--nx-text)]'
            }`}
          >
            <HomeToolbarButtonIconView itemId={id} custom={custom} iconClass={tbIconCls} />
            {label && (
              <span className={`inline-flex items-center gap-0.5 tabular-nums ${compactLabelCls}`}>
                {label}
                {!isSide && (
                  <ChevronDown
                    className={`h-3.5 w-3.5 shrink-0 nx-transition ${filtersMenuOpen ? 'rotate-180' : ''}`}
                    aria-hidden="true"
                  />
                )}
              </span>
            )}
          </button>
        );
      }
      case 'quickCapture': {
        if (!onOpenScratchpad) return null;
        const label = resolveLabel('Quick note', 'Quick');
        return (
          <button
            key={id}
            type="button"
            onClick={() => {
              triggerHaptic('tap');
              onOpenScratchpad();
            }}
            aria-label="Quick scratchpad"
            title="Quick scratchpad"
            style={customStyle}
            className={`${btnBase} border border-[var(--nx-border)] bg-[var(--nx-surface)] text-[var(--nx-text)]`}
          >
            <HomeToolbarButtonIconView itemId={id} custom={custom} iconClass={tbIconCls} />
            {label && <span className={compactLabelCls}>{label}</span>}
          </button>
        );
      }
      case 'templates': {
        if (!onOpenTemplates) return null;
        const label = resolveLabel('Templates', 'Tpls');
        return (
          <button
            key={id}
            type="button"
            onClick={() => {
              triggerHaptic('tap');
              onOpenTemplates();
            }}
            aria-label="Note templates"
            title="Note templates"
            style={customStyle}
            className={`${btnBase} border border-[var(--nx-border)] bg-[var(--nx-surface)] text-[var(--nx-text)]`}
          >
            <HomeToolbarButtonIconView itemId={id} custom={custom} iconClass={tbIconCls} />
            {label && <span className={compactLabelCls}>{label}</span>}
          </button>
        );
      }
      case 'trash': {
        if (!onOpenTrash) return null;
        const countSuffix = trashedCount > 0 ? ` (${trashedCount})` : '';
        const label = resolveLabel(`Trash${countSuffix}`, trashedCount > 0 ? `${trashedCount}` : 'Trash');
        return (
          <button
            key={id}
            type="button"
            onClick={() => {
              triggerHaptic('tap');
              onOpenTrash();
            }}
            aria-label={`Trash bin${countSuffix}`}
            title={`Trash bin${countSuffix}`}
            style={customStyle}
            className={`${btnBase} border border-[var(--nx-border)] bg-[var(--nx-surface)] text-[var(--nx-text)]`}
          >
            <HomeToolbarButtonIconView itemId={id} custom={custom} iconClass={tbIconCls} />
            {label && <span className={`${compactLabelCls} tabular-nums`}>{label}</span>}
          </button>
        );
      }
      case 'lockVault': {
        if (!onLockVault || !hasPinVault || !isVaultUnlocked) return null;
        const label = resolveLabel('Lock vault', defaultShort);
        return (
          <button
            key={id}
            type="button"
            onClick={() => {
              triggerHaptic('tap');
              onLockVault();
            }}
            aria-label="Lock private vault"
            title="Lock private vault"
            style={customStyle}
            className={`${btnBase} border border-[var(--nx-border)] bg-[var(--nx-surface)] text-[var(--nx-text)]`}
          >
            <HomeToolbarButtonIconView itemId={id} custom={custom} iconClass={tbIconCls} />
            {label && <span className={compactLabelCls}>{label}</span>}
          </button>
        );
      }
      case 'settings': {
        const label = resolveLabel('Settings', 'Prefs');
        return (
          <button
            key={id}
            type="button"
            onClick={onOpenSettings}
            aria-label={defaultLabel}
            title={defaultLabel}
            style={customStyle}
            className={`${btnBase} border border-[var(--nx-border)] bg-[var(--nx-surface)] text-[var(--nx-text)]`}
          >
            <HomeToolbarButtonIconView itemId={id} custom={custom} iconClass={tbIconCls} />
            {label && <span className={compactLabelCls}>{label}</span>}
          </button>
        );
      }
      default:
        return null;
    }
  };

  const renderNoteCollection = (list: NoteDocument[], includeGridFolders = false) => {
    const isMasked = (n: NoteDocument) => Boolean(n.locked && hasPinVault && !isVaultUnlocked);
    const lpEnabled = hc.longPressMode !== 'none';
    const gridFolderCards =
      includeGridFolders &&
      hc.showFolders &&
      hc.folderLayout === 'grid' &&
      activeFolderFilter === '__all__' &&
      visibleHomeFolders.length > 0
        ? visibleHomeFolders.map(({ folder, count }) => (
            <button
              key={`folder-card-${folder.id}`}
              type="button"
              onClick={() => {
                triggerHaptic('tap');
                setActiveFolderFilter(folder.id);
              }}
              className={`nx-surface-card nx-press flex min-h-[44px] flex-col justify-between rounded-[var(--nx-radius)] border border-[var(--nx-border)] p-4 text-left hover:border-[var(--nx-accent)] cursor-pointer ${
                isHorizontal ? 'w-[70vw] max-w-[240px] shrink-0 snap-start' : 'h-full'
              }`}
            >
              <Folder className="h-5 w-5 text-[var(--nx-accent)]" aria-hidden="true" />
              <div className="mt-4 min-w-0">
                <h3 className="truncate text-sm font-semibold text-[var(--nx-text)]">
                  {folder.name}
                </h3>
                {hc.showFolderCounts && (
                  <p className="mt-0.5 text-xs text-[var(--nx-text-muted)] tabular-nums">
                    {count} {count === 1 ? 'note' : 'notes'}
                  </p>
                )}
              </div>
            </button>
          ))
        : null;

    if (isHorizontal) {
      return (
        <div
          key="horizontal-shelf"
          ref={notesScrollRef}
          className="nx-view-enter flex gap-3 overflow-x-auto pb-2 snap-x snap-mandatory"
        >
          {gridFolderCards}
          {list.map((n, idx) => (
            <div
              key={n.id}
              className="w-[78vw] max-w-[300px] shrink-0 snap-start"
            >
              {settings.homeView === 'gallery' ? (
                <NoteGalleryTile
                  note={n}
                  folderName={n.folderId ? folderMap.get(n.folderId) : undefined}
                  settings={settings}
                  isDark={activeTheme.isDark}
                  index={idx}
                  isLockedMasked={isMasked(n)}
                  selectMode={selectMode}
                  selected={selectedIds.has(n.id)}
                  longPressEnabled={lpEnabled}
                  onOpen={openNoteSmart}
                  onLongPress={handleCardLongPress}
                  onSwipeAction={handleSwipeAction}
                />
              ) : (
                <NoteCardOrRow
                  note={n}
                  folderName={n.folderId ? folderMap.get(n.folderId) : undefined}
                  viewMode="cards"
                  settings={settings}
                  isDark={activeTheme.isDark}
                  index={idx}
                  isLockedMasked={isMasked(n)}
                  selectMode={selectMode}
                  selected={selectedIds.has(n.id)}
                  longPressEnabled={lpEnabled}
                  onOpen={openNoteSmart}
                  onLongPress={handleCardLongPress}
                  onSwipeAction={handleSwipeAction}
                />
              )}
            </div>
          ))}
        </div>
      );
    }

    if (settings.homeView === 'gallery') {
      return (
        <div
          key="gallery-view"
          className={`nx-view-enter grid ${galleryGridCols}`}
          style={{ gap: settings.gallery.spacing }}
        >
          {gridFolderCards}
          {list.map((n, idx) => (
            <NoteGalleryTile
              key={n.id}
              note={n}
              folderName={n.folderId ? folderMap.get(n.folderId) : undefined}
              settings={settings}
              isDark={activeTheme.isDark}
              index={idx}
              isLockedMasked={isMasked(n)}
              selectMode={selectMode}
              selected={selectedIds.has(n.id)}
              longPressEnabled={lpEnabled}
              onOpen={openNoteSmart}
              onLongPress={handleCardLongPress}
              onSwipeAction={handleSwipeAction}
            />
          ))}
        </div>
      );
    }

    if (settings.homeView === 'list') {
      if (gridFolderCards) {
        return (
          <div key="list-with-folders" className="nx-view-enter space-y-2.5">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
              {gridFolderCards}
            </div>
            <div className="space-y-2" style={{ gap: settings.list.spacing }}>
              {list.map((n, idx) => (
                <NoteCardOrRow
                  key={n.id}
                  note={n}
                  folderName={n.folderId ? folderMap.get(n.folderId) : undefined}
                  viewMode="list"
                  settings={settings}
                  isDark={activeTheme.isDark}
                  index={idx}
                  isLockedMasked={isMasked(n)}
                  selectMode={selectMode}
                  selected={selectedIds.has(n.id)}
                  longPressEnabled={lpEnabled}
                  onOpen={openNoteSmart}
                  onLongPress={handleCardLongPress}
                  onSwipeAction={handleSwipeAction}
                />
              ))}
            </div>
          </div>
        );
      }
      return (
        <div key="list-view" className="nx-view-enter">
          <VirtualList
            items={list}
            estimateRowHeight={estimatedRowHeight}
            gap={settings.list.spacing}
            keyExtractor={(n) => n.id}
            renderRow={(n, idx) => (
              <NoteCardOrRow
                note={n}
                folderName={n.folderId ? folderMap.get(n.folderId) : undefined}
                viewMode="list"
                settings={settings}
                isDark={activeTheme.isDark}
                index={idx}
                isLockedMasked={isMasked(n)}
                selectMode={selectMode}
                selected={selectedIds.has(n.id)}
                longPressEnabled={lpEnabled}
                onOpen={openNoteSmart}
                onLongPress={handleCardLongPress}
                onSwipeAction={handleSwipeAction}
              />
            )}
          />
        </div>
      );
    }

    const useChunking = list.length >= 48 && !gridFolderCards;
    if (!useChunking) {
      return (
        <div
          key="cards-view"
          className={`nx-view-enter grid ${cardGridCols}`}
          style={{ gap: settings.cards.spacing }}
        >
          {gridFolderCards}
          {list.map((n, idx) => (
            <NoteCardOrRow
              key={n.id}
              note={n}
              folderName={n.folderId ? folderMap.get(n.folderId) : undefined}
              viewMode="cards"
              settings={settings}
              isDark={activeTheme.isDark}
              index={idx}
              isLockedMasked={isMasked(n)}
              selectMode={selectMode}
              selected={selectedIds.has(n.id)}
              longPressEnabled={lpEnabled}
              onOpen={openNoteSmart}
              onLongPress={handleCardLongPress}
              onSwipeAction={handleSwipeAction}
            />
          ))}
        </div>
      );
    }

    const colCount = settings.cards.size === 'compact' ? 4 : settings.cards.size === 'large' ? 2 : 3;
    const rows: NoteDocument[][] = [];
    for (let i = 0; i < list.length; i += colCount) {
      rows.push(list.slice(i, i + colCount));
    }
    return (
      <div key="cards-virtual-view" className="nx-view-enter">
        <VirtualList
          items={rows}
          estimateRowHeight={settings.cards.size === 'large' ? 240 : settings.cards.size === 'compact' ? 160 : 196}
          gap={settings.cards.spacing}
          keyExtractor={(r, idx) => r[0]?.id ?? `row-${idx}`}
          renderRow={(row, rowIdx) => (
            <div
              className="grid h-full"
              style={{
                gridTemplateColumns: `repeat(${colCount}, minmax(0, 1fr))`,
                gap: settings.cards.spacing,
              }}
            >
              {row.map((n, colIdx) => (
                <NoteCardOrRow
                  key={n.id}
                  note={n}
                  folderName={n.folderId ? folderMap.get(n.folderId) : undefined}
                  viewMode="cards"
                  settings={settings}
                  isDark={activeTheme.isDark}
                  index={rowIdx * colCount + colIdx}
                  isLockedMasked={isMasked(n)}
                  selectMode={selectMode}
                  selected={selectedIds.has(n.id)}
                  longPressEnabled={lpEnabled}
                  onOpen={openNoteSmart}
                  onLongPress={handleCardLongPress}
                  onSwipeAction={handleSwipeAction}
                />
              ))}
            </div>
          )}
        />
      </div>
    );
  };

  const shellPadClass = isSimpleHome
    ? 'pb-28 max-w-5xl'
    : isBottom
      ? 'pb-28'
      : dockPos === 'left'
        ? 'pl-[76px] sm:pl-[96px] pb-16'
        : dockPos === 'right'
          ? 'pr-[76px] sm:pr-[96px] pb-16'
          : 'pb-16';

  const hasFilters = activeFolderFilter !== '__all__' || Boolean(activeTagFilter) || Boolean(query.trim());
  const folderModalNote = folderModalNoteId ? notes.find((n) => n.id === folderModalNoteId) : undefined;
  const tagModalNote = tagModalNoteId ? notes.find((n) => n.id === tagModalNoteId) : undefined;
  const pinnedCount = notes.filter((n) => n.pinned).length;

  const uiText = useMemo(
    () => ({ ...DEFAULT_UI_TEXT, ...(settings.uiText ?? {}) }),
    [settings.uiText],
  );

  const { greetingLabel, todayLabel } = useMemo(() => {
    const now = new Date();
    const hour = now.getHours();
    const customGreeting = uiText.greetingText.trim();
    const greeting =
      customGreeting ||
      (hour >= 5 && hour < 12
        ? 'Good morning'
        : hour >= 12 && hour < 17
          ? 'Good afternoon'
          : 'Good evening');
    const dateText = now.toLocaleDateString(undefined, {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
    });
    return { greetingLabel: greeting, todayLabel: dateText };
  }, [uiText.greetingText]);

  const continueNote = useMemo(() => {
    if (notes.length === 0) return null;
    const sorted = [...notes].sort((a, b) => b.updatedAt - a.updatedAt);
    return sorted.find((n) => !(n.locked && hasPinVault && !isVaultUnlocked)) ?? null;
  }, [notes, hasPinVault, isVaultUnlocked]);

  const favoriteNotes = useMemo(
    () =>
      notes
        .filter((n) => n.pinned)
        .sort((a, b) => b.updatedAt - a.updatedAt),
    [notes],
  );

  const scrollAnim = settings.scrollAnimation ?? DEFAULT_SCROLL_ANIMATION;
  useScrollMotion({
    style: scrollAnim.style,
    repeat: scrollAnim.repeat,
    performanceMode: Boolean(settings.performanceMode),
    refreshKey: `${settings.homeView}-${notes.length}-${activeFolderFilter}-${activeTagFilter ?? ''}-${query}`,
  });

  return (
    <div className="relative min-h-[100dvh]">
      <ScrollProgressBar enabled={Boolean(scrollAnim.progressBar)} />
      <div className={`nx-view-enter mx-auto w-full ${isSimpleHome ? 'max-w-5xl' : 'max-w-6xl'} px-4 pt-3 sm:px-6 lg:px-8 ${shellPadClass}`}>
        {isSimpleHome && (
          <header className="sticky top-0 z-20 -mx-4 px-4 pb-2 pt-1 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
            <div className="nx-surface-card nx-blur-bar mx-auto flex min-h-[52px] items-center gap-1 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)]/95 pl-3 pr-1 shadow-sm">
              <Search className="h-4 w-4 shrink-0 text-[var(--nx-text-muted)]" aria-hidden="true" />
              <label className="sr-only" htmlFor="tukro-simple-search">
                Search notes
              </label>
              <input
                ref={simpleSearchInputRef}
                id="tukro-simple-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={uiText.searchPlaceholder || 'Search notes…'}
                className="min-h-[44px] w-full min-w-0 flex-1 bg-transparent px-2 text-sm text-[var(--nx-text)] placeholder:text-[var(--nx-text-muted)] focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear search"
                  className="nx-press flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-md text-[var(--nx-text-muted)] hover:text-[var(--nx-text)] cursor-pointer"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                onClick={cycleSimpleLayout}
                title={
                  activeSimpleLayout === 'clean-list'
                    ? 'Layout: Clean List (tap to switch to Cards)'
                    : activeSimpleLayout === 'simple-cards'
                      ? 'Layout: Simple Cards (tap to switch to Minimal Focus)'
                      : 'Layout: Minimal Focus (tap to switch to Clean List)'
                }
                aria-label={
                  activeSimpleLayout === 'clean-list'
                    ? 'Switch layout from Clean List to Simple Cards'
                    : activeSimpleLayout === 'simple-cards'
                      ? 'Switch layout from Simple Cards to Minimal Focus'
                      : 'Switch layout from Minimal Focus to Clean List'
                }
                className="nx-press flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-md text-[var(--nx-text-muted)] hover:bg-[var(--nx-surface-alt)] hover:text-[var(--nx-text)] cursor-pointer"
              >
                {activeSimpleLayout === 'simple-cards' ? (
                  <LayoutGrid className="h-[18px] w-[18px]" aria-hidden="true" />
                ) : activeSimpleLayout === 'minimal-focus' ? (
                  <AlignLeft className="h-[18px] w-[18px]" aria-hidden="true" />
                ) : (
                  <List className="h-[18px] w-[18px]" aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('tap');
                  setMoreMenuOpen((v) => !v);
                }}
                aria-expanded={moreMenuOpen}
                aria-haspopup="menu"
                aria-label="More options"
                className="nx-press flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-md text-[var(--nx-text-muted)] hover:bg-[var(--nx-surface-alt)] hover:text-[var(--nx-text)] cursor-pointer"
              >
                <MoreVertical className="h-[18px] w-[18px]" aria-hidden="true" />
              </button>
            </div>
          </header>
        )}

        {showSimpleShortcuts && (
          <nav
            aria-label="Quick shortcuts"
            className="mt-3 flex flex-wrap items-center gap-2"
          >
            {onOpenScratchpad && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('tap');
                  onOpenScratchpad();
                }}
                className="nx-press inline-flex min-h-[40px] items-center gap-1.5 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] px-3 text-xs font-medium text-[var(--nx-text)] hover:border-[var(--nx-accent)] cursor-pointer whitespace-nowrap"
              >
                <StickyNote className="h-3.5 w-3.5 text-[var(--nx-accent)]" aria-hidden="true" />
                <span>Quick note</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                triggerHaptic('tap');
                onOpenDaily();
              }}
              className="nx-press inline-flex min-h-[40px] items-center gap-1.5 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] px-3 text-xs font-medium text-[var(--nx-text)] hover:border-[var(--nx-accent)] cursor-pointer whitespace-nowrap"
            >
              <SunMedium className="h-3.5 w-3.5 text-[var(--nx-accent)]" aria-hidden="true" />
              <span>Daily</span>
            </button>
            {onOpenTemplates && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('tap');
                  onOpenTemplates();
                }}
                className="nx-press inline-flex min-h-[40px] items-center gap-1.5 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] px-3 text-xs font-medium text-[var(--nx-text)] hover:border-[var(--nx-accent)] cursor-pointer whitespace-nowrap"
              >
                <FilePlus2 className="h-3.5 w-3.5 text-[var(--nx-accent)]" aria-hidden="true" />
                <span>Templates</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                triggerHaptic('tap');
                setSimpleFiltersOpen((v) => !v);
              }}
              aria-pressed={simpleFiltersOpen}
              className={`nx-press inline-flex min-h-[40px] items-center gap-1.5 rounded-[var(--nx-radius)] border px-3 text-xs font-medium cursor-pointer whitespace-nowrap ${
                simpleFiltersOpen || activeFolderFilter !== '__all__' || activeTagFilter
                  ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                  : 'border-[var(--nx-border)] bg-[var(--nx-surface)] text-[var(--nx-text)] hover:border-[var(--nx-accent)]'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Filters</span>
            </button>
          </nav>
        )}

        {isSimpleHome && simpleFiltersOpen && (
          <section
            aria-label="Filter notes"
            className="nx-popover-enter mt-3 space-y-2.5 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-3"
          >
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setActiveFolderFilter('__all__')}
                aria-pressed={activeFolderFilter === '__all__'}
                className={`nx-press min-h-[36px] rounded-md border px-2.5 text-xs font-medium cursor-pointer ${
                  activeFolderFilter === '__all__'
                    ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                    : 'border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)]'
                }`}
              >
                All notes
              </button>
              <button
                type="button"
                onClick={() =>
                  setActiveFolderFilter(activeFolderFilter === '__pinned__' ? '__all__' : '__pinned__')
                }
                aria-pressed={activeFolderFilter === '__pinned__'}
                className={`nx-press inline-flex min-h-[36px] items-center gap-1 rounded-md border px-2.5 text-xs font-medium cursor-pointer ${
                  activeFolderFilter === '__pinned__'
                    ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                    : 'border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)]'
                }`}
              >
                <Pin className="h-3 w-3" aria-hidden="true" />
                <span>Pinned</span>
              </button>
              {folders.map((folder) => {
                const active = activeFolderFilter === folder.id;
                return (
                  <button
                    key={folder.id}
                    type="button"
                    onClick={() => setActiveFolderFilter(active ? '__all__' : folder.id)}
                    aria-pressed={active}
                    className={`nx-press inline-flex min-h-[36px] items-center gap-1 rounded-md border px-2.5 text-xs font-medium cursor-pointer ${
                      active
                        ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                        : 'border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)]'
                    }`}
                  >
                    <Folder className="h-3 w-3" aria-hidden="true" />
                    <span>{folder.name}</span>
                  </button>
                );
              })}
            </div>
            {allTags.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--nx-border)] pt-2">
                {allTags.slice(0, 12).map((tag) => {
                  const active = activeTagFilter === tag;
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => setActiveTagFilter(active ? null : tag)}
                      aria-pressed={active}
                      className={`nx-press min-h-[34px] rounded-md border px-2.5 text-xs font-medium cursor-pointer ${
                        active
                          ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                          : 'border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text-muted)]'
                      }`}
                    >
                      #{tag}
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {!isSimpleHome && settings.titleBar.visible && (
          <header
            className={`flex min-h-[52px] items-center border-b border-[var(--nx-border)] pb-4 ${titleAlignClass}`}
          >
            <h1
              className="text-2xl font-semibold tracking-tight sm:text-3xl"
              style={{
                fontFamily: titleFont,
                color: settings.titleBar.color || 'var(--nx-text)',
              }}
            >
              {settings.titleBar.text || 'TUKRO'}
            </h1>
          </header>
        )}

        {!hasFilters && showGreeting && (
          <section aria-label="Home greeting" className="mt-5">
            <h2
              className="font-semibold tracking-tight text-[var(--nx-text)]"
              style={{
                fontFamily: 'var(--nx-font-display)',
                fontSize: 'clamp(1.5rem, 3vw, 2.25rem)',
                lineHeight: 1.15,
                textWrap: 'balance',
              }}
            >
              {greetingLabel}
            </h2>
            <p className="mt-1.5 text-sm text-[var(--nx-text-muted)] tabular-nums">
              {todayLabel}
              {' · '}
              {notes.length} {notes.length === 1 ? 'note' : 'notes'}
              {pinnedCount > 0 ? ` · ${pinnedCount} ${pinnedCount === 1 ? 'favorite' : 'favorites'}` : ''}
            </p>
          </section>
        )}

        {dailyQuote && showQuoteBanner && (
          <figure className="mt-5 border-b border-[var(--nx-border)] pb-4">
            <blockquote
              className="max-w-3xl text-lg leading-relaxed text-[var(--nx-text)] sm:text-xl"
              style={{ fontFamily: 'var(--nx-font-display)' }}
            >
              “{dailyQuote.text}”
            </blockquote>
            {dailyQuote.author && (
              <figcaption className="mt-1.5 text-sm text-[var(--nx-text-muted)]">
                {dailyQuote.author}
              </figcaption>
            )}
          </figure>
        )}

        {!isSimpleHome && dockPos === 'top' && (
          <div
            className={`nx-dock-enter nx-morph-toolbar mt-5 rounded-[var(--nx-radius)] ${
              tbSurface === 'minimal' ? 'p-0' : 'border border-[var(--nx-border)] p-2'
            } ${tbSurface === 'frosted' ? 'nx-blur-bar' : ''}`}
            style={dockSurfaceStyle}
          >
            <div
              className={
                typeof tbCols === 'number'
                  ? `grid items-stretch ${tbGapCls}`
                  : tbRows > 1
                    ? `grid w-max grid-flow-col auto-cols-max items-center ${tbGapCls}`
                    : `flex flex-wrap items-center ${tbGapCls}`
              }
              style={
                typeof tbCols === 'number'
                  ? { gridTemplateColumns: `repeat(${tbCols}, minmax(0, 1fr))` }
                  : tbRows > 1
                    ? { gridTemplateRows: `repeat(${tbRows}, auto)` }
                    : undefined
              }
            >
              {visibleToolbar.map(renderToolbarItem)}
              <PWAInstallButton />
            </div>
          </div>
        )}

        {!isSimpleHome && searchOpen && (
          <div className="nx-popover-enter mt-4">
            <label className="relative block">
              <span className="sr-only">Search notes</span>
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--nx-text-muted)]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={uiText.searchPlaceholder || 'Search titles, tags, and note text…'}
                autoFocus
                className="nx-surface-card w-full min-h-[44px] rounded-[var(--nx-radius)] pl-10 pr-10 text-sm text-[var(--nx-text)] placeholder:text-[var(--nx-text-muted)] focus:border-[var(--nx-accent)] focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear search"
                  className="absolute right-0 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-md text-[var(--nx-text-muted)] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </label>
          </div>
        )}

        {settings.dailyMode === null && showDailyBanner && (
          <section
            aria-label="Choose daily notes mode"
            className="nx-popover-enter nx-surface-card mt-6 flex flex-col gap-3 rounded-[var(--nx-radius)] p-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-[var(--nx-text)]">
                Choose how daily journaling works
              </h2>
              <p className="mt-0.5 text-sm text-[var(--nx-text-muted)]">
                Pick a single running log with dated boxes, or one note per day grouped by month. You can switch anytime in Settings.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onChooseDailyMode('box')}
                className="nx-press min-h-[44px] rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface-alt)] px-4 py-2 text-xs font-medium text-[var(--nx-text)] whitespace-nowrap cursor-pointer"
              >
                Daily box mode
              </button>
              <button
                type="button"
                onClick={() => onChooseDailyMode('note')}
                className="nx-press min-h-[44px] rounded-[var(--nx-radius)] bg-[var(--nx-accent)] px-4 py-2 text-xs font-medium text-[var(--nx-accent-contrast)] whitespace-nowrap cursor-pointer"
              >
                Daily note mode
              </button>
            </div>
          </section>
        )}

        {!hasFilters &&
          notes.length > 0 &&
          ((showContinueBanner && continueNote) || (!isSimpleHome && favoriteNotes.length > 0)) && (
          <div className="mt-6 space-y-6">
            {showContinueBanner && continueNote && (() => {
              const cFolder = continueNote.folderId ? folderMap.get(continueNote.folderId) : undefined;
              const cPreview = extractNotePreview(continueNote, 150);
              return (
                <section aria-label="Continue writing">
                  <div className="mb-2 flex items-center justify-between text-xs text-[var(--nx-text-muted)]">
                    <span className="font-medium tracking-wide uppercase">Continue writing</span>
                    <span className="tabular-nums">Edited {formatRelativeTime(continueNote.updatedAt)}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => openNoteSmart(continueNote.id)}
                    className="nx-surface-card nx-morph-card nx-press group flex w-full min-h-[44px] flex-col rounded-[var(--nx-radius)] p-4 text-left transition-colors hover:border-[var(--nx-accent)] cursor-pointer sm:p-5"
                  >
                    <h3
                      className="truncate text-lg font-semibold text-[var(--nx-text)] sm:text-xl"
                      style={{ fontFamily: 'var(--nx-font-display)' }}
                    >
                      {continueNote.title.trim() || 'Untitled note'}
                    </h3>
                    {cPreview && (
                      <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-[var(--nx-text-muted)]">
                        {cPreview}
                      </p>
                    )}
                    <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--nx-text-muted)] tabular-nums">
                      {cFolder && <span>{cFolder}</span>}
                      {cFolder && <span aria-hidden="true">·</span>}
                      <span>{formatShortDate(continueNote.updatedAt)}</span>
                    </div>
                  </button>
                </section>
              );
            })()}

            {!isSimpleHome && favoriteNotes.length > 0 && (
              <section aria-label="Favorites">
                <div className="mb-2 flex items-center justify-between text-xs text-[var(--nx-text-muted)]">
                  <span className="inline-flex items-center gap-1.5 font-medium tracking-wide uppercase">
                    <Pin className="h-3.5 w-3.5" aria-hidden="true" />
                    Favorites
                  </span>
                  <span className="tabular-nums">{favoriteNotes.length}</span>
                </div>
                <div className="flex gap-3 overflow-x-auto pb-1 snap-x snap-mandatory sm:grid sm:grid-cols-2 sm:overflow-visible lg:grid-cols-3">
                  {favoriteNotes.map((fav) => {
                    const fMasked = Boolean(fav.locked && hasPinVault && !isVaultUnlocked);
                    const fFolder = fav.folderId ? folderMap.get(fav.folderId) : undefined;
                    const fPreview = fMasked ? 'Locked note' : extractNotePreview(fav, 96);
                    return (
                      <button
                        key={fav.id}
                        type="button"
                        onClick={() => openNoteSmart(fav.id)}
                        className="nx-surface-card nx-morph-card nx-press flex min-h-[44px] w-[72vw] max-w-[260px] shrink-0 snap-start flex-col justify-between rounded-[var(--nx-radius)] p-3.5 text-left transition-colors hover:border-[var(--nx-accent)] cursor-pointer sm:w-auto sm:max-w-none"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            {fMasked && <Lock className="h-3.5 w-3.5 shrink-0 text-[var(--nx-text-muted)]" aria-hidden="true" />}
                            <h3 className="truncate text-sm font-semibold text-[var(--nx-text)]">
                              {fav.title.trim() || 'Untitled note'}
                            </h3>
                          </div>
                          {fPreview && (
                            <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[var(--nx-text-muted)]">
                              {fPreview}
                            </p>
                          )}
                        </div>
                        <div className="mt-2.5 flex items-center gap-1.5 text-[11px] text-[var(--nx-text-muted)] tabular-nums">
                          {fFolder && <span className="truncate">{fFolder}</span>}
                          {fFolder && <span aria-hidden="true">·</span>}
                          <span className="shrink-0">{formatRelativeTime(fav.updatedAt)}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        )}

        {hc.showFolders && hc.folderLayout === 'bar' && (
          <nav
            aria-label="Folders"
            className="mt-5 flex items-center gap-1.5 overflow-x-auto pb-1"
          >
            <button
              type="button"
              onClick={() => {
                triggerHaptic('tap');
                setActiveFolderFilter('__all__');
              }}
              aria-pressed={activeFolderFilter === '__all__'}
              className={`nx-press min-h-[38px] shrink-0 rounded-[var(--nx-radius)] border px-3 text-xs font-medium cursor-pointer ${
                activeFolderFilter === '__all__'
                  ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                  : 'border-[var(--nx-border)] bg-[var(--nx-surface)] text-[var(--nx-text)]'
              }`}
            >
              All{hc.showFolderCounts ? ` (${notes.length})` : ''}
            </button>
            {visibleHomeFolders.map(({ folder, count }) => {
              const active = activeFolderFilter === folder.id;
              return (
                <button
                  key={folder.id}
                  type="button"
                  onClick={() => {
                    triggerHaptic('tap');
                    setActiveFolderFilter(active ? '__all__' : folder.id);
                  }}
                  aria-pressed={active}
                  className={`nx-press inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-[var(--nx-radius)] border px-3 text-xs font-medium cursor-pointer ${
                    active
                      ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                      : 'border-[var(--nx-border)] bg-[var(--nx-surface)] text-[var(--nx-text)]'
                  }`}
                >
                  <Folder className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{folder.name}</span>
                  {hc.showFolderCounts && <span className="tabular-nums opacity-70">{count}</span>}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => {
                triggerHaptic('tap');
                setQuickFolderModalOpen(true);
              }}
              className="nx-press inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-[var(--nx-radius)] border border-dashed border-[var(--nx-border)] bg-transparent px-3 text-xs font-medium text-[var(--nx-text-muted)] hover:border-[var(--nx-accent)] hover:text-[var(--nx-accent)] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Folder</span>
            </button>
          </nav>
        )}

        {hc.showFolders && visibleHomeFolders.length > 0 && hc.folderLayout === 'cards' && (
          <section aria-label="Folders" className="mt-5">
            <div className="mb-2 flex items-center justify-between text-xs text-[var(--nx-text-muted)]">
              <span className="font-medium tracking-wide uppercase">Folders</span>
              {activeFolderFilter !== '__all__' && (
                <button
                  type="button"
                  onClick={() => setActiveFolderFilter('__all__')}
                  className="text-[var(--nx-accent)] hover:underline cursor-pointer"
                >
                  Show all
                </button>
              )}
            </div>
            <div className="flex gap-2.5 overflow-x-auto pb-1 snap-x snap-mandatory">
              {visibleHomeFolders.map(({ folder, count }) => {
                const active = activeFolderFilter === folder.id;
                return (
                  <button
                    key={folder.id}
                    type="button"
                    onClick={() => {
                      triggerHaptic('tap');
                      setActiveFolderFilter(active ? '__all__' : folder.id);
                    }}
                    aria-pressed={active}
                    className={`nx-surface-card nx-press flex min-h-[76px] min-w-[140px] shrink-0 snap-start flex-col justify-between rounded-[var(--nx-radius)] border p-3 text-left cursor-pointer ${
                      active ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)]' : 'border-[var(--nx-border)]'
                    }`}
                  >
                    <Folder className="h-4 w-4 text-[var(--nx-accent)]" aria-hidden="true" />
                    <div className="min-w-0">
                      <span className="block truncate text-xs font-semibold text-[var(--nx-text)]">
                        {folder.name}
                      </span>
                      {hc.showFolderCounts && (
                        <span className="text-[11px] text-[var(--nx-text-muted)] tabular-nums">
                          {count} {count === 1 ? 'note' : 'notes'}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {hc.showFolders && visibleHomeFolders.length > 0 && hc.folderLayout === 'index' && (
          <section
            aria-label="Folder index"
            className="nx-surface-card mt-5 rounded-[var(--nx-radius)] border border-[var(--nx-border)] p-3"
          >
            <button
              type="button"
              onClick={() => setIndexExpanded((v) => !v)}
              className="flex min-h-[36px] w-full items-center justify-between text-xs font-semibold text-[var(--nx-text)] cursor-pointer"
            >
              <span className="inline-flex items-center gap-1.5">
                {indexExpanded ? (
                  <ChevronDown className="h-4 w-4 text-[var(--nx-text-muted)]" />
                ) : (
                  <ChevronRight className="h-4 w-4 text-[var(--nx-text-muted)]" />
                )}
                Folder index
              </span>
              <span className="text-[var(--nx-text-muted)] tabular-nums">
                {visibleHomeFolders.length}
              </span>
            </button>
            {indexExpanded && (
              <div className="mt-2 grid grid-cols-1 gap-1 sm:grid-cols-2 lg:grid-cols-3">
                <button
                  type="button"
                  onClick={() => setActiveFolderFilter('__all__')}
                  className={`flex min-h-[40px] items-center justify-between rounded-md px-2.5 text-xs font-medium cursor-pointer ${
                    activeFolderFilter === '__all__'
                      ? 'bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                      : 'text-[var(--nx-text)] hover:bg-[var(--nx-surface-alt)]/50'
                  }`}
                >
                  <span>All notes</span>
                  {hc.showFolderCounts && <span className="tabular-nums opacity-70">{notes.length}</span>}
                </button>
                {visibleHomeFolders.map(({ folder, count }) => {
                  const active = activeFolderFilter === folder.id;
                  return (
                    <button
                      key={folder.id}
                      type="button"
                      onClick={() => setActiveFolderFilter(active ? '__all__' : folder.id)}
                      className={`flex min-h-[40px] items-center justify-between rounded-md px-2.5 text-xs font-medium cursor-pointer ${
                        active
                          ? 'bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                          : 'text-[var(--nx-text)] hover:bg-[var(--nx-surface-alt)]/50'
                      }`}
                    >
                      <span className="inline-flex min-w-0 items-center gap-1.5">
                        <Folder className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span className="truncate">{folder.name}</span>
                      </span>
                      {hc.showFolderCounts && <span className="tabular-nums opacity-70">{count}</span>}
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {(!isSimpleHome || hasFilters) && (
          <div className="mt-4 mb-3 flex items-center justify-between text-xs text-[var(--nx-text-muted)] tabular-nums">
            <span>
              {filteredNotes.length} {filteredNotes.length === 1 ? 'note' : 'notes'}
              {query ? ` matching “${query}”` : ''}
              {activeTagFilter ? ` · #${activeTagFilter}` : ''}
            </span>
            {hasFilters ? (
              <button
                type="button"
                onClick={() => {
                  setActiveFolderFilter('__all__');
                  setActiveTagFilter(null);
                  setQuery('');
                }}
                className="underline cursor-pointer"
              >
                Clear filters
              </button>
            ) : (
              <span aria-hidden="true">Stored locally</span>
            )}
          </div>
        )}

        {!hasFilters && (
          <HomeWidgetStrip
            settings={settings}
            notes={notes}
            folderCount={folders.length}
            tagCount={allTags.length}
            dailyQuote={dailyQuote}
            activeTheme={activeTheme}
            onOpenNote={(id) => openNoteSmart(id)}
            onUpdateSettings={onUpdateSettings}
          />
        )}

        {filteredNotes.length === 0 ? (
          <div className="nx-surface-card mt-4 flex flex-col items-center justify-center rounded-[var(--nx-radius)] border-dashed px-6 py-16 text-center">
            <FileText className="h-8 w-8 text-[var(--nx-text-muted)]" aria-hidden="true" />
            <h2 className="mt-3 text-base font-semibold text-[var(--nx-text)]">
              {hasFilters ? 'No matching notes' : uiText.emptyTitle || 'Your notebook is empty'}
            </h2>
            <p className="mt-1 max-w-sm text-sm text-[var(--nx-text-muted)]">
              {hasFilters
                ? 'Try clearing your folder, tag, or search filter.'
                : uiText.emptySubtitle || 'Create your first note to start writing privately offline.'}
            </p>
            {hasFilters ? (
              <button
                type="button"
                onClick={() => {
                  setActiveFolderFilter('__all__');
                  setActiveTagFilter(null);
                  setQuery('');
                }}
                className="nx-press mt-5 min-h-[44px] rounded-[var(--nx-radius)] border border-[var(--nx-border)] px-4 py-2 text-sm font-medium text-[var(--nx-text)] cursor-pointer"
              >
                Clear filters
              </button>
            ) : (
              <button
                type="button"
                onClick={(e) => {
                  triggerHaptic('tap');
                  launchTakeover('note', e.currentTarget.getBoundingClientRect());
                }}
                className="nx-press mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-[var(--nx-radius)] bg-[var(--nx-accent)] px-4 py-2 text-sm font-medium text-[var(--nx-accent-contrast)] cursor-pointer"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                {uiText.newNoteLabel || 'Create note'}
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-8">
            {dailyGroups.map((group) => (
              <section key={group.monthKey} aria-label={formatMonthHeading(group.monthKey)}>
                <div className="mb-3 flex items-center gap-2 border-b border-[var(--nx-border)] pb-2">
                  <h2
                    className="text-base font-semibold text-[var(--nx-text)]"
                    style={{ fontFamily: 'var(--nx-font-display)' }}
                  >
                    {formatMonthHeading(group.monthKey)}
                  </h2>
                  <span className="text-xs text-[var(--nx-text-muted)] tabular-nums">
                    · {group.notes.length}
                  </span>
                </div>
                {renderNoteCollection(group.notes)}
              </section>
            ))}

            {regularNotes.length > 0 &&
              (hc.showFolders &&
              hc.folderLayout === 'grouped' &&
              activeFolderFilter === '__all__' &&
              visibleHomeFolders.length > 0 ? (
                <div className="space-y-6">
                  {visibleHomeFolders.map(({ folder }) => {
                    const groupNotes = regularNotes.filter((n) => n.folderId === folder.id);
                    if (groupNotes.length === 0 && !hc.showEmptyFolders) return null;
                    const collapsed = collapsedFolders.has(folder.id);
                    return (
                      <section key={folder.id} aria-label={folder.name}>
                        <button
                          type="button"
                          onClick={() =>
                            setCollapsedFolders((prev) => {
                              const next = new Set(prev);
                              if (next.has(folder.id)) next.delete(folder.id);
                              else next.add(folder.id);
                              return next;
                            })
                          }
                          className="mb-3 flex min-h-[40px] w-full items-center justify-between border-b border-[var(--nx-border)] pb-2 text-left cursor-pointer"
                        >
                          <span className="inline-flex items-center gap-2">
                            {collapsed ? (
                              <ChevronRight className="h-4 w-4 text-[var(--nx-text-muted)]" />
                            ) : (
                              <ChevronDown className="h-4 w-4 text-[var(--nx-text-muted)]" />
                            )}
                            <Folder className="h-4 w-4 text-[var(--nx-accent)]" aria-hidden="true" />
                            <h2
                              className="text-base font-semibold text-[var(--nx-text)]"
                              style={{ fontFamily: 'var(--nx-font-display)' }}
                            >
                              {folder.name}
                            </h2>
                          </span>
                          {hc.showFolderCounts && (
                            <span className="text-xs text-[var(--nx-text-muted)] tabular-nums">
                              {groupNotes.length}
                            </span>
                          )}
                        </button>
                        {!collapsed &&
                          (groupNotes.length > 0 ? (
                            renderNoteCollection(groupNotes)
                          ) : (
                            <p className="text-xs text-[var(--nx-text-muted)]">No notes in this folder.</p>
                          ))}
                      </section>
                    );
                  })}
                  {(() => {
                    const unfiled = regularNotes.filter((n) => !n.folderId);
                    if (unfiled.length === 0) return null;
                    const collapsed = collapsedFolders.has('__unfiled__');
                    return (
                      <section aria-label="Unfiled notes">
                        <button
                          type="button"
                          onClick={() =>
                            setCollapsedFolders((prev) => {
                              const next = new Set(prev);
                              if (next.has('__unfiled__')) next.delete('__unfiled__');
                              else next.add('__unfiled__');
                              return next;
                            })
                          }
                          className="mb-3 flex min-h-[40px] w-full items-center justify-between border-b border-[var(--nx-border)] pb-2 text-left cursor-pointer"
                        >
                          <span className="inline-flex items-center gap-2">
                            {collapsed ? (
                              <ChevronRight className="h-4 w-4 text-[var(--nx-text-muted)]" />
                            ) : (
                              <ChevronDown className="h-4 w-4 text-[var(--nx-text-muted)]" />
                            )}
                            <h2
                              className="text-base font-semibold text-[var(--nx-text)]"
                              style={{ fontFamily: 'var(--nx-font-display)' }}
                            >
                              Unfiled
                            </h2>
                          </span>
                          {hc.showFolderCounts && (
                            <span className="text-xs text-[var(--nx-text-muted)] tabular-nums">
                              {unfiled.length}
                            </span>
                          )}
                        </button>
                        {!collapsed && renderNoteCollection(unfiled)}
                      </section>
                    );
                  })()}
                </div>
              ) : isSimpleHome && !hasFilters && regularNotes.some((n) => n.pinned) ? (
                <div className="mt-4 space-y-6">
                  <section aria-label="Pinned notes">
                    <h2 className="mb-2.5 px-0.5 text-xs font-semibold text-[var(--nx-text-muted)]">
                      Pinned
                    </h2>
                    {renderNoteCollection(regularNotes.filter((n) => n.pinned), true)}
                  </section>
                  {regularNotes.some((n) => !n.pinned) && (
                    <section aria-label="Other notes">
                      <h2 className="mb-2.5 px-0.5 text-xs font-semibold text-[var(--nx-text-muted)]">
                        Others
                      </h2>
                      {renderNoteCollection(regularNotes.filter((n) => !n.pinned), true)}
                    </section>
                  )}
                </div>
              ) : (
                <section aria-label="Notes" className={isSimpleHome ? 'mt-4' : ''}>
                  {dailyGroups.length > 0 && (
                    <div className="mb-3 flex items-center gap-2 border-b border-[var(--nx-border)] pb-2">
                      <h2
                        className="text-base font-semibold text-[var(--nx-text)]"
                        style={{ fontFamily: 'var(--nx-font-display)' }}
                      >
                        Notes
                      </h2>
                      <span className="text-xs text-[var(--nx-text-muted)] tabular-nums">
                        · {regularNotes.length}
                      </span>
                    </div>
                  )}
                  {renderNoteCollection(regularNotes, true)}
                </section>
              ))}
          </div>
        )}
      </div>

      {isSimpleHome && (
        <NewNoteActionButton
          variant="floating"
          config={hc.newNoteButton}
          isMenuOpen={newNoteMenuOpen}
          ariaLabel={uiText.newNoteLabel || 'New note or folder'}
          onTriggerAction={handleTriggerNewNoteAction}
        />
      )}

      {isSimpleHome && moreMenuOpen && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-black/40 backdrop-blur-[2px] sm:items-start sm:justify-end sm:bg-transparent sm:backdrop-blur-none sm:p-4 sm:pt-16"
          onClick={() => setMoreMenuOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="More options"
        >
          <div
            className="nx-popover-enter nx-surface-card w-full max-w-md rounded-t-3xl border border-[var(--nx-border)] bg-[var(--nx-surface)] p-2 shadow-2xl sm:w-64 sm:max-w-xs sm:rounded-[var(--nx-radius)]"
            style={{ paddingBottom: 'max(var(--safe-bottom), 10px)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto my-2 h-1 w-10 rounded-full bg-[var(--nx-border)] sm:hidden" aria-hidden="true" />
            <div className="divide-y divide-[var(--nx-border)]">
              <div className="py-1">
                {onOpenScratchpad && (
                  <button
                    type="button"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      triggerHaptic('tap');
                      onOpenScratchpad();
                    }}
                    className="nx-press flex min-h-[48px] w-full items-center gap-3 rounded-lg px-3.5 text-left text-sm font-medium text-[var(--nx-text)] hover:bg-[var(--nx-surface-alt)] cursor-pointer"
                  >
                    <StickyNote className="h-4 w-4 shrink-0 text-[var(--nx-accent)]" aria-hidden="true" />
                    <span>Quick note</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    triggerHaptic('tap');
                    onOpenDaily();
                  }}
                  className="nx-press flex min-h-[48px] w-full items-center gap-3 rounded-lg px-3.5 text-left text-sm font-medium text-[var(--nx-text)] hover:bg-[var(--nx-surface-alt)] cursor-pointer"
                >
                  <SunMedium className="h-4 w-4 shrink-0 text-[var(--nx-accent)]" aria-hidden="true" />
                  <span>Daily notes</span>
                </button>
                {onOpenTemplates && (
                  <button
                    type="button"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      triggerHaptic('tap');
                      onOpenTemplates();
                    }}
                    className="nx-press flex min-h-[48px] w-full items-center gap-3 rounded-lg px-3.5 text-left text-sm font-medium text-[var(--nx-text)] hover:bg-[var(--nx-surface-alt)] cursor-pointer"
                  >
                    <FilePlus2 className="h-4 w-4 shrink-0 text-[var(--nx-accent)]" aria-hidden="true" />
                    <span>Templates</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    triggerHaptic('tap');
                    setSimpleFiltersOpen((v) => !v);
                  }}
                  className="nx-press flex min-h-[48px] w-full items-center justify-between gap-3 rounded-lg px-3.5 text-left text-sm font-medium text-[var(--nx-text)] hover:bg-[var(--nx-surface-alt)] cursor-pointer"
                >
                  <span className="inline-flex items-center gap-3">
                    <SlidersHorizontal className="h-4 w-4 shrink-0 text-[var(--nx-accent)]" aria-hidden="true" />
                    <span>Filters</span>
                  </span>
                  <span className="text-xs text-[var(--nx-text-muted)]">
                    {simpleFiltersOpen ? 'On' : 'Off'}
                  </span>
                </button>
                {onOpenTrash && (
                  <button
                    type="button"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      triggerHaptic('tap');
                      onOpenTrash();
                    }}
                    className="nx-press flex min-h-[48px] w-full items-center justify-between gap-3 rounded-lg px-3.5 text-left text-sm font-medium text-[var(--nx-text)] hover:bg-[var(--nx-surface-alt)] cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-3">
                      <Trash2 className="h-4 w-4 shrink-0 text-[var(--nx-accent)]" aria-hidden="true" />
                      <span>Trash</span>
                    </span>
                    {trashedCount > 0 && (
                      <span className="text-xs font-medium text-[var(--nx-text-muted)] tabular-nums">
                        {trashedCount}
                      </span>
                    )}
                  </button>
                )}
                {hasPinVault && isVaultUnlocked && onLockVault && (
                  <button
                    type="button"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      triggerHaptic('tap');
                      onLockVault();
                    }}
                    className="nx-press flex min-h-[48px] w-full items-center gap-3 rounded-lg px-3.5 text-left text-sm font-medium text-[var(--nx-text)] hover:bg-[var(--nx-surface-alt)] cursor-pointer"
                  >
                    <Lock className="h-4 w-4 shrink-0 text-[var(--nx-accent)]" aria-hidden="true" />
                    <span>Lock vault</span>
                  </button>
                )}
              </div>
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    triggerHaptic('tap');
                    onOpenSettings();
                  }}
                  className="nx-press flex min-h-[48px] w-full items-center gap-3 rounded-lg px-3.5 text-left text-sm font-semibold text-[var(--nx-text)] hover:bg-[var(--nx-surface-alt)] cursor-pointer"
                >
                  <Settings className="h-4 w-4 shrink-0 text-[var(--nx-accent)]" aria-hidden="true" />
                  <span>Settings</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {!isSimpleHome && isBottom && (
        <nav
          ref={bottomDockRef}
          aria-label="Home screen actions"
          className={`nx-dock-enter fixed inset-x-0 bottom-0 z-30 w-full border-t border-[var(--nx-border)] pt-2 shadow-[0_-4px_20px_rgba(0,0,0,0.06)] ${
            tbSurface === 'frosted' ? 'nx-blur-bar' : ''
          }`}
          style={{ ...dockSurfaceStyle, paddingBottom: 'max(var(--safe-bottom), 10px)' }}
        >
          <div
            className="nx-scroll-x"
            onWheel={handleBottomWheel}
            onScroll={() => {
              if (viewMenuOpen) setViewMenuOpen(false);
            }}
          >
            <div
              className={`mx-auto ${
                typeof tbCols === 'number'
                  ? `grid max-w-3xl px-3 ${tbGapCls}`
                  : tbRows > 1
                    ? `grid w-max grid-flow-col auto-cols-max px-3 ${tbGapCls}`
                    : `flex w-max items-center justify-start px-3 ${tbGapCls}`
              }`}
              style={
                typeof tbCols === 'number'
                  ? { gridTemplateColumns: `repeat(${tbCols}, minmax(0, 1fr))` }
                  : tbRows > 1
                    ? { gridTemplateRows: `repeat(${tbRows}, auto)` }
                    : undefined
              }
            >
              {visibleToolbar.map(renderToolbarItem)}
              <PWAInstallButton />
            </div>
          </div>
        </nav>
      )}

      {!isSimpleHome && isSide && (
        <nav
          aria-label="Home screen actions"
          className={`nx-dock-enter fixed top-0 bottom-0 z-30 flex w-[68px] flex-col items-center overflow-y-auto border-[var(--nx-border)] px-1.5 sm:w-[84px] sm:px-2 ${tbGapCls} ${
            dockPos === 'left' ? 'left-0 border-r' : 'right-0 border-l'
          } ${tbSurface === 'frosted' ? 'nx-blur-bar' : ''}`}
          style={{
            ...dockSurfaceStyle,
            paddingTop: 'max(var(--safe-top), 14px)',
            paddingBottom: 'max(var(--safe-bottom), 14px)',
            paddingLeft: dockPos === 'left' ? 'max(var(--safe-left), 6px)' : undefined,
            paddingRight: dockPos === 'right' ? 'max(var(--safe-right), 6px)' : undefined,
          }}
        >
          {visibleToolbar.map(renderToolbarItem)}
        </nav>
      )}

      <HomeOverlays
        notes={notes}
        folders={folders}
        allTags={allTags}
        homeView={settings.homeView}
        isBottom={isBottom}
        pinnedCount={pinnedCount}
        trashedCount={trashedCount}
        hasPinVault={hasPinVault}
        isVaultUnlocked={isVaultUnlocked}
        viewMenuOpen={viewMenuOpen}
        viewMenuPos={viewMenuPos}
        setViewMenuOpen={setViewMenuOpen}
        onToggleView={onToggleView}
        filtersMenuOpen={filtersMenuOpen}
        filtersMenuPos={filtersMenuPos}
        setFiltersMenuOpen={setFiltersMenuOpen}
        activeFolderFilter={activeFolderFilter}
        setActiveFolderFilter={setActiveFolderFilter}
        activeTagFilter={activeTagFilter}
        setActiveTagFilter={setActiveTagFilter}
        setManageFoldersOpen={setManageFoldersOpen}
        undoToast={undoToast}
        setUndoToast={setUndoToast}
        onRestoreNote={onRestoreNote}
        quickActionNoteId={quickActionNoteId}
        setQuickActionNoteId={setQuickActionNoteId}
        onTogglePin={onTogglePin}
        onOpenNote={onOpenNote}
        triggerDeleteWithUndo={triggerDeleteWithUndo}
        selectMode={selectMode}
        setSelectMode={setSelectMode}
        selectedIds={selectedIds}
        setSelectedIds={setSelectedIds}
        batchFolderOpen={batchFolderOpen}
        setBatchFolderOpen={setBatchFolderOpen}
        batchTagOpen={batchTagOpen}
        setBatchTagOpen={setBatchTagOpen}
        batchTagDraft={batchTagDraft}
        setBatchTagDraft={setBatchTagDraft}
        onAssignFolder={onAssignFolder}
        onSaveTags={onSaveTags}
        onDeleteNote={onDeleteNote}
        folderModalNote={folderModalNote}
        setFolderModalNoteId={setFolderModalNoteId}
        tagModalNote={tagModalNote}
        setTagModalNoteId={setTagModalNoteId}
        manageFoldersOpen={manageFoldersOpen}
        onCreateFolder={onCreateFolder}
        onDeleteFolder={onDeleteFolder}
        onOpenScratchpad={onOpenScratchpad}
        onOpenTemplates={onOpenTemplates}
        onOpenTrash={onOpenTrash}
        onLockVault={onLockVault}
      />

      <NewNoteSelectionOverlay
        open={newNoteMenuOpen}
        morphStyle={newNoteMorph}
        config={hc.newNoteButton}
        activeFolderName={activeFolderName}
        onClose={() => setNewNoteMenuOpen(false)}
        onSelectNote={(originRect) => launchTakeover('note', originRect)}
        onSelectFolder={() => {
          setNewNoteMenuOpen(false);
          setQuickFolderModalOpen(true);
        }}
      />

      <QuickCreateFolderModal
        open={quickFolderModalOpen}
        onClose={() => setQuickFolderModalOpen(false)}
        onCreateFolder={onCreateFolder}
      />

      {takeoverState && (
        <NewNoteTakeoverOverlay
          kind="note"
          style={newNoteTakeover}
          durationMs={newNoteDurationMs}
          origin={takeoverState.origin}
          onCommit={() => onCreateNote(defaultNewNoteFolder)}
          onFinish={() => setTakeoverState(null)}
        />
      )}
    </div>
  );
};
