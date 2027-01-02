import React from 'react';
import { ChevronDown, ChevronUp, Keyboard, Minimize2, X } from 'lucide-react';
import type { EditorToolbarItemId, ToolbarConfig } from '../types/settings';
import { ToolbarButtonIconView } from '../ui/toolbarIcons';
import { triggerHaptic } from '../ui/utils';
import { EDITOR_TOOLBAR_META } from './syntax';

const ICON_ONLY_DEFAULT_TOOLS = new Set<EditorToolbarItemId>([
  'undo',
  'redo',
  'heading',
  'bold',
  'italic',
  'bulletList',
  'taskList',
  'quote',
  'code',
  'link',
  'inlineMath',
  'mathBlock',
  'highlight',
  'callout',
]);

export const FocusModeDock: React.FC<{
  words: number;
  chars: number;
  readMinutes: number;
  keyboardOpen: boolean;
  bottomOffset: number;
  onExitFocus: () => void;
}> = ({ words, chars, readMinutes, keyboardOpen, bottomOffset, onExitFocus }) => (
  <div
    className="nx-dock-enter fixed left-1/2 z-30 -translate-x-1/2"
    style={{
      bottom: keyboardOpen
        ? bottomOffset + 8
        : `calc(max(var(--safe-bottom), 10px) + ${bottomOffset}px)`,
    }}
  >
    <div className="nx-blur-bar flex items-center gap-3 rounded-full border border-[var(--nx-border)] bg-[var(--nx-surface)]/90 px-4 py-2 text-xs shadow-lg">
      <span className="font-mono text-[var(--nx-text-muted)] tabular-nums">
        {words}w · {chars}c · {readMinutes || 1}m
      </span>
      <button
        type="button"
        onClick={() => {
          triggerHaptic('tap');
          onExitFocus();
        }}
        className="nx-press inline-flex min-h-[32px] items-center gap-1 rounded-full bg-[var(--nx-accent)] px-3 text-[11px] font-semibold text-[var(--nx-accent-contrast)] cursor-pointer"
      >
        <Minimize2 className="h-3 w-3" aria-hidden="true" />
        <span>Exit focus</span>
      </button>
    </div>
  </div>
);

interface FloatingEditorToolbarProps {
  toolbarConfig: ToolbarConfig<EditorToolbarItemId>;
  visibleToolbar: EditorToolbarItemId[];
  compressedQuickTools: EditorToolbarItemId[];
  toolbarCompressed: boolean;
  hasMarkdownTemplates: boolean;
  canUndo: boolean;
  canRedo: boolean;
  colorHintOpen: boolean;
  templatesOpen: boolean;
  hasWallpaper: boolean;
  keepKeyboardOpen: boolean;
  canUpdateSettings: boolean;
  keyboardOpen: boolean;
  bottomOffset: number;
  onToggleCompressed: () => void;
  onClearWallpaper: () => void;
  onToggleKeepKeyboard: () => void;
  onToolAction: (id: EditorToolbarItemId) => void;
  onRefocusLastEditable: () => void;
}

