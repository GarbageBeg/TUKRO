import React, { useMemo, useState } from 'react';
import {
  CalendarDays,
  Check,
  ChevronDown,
  FileText,
  Images,
  LayoutGrid,
  List,
  Plus,
  Search,
  Settings,
  Trash2,
  X,
} from 'lucide-react';
import type { NoteDocument } from '../types/document';
import type {
  AppSettings,
  CustomFontRecord,
  HomeToolbarItemId,
  HomeViewMode,
  QuoteItem,
  ThemeDefinition,
} from '../types/settings';
import { useBackHandler } from '../core/backStack';
import { resolveFontStack } from '../core/constants';
import { formatMonthHeading, formatShortDate, getMonthKey } from '../core/dates';
import { extractFirstImageBlobId, extractNotePreview } from '../core/db';
import { useMediaBlobUrl } from '../core/imageUtils';
import { PWAInstallButton } from './PWAInstallButton';
import { VirtualList } from './VirtualList';

interface HomeScreenProps {
  notes: NoteDocument[];
  settings: AppSettings;
  activeTheme: ThemeDefinition;
  customFonts: CustomFontRecord[];
  dailyQuote: QuoteItem | null;
  onCreateNote: () => void;
  onOpenNote: (noteId: string) => void;
  onDeleteNote: (noteId: string) => void;
  onOpenDaily: () => void;
  onChooseDailyMode: (mode: 'box' | 'note') => void;
  onToggleView: (mode: HomeViewMode) => void;
  onOpenSettings: () => void;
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
  viewMode: 'cards' | 'list';
  settings: AppSettings;
  isDark: boolean;
  index: number;
  onOpen: (id: string) => void;
  onDelete: (id: string) => void;
}

const NoteCardOrRow: React.FC<NoteItemProps> = ({
  note,
  viewMode,
  settings,
  isDark,
  index,
  onOpen,
  onDelete,
}) => {
  const [confirmDelete, setConfirmDelete] = useState(false);
  useBackHandler(confirmDelete, () => setConfirmDelete(false));
  const opts = viewMode === 'cards' ? settings.cards : settings.list;
  const thumbBlobId = opts.showThumbnail ? extractFirstImageBlobId(note) : undefined;
  const thumbUrl = useMediaBlobUrl(thumbBlobId);
  const wallpaperUrl = useMediaBlobUrl(opts.useWallpaperBackground ? note.wallpaper : undefined);
  const preview = opts.showPreview ? extractNotePreview(note, viewMode === 'cards' ? 120 : 95) : '';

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

  return (
    <article
      className="nx-item-enter nx-press nx-card-lift group relative overflow-hidden border border-[var(--nx-border)] bg-[var(--nx-surface)] focus-within:border-[var(--nx-accent)]"
      style={{
        borderRadius: opts.cornerRadius,
        boxShadow: shadowStyle(opts.shadow, isDark),
        animationDelay: `${Math.min(index, 10) * 24}ms`,
      }}
    >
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

      <div
        className={`relative z-10 flex ${
          viewMode === 'cards'
            ? 'h-full flex-col justify-between gap-3'
            : 'flex-row items-center justify-between gap-3'
        }`}
        style={{ padding: cardPad }}
      >
        <button
          type="button"
          onClick={() => onOpen(note.id)}
          className={`flex min-h-[44px] min-w-0 flex-1 select-none text-left cursor-pointer ${
            viewMode === 'cards' ? 'flex-col gap-2.5' : 'flex-row items-center gap-3'
          }`}
          style={{ color: textColor }}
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
              <h3
                className={`truncate font-semibold tracking-tight ${
                  viewMode === 'cards' && settings.cards.size === 'large'
                    ? 'text-lg'
                    : 'text-[15px]'
                }`}
              >
                {note.title || 'Untitled note'}
              </h3>
            )}

            {opts.showPreview && preview && (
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
          </div>
        </button>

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

          {confirmDelete ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete(note.id);
                }}
                className="min-h-[44px] rounded-md bg-red-600 px-3 py-2 text-xs font-medium text-white whitespace-nowrap cursor-pointer"
              >
                Delete
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setConfirmDelete(false);
                }}
                aria-label="Cancel delete"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-md cursor-pointer"
                style={{ color: mutedColor }}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setConfirmDelete(true);
              }}
              aria-label={`Delete ${note.title || 'note'}`}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-md opacity-80 active:opacity-100 cursor-pointer"
              style={{ color: mutedColor }}
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </article>
  );
};

