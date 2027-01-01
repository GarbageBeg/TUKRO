import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  FileText,
  Folder,
  FolderPlus,
  Images,
  LayoutGrid,
  LayoutTemplate,
  List,
  Lock,
  Pencil,
  Pin,
  Plus,
  Search,
  Settings,
  Tag,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import type { FolderRecord, NoteDocument } from '../types/document';
import type {
  AppSettings,
  CustomFontRecord,
  HomeToolbarItemId,
  HomeViewMode,
  QuoteItem,
  SwipeActionId,
  ThemeDefinition,
} from '../types/settings';
import { useBackHandler } from '../core/backStack';
import { HOME_TOOLBAR_META, resolveFontStack } from '../core/constants';
import { formatMonthHeading, formatRelativeTime, formatShortDate, getMonthKey } from '../core/dates';
import {
  collectNoteAllTags,
  extractFirstImageBlobId,
  extractNotePlainText,
  extractNotePreview,
  isNoteEmpty,
} from '../core/db';
import { useMediaBlobUrl } from '../core/imageUtils';
import { triggerHaptic } from '../core/haptics';
import { useLongPress } from '../core/longPress';
import { HomeToolbarButtonIconView } from '../core/toolbarIcons';
import { DEFAULT_HOME_CUSTOMIZATION, DEFAULT_SCROLL_ANIMATION } from '../core/defaults';
import { useScrollMotion } from '../hooks/useScrollMotion';
import { ScrollProgressBar } from './ScrollProgressBar';
import { FolderPickerModal, ManageFoldersModal, TagEditorModal } from './FolderTagModals';
import { PWAInstallButton } from './PWAInstallButton';
import { SwipeableNoteItem } from './SwipeableNoteItem';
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

function shadowStyle(level: 'none' | 'soft' | 'lifted', isDark: boolean): string {
  if (level === 'none') return 'none';
  if (level === 'soft') {
    return isDark
      ? '0 2px 12px rgba(0,0,0,0.30)'
      : '0 2px 12px rgba(31,30,27,0.06)';
  }
  return isDark
    ? '0 10px 28px rgba(0,0,0,0.44)'
    : '0 10px 28px rgba(31,30,27,0.12)';
}

interface NoteItemProps {
  note: NoteDocument;
  folderName?: string;
  viewMode: 'cards' | 'list';
  settings: AppSettings;
  isDark: boolean;
  index: number;
  isLockedMasked?: boolean;
  selectMode?: boolean;
  selected?: boolean;
  longPressEnabled?: boolean;
  onOpen: (id: string, mode?: 'read' | 'edit') => void;
  onLongPress?: (note: NoteDocument) => void;
  onSwipeAction: (note: NoteDocument, action: SwipeActionId) => void;
}

