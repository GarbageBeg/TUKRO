import React, { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  BookmarkPlus,
  FileDown,
  Folder,
  History,
  Keyboard,
  Lock,
  Maximize2,
  Minimize2,
  Pencil,
  SlidersHorizontal,
  Tag,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import type {
  BoxBlock,
  ImageBlock,
  NoteDocument,
  ReaderTypographyConfig,
} from '../types/document';
import type {
  AddonRecord,
  ExtensionPermission,
  MarkdownTemplateDef,
  ThemeDefinition,
  WallpaperAnimationId,
  WallpaperEffectsConfig,
} from '../types/settings';
import { useMediaBlobUrl } from '../storage/backup';
import { WALLPAPER_ANIMATION_OPTIONS } from '../animations/wallpapers';
import { SandboxedWidgetFrame } from '../extensions/SandboxedWidgetFrame';
import { EXTENSION_PERMISSION_META } from '../ui/surfaces';
import { triggerHaptic, useLongPress } from '../ui/utils';
import { ResizableBox } from './ResizableBox';
import { buildPosterTextureStyle } from './gridAndExport';

export function hasUnapprovedPermissions(addon: AddonRecord): boolean {
  const approved = new Set(addon.approvedPermissions ?? []);
  return (addon.requestedPermissions ?? []).some((p) => !approved.has(p));
}

export const AdaptiveBoxTextarea: React.FC<{
  value: string;
  placeholder: string;
  ariaLabel: string;
  fontFamily: string;
  onChange: (nextText: string) => void;
}> = ({ value, placeholder, ariaLabel, fontFamily, onChange }) => {
  const ref = useRef<HTMLTextAreaElement>(null);

  const syncHeight = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(el.scrollHeight, 56)}px`;
  }, []);

  useLayoutEffect(() => {
    syncHeight();
  }, [value, fontFamily, syncHeight]);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => syncHeight());
    ro.observe(el);
    return () => ro.disconnect();
  }, [syncHeight]);

  return (
    <textarea
      ref={ref}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      rows={1}
      placeholder={placeholder}
      aria-label={ariaLabel}
      className="mt-1.5 w-full resize-none overflow-hidden border-0 bg-transparent text-sm leading-relaxed outline-none"
      style={{
        fontFamily,
        color: 'inherit',
        minHeight: 56,
      }}
    />
  );
};

export const ImageBlockView: React.FC<{
  block: ImageBlock;
  readOnly: boolean;
  onChange: (updated: ImageBlock) => void;
  onOpenLightbox?: () => void;
}> = ({ block, readOnly, onChange, onOpenLightbox }) => {
  const url = useMediaBlobUrl(block.blobId);
  return (
    <figure className="nx-item-enter nx-surface-card overflow-hidden rounded-[var(--nx-radius)]">
      {url ? (
        <img
          src={url}
          alt={block.alt || 'Inserted image'}
          onClick={
            readOnly && onOpenLightbox
              ? () => {
                  triggerHaptic('tap');
                  onOpenLightbox();
                }
              : undefined
          }
          className={`max-h-[560px] w-full object-contain bg-[var(--nx-surface-alt)]/50 ${
            readOnly && onOpenLightbox ? 'cursor-zoom-in' : ''
          }`}
        />
      ) : (
        <div className="flex h-40 items-center justify-center bg-[var(--nx-surface-alt)]/50 text-sm text-[var(--nx-text-muted)]">
          Image missing from local storage
        </div>
      )}
      {(block.caption || !readOnly) && (
        <figcaption className="border-t border-[var(--nx-border)] px-3 py-2">
          {readOnly ? (
            <p className="text-xs text-[var(--nx-text-muted)]">{block.caption}</p>
          ) : (
            <input
              type="text"
              value={block.caption ?? ''}
              onChange={(e) => onChange({ ...block, caption: e.target.value })}
              placeholder="Add a caption (optional)…"
              className="w-full border-0 bg-transparent text-xs text-[var(--nx-text-muted)] placeholder:text-[var(--nx-text-muted)]/70 outline-none"
            />
          )}
        </figcaption>
      )}
    </figure>
  );
};

export const BoxCardBlock: React.FC<{
  block: BoxBlock;
  readOnly: boolean;
  inGrid: boolean;
  fontFamily: string;
  onChangeText: (nextText: string) => void;
  onOpenFullScreen: () => void;
  onOpenLightbox?: () => void;
}> = ({
  block,
  readOnly,
  inGrid,
  fontFamily,
  onChangeText,
  onOpenFullScreen,
  onOpenLightbox,
}) => {
  const longPress = useLongPress({
    enabled: !readOnly,
    onLongPress: onOpenFullScreen,
  });
  const customTextureUrl = useMediaBlobUrl(
    block.textureId === 'custom' ? block.customTextureBlobId : undefined,
  );
  const boxTextureStyle = buildPosterTextureStyle(
    {
      textureId: block.textureId,
      customTextureUrl,
      opacity: block.textureOpacity,
      scale: block.textureScale,
      blend: block.textureBlend,
      target: 'panel',
    },
    'panel',
  );

  const hex = block.backgroundColor.replace('#', '');
  let boxTextColor = '#1f1e1b';
  if (/^[0-9a-fA-F]{6}$/.test(hex)) {
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    boxTextColor = luminance < 0.5 ? '#f4f4f5' : '#1f1e1b';
  }

  return (
    <div
      {...longPress.handlers}
      onClick={
        readOnly && onOpenLightbox
          ? () => {
              triggerHaptic('tap');
              onOpenLightbox();
            }
          : undefined
      }
      className={`nx-item-enter relative min-w-0 overflow-hidden p-3 sm:p-4 transition-transform duration-150 ${
        inGrid ? 'flex h-full flex-col' : ''
      } ${longPress.pressing ? 'scale-[0.985]' : ''} ${
        readOnly && onOpenLightbox ? 'cursor-zoom-in' : ''
      }`}
      style={{
        backgroundColor: block.backgroundColor,
        border: `1px solid ${block.borderColor}`,
        borderRadius: block.borderRadius,
        color: boxTextColor,
      }}
    >
      {boxTextureStyle && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0"
          style={boxTextureStyle}
        />
      )}
      <div className="relative z-10 flex min-h-0 flex-1 flex-col">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            {block.title && <h3 className="text-sm font-semibold truncate">{block.title}</h3>}
            {block.date && <p className="text-[11px] opacity-70 tabular-nums">{block.date}</p>}
          </div>
          {!readOnly && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenFullScreen();
              }}
              aria-label="Edit box full screen"
              title="Edit box full screen (or long press)"
              className="ml-auto inline-flex min-h-[38px] min-w-[38px] shrink-0 items-center justify-center gap-1 rounded-md px-2 text-xs font-medium opacity-80 hover:bg-black/10 hover:opacity-100 cursor-pointer"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              <Maximize2 className="h-3 w-3 opacity-75" aria-hidden="true" />
            </button>
          )}
        </div>
        {readOnly ? (
          <div className="mt-1.5 whitespace-pre-wrap break-words text-sm leading-relaxed">
            {block.text}
          </div>
        ) : (
          <AdaptiveBoxTextarea
            value={block.text}
            placeholder="Write inside this box…"
            ariaLabel={block.title || 'Box text'}
            fontFamily={fontFamily}
            onChange={onChangeText}
          />
        )}
        {block.tags && block.tags.length > 0 && (
          <p className="mt-2 text-[11px] opacity-75">
            {block.tags.map((t) => `#${t}`).join(' · ')}
          </p>
        )}
      </div>
    </div>
  );
};

