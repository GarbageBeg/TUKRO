import React, { useMemo, useState } from 'react';
import {
  CalendarDays,
  FileText,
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
  onToggleView: (mode: 'cards' | 'list') => void;
  onOpenSettings: () => void;
}

function shadowStyle(level: 'none' | 'soft' | 'lifted', isDark: boolean): string {
  if (level === 'none') return 'none';
  if (level === 'soft') {
    return isDark
      ? '0 2px 10px rgba(0,0,0,0.28)'
      : '0 2px 10px rgba(31,30,27,0.06)';
  }
  return isDark
    ? '0 8px 24px rgba(0,0,0,0.42)'
    : '0 8px 24px rgba(31,30,27,0.10)';
}

interface NoteItemProps {
  note: NoteDocument;
  viewMode: 'cards' | 'list';
  settings: AppSettings;
  isDark: boolean;
  onOpen: (id: string) => void;
  onDelete: (id: string) => void;
}

const NoteCardOrRow: React.FC<NoteItemProps> = ({
  note,
  viewMode,
  settings,
  isDark,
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
      className="nx-item-enter nx-transition group relative overflow-hidden border border-[var(--nx-border)] bg-[var(--nx-surface)] hover:border-[var(--nx-accent)] focus-within:border-[var(--nx-accent)]"
      style={{
        borderRadius: opts.cornerRadius,
        boxShadow: shadowStyle(opts.shadow, isDark),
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
                'linear-gradient(to top, rgba(18,18,16,0.82), rgba(18,18,16,0.45))',
            }}
          />
        </>
      )}

      <div
        className={`relative z-10 flex ${
          viewMode === 'cards'
            ? 'h-full flex-col justify-between gap-3'
            : 'flex-row items-center justify-between gap-4'
        }`}
        style={{ padding: cardPad }}
      >
        <button
          type="button"
          onClick={() => onOpen(note.id)}
          className={`flex min-w-0 flex-1 select-none text-left cursor-pointer ${
            viewMode === 'cards' ? 'flex-col gap-2.5' : 'flex-row items-center gap-3.5'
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
              <span aria-hidden="true">·</span>
              <span>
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
                className="min-h-[44px] rounded-md bg-red-600 px-3 py-2 text-xs font-medium text-white hover:bg-red-700 whitespace-nowrap cursor-pointer"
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
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-md text-[var(--nx-text-muted)] hover:bg-black/10 cursor-pointer"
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
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-md opacity-75 hover:opacity-100 hover:bg-black/10 transition-opacity cursor-pointer"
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
  useBackHandler(searchOpen, () => {
    setSearchOpen(false);
    setQuery('');
  });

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
      return { regularNotes: filteredNotes, dailyGroups: [] as { monthKey: string; notes: NoteDocument[] }[] };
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

  const estimatedRowHeight =
    settings.list.rowDensity === 'compact'
      ? 62
      : settings.list.rowDensity === 'spacious'
        ? 92
        : 76;

  const visibleToolbar = useMemo(
    () =>
      settings.toolbarHome.order.filter(
        (id) => !settings.toolbarHome.hidden.includes(id),
      ),
    [settings.toolbarHome],
  );

  const renderToolbarItem = (id: HomeToolbarItemId) => {
    switch (id) {
      case 'newNote':
        return (
          <button
            key={id}
            type="button"
            onClick={onCreateNote}
            className="nx-transition inline-flex min-h-[44px] items-center gap-2 rounded-[var(--nx-radius)] bg-[var(--nx-accent)] px-4 py-2 text-sm font-medium text-[var(--nx-accent-contrast)] hover:opacity-92 whitespace-nowrap shrink-0 cursor-pointer select-none"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            New note
          </button>
        );
      case 'daily':
        return (
          <button
            key={id}
            type="button"
            onClick={onOpenDaily}
            className="nx-transition inline-flex min-h-[44px] items-center gap-2 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] px-3.5 py-2 text-sm font-medium text-[var(--nx-text)] hover:border-[var(--nx-accent)] hover:text-[var(--nx-accent)] whitespace-nowrap shrink-0 cursor-pointer select-none"
          >
            <CalendarDays className="h-4 w-4" aria-hidden="true" />
            Daily
          </button>
        );
      case 'viewToggle':
        return (
          <div
            key={id}
            className="inline-flex min-h-[44px] items-center rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-1 shrink-0 select-none"
            role="group"
            aria-label="Home screen view"
          >
            <button
              type="button"
              onClick={() => onToggleView('cards')}
              aria-pressed={settings.homeView === 'cards'}
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-[calc(var(--nx-radius)-4px)] px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer nx-transition ${
                settings.homeView === 'cards'
                  ? 'bg-[var(--nx-surface-alt)] text-[var(--nx-text)]'
                  : 'text-[var(--nx-text-muted)] hover:text-[var(--nx-text)]'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
              Cards
            </button>
            <button
              type="button"
              onClick={() => onToggleView('list')}
              aria-pressed={settings.homeView === 'list'}
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-[calc(var(--nx-radius)-4px)] px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer nx-transition ${
                settings.homeView === 'list'
                  ? 'bg-[var(--nx-surface-alt)] text-[var(--nx-text)]'
                  : 'text-[var(--nx-text-muted)] hover:text-[var(--nx-text)]'
              }`}
            >
              <List className="h-3.5 w-3.5" aria-hidden="true" />
              List
            </button>
          </div>
        );
      case 'search':
        return (
          <button
            key={id}
            type="button"
            onClick={() => setSearchOpen((v) => !v)}
            aria-label="Search notes"
            aria-expanded={searchOpen}
            className={`nx-transition inline-flex min-h-[44px] items-center gap-2 rounded-[var(--nx-radius)] border px-3.5 py-2 text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer select-none ${
              searchOpen
                ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                : 'border-[var(--nx-border)] bg-[var(--nx-surface)] text-[var(--nx-text)] hover:border-[var(--nx-accent)]'
            }`}
          >
            <Search className="h-4 w-4" aria-hidden="true" />
            Search
          </button>
        );
      case 'settings':
        return (
          <button
            key={id}
            type="button"
            onClick={onOpenSettings}
            className="nx-transition inline-flex min-h-[44px] items-center gap-2 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] px-3.5 py-2 text-sm font-medium text-[var(--nx-text)] hover:border-[var(--nx-accent)] whitespace-nowrap shrink-0 cursor-pointer select-none"
          >
            <Settings className="h-4 w-4" aria-hidden="true" />
            Settings
          </button>
        );
      default:
        return null;
    }
  };

  const renderNoteCollection = (list: NoteDocument[]) => {
    if (settings.homeView === 'list') {
      return (
        <VirtualList
          items={list}
          estimateRowHeight={estimatedRowHeight}
          gap={settings.list.spacing}
          keyExtractor={(n) => n.id}
          renderRow={(n) => (
            <NoteCardOrRow
              note={n}
              viewMode="list"
              settings={settings}
              isDark={activeTheme.isDark}
              onOpen={onOpenNote}
              onDelete={onDeleteNote}
            />
          )}
        />
      );
    }

    // Card view: chunk into virtualized rows for huge libraries
    const useChunking = list.length >= 48;
    if (!useChunking) {
      return (
        <div
          className={`grid ${cardGridCols}`}
          style={{ gap: settings.cards.spacing }}
        >
          {list.map((n) => (
            <NoteCardOrRow
              key={n.id}
              note={n}
              viewMode="cards"
              settings={settings}
              isDark={activeTheme.isDark}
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
      <VirtualList
        items={rows}
        estimateRowHeight={settings.cards.size === 'large' ? 240 : settings.cards.size === 'compact' ? 160 : 196}
        gap={settings.cards.spacing}
        keyExtractor={(r, idx) => r[0]?.id ?? `row-${idx}`}
        renderRow={(row) => (
          <div
            className="grid h-full"
            style={{
              gridTemplateColumns: `repeat(${colCount}, minmax(0, 1fr))`,
              gap: settings.cards.spacing,
            }}
          >
            {row.map((n) => (
              <NoteCardOrRow
                key={n.id}
                note={n}
                viewMode="cards"
                settings={settings}
                isDark={activeTheme.isDark}
                onOpen={onOpenNote}
                onDelete={onDeleteNote}
              />
            ))}
          </div>
        )}
      />
    );
  };

  return (
    <div className="nx-view-enter mx-auto w-full max-w-6xl px-4 pb-16 pt-4 sm:px-6 lg:px-8">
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
        <figure className="mt-6 border-b border-[var(--nx-border)] pb-5">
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

      {/* Customizable Home Toolbar */}
      <div className="mt-5 flex flex-wrap items-center gap-2.5">
        {visibleToolbar.map(renderToolbarItem)}
        <PWAInstallButton />
      </div>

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
                className="absolute right-0 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-md text-[var(--nx-text-muted)] hover:text-[var(--nx-text)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </label>
        </div>
      )}

      {/* First-run Daily Mode Choice (when unset: "let the user choose") */}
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
              className="min-h-[44px] rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface-alt)] px-4 py-2 text-xs font-medium text-[var(--nx-text)] hover:border-[var(--nx-accent)] whitespace-nowrap cursor-pointer"
            >
              Daily box mode
            </button>
            <button
              type="button"
              onClick={() => onChooseDailyMode('note')}
              className="min-h-[44px] rounded-[var(--nx-radius)] bg-[var(--nx-accent)] px-4 py-2 text-xs font-medium text-[var(--nx-accent-contrast)] hover:opacity-92 whitespace-nowrap cursor-pointer"
            >
              Daily note mode
            </button>
          </div>
        </section>
      )}

      {/* Quiet metadata count */}
      <div className="mt-7 mb-3 flex items-center justify-between text-xs text-[var(--nx-text-muted)] tabular-nums">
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
              className="mt-5 min-h-[44px] rounded-[var(--nx-radius)] border border-[var(--nx-border)] px-4 py-2 text-sm font-medium text-[var(--nx-text)] hover:border-[var(--nx-accent)] cursor-pointer"
            >
              Clear search
            </button>
          ) : (
            <button
              type="button"
              onClick={onCreateNote}
              className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-[var(--nx-radius)] bg-[var(--nx-accent)] px-4 py-2 text-sm font-medium text-[var(--nx-accent-contrast)] cursor-pointer"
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
  );
};