const NoteCardOrRow: React.FC<NoteItemProps> = ({
  note,
  folderName,
  viewMode,
  settings,
  isDark,
  index,
  isLockedMasked = false,
  selectMode = false,
  selected = false,
  longPressEnabled = false,
  onOpen,
  onLongPress,
  onSwipeAction,
}) => {
  const longPress = useLongPress({
    enabled: longPressEnabled && Boolean(onLongPress),
    onLongPress: () => onLongPress?.(note),
  });
  const opts = viewMode === 'cards' ? settings.cards : settings.list;
  const thumbBlobId = !isLockedMasked && opts.showThumbnail ? extractFirstImageBlobId(note) : undefined;
  const thumbUrl = useMediaBlobUrl(thumbBlobId);
  const wallpaperUrl = useMediaBlobUrl(
    !isLockedMasked && opts.useWallpaperBackground ? note.wallpaper : undefined,
  );
  const preview = isLockedMasked
    ? 'Protected note · Tap to unlock with PIN'
    : opts.showPreview
      ? extractNotePreview(note, viewMode === 'cards' ? 120 : 95)
      : '';

  const cardPad =
    viewMode === 'cards'
      ? settings.cards.size === 'compact'
        ? 14
        : settings.cards.size === 'large'
          ? 24
          : 18
      : settings.list.rowDensity === 'compact'
        ? 10
        : settings.list.rowDensity === 'spacious'
          ? 18
          : 14;

  const hasWallpaper = Boolean(wallpaperUrl);
  const textColor = hasWallpaper ? '#ffffff' : 'var(--nx-text)';
  const mutedColor = hasWallpaper ? 'rgba(255,255,255,0.82)' : 'var(--nx-text-muted)';
  const noteCombinedTags = collectNoteAllTags(note);
  const metaParts = [
    folderName || null,
    ...noteCombinedTags.slice(0, viewMode === 'cards' ? 3 : 2).map((t) => `#${t}`),
  ].filter(Boolean);

  return (
    <SwipeableNoteItem
      leftAction={settings.swipeLeftAction}
      rightAction={settings.swipeRightAction}
      borderRadius={opts.cornerRadius}
      onTrigger={(action) => onSwipeAction(note, action)}
      className={viewMode === 'cards' ? 'h-full' : ''}
    >
      <article
        {...longPress.handlers}
        className={`nx-home-item nx-scroll-item nx-item-enter nx-press nx-card-lift nx-surface-card group relative overflow-hidden focus-within:border-[var(--nx-accent)] transition-transform duration-150 ${
          viewMode === 'cards' ? 'h-full' : ''
        } ${longPress.pressing ? 'scale-[0.98]' : ''} ${
          selected ? 'ring-2 ring-[var(--nx-accent)]' : ''
        }`}
        style={{
          borderRadius: opts.cornerRadius,
          boxShadow: shadowStyle(opts.shadow, isDark),
          animationDelay: `${Math.min(index, 10) * 24}ms`,
        }}
      >
        {selectMode && (
          <div
            aria-hidden="true"
            className={`absolute right-2.5 top-2.5 z-20 flex h-6 w-6 items-center justify-center rounded-full border ${
              selected
                ? 'border-[var(--nx-accent)] bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)]'
                : 'border-[var(--nx-border)] bg-[var(--nx-surface)]/90'
            }`}
          >
            {selected && <Check className="h-3.5 w-3.5" />}
          </div>
        )}
        {hasWallpaper && wallpaperUrl && (
          <>
            <img
              src={wallpaperUrl}
              alt=""
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 h-full w-full object-cover"
            />
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  'linear-gradient(to top, rgba(18,18,16,0.84), rgba(18,18,16,0.45))',
              }}
            />
          </>
        )}

        <button
          type="button"
          onClick={() => onOpen(note.id)}
          className={`relative z-10 flex w-full min-h-[44px] min-w-0 select-none text-left cursor-pointer ${
            viewMode === 'cards'
              ? 'h-full flex-col justify-between gap-3'
              : 'flex-row items-center justify-between gap-3'
          }`}
          style={{ padding: cardPad, color: textColor }}
        >
          <div
            className={`flex min-w-0 flex-1 ${
              viewMode === 'cards' ? 'w-full flex-col gap-2.5' : 'flex-row items-center gap-3'
            }`}
          >
            {opts.showThumbnail && thumbUrl && viewMode === 'cards' && (
              <div
                className="aspect-[16/9] w-full overflow-hidden border border-black/5 bg-[var(--nx-surface-alt)]"
                style={{ borderRadius: Math.max(4, opts.cornerRadius - 6) }}
              >
                <img
                  src={thumbUrl}
                  alt={note.title || 'Note thumbnail'}
                  className="h-full w-full object-cover"
                />
              </div>
            )}

            {opts.showThumbnail && viewMode === 'list' && (
              <div
                className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden bg-[var(--nx-surface-alt)]"
                style={{ borderRadius: Math.max(4, opts.cornerRadius - 4) }}
              >
                {thumbUrl ? (
                  <img
                    src={thumbUrl}
                    alt=""
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <FileText className="h-4 w-4 text-[var(--nx-text-muted)]" aria-hidden="true" />
                )}
              </div>
            )}

            <div className="min-w-0 flex-1">
              {opts.showTitle && (
                <div className="flex items-center gap-1.5 min-w-0">
                  {note.locked && (
                    <Lock
                      className="h-3.5 w-3.5 shrink-0"
                      style={{ color: hasWallpaper ? '#fde68a' : 'var(--nx-accent)' }}
                      aria-label="Locked"
                    />
                  )}
                  {note.pinned && (
                    <Pin
                      className="h-3.5 w-3.5 shrink-0"
                      style={{ color: hasWallpaper ? '#fde68a' : 'var(--nx-accent)' }}
                      aria-label="Pinned"
                    />
                  )}
                  <h3
                    className={`truncate font-semibold tracking-tight ${
                      viewMode === 'cards' && settings.cards.size === 'large'
                        ? 'text-lg'
                        : 'text-[15px]'
                    }`}
                  >
                    {note.title || 'Untitled note'}
                  </h3>
                </div>
              )}

              {(opts.showPreview || isLockedMasked) && preview && (
                <p
                  className={`mt-1 text-sm leading-relaxed ${
                    viewMode === 'cards'
                      ? settings.cards.size === 'compact'
                        ? 'line-clamp-2'
                        : 'line-clamp-3'
                      : 'truncate'
                  }`}
                  style={{ color: mutedColor }}
                >
                  {preview}
                </p>
              )}

              {metaParts.length > 0 && (
                <p
                  className="mt-1.5 truncate text-xs"
                  style={{ color: mutedColor }}
                >
                  {metaParts.join(' · ')}
                </p>
              )}
            </div>
          </div>

          <div
            className={`flex shrink-0 items-center gap-2 ${
              viewMode === 'cards'
                ? 'mt-auto w-full justify-between pt-1'
                : 'justify-end'
            }`}
          >
            {opts.showDate ? (
              <div
                className="flex items-center gap-1.5 text-xs tabular-nums whitespace-nowrap"
                style={{ color: mutedColor }}
              >
                <span>{formatShortDate(note.updatedAt)}</span>
                <span aria-hidden="true" className={viewMode === 'list' ? 'hidden sm:inline' : ''}>·</span>
                <span className={viewMode === 'list' ? 'hidden sm:inline' : ''}>
                  {note.blocks.length} {note.blocks.length === 1 ? 'block' : 'blocks'}
                </span>
              </div>
            ) : (
              <span />
            )}
          </div>
        </button>
      </article>
    </SwipeableNoteItem>
  );
};

interface GalleryTileProps {
  note: NoteDocument;
  folderName?: string;
  settings: AppSettings;
  isDark: boolean;
  index: number;
  isLockedMasked?: boolean;
  selectMode?: boolean;
  selected?: boolean;
  longPressEnabled?: boolean;
  onOpen: (id: string, mode?: 'read' | 'edit') => void;
  onLongPress?: (note: NoteDocument) => void;
  onSwipeAction: (note: NoteDocument, action: SwipeActionId) => void;
}

