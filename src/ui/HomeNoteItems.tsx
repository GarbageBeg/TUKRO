import React, { useMemo } from 'react';
import { Check, FileText, Lock, Pin } from 'lucide-react';
import type { NoteDocument } from '../types/document';
import type { AppSettings, SwipeActionId } from '../types/settings';
import { useMediaBlobUrl } from '../storage/backup';
import {
  collectNoteAllTags,
  extractFirstImageBlobId,
  extractNotePreview,
} from '../storage/db';
import { SwipeableNoteItem } from './SwipeableNoteItem';
import { formatShortDate, useLongPress } from './utils';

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

export interface NoteItemProps {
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

export const NoteCardOrRow: React.FC<NoteItemProps> = ({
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
  const isMinimalFocus = Boolean(settings.homeCustomization?.minimalFocus);
  const opts = viewMode === 'cards' ? settings.cards : settings.list;
  const thumbBlobId =
    !isLockedMasked && !isMinimalFocus && opts.showThumbnail
      ? extractFirstImageBlobId(note)
      : undefined;
  const thumbUrl = useMediaBlobUrl(thumbBlobId);
  const wallpaperUrl = useMediaBlobUrl(
    !isLockedMasked && !isMinimalFocus && opts.useWallpaperBackground ? note.wallpaper : undefined,
  );
  const preview = isLockedMasked
    ? 'Protected note · Tap to unlock with PIN'
    : !isMinimalFocus && opts.showPreview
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
  const metaParts = isMinimalFocus
    ? []
    : [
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
                    style={{ fontFamily: 'var(--nx-font-note-title, var(--nx-font-display))' }}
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

export interface GalleryTileProps {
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

export const NoteGalleryTile: React.FC<GalleryTileProps> = ({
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
                      style={{ fontFamily: 'var(--nx-font-note-title, var(--nx-font-display))' }}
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
                    <h3
                      className="truncate text-sm font-semibold tracking-tight text-white"
                      style={{ fontFamily: 'var(--nx-font-note-title, var(--nx-font-display))' }}
                    >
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
            <h3
              className="w-full truncate text-sm font-semibold tracking-tight text-[var(--nx-text)]"
              style={{ fontFamily: 'var(--nx-font-note-title, var(--nx-font-display))' }}
            >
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