export const MoreActionsMenu: React.FC<{
  mode: 'read' | 'edit';
  focusMode: boolean;
  keepKeyboardOpen: boolean;
  noteLocked?: boolean;
  canUpdateSettings: boolean;
  hasLockToggle: boolean;
  hasTrash: boolean;
  onClose: () => void;
  onToggleFocus: () => void;
  onToggleKeepKeyboard: () => void;
  onOpenSnapshots: () => void;
  onExportMarkdown: () => void;
  onSaveAsTemplate: () => void;
  onOpenFolders: () => void;
  onOpenTags: () => void;
  onToggleLock: () => void;
  onTrash: () => void;
}> = ({
  mode,
  focusMode,
  keepKeyboardOpen,
  noteLocked,
  canUpdateSettings,
  hasLockToggle,
  hasTrash,
  onClose,
  onToggleFocus,
  onToggleKeepKeyboard,
  onOpenSnapshots,
  onExportMarkdown,
  onSaveAsTemplate,
  onOpenFolders,
  onOpenTags,
  onToggleLock,
  onTrash,
}) => (
  <div className="nx-popover-enter nx-surface-card mt-3 rounded-[var(--nx-radius)] p-3 space-y-2">
    <div className="flex items-center justify-between px-1">
      <span className="text-xs font-semibold text-[var(--nx-text)]">Note studio actions</span>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close actions"
        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-md text-[var(--nx-text-muted)] cursor-pointer"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      <button
        type="button"
        onClick={onToggleFocus}
        className="nx-press flex min-h-[44px] items-center gap-2 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-xs font-medium text-[var(--nx-text)] hover:border-[var(--nx-accent)] cursor-pointer"
      >
        {focusMode ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
        <span>{focusMode ? 'Exit focus' : 'Focus mode'}</span>
      </button>
      {mode === 'edit' && canUpdateSettings && (
        <button
          type="button"
          aria-pressed={keepKeyboardOpen}
          onMouseDown={(e) => e.preventDefault()}
          onPointerDown={(e) => e.preventDefault()}
          onTouchStart={(e) => e.preventDefault()}
          onClick={onToggleKeepKeyboard}
          className={`nx-press flex min-h-[44px] items-center gap-2 rounded-md border px-3 text-xs font-medium cursor-pointer ${
            keepKeyboardOpen
              ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
              : 'border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)] hover:border-[var(--nx-accent)]'
          }`}
        >
          <Keyboard className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">{keepKeyboardOpen ? 'Keyboard pinned' : 'Pin keyboard'}</span>
        </button>
      )}
      <button
        type="button"
        onClick={onOpenSnapshots}
        className="nx-press flex min-h-[44px] items-center gap-2 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-xs font-medium text-[var(--nx-text)] hover:border-[var(--nx-accent)] cursor-pointer"
      >
        <History className="h-3.5 w-3.5" />
        <span>Version history</span>
      </button>
      <button
        type="button"
        onClick={onExportMarkdown}
        className="nx-press flex min-h-[44px] items-center gap-2 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-xs font-medium text-[var(--nx-text)] hover:border-[var(--nx-accent)] cursor-pointer"
      >
        <FileDown className="h-3.5 w-3.5" />
        <span>Export Markdown</span>
      </button>
      <button
        type="button"
        onClick={onSaveAsTemplate}
        className="nx-press flex min-h-[44px] items-center gap-2 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-xs font-medium text-[var(--nx-text)] hover:border-[var(--nx-accent)] cursor-pointer"
      >
        <BookmarkPlus className="h-3.5 w-3.5" />
        <span>Save template</span>
      </button>
      <button
        type="button"
        onClick={onOpenFolders}
        className="nx-press flex md:hidden min-h-[44px] items-center gap-2 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-xs font-medium text-[var(--nx-text)] cursor-pointer"
      >
        <Folder className="h-3.5 w-3.5" />
        <span>Folder</span>
      </button>
      <button
        type="button"
        onClick={onOpenTags}
        className="nx-press flex md:hidden min-h-[44px] items-center gap-2 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-xs font-medium text-[var(--nx-text)] cursor-pointer"
      >
        <Tag className="h-3.5 w-3.5" />
        <span>Tags</span>
      </button>
      {hasLockToggle && (
        <button
          type="button"
          onClick={onToggleLock}
          className="nx-press flex min-h-[44px] items-center gap-2 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-xs font-medium text-[var(--nx-text)] hover:border-[var(--nx-accent)] cursor-pointer"
        >
          {noteLocked ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
          <span>{noteLocked ? 'Unlock note' : 'PIN lock note'}</span>
        </button>
      )}
      {hasTrash && (
        <button
          type="button"
          onClick={onTrash}
          className="nx-press flex min-h-[44px] items-center gap-2 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-xs font-medium text-red-600 hover:border-red-400 cursor-pointer"
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span>Move to trash</span>
        </button>
      )}
    </div>
  </div>
);

export const ReaderTypographyPanel: React.FC<{
  readerTypo: ReaderTypographyConfig;
  onUpdate: (patch: Partial<ReaderTypographyConfig>) => void;
  onClose: () => void;
}> = ({ readerTypo, onUpdate, onClose }) => (
  <div className="nx-popover-enter nx-surface-card mt-3 rounded-[var(--nx-radius)] p-4 space-y-3.5">
    <div className="flex items-center justify-between gap-2">
      <div>
        <p className="text-xs font-semibold text-[var(--nx-text)]">Reader typography &amp; width</p>
        <p className="text-[11px] text-[var(--nx-text-muted)]">
          Tune reading spacing, column measure, and font face.
        </p>
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close reader typography"
        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-md text-[var(--nx-text-muted)] cursor-pointer"
      >
        <X className="h-4 w-4" />
      </button>
    </div>

    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <label className="block">
        <span className="flex justify-between text-[11px] text-[var(--nx-text-muted)] tabular-nums">
          <span>Line height</span>
          <span>{readerTypo.lineHeight.toFixed(2)}</span>
        </span>
        <input
          type="range"
          min={1.35}
          max={2.0}
          step={0.05}
          value={readerTypo.lineHeight}
          onChange={(e) => onUpdate({ lineHeight: Number(e.target.value) })}
          className="mt-1.5 w-full accent-[var(--nx-accent)]"
        />
      </label>

      <label className="block">
        <span className="flex justify-between text-[11px] text-[var(--nx-text-muted)] tabular-nums">
          <span>Letter spacing</span>
          <span>{readerTypo.letterSpacing.toFixed(2)}em</span>
        </span>
        <input
          type="range"
          min={-0.02}
          max={0.06}
          step={0.01}
          value={readerTypo.letterSpacing}
          onChange={(e) => onUpdate({ letterSpacing: Number(e.target.value) })}
          className="mt-1.5 w-full accent-[var(--nx-accent)]"
        />
      </label>

      <div>
        <span className="block text-[11px] text-[var(--nx-text-muted)]">Column width</span>
        <div className="mt-1 grid grid-cols-3 gap-1">
          {(['narrow', 'balanced', 'wide'] as const).map((w) => (
            <button
              key={w}
              type="button"
              onClick={() => onUpdate({ pageWidth: w })}
              aria-pressed={readerTypo.pageWidth === w}
              className={`min-h-[34px] rounded-md border text-[11px] font-medium capitalize cursor-pointer ${
                readerTypo.pageWidth === w
                  ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                  : 'border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)]'
              }`}
            >
              {w}
            </button>
          ))}
        </div>
      </div>

      <div>
        <span className="block text-[11px] text-[var(--nx-text-muted)]">Reader face</span>
        <div className="mt-1 grid grid-cols-4 gap-1">
          {(['theme', 'sans', 'serif', 'mono'] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => onUpdate({ fontOverride: f })}
              aria-pressed={readerTypo.fontOverride === f}
              className={`min-h-[34px] rounded-md border text-[11px] font-medium capitalize cursor-pointer ${
                readerTypo.fontOverride === f
                  ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                  : 'border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)]'
              }`}
            >
              {f}
            </button>
          ))}
        </div>
      </div>
    </div>
  </div>
);