const NoteGalleryTile: React.FC<GalleryTileProps> = ({
  note,
  folderName,
  settings,
  isDark,
  index,
  isLockedMasked = false,
  selectMode = false,
  selected = false,
  longPressEnabled = false,
  onOpen,
  onLongPress,
  onSwipeAction,
}) => {
  const longPress = useLongPress({
    enabled: longPressEnabled && Boolean(onLongPress),
    onLongPress: () => onLongPress?.(note),
  });
  const g = settings.gallery;
  const firstContentImage = note.blocks.find(
    (b) => (b.type === 'image' && b.blobId) || (b.type === 'poster' && b.imageBlobId),
  );
  const effectiveMediaBlobId = isLockedMasked
    ? undefined
    : g.useWallpaperBackground
      ? extractFirstImageBlobId(note)
      : firstContentImage?.type === 'image'
        ? firstContentImage.blobId
        : firstContentImage?.type === 'poster'
          ? firstContentImage.imageBlobId
          : undefined;
  const mediaUrl = useMediaBlobUrl(effectiveMediaBlobId);
  const preview = useMemo(
    () => (isLockedMasked ? 'Protected note · Tap to unlock' : extractNotePreview(note, 90)),
    [isLockedMasked, note],
  );

  const aspectClass =
    g.aspectRatio === 'square'
      ? 'aspect-square'
      : g.aspectRatio === 'landscape'
        ? 'aspect-[4/3]'
        : g.aspectRatio === 'tall'
          ? 'aspect-[4/5]'
          : 'aspect-[3/4]';

  const hasImage = Boolean(mediaUrl);
  const metaText = [
    folderName || null,
    ...collectNoteAllTags(note).slice(0, 2).map((t) => `#${t}`),
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <SwipeableNoteItem
      leftAction={settings.swipeLeftAction}
      rightAction={settings.swipeRightAction}
      borderRadius={g.cornerRadius}
      onTrigger={(action) => onSwipeAction(note, action)}
    >
      <article
        {...longPress.handlers}
        className={`nx-home-item nx-scroll-item nx-item-enter nx-press nx-card-lift nx-surface-card relative flex flex-col overflow-hidden focus-within:border-[var(--nx-accent)] transition-transform duration-150 ${
          longPress.pressing ? 'scale-[0.98]' : ''
        } ${selected ? 'ring-2 ring-[var(--nx-accent)]' : ''}`}
        style={{
          borderRadius: g.cornerRadius,
          boxShadow: shadowStyle(g.shadow, isDark),
          animationDelay: `${Math.min(index, 12) * 24}ms`,
        }}
      >
        {selectMode && (
          <div
            aria-hidden="true"
            className={`absolute right-2 top-2 z-20 flex h-6 w-6 items-center justify-center rounded-full border ${
              selected
                ? 'border-[var(--nx-accent)] bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)]'
                : 'border-[var(--nx-border)] bg-[var(--nx-surface)]/90'
            }`}
          >
            {selected && <Check className="h-3.5 w-3.5" />}
          </div>
        )}
        <div className={`relative w-full overflow-hidden bg-[var(--nx-surface-alt)]/60 ${aspectClass}`}>
          <button
            type="button"
            onClick={() => onOpen(note.id)}
            aria-label={`Open ${note.title || 'Untitled note'}`}
            className="block h-full w-full text-left cursor-pointer"
          >
            {hasImage && mediaUrl ? (
              <img
                src={mediaUrl}
                alt={note.title || 'Note image'}
                className={`h-full w-full ${
                  g.imageFit === 'contain' ? 'object-contain p-1.5' : 'object-cover'
                }`}
                draggable={false}
              />
            ) : (
              <div className="flex h-full w-full flex-col justify-between p-3.5 sm:p-4">
                <div className="min-w-0">
                  <div className="flex items-start gap-1">
                    {note.locked && (
                      <Lock className="mt-1 h-3.5 w-3.5 shrink-0 text-[var(--nx-accent)]" aria-label="Locked" />
                    )}
                    {note.pinned && (
                      <Pin className="mt-1 h-3.5 w-3.5 shrink-0 text-[var(--nx-accent)]" aria-label="Pinned" />
                    )}
                    <h3
                      className="line-clamp-3 text-base font-semibold leading-snug tracking-tight text-[var(--nx-text)]"
                      style={{ fontFamily: 'var(--nx-font-display)' }}
                    >
                      {note.title || 'Untitled note'}
                    </h3>
                  </div>
                  {preview && (
                    <p className="mt-2 line-clamp-4 text-xs leading-relaxed text-[var(--nx-text-muted)]">
                      {preview}
                    </p>
                  )}
                </div>
                {g.captionPlacement !== 'overlay' && (metaText || g.showDate) && (
                  <span className="truncate text-[11px] tabular-nums text-[var(--nx-text-muted)]">
                    {[metaText || null, g.showDate ? formatShortDate(note.updatedAt) : null]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                )}
              </div>
            )}

            {g.captionPlacement === 'overlay' && (
              <div
                className="pointer-events-none absolute inset-x-0 bottom-0 p-3"
                style={
                  hasImage
                    ? {
                        background:
                          'linear-gradient(to top, rgba(16,16,14,0.86) 0%, rgba(16,16,14,0.48) 60%, transparent 100%)',
                      }
                    : undefined
                }
              >
                {hasImage && (
                  <div className="flex items-center gap-1">
                    {note.pinned && <Pin className="h-3 w-3 shrink-0 text-amber-300" aria-label="Pinned" />}
                    <h3 className="truncate text-sm font-semibold tracking-tight text-white">
                      {note.title || 'Untitled note'}
                    </h3>
                  </div>
                )}
                {g.showPreview && preview && hasImage && (
                  <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-white/85">
                    {preview}
                  </p>
                )}
                {(g.showDate || metaText) && (
                  <p
                    className={`mt-0.5 truncate text-[11px] tabular-nums ${
                      hasImage ? 'text-white/80' : 'text-[var(--nx-text-muted)]'
                    }`}
                  >
                    {[metaText || null, g.showDate ? formatShortDate(note.updatedAt) : null]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                )}
              </div>
            )}
          </button>
        </div>

        {g.captionPlacement === 'below' && (
          <button
            type="button"
            onClick={() => onOpen(note.id)}
            className="flex min-h-[44px] flex-col items-start justify-center px-3 py-2.5 text-left cursor-pointer"
          >
            <h3 className="w-full truncate text-sm font-semibold tracking-tight text-[var(--nx-text)]">
              {note.title || 'Untitled note'}
            </h3>
            {g.showPreview && preview && (
              <p className="mt-0.5 line-clamp-2 text-xs leading-snug text-[var(--nx-text-muted)]">
                {preview}
              </p>
            )}
            {(g.showDate || metaText) && (
              <span className="mt-1 w-full truncate text-[11px] tabular-nums text-[var(--nx-text-muted)]">
                {[metaText || null, g.showDate ? formatShortDate(note.updatedAt) : null]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            )}
          </button>
        )}
      </article>
    </SwipeableNoteItem>
  );
};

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
  const viewBtnRef = React.useRef<HTMLButtonElement>(null);
  const filtersBtnRef = React.useRef<HTMLButtonElement>(null);
  const notesScrollRef = React.useRef<HTMLDivElement>(null);

  const hc = settings.homeCustomization ?? DEFAULT_HOME_CUSTOMIZATION;
  const isHorizontal = hc.scrollDirection === 'horizontal';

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

  const triggerDeleteWithUndo = (noteId: string) => {
    const target = notes.find((n) => n.id === noteId);
    if (undoToast) window.clearTimeout(undoToast.timer);
    onDeleteNote(noteId);
    if (target) {
      const timer = window.setTimeout(() => setUndoToast(null), 5000);
      setUndoToast({ note: target, timer });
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
        const defaultFolder =
          activeFolderFilter !== '__all__' && activeFolderFilter !== '__pinned__'
            ? activeFolderFilter
            : undefined;
        const label = resolveLabel('New note', 'New');
        return (
          <button
            key={id}
            type="button"
            onClick={() => onCreateNote(defaultFolder)}
            aria-label={defaultLabel}
            title={defaultLabel}
            style={customStyle}
            className={`${btnBase} border border-transparent bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)]`}
          >
            <HomeToolbarButtonIconView itemId={id} custom={custom} iconClass={tbIconCls} />
            {label && <span className={compactLabelCls}>{label}</span>}
          </button>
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
        const viewMeta: Record<HomeViewMode, { label: string; short: string; Icon: React.ComponentType<{ className?: string }> }> = {
          cards: { label: 'Cards', short: 'Cards', Icon: LayoutGrid },
          list: { label: 'List', short: 'List', Icon: List },
          gallery: { label: 'Gallery', short: 'Gal', Icon: Images },
        };
        const current = viewMeta[settings.homeView] ?? viewMeta.cards;
        const label = resolveLabel(current.label, current.short.slice(0, 4));
        return (
          <button
            key={id}
            ref={viewBtnRef}
            type="button"
            onClick={openViewMenu}
            aria-haspopup="menu"
            aria-expanded={viewMenuOpen}
            aria-label={`View mode: ${current.label}. Tap to switch`}
            title={`View mode: ${current.label}`}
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
              fallbackIcon={current.Icon}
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

  const shellPadClass = isBottom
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

  const { greetingLabel, todayLabel } = useMemo(() => {
    const now = new Date();
    const hour = now.getHours();
    const greeting =
      hour >= 5 && hour < 12
        ? 'Good morning'
        : hour >= 12 && hour < 17
          ? 'Good afternoon'
          : 'Good evening';
    const dateText = now.toLocaleDateString(undefined, {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
    });
    return { greetingLabel: greeting, todayLabel: dateText };
  }, []);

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
      <div className={`nx-view-enter mx-auto w-full max-w-6xl px-4 pt-4 sm:px-6 lg:px-8 ${shellPadClass}`}>
        {/* Customizable Title Bar */}
        {settings.titleBar.visible && (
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

        {/* Warm Home Greeting */}
        {!hasFilters && (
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

        {/* Daily Quote */}
        {dailyQuote && (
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

        {/* Top Home Toolbar */}
        {dockPos === 'top' && (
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

        {/* Expandable Filters & Workspace Popup moved directly into Home Bar button */}

        {/* Expandable Search Field */}
        {searchOpen && (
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
                placeholder="Search titles, tags, and note text…"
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

        {/* First-run Daily Mode Choice */}
        {settings.dailyMode === null && (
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

        {/* Continue Writing & Favorites Shelves */}
        {!hasFilters && notes.length > 0 && (continueNote || favoriteNotes.length > 0) && (
          <div className="mt-6 space-y-6">
            {continueNote && (() => {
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

            {favoriteNotes.length > 0 && (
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

        {/* Home Folder Shelf (bar / cards / index) */}
        {hc.showFolders && visibleHomeFolders.length > 0 && hc.folderLayout === 'bar' && (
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

        {/* Quiet metadata count */}
        <div className="mt-5 mb-3 flex items-center justify-between text-xs text-[var(--nx-text-muted)] tabular-nums">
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

        {/* Empty States */}
        {filteredNotes.length === 0 ? (
          <div className="nx-surface-card mt-4 flex flex-col items-center justify-center rounded-[var(--nx-radius)] border-dashed px-6 py-16 text-center">
            <FileText className="h-8 w-8 text-[var(--nx-text-muted)]" aria-hidden="true" />
            <h2 className="mt-3 text-base font-semibold text-[var(--nx-text)]">
              {hasFilters ? 'No matching notes' : 'Your notebook is empty'}
            </h2>
            <p className="mt-1 max-w-sm text-sm text-[var(--nx-text-muted)]">
              {hasFilters
                ? 'Try clearing your folder, tag, or search filter.'
                : 'Create your first note to start writing privately offline.'}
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
                onClick={() => onCreateNote()}
                className="nx-press mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-[var(--nx-radius)] bg-[var(--nx-accent)] px-4 py-2 text-sm font-medium text-[var(--nx-accent-contrast)] cursor-pointer"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Create note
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
              ) : (
                <section aria-label="Notes">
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

      {/* Bottom Dock */}
      {isBottom && (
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

      {/* Side Rail */}
      {isSide && (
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

      {/* Expandable View Mode Menu */}
      {viewMenuOpen && (
        <>
          <div
            className="fixed inset-0 z-40"
            aria-hidden="true"
            onClick={() => setViewMenuOpen(false)}
          />
          <div
            role="menu"
            aria-label="Choose view mode"
            className="nx-popover-enter nx-surface-card fixed z-50 w-[168px] rounded-[var(--nx-radius)] p-1.5 shadow-xl"
            style={viewMenuPos}
          >
            {(
              [
                { mode: 'cards', label: 'Cards', Icon: LayoutGrid },
                { mode: 'list', label: 'List', Icon: List },
                { mode: 'gallery', label: 'Gallery', Icon: Images },
              ] as const
            ).map(({ mode, label, Icon }) => {
              const active = settings.homeView === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  role="menuitemradio"
                  aria-checked={active}
                  onClick={() => {
                    onToggleView(mode);
                    setViewMenuOpen(false);
                  }}
                  className={`nx-press flex min-h-[44px] w-full items-center gap-2.5 rounded-[calc(var(--nx-radius)-4px)] px-3 py-2 text-sm font-medium cursor-pointer ${
                    active
                      ? 'bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                      : 'text-[var(--nx-text)]'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="flex-1 text-left">{label}</span>
                  {active && <Check className="h-4 w-4 shrink-0" aria-hidden="true" />}
                </button>
              );
            })}
          </div>
        </>
      )}

      {/* Unified Filters Popup (All, Pinned, Folders, Tags & Quick Shortcuts) */}
      {filtersMenuOpen && (
        <>
          <div
            className="fixed inset-0 z-40"
            aria-hidden="true"
            onClick={() => setFiltersMenuOpen(false)}
          />
          <div
            role="menu"
            aria-label="Filter notes"
            className="nx-popover-enter nx-surface-card fixed z-50 w-[min(316px,calc(100vw-24px))] max-h-[min(78dvh,520px)] overflow-y-auto rounded-[var(--nx-radius)] border border-[var(--nx-border)] p-3 shadow-2xl space-y-3"
            style={filtersMenuPos}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--nx-text)]">Filters</span>
              <div className="flex items-center gap-2">
                {(activeFolderFilter !== '__all__' || Boolean(activeTagFilter)) && (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('tap');
                      setActiveFolderFilter('__all__');
                      setActiveTagFilter(null);
                    }}
                    className="text-[11px] font-medium text-[var(--nx-accent)] hover:underline cursor-pointer"
                  >
                    Reset
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setFiltersMenuOpen(false)}
                  aria-label="Close filters"
                  className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--nx-text-muted)] hover:bg-[var(--nx-surface-alt)] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* All & Pinned */}
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('tap');
                  setActiveFolderFilter('__all__');
                  setFiltersMenuOpen(false);
                }}
                className={`nx-press flex min-h-[40px] items-center justify-between rounded-md border px-2.5 text-xs font-medium cursor-pointer ${
                  activeFolderFilter === '__all__'
                    ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                    : 'border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)]'
                }`}
              >
                <span>All notes</span>
                <span className="font-mono text-[11px] tabular-nums opacity-75">{notes.length}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('tap');
                  setActiveFolderFilter('__pinned__');
                  setFiltersMenuOpen(false);
                }}
                className={`nx-press flex min-h-[40px] items-center justify-between rounded-md border px-2.5 text-xs font-medium cursor-pointer ${
                  activeFolderFilter === '__pinned__'
                    ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                    : 'border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)]'
                }`}
              >
                <span className="inline-flex items-center gap-1">
                  <Pin className="h-3.5 w-3.5" aria-hidden="true" />
                  Pinned
                </span>
                <span className="font-mono text-[11px] tabular-nums opacity-75">{pinnedCount}</span>
              </button>
            </div>

            {/* Folders */}
            <div className="border-t border-[var(--nx-border)] pt-2.5">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-[11px] font-semibold text-[var(--nx-text-muted)]">Folders</span>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('tap');
                    setFiltersMenuOpen(false);
                    setManageFoldersOpen(true);
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--nx-accent)] hover:underline cursor-pointer"
                >
                  <FolderPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  Manage
                </button>
              </div>
              {folders.length === 0 ? (
                <p className="text-[11px] text-[var(--nx-text-muted)]">No folders yet.</p>
              ) : (
                <div className="grid grid-cols-1 gap-1">
                  {folders.map((folder) => {
                    const count = notes.filter((n) => n.folderId === folder.id).length;
                    const active = activeFolderFilter === folder.id;
                    return (
                      <button
                        key={folder.id}
                        type="button"
                        onClick={() => {
                          triggerHaptic('tap');
                          setActiveFolderFilter(active ? '__all__' : folder.id);
                          setFiltersMenuOpen(false);
                        }}
                        className={`nx-press flex min-h-[38px] items-center justify-between rounded-md px-2.5 text-xs font-medium cursor-pointer ${
                          active
                            ? 'bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                            : 'text-[var(--nx-text)] hover:bg-[var(--nx-surface-alt)]/60'
                        }`}
                      >
                        <span className="inline-flex min-w-0 items-center gap-1.5">
                          <Folder className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span className="truncate">{folder.name}</span>
                        </span>
                        <span className="font-mono text-[11px] tabular-nums opacity-70">{count}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Tags */}
            {allTags.length > 0 && (
              <div className="border-t border-[var(--nx-border)] pt-2.5">
                <div className="mb-1.5 text-[11px] font-semibold text-[var(--nx-text-muted)]">Tags</div>
                <div className="flex flex-wrap gap-1.5">
                  {allTags.map((tag) => {
                    const active = activeTagFilter === tag;
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => {
                          triggerHaptic('tap');
                          setActiveTagFilter(active ? null : tag);
                          setFiltersMenuOpen(false);
                        }}
                        className={`nx-press inline-flex min-h-[34px] items-center gap-1 rounded-md border px-2 text-xs cursor-pointer ${
                          active
                            ? 'border-[var(--nx-accent)] bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)] font-medium'
                            : 'border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text-muted)] hover:text-[var(--nx-text)]'
                        }`}
                      >
                        <Tag className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span>{tag}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Quick Workspace Shortcuts */}
            {(onOpenScratchpad || onOpenTemplates || onOpenTrash || (hasPinVault && isVaultUnlocked && onLockVault)) && (
              <div className="flex flex-wrap gap-1 border-t border-[var(--nx-border)] pt-2.5">
                {onOpenScratchpad && (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('tap');
                      setFiltersMenuOpen(false);
                      onOpenScratchpad();
                    }}
                    className="nx-press inline-flex min-h-[34px] items-center gap-1 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2 text-[11px] font-medium text-[var(--nx-text)] cursor-pointer"
                  >
                    <Zap className="h-3 w-3 text-[var(--nx-accent)]" aria-hidden="true" />
                    Quick
                  </button>
                )}
                {onOpenTemplates && (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('tap');
                      setFiltersMenuOpen(false);
                      onOpenTemplates();
                    }}
                    className="nx-press inline-flex min-h-[34px] items-center gap-1 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2 text-[11px] font-medium text-[var(--nx-text)] cursor-pointer"
                  >
                    <LayoutTemplate className="h-3 w-3" aria-hidden="true" />
                    Templates
                  </button>
                )}
                {onOpenTrash && (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('tap');
                      setFiltersMenuOpen(false);
                      onOpenTrash();
                    }}
                    className="nx-press inline-flex min-h-[34px] items-center gap-1 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2 text-[11px] font-medium text-[var(--nx-text)] tabular-nums cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" aria-hidden="true" />
                    {trashedCount > 0 ? `Trash (${trashedCount})` : 'Trash'}
                  </button>
                )}
                {hasPinVault && isVaultUnlocked && onLockVault && (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('snap');
                      setFiltersMenuOpen(false);
                      onLockVault();
                    }}
                    className="nx-press inline-flex min-h-[34px] items-center gap-1 rounded-md border border-[var(--nx-accent)]/40 bg-[var(--nx-surface-alt)] px-2 text-[11px] font-medium text-[var(--nx-accent)] cursor-pointer"
                  >
                    <Lock className="h-3 w-3" aria-hidden="true" />
                    Lock vault
                  </button>
                )}
              </div>
            )}
          </div>
        </>
      )}

      {/* Delete Undo Toast */}
      {undoToast && (
        <div
          role="status"
          className="nx-popover-enter nx-surface-card fixed left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-[var(--nx-radius)] px-4 py-2.5 text-sm shadow-xl"
          style={{ bottom: isBottom ? 88 : 24 }}
        >
          <span className="text-[var(--nx-text)] whitespace-nowrap">Moved to trash</span>
          <button
            type="button"
            onClick={async () => {
              window.clearTimeout(undoToast.timer);
              const restoreTarget = undoToast.note;
              setUndoToast(null);
              await onRestoreNote(restoreTarget);
            }}
            className="min-h-[36px] rounded px-2 font-semibold text-[var(--nx-accent)] cursor-pointer"
          >
            Undo
          </button>
        </div>
      )}

      {/* Long-press Quick Action Sheet */}
      {quickActionNoteId && (() => {
        const qaNote = notes.find((n) => n.id === quickActionNoteId);
        if (!qaNote) return null;
        return (
          <div
            className="nx-backdrop-enter fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-3 sm:items-center sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Quick note actions"
            onClick={() => setQuickActionNoteId(null)}
          >
            <div
              className="nx-popover-enter nx-surface-card w-full max-w-sm rounded-2xl border border-[var(--nx-border)] p-4 shadow-2xl space-y-2"
              style={{ paddingBottom: 'max(var(--safe-bottom), 16px)' }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-2 border-b border-[var(--nx-border)] pb-2.5">
                <h2 className="truncate text-sm font-semibold text-[var(--nx-text)]">
                  {qaNote.title.trim() || 'Untitled note'}
                </h2>
                <button
                  type="button"
                  onClick={() => setQuickActionNoteId(null)}
                  aria-label="Close quick actions"
                  className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-md text-[var(--nx-text-muted)] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <button
                type="button"
                onClick={async () => {
                  setQuickActionNoteId(null);
                  await onTogglePin(qaNote.id);
                }}
                className="nx-press flex min-h-[44px] w-full items-center gap-3 rounded-lg px-3 text-sm font-medium text-[var(--nx-text)] hover:bg-[var(--nx-surface-alt)] cursor-pointer"
              >
                <Pin className="h-4 w-4 text-[var(--nx-accent)]" />
                <span>{qaNote.pinned ? 'Unpin favorite' : 'Pin as favorite'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setQuickActionNoteId(null);
                  setFolderModalNoteId(qaNote.id);
                }}
                className="nx-press flex min-h-[44px] w-full items-center gap-3 rounded-lg px-3 text-sm font-medium text-[var(--nx-text)] hover:bg-[var(--nx-surface-alt)] cursor-pointer"
              >
                <Folder className="h-4 w-4 text-[var(--nx-text-muted)]" />
                <span>Move to folder</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setQuickActionNoteId(null);
                  setTagModalNoteId(qaNote.id);
                }}
                className="nx-press flex min-h-[44px] w-full items-center gap-3 rounded-lg px-3 text-sm font-medium text-[var(--nx-text)] hover:bg-[var(--nx-surface-alt)] cursor-pointer"
              >
                <Tag className="h-4 w-4 text-[var(--nx-text-muted)]" />
                <span>Edit tags</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setQuickActionNoteId(null);
                  onOpenNote(qaNote.id, 'edit');
                }}
                className="nx-press flex min-h-[44px] w-full items-center gap-3 rounded-lg px-3 text-sm font-medium text-[var(--nx-text)] hover:bg-[var(--nx-surface-alt)] cursor-pointer"
              >
                <Pencil className="h-4 w-4 text-[var(--nx-text-muted)]" />
                <span>Open in Edit mode</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setQuickActionNoteId(null);
                  triggerDeleteWithUndo(qaNote.id);
                }}
                className="nx-press flex min-h-[44px] w-full items-center gap-3 rounded-lg px-3 text-sm font-medium text-red-500 hover:bg-red-500/10 cursor-pointer"
              >
                <Trash2 className="h-4 w-4" />
                <span>Move to trash</span>
              </button>
            </div>
          </div>
        );
      })()}

      {/* Multi-Select Bottom Batch Action Bar */}
      {selectMode && (
        <div
          role="region"
          aria-label="Selected notes actions"
          className="nx-dock-enter nx-blur-bar fixed inset-x-0 bottom-0 z-40 border-t border-[var(--nx-border)] bg-[var(--nx-surface)]/95 px-3 pt-2.5 shadow-2xl"
          style={{ paddingBottom: 'max(var(--safe-bottom), 12px)' }}
        >
          <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-[var(--nx-text)] tabular-nums">
                {selectedIds.size} selected
              </span>
              <button
                type="button"
                onClick={() => {
                  setSelectMode(false);
                  setSelectedIds(new Set());
                }}
                className="min-h-[38px] rounded-md px-2 text-xs font-medium text-[var(--nx-text-muted)] hover:text-[var(--nx-text)] cursor-pointer"
              >
                Done
              </button>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={selectedIds.size === 0}
                onClick={async () => {
                  for (const id of selectedIds) await onTogglePin(id);
                  triggerHaptic('success');
                  setSelectMode(false);
                  setSelectedIds(new Set());
                }}
                className="nx-press inline-flex min-h-[40px] items-center gap-1 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs font-medium text-[var(--nx-text)] disabled:opacity-40 cursor-pointer"
              >
                <Pin className="h-3.5 w-3.5" />
                <span>Pin</span>
              </button>
              <button
                type="button"
                disabled={selectedIds.size === 0}
                onClick={() => setBatchFolderOpen(true)}
                className="nx-press inline-flex min-h-[40px] items-center gap-1 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs font-medium text-[var(--nx-text)] disabled:opacity-40 cursor-pointer"
              >
                <Folder className="h-3.5 w-3.5" />
                <span>Move</span>
              </button>
              <button
                type="button"
                disabled={selectedIds.size === 0}
                onClick={() => setBatchTagOpen(true)}
                className="nx-press inline-flex min-h-[40px] items-center gap-1 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs font-medium text-[var(--nx-text)] disabled:opacity-40 cursor-pointer"
              >
                <Tag className="h-3.5 w-3.5" />
                <span>Tag</span>
              </button>
              <button
                type="button"
                disabled={selectedIds.size === 0}
                onClick={() => {
                  for (const id of selectedIds) onDeleteNote(id);
                  triggerHaptic('warning');
                  setSelectMode(false);
                  setSelectedIds(new Set());
                }}
                className="nx-press inline-flex min-h-[40px] items-center gap-1 rounded-md border border-red-500/40 bg-red-500/10 px-2.5 text-xs font-medium text-red-500 disabled:opacity-40 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Batch Folder Move Modal */}
      {batchFolderOpen && (
        <div
          className="nx-backdrop-enter fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Move selected notes to folder"
          onClick={() => setBatchFolderOpen(false)}
        >
          <div
            className="nx-popover-enter nx-surface-card w-full max-w-sm rounded-[var(--nx-radius)] p-5 shadow-xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--nx-border)] pb-2.5">
              <h2 className="text-sm font-semibold text-[var(--nx-text)]">
                Move {selectedIds.size} notes
              </h2>
              <button
                type="button"
                onClick={() => setBatchFolderOpen(false)}
                aria-label="Close"
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-md text-[var(--nx-text-muted)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-60 space-y-1.5 overflow-y-auto">
              <button
                type="button"
                onClick={async () => {
                  for (const id of selectedIds) await onAssignFolder(id, undefined);
                  triggerHaptic('success');
                  setBatchFolderOpen(false);
                  setSelectMode(false);
                  setSelectedIds(new Set());
                }}
                className="nx-press flex min-h-[44px] w-full items-center gap-2.5 rounded-md border border-[var(--nx-border)] px-3 text-left text-sm text-[var(--nx-text)] cursor-pointer"
              >
                <Folder className="h-4 w-4" />
                <span>No folder</span>
              </button>
              {folders.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={async () => {
                    for (const id of selectedIds) await onAssignFolder(id, f.id);
                    triggerHaptic('success');
                    setBatchFolderOpen(false);
                    setSelectMode(false);
                    setSelectedIds(new Set());
                  }}
                  className="nx-press flex min-h-[44px] w-full items-center gap-2.5 rounded-md border border-[var(--nx-border)] px-3 text-left text-sm text-[var(--nx-text)] cursor-pointer"
                >
                  <Folder className="h-4 w-4 text-[var(--nx-accent)]" />
                  <span className="truncate">{f.name}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Batch Add Tag Modal */}
      {batchTagOpen && (
        <div
          className="nx-backdrop-enter fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Add tag to selected notes"
          onClick={() => setBatchTagOpen(false)}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const clean = batchTagDraft.trim().toLowerCase().replace(/^#+/, '').replace(/\s+/g, '-');
              if (!clean) return;
              for (const id of selectedIds) {
                const n = notes.find((row) => row.id === id);
                if (!n) continue;
                const existing = n.tags ?? [];
                if (!existing.includes(clean)) {
                  await onSaveTags(id, [...existing, clean]);
                }
              }
              triggerHaptic('success');
              setBatchTagDraft('');
              setBatchTagOpen(false);
              setSelectMode(false);
              setSelectedIds(new Set());
            }}
            className="nx-popover-enter nx-surface-card w-full max-w-sm rounded-[var(--nx-radius)] p-5 shadow-xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--nx-border)] pb-2.5">
              <h2 className="text-sm font-semibold text-[var(--nx-text)]">
                Add tag to {selectedIds.size} notes
              </h2>
              <button
                type="button"
                onClick={() => setBatchTagOpen(false)}
                aria-label="Close"
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-md text-[var(--nx-text-muted)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <input
              type="text"
              value={batchTagDraft}
              onChange={(e) => setBatchTagDraft(e.target.value)}
              placeholder="Tag name (e.g. archive)…"
              autoFocus
              className="min-h-[44px] w-full rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-sm text-[var(--nx-text)] focus:border-[var(--nx-accent)] focus:outline-none"
            />
            <button
              type="submit"
              disabled={!batchTagDraft.trim()}
              className="nx-press min-h-[44px] w-full rounded-md bg-[var(--nx-accent)] text-sm font-semibold text-[var(--nx-accent-contrast)] disabled:opacity-40 cursor-pointer"
            >
              Apply tag
            </button>
          </form>
        </div>
      )}

      {/* Folder & Tag Modals */}
      {folderModalNote && (
        <FolderPickerModal
          note={folderModalNote}
          folders={folders}
          onClose={() => setFolderModalNoteId(null)}
          onAssignFolder={onAssignFolder}
          onCreateFolder={onCreateFolder}
        />
      )}
      {tagModalNote && (
        <TagEditorModal
          note={tagModalNote}
          allTags={allTags}
          onClose={() => setTagModalNoteId(null)}
          onSaveTags={onSaveTags}
        />
      )}
      {manageFoldersOpen && (
        <ManageFoldersModal
          folders={folders}
          onClose={() => setManageFoldersOpen(false)}
          onCreateFolder={onCreateFolder}
          onDeleteFolder={async (fid) => {
            await onDeleteFolder(fid);
            if (activeFolderFilter === fid) setActiveFolderFilter('__all__');
          }}
        />
      )}
    </div>
  );
};