export const FloatingEditorToolbar: React.FC<FloatingEditorToolbarProps> = ({
  toolbarConfig,
  visibleToolbar,
  compressedQuickTools,
  toolbarCompressed,
  hasMarkdownTemplates,
  canUndo,
  canRedo,
  colorHintOpen,
  templatesOpen,
  hasWallpaper,
  keepKeyboardOpen,
  canUpdateSettings,
  keyboardOpen,
  bottomOffset,
  onToggleCompressed,
  onClearWallpaper,
  onToggleKeepKeyboard,
  onToolAction,
  onRefocusLastEditable,
}) => {
  const tbRows = Math.min(4, Math.max(1, toolbarConfig.rows ?? 1));
  const tbCols = toolbarConfig.columns ?? 'auto';
  const tbSize = toolbarConfig.buttonSize ?? 'medium';

  const tbSizeClass = toolbarCompressed
    ? 'min-h-[36px] min-w-[36px] gap-1 px-2 text-xs'
    : tbSize === 'compact'
      ? 'min-h-[34px] gap-1 px-2 text-[11px]'
      : tbSize === 'large'
        ? 'min-h-[48px] gap-2 px-3.5 text-sm'
        : 'min-h-[42px] gap-1.5 px-2.5 text-xs';
  const tbIconClass = toolbarCompressed
    ? 'h-3.5 w-3.5'
    : tbSize === 'compact'
      ? 'h-3 w-3'
      : tbSize === 'large'
        ? 'h-4 w-4'
        : 'h-3.5 w-3.5';

  const dockBtnBaseCls = `nx-press inline-flex shrink-0 items-center justify-center rounded-[calc(var(--nx-radius)-3px)] border font-medium whitespace-nowrap cursor-pointer select-none disabled:opacity-35 ${tbSizeClass}`;

  const handleToolbarWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      e.currentTarget.scrollLeft += e.deltaY;
    }
  };

  const renderToolButton = (id: EditorToolbarItemId, forceIconOnly = false) => {
    if (id === 'templates' && !hasMarkdownTemplates) {
      return null;
    }

    const custom = toolbarConfig.items?.[id];
    const defaultLabel = EDITOR_TOOLBAR_META[id]?.label ?? id;
    const shownLabel = forceIconOnly
      ? ''
      : custom?.label === ''
        ? ''
        : custom?.label !== undefined
          ? custom.label
          : ICON_ONLY_DEFAULT_TOOLS.has(id)
            ? ''
            : defaultLabel;

    const disabled = (id === 'undo' && !canUndo) || (id === 'redo' && !canRedo);
    const isActive =
      (id === 'colorHint' && colorHintOpen) || (id === 'templates' && templatesOpen);

    const colorStyle: React.CSSProperties = {
      backgroundColor: custom?.bgColor || undefined,
      color: custom?.textColor || undefined,
      borderColor: isActive ? 'var(--nx-accent)' : custom?.borderColor || undefined,
    };

    const fallbackCls = isActive
      ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
      : 'border-[var(--nx-border)] bg-[var(--nx-surface)]/90 text-[var(--nx-text)]';

    const opensOverlay =
      id === 'addBox' ||
      id === 'addImage' ||
      id === 'wallpaper' ||
      id === 'colorHint' ||
      id === 'templates';

    const preventBlurIfPinned = (e: React.SyntheticEvent) => {
      if (keepKeyboardOpen && !opensOverlay) {
        e.preventDefault();
      }
    };

    return (
      <button
        key={id}
        type="button"
        onMouseDown={preventBlurIfPinned}
        onPointerDown={preventBlurIfPinned}
        onTouchStart={preventBlurIfPinned}
        onClick={() => {
          onToolAction(id);
          if (!opensOverlay) {
            onRefocusLastEditable();
          }
        }}
        disabled={disabled}
        aria-label={defaultLabel}
        title={defaultLabel}
        aria-expanded={id === 'colorHint' ? colorHintOpen : id === 'templates' ? templatesOpen : undefined}
        style={colorStyle}
        className={`${dockBtnBaseCls} ${fallbackCls}`}
      >
        <ToolbarButtonIconView itemId={id} custom={custom} iconClass={tbIconClass} />
        {shownLabel && <span className="truncate">{shownLabel}</span>}
      </button>
    );
  };

  return (
    <div
      aria-label="Editor tools"
      className="nx-dock-enter fixed left-1/2 z-30 -translate-x-1/2 max-w-[calc(100vw-16px)] nx-transition"
      style={{
        bottom: keyboardOpen
          ? bottomOffset + 8
          : `calc(max(var(--safe-bottom), 10px) + ${bottomOffset}px)`,
      }}
    >
      <div className="nx-blur-bar rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-surface)]/85 px-2 py-1.5 shadow-xl">
        {toolbarCompressed ? (
          <div className="nx-scroll-x flex items-center gap-1" onWheel={handleToolbarWheel}>
            <div className="flex items-center gap-1">
              {compressedQuickTools.map((id) => renderToolButton(id, true))}
            </div>
            <span
              aria-hidden="true"
              className="mx-0.5 h-5 w-px shrink-0 bg-[var(--nx-border)]"
            />
            <button
              type="button"
              onMouseDown={(e) => { if (keepKeyboardOpen) e.preventDefault(); }}
              onPointerDown={(e) => { if (keepKeyboardOpen) e.preventDefault(); }}
              onTouchStart={(e) => { if (keepKeyboardOpen) e.preventDefault(); }}
              onClick={() => {
                onToggleCompressed();
                if (keepKeyboardOpen) onRefocusLastEditable();
              }}
              aria-expanded={false}
              aria-label="Expand full editor toolbar"
              title="Expand full toolbar"
              className="nx-press inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-[calc(var(--nx-radius)-3px)] border border-[var(--nx-accent)]/50 bg-[var(--nx-surface-alt)] px-2.5 text-xs font-semibold text-[var(--nx-accent)] whitespace-nowrap cursor-pointer"
            >
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              <span>More</span>
            </button>
          </div>
        ) : (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-3 border-b border-[var(--nx-border)]/70 px-1 pb-1">
              <span className="text-[11px] font-medium text-[var(--nx-text-muted)]">
                Toolbar ({visibleToolbar.length})
              </span>
              <div className="flex items-center gap-1.5">
                {hasWallpaper && (
                  <button
                    type="button"
                    onMouseDown={(e) => { if (keepKeyboardOpen) e.preventDefault(); }}
                    onPointerDown={(e) => { if (keepKeyboardOpen) e.preventDefault(); }}
                    onTouchStart={(e) => { if (keepKeyboardOpen) e.preventDefault(); }}
                    onClick={() => {
                      onClearWallpaper();
                      if (keepKeyboardOpen) onRefocusLastEditable();
                    }}
                    className="nx-press inline-flex min-h-[30px] items-center gap-1 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2 text-[11px] font-medium text-[var(--nx-text)] cursor-pointer"
                  >
                    <X className="h-3 w-3" aria-hidden="true" />
                    <span>Clear wall</span>
                  </button>
                )}
                {canUpdateSettings && (
                  <button
                    type="button"
                    aria-pressed={keepKeyboardOpen}
                    onMouseDown={(e) => e.preventDefault()}
                    onPointerDown={(e) => e.preventDefault()}
                    onTouchStart={(e) => e.preventDefault()}
                    onClick={onToggleKeepKeyboard}
                    title={keepKeyboardOpen ? 'Keep keyboard visible: On' : 'Keep keyboard visible: Off'}
                    aria-label="Keep keyboard visible in Edit mode"
                    className={`nx-press inline-flex min-h-[30px] items-center gap-1 rounded-md border px-2 text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                      keepKeyboardOpen
                        ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                        : 'border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text-muted)] hover:text-[var(--nx-text)]'
                    }`}
                  >
                    <Keyboard className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>{keepKeyboardOpen ? 'Pinned' : 'Pin KB'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onMouseDown={(e) => { if (keepKeyboardOpen) e.preventDefault(); }}
                  onPointerDown={(e) => { if (keepKeyboardOpen) e.preventDefault(); }}
                  onTouchStart={(e) => { if (keepKeyboardOpen) e.preventDefault(); }}
                  onClick={() => {
                    onToggleCompressed();
                    if (keepKeyboardOpen) onRefocusLastEditable();
                  }}
                  aria-expanded={true}
                  aria-label="Compress toolbar to compact quick row"
                  title="Compress toolbar"
                  className="nx-press inline-flex min-h-[30px] items-center gap-1 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-[11px] font-semibold text-[var(--nx-text)] hover:border-[var(--nx-accent)] whitespace-nowrap cursor-pointer"
                >
                  <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Compress</span>
                </button>
              </div>
            </div>

            <div className="nx-scroll-x" onWheel={handleToolbarWheel}>
              <div
                className={
                  typeof tbCols === 'number'
                    ? 'grid gap-1.5 px-0.5'
                    : tbRows > 1
                      ? 'grid w-max grid-flow-col auto-cols-max gap-1.5 px-0.5'
                      : 'flex w-max items-center gap-1.5 px-0.5'
                }
                style={
                  typeof tbCols === 'number'
                    ? { gridTemplateColumns: `repeat(${tbCols}, minmax(0, 1fr))` }
                    : tbRows > 1
                      ? { gridTemplateRows: `repeat(${tbRows}, auto)` }
                      : undefined
                }
              >
                {visibleToolbar.map((id) => renderToolButton(id, false))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