interface GalleryTileProps {
  note: NoteDocument;
  settings: AppSettings;
  isDark: boolean;
  index: number;
  onOpen: (id: string) => void;
  onDelete: (id: string) => void;
}

const NoteGalleryTile: React.FC<GalleryTileProps> = ({
  note,
  settings,
  isDark,
  index,
  onOpen,
  onDelete,
}) => {
  const [confirmDelete, setConfirmDelete] = useState(false);
  useBackHandler(confirmDelete, () => setConfirmDelete(false));

  const g = settings.gallery;
  const firstContentImage = note.blocks.find(
    (b) => (b.type === 'image' && b.blobId) || (b.type === 'poster' && b.imageBlobId),
  );
  const effectiveMediaBlobId = g.useWallpaperBackground
    ? extractFirstImageBlobId(note)
    : firstContentImage?.type === 'image'
      ? firstContentImage.blobId
      : firstContentImage?.type === 'poster'
        ? firstContentImage.imageBlobId
        : undefined;
  const mediaUrl = useMediaBlobUrl(effectiveMediaBlobId);
  const preview = useMemo(() => extractNotePreview(note, 90), [note]);

  const aspectClass =
    g.aspectRatio === 'square'
      ? 'aspect-square'
      : g.aspectRatio === 'landscape'
        ? 'aspect-[4/3]'
        : g.aspectRatio === 'tall'
          ? 'aspect-[4/5]'
          : 'aspect-[3/4]';

  const hasImage = Boolean(mediaUrl);

  return (
    <article
      className="nx-item-enter nx-press nx-card-lift relative flex flex-col overflow-hidden border border-[var(--nx-border)] bg-[var(--nx-surface)] focus-within:border-[var(--nx-accent)]"
      style={{
        borderRadius: g.cornerRadius,
        boxShadow: shadowStyle(g.shadow, isDark),
        animationDelay: `${Math.min(index, 12) * 24}ms`,
      }}
    >
      {/* Visual Tile Area (tapping opens the note) */}
      <div className={`relative w-full overflow-hidden bg-[var(--nx-surface-alt)] ${aspectClass}`}>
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
              <div className="min-w-0 pr-9">
                <h3
                  className="line-clamp-3 text-base font-semibold leading-snug tracking-tight text-[var(--nx-text)]"
                  style={{ fontFamily: 'var(--nx-font-display)' }}
                >
                  {note.title || 'Untitled note'}
                </h3>
                {preview && (
                  <p className="mt-2 line-clamp-4 text-xs leading-relaxed text-[var(--nx-text-muted)]">
                    {preview}
                  </p>
                )}
              </div>
              {g.captionPlacement !== 'overlay' && g.showDate && (
                <span className="text-[11px] tabular-nums text-[var(--nx-text-muted)]">
                  {formatShortDate(note.updatedAt)}
                </span>
              )}
            </div>
          )}

          {/* Overlay caption */}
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
                <h3 className="truncate text-sm font-semibold tracking-tight text-white">
                  {note.title || 'Untitled note'}
                </h3>
              )}
              {g.showPreview && preview && hasImage && (
                <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-white/85">
                  {preview}
                </p>
              )}
              {g.showDate && (
                <p
                  className={`mt-0.5 text-[11px] tabular-nums ${
                    hasImage ? 'text-white/80' : 'text-[var(--nx-text-muted)]'
                  }`}
                >
                  {formatShortDate(note.updatedAt)}
                </p>
              )}
            </div>
          )}
        </button>

        {/* Delete action (isolated corner target >=44x44px) */}
        <div className="absolute right-1.5 top-1.5 z-10 flex items-center gap-1">
          {confirmDelete ? (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete(note.id);
                }}
                className="min-h-[44px] rounded-md bg-red-600 px-3 text-xs font-medium text-white shadow-sm cursor-pointer"
              >
                Delete
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setConfirmDelete(false);
                }}
                aria-label="Cancel delete"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-md bg-black/65 text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setConfirmDelete(true);
              }}
              aria-label={`Delete ${note.title || 'note'}`}
              className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full cursor-pointer ${
                hasImage
                  ? 'bg-black/48 text-white'
                  : 'bg-[var(--nx-bg)]/85 text-[var(--nx-text-muted)]'
              }`}
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Caption below tile */}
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
          {g.showDate && (
            <span className="mt-1 text-[11px] tabular-nums text-[var(--nx-text-muted)]">
              {formatShortDate(note.updatedAt)}
            </span>
          )}
        </button>
      )}
    </article>
  );
};

export const HomeScreen: React.FC<HomeScreenProps> = ({
  notes,
  settings,
  activeTheme,
  customFonts,
  dailyQuote,
  onCreateNote,
  onOpenNote,
  onDeleteNote,
  onOpenDaily,
  onChooseDailyMode,
  onToggleView,
  onOpenSettings,
}) => {
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [viewMenuOpen, setViewMenuOpen] = useState(false);
  const [viewMenuPos, setViewMenuPos] = useState<{ top?: number; bottom?: number; left?: number; right?: number }>({});
  const viewBtnRef = React.useRef<HTMLButtonElement>(null);

  useBackHandler(searchOpen, () => {
    setSearchOpen(false);
    setQuery('');
  });
  useBackHandler(viewMenuOpen, () => setViewMenuOpen(false));

  const dockPos = settings.homeToolbarPosition ?? 'top';
  const isSide = dockPos === 'left' || dockPos === 'right';
  const isBottom = dockPos === 'bottom';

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

  const handleBottomWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      e.currentTarget.scrollLeft += e.deltaY;
    }
  };

  const filteredNotes = useMemo(() => {
    const q = query.trim().toLowerCase();
    const sorted = [...notes].sort((a, b) => b.updatedAt - a.updatedAt);
    if (!q) return sorted;
    return sorted.filter((n) => {
      if (n.title.toLowerCase().includes(q)) return true;
      return extractNotePreview(n, 400).toLowerCase().includes(q);
    });
  }, [notes, query]);

  // Separate daily notes grouped by month when daily note mode is active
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
      ? 68
      : settings.list.rowDensity === 'spacious'
        ? 98
        : 82;

  const visibleToolbar = useMemo(
    () =>
      settings.toolbarHome.order.filter(
        (id) => !settings.toolbarHome.hidden.includes(id),
      ),
    [settings.toolbarHome],
  );

  const renderToolbarItem = (id: HomeToolbarItemId) => {
    const compactLabelCls = isSide
      ? 'text-[10px] leading-tight tracking-tight'
      : isBottom
        ? 'text-[11px] leading-tight sm:text-sm'
        : 'text-sm';

    const btnBase = isSide
      ? 'nx-press flex min-h-[48px] w-full flex-col items-center justify-center gap-0.5 rounded-[var(--nx-radius)] px-1 py-1.5 font-medium cursor-pointer select-none'
      : isBottom
        ? 'nx-press flex min-h-[48px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-[var(--nx-radius)] px-3 py-1.5 font-medium whitespace-nowrap cursor-pointer select-none sm:flex-row sm:gap-2 sm:px-3.5'
        : 'nx-press inline-flex min-h-[44px] items-center gap-2 rounded-[var(--nx-radius)] px-3.5 py-2 font-medium whitespace-nowrap shrink-0 cursor-pointer select-none';

    switch (id) {
      case 'newNote':
        return (
          <button
            key={id}
            type="button"
            onClick={onCreateNote}
            aria-label="New note"
            className={`${btnBase} bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)]`}
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className={compactLabelCls}>{isSide ? 'New' : 'New note'}</span>
          </button>
        );
      case 'daily':
        return (
          <button
            key={id}
            type="button"
            onClick={onOpenDaily}
            aria-label="Daily"
            className={`${btnBase} border border-[var(--nx-border)] bg-[var(--nx-surface)] text-[var(--nx-text)]`}
          >
            <CalendarDays className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className={compactLabelCls}>Daily</span>
          </button>
        );
      case 'viewToggle': {
        const viewMeta: Record<HomeViewMode, { label: string; short: string; Icon: React.ComponentType<{ className?: string }> }> = {
          cards: { label: 'Cards', short: 'Cards', Icon: LayoutGrid },
          list: { label: 'List', short: 'List', Icon: List },
          gallery: { label: 'Gallery', short: 'Gallery', Icon: Images },
        };
        const current = viewMeta[settings.homeView] ?? viewMeta.cards;
        const CurrentIcon = current.Icon;
        return (
          <button
            key={id}
            ref={viewBtnRef}
            type="button"
            onClick={openViewMenu}
            aria-haspopup="menu"
            aria-expanded={viewMenuOpen}
            aria-label={`View mode: ${current.label}. Tap to switch`}
            className={`${btnBase} border ${
              viewMenuOpen
                ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                : 'border-[var(--nx-border)] bg-[var(--nx-surface)] text-[var(--nx-text)]'
            }`}
          >
            <CurrentIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className={`inline-flex items-center gap-0.5 ${compactLabelCls}`}>
              {isSide ? current.short.slice(0, 4) : current.label}
              {!isSide && (
                <ChevronDown
                  className={`h-3.5 w-3.5 shrink-0 nx-transition ${viewMenuOpen ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
              )}
            </span>
          </button>
        );
      }
      case 'search':
        return (
          <button
            key={id}
            type="button"
            onClick={() => setSearchOpen((v) => !v)}
            aria-label="Search notes"
            aria-expanded={searchOpen}
            className={`${btnBase} border ${
              searchOpen
                ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                : 'border-[var(--nx-border)] bg-[var(--nx-surface)] text-[var(--nx-text)]'
            }`}
          >
            <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className={compactLabelCls}>Search</span>
          </button>
        );
      case 'settings':
        return (
          <button
            key={id}
            type="button"
            onClick={onOpenSettings}
            aria-label="Settings"
            className={`${btnBase} border border-[var(--nx-border)] bg-[var(--nx-surface)] text-[var(--nx-text)]`}
          >
            <Settings className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className={compactLabelCls}>{isSide ? 'Prefs' : 'Settings'}</span>
          </button>
        );
      default:
        return null;
    }
  };

  const renderNoteCollection = (list: NoteDocument[]) => {
    if (settings.homeView === 'gallery') {
      return (
        <div
          key="gallery-view"
          className={`nx-view-enter grid ${galleryGridCols}`}
          style={{ gap: settings.gallery.spacing }}
        >
          {list.map((n, idx) => (
            <NoteGalleryTile
              key={n.id}
              note={n}
              settings={settings}
              isDark={activeTheme.isDark}
              index={idx}
              onOpen={onOpenNote}
              onDelete={onDeleteNote}
            />
          ))}
        </div>
      );
    }

    if (settings.homeView === 'list') {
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
                viewMode="list"
                settings={settings}
                isDark={activeTheme.isDark}
                index={idx}
                onOpen={onOpenNote}
                onDelete={onDeleteNote}
              />
            )}
          />
        </div>
      );
    }

    // Card view: chunk into virtualized rows for huge libraries
    const useChunking = list.length >= 48;
    if (!useChunking) {
      return (
        <div
          key="cards-view"
          className={`nx-view-enter grid ${cardGridCols}`}
          style={{ gap: settings.cards.spacing }}
        >
          {list.map((n, idx) => (
            <NoteCardOrRow
              key={n.id}
              note={n}
              viewMode="cards"
              settings={settings}
              isDark={activeTheme.isDark}
              index={idx}
              onOpen={onOpenNote}
              onDelete={onDeleteNote}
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
                  viewMode="cards"
                  settings={settings}
                  isDark={activeTheme.isDark}
                  index={rowIdx * colCount + colIdx}
                  onOpen={onOpenNote}
                  onDelete={onDeleteNote}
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

  return (
    <div className="relative min-h-[100dvh]">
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
              {settings.titleBar.text || 'NOTESxFAST'}
            </h1>
          </header>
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

        {/* Top Home Toolbar (when position === 'top') */}
        {dockPos === 'top' && (
          <div className="nx-dock-enter mt-5 flex flex-wrap items-center gap-2.5">
            {visibleToolbar.map(renderToolbarItem)}
            <PWAInstallButton />
          </div>
        )}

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
                placeholder="Search titles and note text…"
                autoFocus
                className="w-full min-h-[44px] rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] pl-10 pr-10 text-sm text-[var(--nx-text)] placeholder:text-[var(--nx-text-muted)] focus:border-[var(--nx-accent)] focus:outline-none"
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
            className="nx-popover-enter mt-6 flex flex-col gap-3 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-4 sm:flex-row sm:items-center sm:justify-between"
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

        {/* Quiet metadata count */}
        <div className="mt-6 mb-3 flex items-center justify-between text-xs text-[var(--nx-text-muted)] tabular-nums">
          <span>
            {filteredNotes.length} {filteredNotes.length === 1 ? 'note' : 'notes'}
            {query ? ` matching “${query}”` : ''}
          </span>
          <span aria-hidden="true">Stored locally</span>
        </div>

        {/* Empty States */}
        {filteredNotes.length === 0 ? (
          <div className="mt-4 flex flex-col items-center justify-center rounded-[var(--nx-radius)] border border-dashed border-[var(--nx-border)] bg-[var(--nx-surface)] px-6 py-16 text-center">
            <FileText className="h-8 w-8 text-[var(--nx-text-muted)]" aria-hidden="true" />
            <h2 className="mt-3 text-base font-semibold text-[var(--nx-text)]">
              {query ? 'No matching notes' : 'Your notebook is empty'}
            </h2>
            <p className="mt-1 max-w-sm text-sm text-[var(--nx-text-muted)]">
              {query
                ? 'Try a different keyword or clear the search box.'
                : 'Create your first note to start writing privately offline.'}
            </p>
            {query ? (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="nx-press mt-5 min-h-[44px] rounded-[var(--nx-radius)] border border-[var(--nx-border)] px-4 py-2 text-sm font-medium text-[var(--nx-text)] cursor-pointer"
              >
                Clear search
              </button>
            ) : (
              <button
                type="button"
                onClick={onCreateNote}
                className="nx-press mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-[var(--nx-radius)] bg-[var(--nx-accent)] px-4 py-2 text-sm font-medium text-[var(--nx-accent-contrast)] cursor-pointer"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Create note
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-8">
            {/* Month-grouped Daily Notes */}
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

            {/* General Notes */}
            {regularNotes.length > 0 && (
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
                {renderNoteCollection(regularNotes)}
              </section>
            )}
          </div>
        )}
      </div>

      {/* Bottom Dock (when position === 'bottom') */}
      {isBottom && (
        <nav
          aria-label="Home screen actions"
          className="nx-dock-enter fixed inset-x-0 bottom-0 z-30 w-full border-t border-[var(--nx-border)] bg-[var(--nx-bg)] pt-2 shadow-[0_-4px_20px_rgba(0,0,0,0.06)]"
          style={{ paddingBottom: 'max(var(--safe-bottom), 10px)' }}
        >
          <div
            className="nx-scroll-x"
            onWheel={handleBottomWheel}
            onScroll={() => {
              if (viewMenuOpen) setViewMenuOpen(false);
            }}
          >
            <div className="mx-auto flex w-max items-center justify-start gap-2 px-3">
              {visibleToolbar.map(renderToolbarItem)}
              <PWAInstallButton />
            </div>
          </div>
        </nav>
      )}

      {/* Side Rail (when position === 'left' or 'right') */}
      {isSide && (
        <nav
          aria-label="Home screen actions"
          className={`nx-dock-enter fixed top-0 bottom-0 z-30 flex w-[68px] flex-col items-center gap-2 overflow-y-auto border-[var(--nx-border)] bg-[var(--nx-bg)] px-1.5 sm:w-[84px] sm:px-2 ${
            dockPos === 'left' ? 'left-0 border-r' : 'right-0 border-l'
          }`}
          style={{
            paddingTop: 'max(var(--safe-top), 14px)',
            paddingBottom: 'max(var(--safe-bottom), 14px)',
            paddingLeft: dockPos === 'left' ? 'max(var(--safe-left), 6px)' : undefined,
            paddingRight: dockPos === 'right' ? 'max(var(--safe-right), 6px)' : undefined,
          }}
        >
          {visibleToolbar.map(renderToolbarItem)}
        </nav>
      )}

      {/* Expandable View Mode Menu (rendered outside overflow scrollers so never clipped) */}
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
            className="nx-popover-enter fixed z-50 w-[168px] rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-1.5 shadow-xl"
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
    </div>
  );
};