export const NoteExtensionsPanel: React.FC<{
  note: NoteDocument;
  widgetAddons: AddonRecord[];
  activeWidgetAddons: AddonRecord[];
  activeTheme: ThemeDefinition;
  plainTextForWidgets: string;
  manageOpen: boolean;
  onToggleManage: () => void;
  onRequestEnable: (addon: AddonRecord) => void;
  onSetOverride: (addonId: string, state: 'default' | 'on' | 'off') => void;
  onCommitNote: (updater: (cur: NoteDocument) => NoteDocument) => void;
  onInsertMarkdown: (markdown: string) => void;
}> = ({
  note,
  widgetAddons,
  activeWidgetAddons,
  activeTheme,
  plainTextForWidgets,
  manageOpen,
  onToggleManage,
  onRequestEnable,
  onSetOverride,
  onCommitNote,
  onInsertMarkdown,
}) => (
  <div className="nx-popover-enter mt-4 space-y-3">
    <div className="nx-surface-card rounded-[var(--nx-radius)] p-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-xs font-semibold text-[var(--nx-text)]">Extensions</h2>
          <p className="text-[11px] text-[var(--nx-text-muted)]">
            {activeWidgetAddons.length === 0
              ? 'None active for this note.'
              : `${activeWidgetAddons.length} active for this note.`}
          </p>
        </div>
        <button
          type="button"
          onClick={onToggleManage}
          aria-expanded={manageOpen || activeWidgetAddons.length === 0}
          className="nx-press inline-flex min-h-[38px] items-center gap-1.5 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] px-2.5 text-xs font-medium text-[var(--nx-text)] cursor-pointer"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
          For this note
        </button>
      </div>

      {(manageOpen || activeWidgetAddons.length === 0) && (
        <div className="mt-3 divide-y divide-[var(--nx-border)] border-t border-[var(--nx-border)]">
          {widgetAddons.map((addon) => {
            const ov = note.addonOverrides?.[addon.id];
            const curState: 'default' | 'on' | 'off' =
              ov === true ? 'on' : ov === false ? 'off' : 'default';
            const statusLabel =
              curState === 'on'
                ? hasUnapprovedPermissions(addon)
                  ? 'Needs permission'
                  : 'On for note'
                : curState === 'off'
                  ? 'Off for note'
                  : addon.enabled
                    ? 'Default (On)'
                    : 'Default (Off)';
            return (
              <div
                key={addon.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5"
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-semibold text-[var(--nx-text)]">
                    {addon.widgetTitle || addon.name}
                  </div>
                  <div className="truncate text-[11px] text-[var(--nx-text-muted)]">
                    {statusLabel}
                  </div>
                </div>
                <div
                  className="inline-flex shrink-0 overflow-hidden rounded-[calc(var(--nx-radius)-3px)] border border-[var(--nx-border)]"
                  role="group"
                  aria-label={`${addon.widgetTitle || addon.name} mode for this note`}
                >
                  {(['default', 'on', 'off'] as const).map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => {
                        if (opt === 'on') onRequestEnable(addon);
                        else onSetOverride(addon.id, opt);
                      }}
                      aria-pressed={curState === opt}
                      className={`min-h-[36px] px-2.5 text-[11px] font-medium capitalize cursor-pointer ${
                        curState === opt
                          ? 'bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)]'
                          : 'bg-[var(--nx-surface)] text-[var(--nx-text-muted)] hover:text-[var(--nx-text)]'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>

    {activeWidgetAddons.map((addon) => {
      const savedSize = note.widgetBoxSizes?.[addon.id];
      const baseHeight = savedSize?.height ?? addon.widgetHeight ?? 180;
      const baseWidthPct = savedSize?.widthPct ?? 100;
      return (
        <ResizableBox
          key={addon.id}
          height={baseHeight}
          widthPct={baseWidthPct}
          minHeight={110}
          maxHeight={640}
          minWidthPct={48}
          maxWidthPct={100}
          showReset={Boolean(savedSize)}
          onResizeCommit={({ height, widthPct }) =>
            onCommitNote((cur) => ({
              ...cur,
              widgetBoxSizes: {
                ...(cur.widgetBoxSizes ?? {}),
                [addon.id]: { height, widthPct },
              },
            }))
          }
          onReset={() =>
            onCommitNote((cur) => {
              const next = { ...(cur.widgetBoxSizes ?? {}) };
              delete next[addon.id];
              return {
                ...cur,
                widgetBoxSizes: Object.keys(next).length > 0 ? next : undefined,
              };
            })
          }
        >
          {({ height }) => (
            <div className="nx-surface-card overflow-hidden rounded-[var(--nx-radius)]">
              <div className="flex items-center justify-between border-b border-[var(--nx-border)] px-3.5 py-2">
                <span className="text-xs font-semibold text-[var(--nx-text)]">
                  {addon.widgetTitle || addon.name}
                </span>
                <span className="text-[11px] text-[var(--nx-text-muted)]">
                  Sandboxed widget
                </span>
              </div>
              <SandboxedWidgetFrame
                addon={addon}
                theme={activeTheme}
                heightOverride={height}
                noteTitle={note.title}
                noteText={plainTextForWidgets}
                onInsertText={onInsertMarkdown}
              />
            </div>
          )}
        </ResizableBox>
      );
    })}
  </div>
);

export const NoteWallpaperFxPanel: React.FC<{
  hasWallpaper: boolean;
  activeWallFx: WallpaperEffectsConfig;
  accentFallback: string;
  onPickWallpaper: () => void;
  onRemoveWallpaper: () => void;
  onUpdateFx: (patch: Partial<WallpaperEffectsConfig>) => void;
  onClose: () => void;
}> = ({
  hasWallpaper,
  activeWallFx,
  accentFallback,
  onPickWallpaper,
  onRemoveWallpaper,
  onUpdateFx,
  onClose,
}) => (
  <div className="nx-popover-enter nx-surface-card mt-3 rounded-[var(--nx-radius)] p-4 space-y-3.5">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div>
        <p className="text-xs font-semibold text-[var(--nx-text)]">
          Note Wallpaper Effects &amp; Animations
        </p>
        <p className="text-[11px] text-[var(--nx-text-muted)]">
          Customize blur, vignette, tint, and top-layer animation for this note.
        </p>
      </div>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onPickWallpaper}
          className="nx-press min-h-[36px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs font-medium text-[var(--nx-text)] cursor-pointer"
        >
          {hasWallpaper ? 'Change photo' : 'Pick wallpaper'}
        </button>
        {hasWallpaper && (
          <button
            type="button"
            onClick={onRemoveWallpaper}
            className="nx-press min-h-[36px] rounded-md border border-[var(--nx-border)] px-2.5 text-xs text-red-600 cursor-pointer"
          >
            Remove photo
          </button>
        )}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close wallpaper effects"
          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-md text-[var(--nx-text-muted)] cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>

    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Note top-layer animation">
      {WALLPAPER_ANIMATION_OPTIONS.map((opt) => {
        const active = activeWallFx.animation === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            aria-pressed={active}
            onClick={() => onUpdateFx({ animation: opt.id as WallpaperAnimationId })}
            className={`nx-press min-h-[34px] rounded-md border px-2.5 text-xs font-medium cursor-pointer ${
              active
                ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                : 'border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)]'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>

    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
      <label className="block">
        <span className="flex justify-between text-[11px] text-[var(--nx-text-muted)] tabular-nums">
          <span>Wall blur</span>
          <span>{activeWallFx.blur}px</span>
        </span>
        <input
          type="range"
          min={0}
          max={24}
          value={activeWallFx.blur}
          onChange={(e) => onUpdateFx({ blur: Number(e.target.value) })}
          className="mt-1.5 w-full accent-[var(--nx-accent)]"
        />
      </label>

      <label className="block">
        <span className="flex justify-between text-[11px] text-[var(--nx-text-muted)] tabular-nums">
          <span>Anim opacity</span>
          <span>{activeWallFx.animOpacity}%</span>
        </span>
        <input
          type="range"
          min={10}
          max={100}
          value={activeWallFx.animOpacity}
          onChange={(e) => onUpdateFx({ animOpacity: Number(e.target.value) })}
          className="mt-1.5 w-full accent-[var(--nx-accent)]"
        />
      </label>

      <label className="block">
        <span className="flex justify-between text-[11px] text-[var(--nx-text-muted)] tabular-nums">
          <span>Anim speed</span>
          <span>{activeWallFx.animSpeed.toFixed(1)}×</span>
        </span>
        <input
          type="range"
          min={0.3}
          max={2.5}
          step={0.1}
          value={activeWallFx.animSpeed}
          onChange={(e) => onUpdateFx({ animSpeed: Number(e.target.value) })}
          className="mt-1.5 w-full accent-[var(--nx-accent)]"
        />
      </label>

      <label className="block">
        <span className="flex justify-between text-[11px] text-[var(--nx-text-muted)] tabular-nums">
          <span>Density</span>
          <span>{activeWallFx.animDensity.toFixed(1)}×</span>
        </span>
        <input
          type="range"
          min={0.3}
          max={2.0}
          step={0.1}
          value={activeWallFx.animDensity}
          onChange={(e) => onUpdateFx({ animDensity: Number(e.target.value) })}
          className="mt-1.5 w-full accent-[var(--nx-accent)]"
        />
      </label>

      <label className="block">
        <span className="flex justify-between text-[11px] text-[var(--nx-text-muted)] tabular-nums">
          <span>Anim blur</span>
          <span>{activeWallFx.animBlur}px</span>
        </span>
        <input
          type="range"
          min={0}
          max={16}
          value={activeWallFx.animBlur}
          onChange={(e) => onUpdateFx({ animBlur: Number(e.target.value) })}
          className="mt-1.5 w-full accent-[var(--nx-accent)]"
        />
      </label>

      <label className="block">
        <span className="block text-[11px] text-[var(--nx-text-muted)]">Anim color</span>
        <input
          type="color"
          value={/^#[0-9a-fA-F]{6}$/.test(activeWallFx.animColor) ? activeWallFx.animColor : accentFallback}
          onChange={(e) => onUpdateFx({ animColor: e.target.value })}
          className="mt-1 h-7 w-full cursor-pointer rounded border border-[var(--nx-border)] bg-transparent p-0.5"
        />
      </label>
    </div>
  </div>
);

export const NoteColorPickerPanel: React.FC<{
  pickerHex: string;
  pickerText: string;
  pickerHighlight: boolean;
  colorMap: Record<string, string>;
  isDarkTheme: boolean;
  onChangeHex: (v: string) => void;
  onChangeText: (v: string) => void;
  onChangeHighlight: (v: boolean) => void;
  onApply: () => void;
  onClose: () => void;
}> = ({
  pickerHex,
  pickerText,
  pickerHighlight,
  colorMap,
  isDarkTheme,
  onChangeHex,
  onChangeText,
  onChangeHighlight,
  onApply,
  onClose,
}) => (
  <div className="nx-popover-enter nx-surface-card mt-3 rounded-[var(--nx-radius)] p-4 space-y-3">
    <div className="flex items-center justify-between gap-2">
      <p className="text-xs font-semibold text-[var(--nx-text)]">Text Color Picker</p>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close color picker"
        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-md text-[var(--nx-text-muted)] cursor-pointer"
      >
        <X className="h-4 w-4" />
      </button>
    </div>

    <div className="flex flex-wrap items-center gap-2">
      <input
        type="color"
        value={/^#[0-9a-fA-F]{6}$/.test(pickerHex) ? pickerHex : '#c0392b'}
        onChange={(e) => onChangeHex(e.target.value)}
        aria-label="Pick custom text color"
        className="h-10 w-10 shrink-0 rounded-md border border-[var(--nx-border)] bg-transparent p-0.5 cursor-pointer"
      />
      <input
        type="text"
        value={pickerHex}
        onChange={(e) => onChangeHex(e.target.value)}
        placeholder="#c0392b or red"
        aria-label="Hex or color name"
        className="min-h-[40px] w-28 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 font-mono text-xs text-[var(--nx-text)] outline-none focus:border-[var(--nx-accent)]"
      />
      <input
        type="text"
        value={pickerText}
        onChange={(e) => onChangeText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            onApply();
          }
        }}
        placeholder="Text to color (or select in note first)…"
        aria-label="Text to color"
        className="min-h-[40px] min-w-[160px] flex-1 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)] outline-none focus:border-[var(--nx-accent)]"
      />
      <label className="inline-flex min-h-[40px] items-center gap-1.5 text-xs text-[var(--nx-text-muted)] cursor-pointer select-none">
        <input
          type="checkbox"
          checked={pickerHighlight}
          onChange={(e) => onChangeHighlight(e.target.checked)}
          className="h-4 w-4 accent-[var(--nx-accent)]"
        />
        Highlight
      </label>
      <button
        type="button"
        onClick={onApply}
        className="nx-press min-h-[40px] rounded-md bg-[var(--nx-accent)] px-3.5 text-xs font-semibold text-[var(--nx-accent-contrast)] whitespace-nowrap cursor-pointer"
      >
        Apply color
      </button>
    </div>

    <div className="flex flex-wrap gap-1.5">
      {Object.entries(colorMap).map(([name, hex]) => {
        const isSelected = pickerHex.toLowerCase() === hex.toLowerCase() || pickerHex.toLowerCase() === name;
        return (
          <button
            key={name}
            type="button"
            onClick={() => onChangeHex(hex)}
            title={`${name} (${hex})`}
            aria-label={`Select color ${name}`}
            className={`nx-press inline-flex min-h-[34px] items-center gap-1.5 rounded-md border px-2 text-[11px] font-mono cursor-pointer ${
              isSelected
                ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-text)]'
                : 'border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text-muted)] hover:text-[var(--nx-text)]'
            }`}
          >
            <span
              className="inline-block h-3 w-3 rounded-full border border-black/15"
              style={{ backgroundColor: hex }}
              aria-hidden="true"
            />
            <span style={{ color: isDarkTheme && name === 'black' ? '#d4d4d8' : undefined }}>
              {name}
            </span>
          </button>
        );
      })}
    </div>

    <p className="text-[11px] text-[var(--nx-text-muted)]">
      Shortcut: type or paste <code className="font-mono">colorname(text)</code> or{' '}
      <code className="font-mono">#ff8800(text)</code> directly in any note.
    </p>
  </div>
);

export const NoteTemplatesPickerPanel: React.FC<{
  markdownTemplates: MarkdownTemplateDef[];
  onInsert: (content: string) => void;
  onClose: () => void;
}> = ({ markdownTemplates, onInsert, onClose }) => (
  <div className="nx-popover-enter nx-surface-card mt-3 rounded-[var(--nx-radius)] p-4">
    <div className="flex items-center justify-between">
      <p className="text-xs font-semibold text-[var(--nx-text)]">Insert Markdown template</p>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close templates"
        className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-md text-[var(--nx-text-muted)] cursor-pointer"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
    <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
      {markdownTemplates.map((tpl) => (
        <button
          key={tpl.id}
          type="button"
          onClick={() => onInsert(tpl.content)}
          className="nx-press min-h-[44px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] p-3 text-left cursor-pointer"
        >
          <div className="text-xs font-semibold text-[var(--nx-text)]">{tpl.name}</div>
          {tpl.description && (
            <div className="mt-0.5 text-[11px] text-[var(--nx-text-muted)]">
              {tpl.description}
            </div>
          )}
        </button>
      ))}
    </div>
  </div>
);

export const PendingPermissionModal: React.FC<{
  addon: AddonRecord;
  onCancel: () => void;
  onApprove: () => void;
}> = ({ addon, onCancel, onApprove }) => {
  const modalNode = (
    <div
      className="nx-backdrop-enter fixed inset-0 z-[75] flex items-center justify-center bg-black/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Approve permissions for ${addon.name}`}
      onClick={onCancel}
    >
      <div
        className="nx-popover-enter nx-surface-card w-full max-w-md rounded-[var(--nx-radius)] p-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-sm font-semibold text-[var(--nx-text)]">
          Allow “{addon.widgetTitle || addon.name}” permissions?
        </h3>
        <p className="mt-1 text-xs text-[var(--nx-text-muted)]">
          This widget runs in an isolated offline sandbox. Approve its requested access before turning it on for this note:
        </p>
        <ul className="mt-3 space-y-2">
          {(addon.requestedPermissions ?? []).map((perm: ExtensionPermission) => {
            const info = EXTENSION_PERMISSION_META[perm];
            return (
              <li
                key={perm}
                className="rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 py-2"
              >
                <div className="text-xs font-semibold text-[var(--nx-text)]">
                  {info?.label || perm}
                </div>
                <div className="text-[11px] text-[var(--nx-text-muted)]">
                  {info?.detail || perm}
                </div>
              </li>
            );
          })}
        </ul>
        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="nx-press min-h-[40px] rounded-[var(--nx-radius)] border border-[var(--nx-border)] px-3.5 text-xs font-medium text-[var(--nx-text)] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onApprove}
            className="nx-press min-h-[40px] rounded-[var(--nx-radius)] bg-[var(--nx-accent)] px-4 text-xs font-semibold text-[var(--nx-accent-contrast)] cursor-pointer"
          >
            Approve &amp; Enable
          </button>
        </div>
      </div>
    </div>
  );
  return typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode;
};
