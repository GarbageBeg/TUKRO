import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Box,
  Check,
  Image as ImageIcon,
  LayoutTemplate,
  Palette,
  Redo2,
  Trash2,
  Type,
  Undo2,
  Wallpaper,
  X,
} from 'lucide-react';
import type {
  BoxBlock,
  ImageBlock,
  NoteBlock,
  NoteDocument,
  PosterBlock as PosterBlockData,
} from '../types/document';
import type {
  AppSettings,
  CustomFontRecord,
  EditorToolbarItemId,
  PosterTemplate,
  ThemeDefinition,
} from '../types/settings';
import { useBackHandler } from '../core/backStack';
import { buildColorMap } from '../core/colorSyntax';
import { resolveFontStack } from '../core/constants';
import { createId, formatShortDate } from '../core/dates';
import { db } from '../core/db';
import {
  createHistory,
  pushHistory,
  redoHistory,
  undoHistory,
  type HistoryState,
} from '../core/history';
import { compressAndStoreImage, useMediaBlobUrl } from '../core/imageUtils';
import { BoxPopup } from './BoxPopup';
import { TextBlockEditor } from './TextBlockEditor';

const LazyPosterBlock = React.lazy(() => import('./PosterBlock'));

interface NoteEditorProps {
  initialNote: NoteDocument;
  settings: AppSettings;
  activeTheme: ThemeDefinition;
  posterTemplates: PosterTemplate[];
  customFonts: CustomFontRecord[];
  onBack: () => void;
  onNoteSaved: (note: NoteDocument) => void;
}

const ImageBlockView: React.FC<{
  block: ImageBlock;
  onChange: (updated: ImageBlock) => void;
}> = ({ block, onChange }) => {
  const url = useMediaBlobUrl(block.blobId);
  return (
    <figure className="nx-item-enter overflow-hidden rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)]">
      {url ? (
        <img
          src={url}
          alt={block.alt || 'Inserted image'}
          className="max-h-[560px] w-full object-contain bg-[var(--nx-surface-alt)]"
        />
      ) : (
        <div className="flex h-40 items-center justify-center bg-[var(--nx-surface-alt)] text-sm text-[var(--nx-text-muted)]">
          Image missing from local storage
        </div>
      )}
      <figcaption className="border-t border-[var(--nx-border)] px-3 py-2">
        <input
          type="text"
          value={block.caption ?? ''}
          onChange={(e) => onChange({ ...block, caption: e.target.value })}
          placeholder="Add a caption (optional)…"
          className="w-full border-0 bg-transparent text-xs text-[var(--nx-text-muted)] placeholder:text-[var(--nx-text-muted)]/70 outline-none"
        />
      </figcaption>
    </figure>
  );
};

export const NoteEditor: React.FC<NoteEditorProps> = ({
  initialNote,
  settings,
  activeTheme,
  posterTemplates,
  customFonts,
  onBack,
  onNoteSaved,
}) => {
  const [history, setHistory] = useState<HistoryState<NoteDocument>>(() =>
    createHistory(initialNote),
  );
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'error'>('saved');
  const [boxPopup, setBoxPopup] = useState<{ mode: 'create' | 'edit'; block?: BoxBlock } | null>(
    null,
  );
  const [colorHintOpen, setColorHintOpen] = useState(false);
  const [uploadError, setUploadError] = useState('');

  useBackHandler(Boolean(boxPopup), () => setBoxPopup(null));
  useBackHandler(colorHintOpen, () => setColorHintOpen(false));

  const lastEditTimeRef = useRef<number>(0);
  const saveTimerRef = useRef<number | null>(null);
  const isInitialMountRef = useRef(true);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const wallpaperInputRef = useRef<HTMLInputElement>(null);

  const note = history.present;
  const wallpaperUrl = useMediaBlobUrl(note.wallpaper);

  const colorMap = useMemo(
    () => buildColorMap(activeTheme.namedColors),
    [activeTheme.namedColors],
  );
  const editorFontStack = useMemo(
    () => resolveFontStack(settings.editorFont, customFonts),
    [customFonts, settings.editorFont],
  );

  // Sync when switching to another note id
  useEffect(() => {
    setHistory(createHistory(initialNote));
    isInitialMountRef.current = true;
    setSaveState('saved');
  }, [initialNote.id]);

  // Autosave ~500 ms after last change
  useEffect(() => {
    if (isInitialMountRef.current) {
      isInitialMountRef.current = false;
      return;
    }
    setSaveState('saving');
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(async () => {
      try {
        const toSave: NoteDocument = { ...note, updatedAt: Date.now() };
        await db.notes.put(toSave);
        onNoteSaved(toSave);
        setSaveState('saved');
      } catch {
        setSaveState('error');
      }
    }, 500);
    return () => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    };
  }, [note, onNoteSaved]);

  // Flush pending autosave immediately when the user switches apps or locks their phone.
  const latestNoteRef = useRef(note);
  latestNoteRef.current = note;
  useEffect(() => {
    const flushNow = () => {
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
        const toSave: NoteDocument = { ...latestNoteRef.current, updatedAt: Date.now() };
        db.notes.put(toSave).catch(() => {});
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flushNow();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', flushNow);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', flushNow);
      flushNow();
    };
  }, []);

  const commitNote = useCallback(
    (updater: (current: NoteDocument) => NoteDocument, allowCoalesce = false) => {
      const now = Date.now();
      const shouldCoalesce = allowCoalesce && now - lastEditTimeRef.current < 700;
      lastEditTimeRef.current = now;
      setHistory((prev) => pushHistory(prev, updater(prev.present), shouldCoalesce));
    },
    [],
  );

  const handleUndo = useCallback(() => {
    setHistory((prev) => undoHistory(prev));
  }, []);

  const handleRedo = useCallback(() => {
    setHistory((prev) => redoHistory(prev));
  }, []);

  // Keyboard shortcuts: Ctrl+Z / Ctrl+Y / Ctrl+Shift+Z
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;
      const key = e.key.toLowerCase();
      if (key === 'z' && !e.shiftKey) {
        // When typing inside a plain input/textarea, allow editor history for block edits
        e.preventDefault();
        handleUndo();
      } else if (key === 'y' || (key === 'z' && e.shiftKey)) {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleRedo, handleUndo]);

  const updateBlock = (blockId: string, nextBlock: NoteBlock, coalesce = false) => {
    commitNote(
      (cur) => ({
        ...cur,
        blocks: cur.blocks.map((b) => (b.id === blockId ? nextBlock : b)),
      }),
      coalesce,
    );
  };

  const deleteBlock = (blockId: string) => {
    commitNote((cur) => {
      const next = cur.blocks.filter((b) => b.id !== blockId);
      return {
        ...cur,
        blocks:
          next.length > 0
            ? next
            : [{ id: createId('txt'), type: 'text', spans: [{ text: '' }] }],
      };
    });
  };

  const moveBlock = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    commitNote((cur) => {
      if (target < 0 || target >= cur.blocks.length) return cur;
      const next = [...cur.blocks];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return { ...cur, blocks: next };
    });
  };

  const handleAddText = () => {
    commitNote((cur) => ({
      ...cur,
      blocks: [...cur.blocks, { id: createId('txt'), type: 'text', spans: [{ text: '' }] }],
    }));
  };

  const handleAddPoster = () => {
    const tpl = posterTemplates[0];
    const poster: PosterBlockData = {
      id: createId('poster'),
      type: 'poster',
      templateId: tpl?.id,
      panelSide: tpl?.panelSide ?? 'right',
      panelWidth: tpl?.panelWidth ?? 42,
      backgroundColor: tpl?.backgroundColor ?? activeTheme.colors.surfaceAlt,
      panelBackgroundColor: tpl?.panelBackgroundColor ?? activeTheme.colors.surface,
      borderColor: tpl?.borderColor ?? activeTheme.colors.border,
      textColor: tpl?.textColor ?? activeTheme.colors.text,
      font: tpl?.font ?? 'editorial-serif',
      textSize: tpl?.textSize ?? 16,
      text: tpl?.sampleText ?? 'Add your poster note here.',
      imageBlobId: tpl?.defaultImageBlobId,
    };
    commitNote((cur) => ({ ...cur, blocks: [...cur.blocks, poster] }));
  };

  const handleInsertImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadError('');
    try {
      const record = await compressAndStoreImage(file);
      const imgBlock: ImageBlock = {
        id: createId('imgb'),
        type: 'image',
        blobId: record.id,
        alt: file.name,
        caption: '',
      };
      commitNote((cur) => ({ ...cur, blocks: [...cur.blocks, imgBlock] }));
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Could not import image.');
    }
  };

  const handleWallpaperFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadError('');
    try {
      const record = await compressAndStoreImage(file, { maxWidth: 1920, maxHeight: 1920, quality: 0.8 });
      commitNote((cur) => ({ ...cur, wallpaper: record.id }));
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Could not set wallpaper.');
    }
  };

  const handleBack = async () => {
    // Flush pending autosave immediately before leaving editor
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const finalNote: NoteDocument = { ...note, updatedAt: Date.now() };
    await db.notes.put(finalNote);
    onNoteSaved(finalNote);
    onBack();
  };

  const visibleToolbar = useMemo(
    () =>
      settings.toolbarEditor.order.filter(
        (id) => !settings.toolbarEditor.hidden.includes(id),
      ),
    [settings.toolbarEditor],
  );

  const renderToolbarBtn = (id: EditorToolbarItemId) => {
    const baseCls =
      'nx-transition inline-flex min-h-[44px] items-center gap-1.5 rounded-[calc(var(--nx-radius)-2px)] border border-[var(--nx-border)] bg-[var(--nx-surface)] px-3 py-2 text-xs font-medium text-[var(--nx-text)] hover:border-[var(--nx-accent)] whitespace-nowrap shrink-0 cursor-pointer select-none disabled:opacity-40 disabled:cursor-not-allowed';

    switch (id) {
      case 'undo':
        return (
          <button
            key={id}
            type="button"
            onClick={handleUndo}
            disabled={history.past.length === 0}
            title="Undo (Ctrl+Z)"
            aria-label="Undo"
            className={baseCls}
          >
            <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Undo</span>
          </button>
        );
      case 'redo':
        return (
          <button
            key={id}
            type="button"
            onClick={handleRedo}
            disabled={history.future.length === 0}
            title="Redo (Ctrl+Y)"
            aria-label="Redo"
            className={baseCls}
          >
            <Redo2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Redo</span>
          </button>
        );
      case 'addText':
        return (
          <button key={id} type="button" onClick={handleAddText} className={baseCls}>
            <Type className="h-3.5 w-3.5" aria-hidden="true" />
            Text
          </button>
        );
      case 'addBox':
        return (
          <button
            key={id}
            type="button"
            onClick={() => setBoxPopup({ mode: 'create' })}
            className={baseCls}
          >
            <Box className="h-3.5 w-3.5" aria-hidden="true" />
            Box
          </button>
        );
      case 'addImage':
        return (
          <button
            key={id}
            type="button"
            onClick={() => imageInputRef.current?.click()}
            className={baseCls}
          >
            <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
            Image
          </button>
        );
      case 'addPoster':
        return (
          <button key={id} type="button" onClick={handleAddPoster} className={baseCls}>
            <LayoutTemplate className="h-3.5 w-3.5" aria-hidden="true" />
            Poster
          </button>
        );
      case 'wallpaper':
        return (
          <button
            key={id}
            type="button"
            onClick={() => wallpaperInputRef.current?.click()}
            className={baseCls}
          >
            <Wallpaper className="h-3.5 w-3.5" aria-hidden="true" />
            Wallpaper
          </button>
        );
      case 'colorHint':
        return (
          <button
            key={id}
            type="button"
            onClick={() => setColorHintOpen((v) => !v)}
            aria-expanded={colorHintOpen}
            className={`${baseCls} ${
              colorHintOpen ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]' : ''
            }`}
          >
            <Palette className="h-3.5 w-3.5" aria-hidden="true" />
            Colors
          </button>
        );
      default:
        return null;
    }
  };

  return (
    <div className="relative min-h-[100dvh]">
      {/* Per-note Wallpaper Backdrop */}
      {wallpaperUrl && (
        <>
          <img
            src={wallpaperUrl}
            alt=""
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 z-0 h-full w-full object-cover"
          />
          <div
            className="pointer-events-none fixed inset-0 z-0"
            style={{
              backgroundColor: activeTheme.isDark
                ? 'rgba(19, 20, 23, 0.78)'
                : 'rgba(247, 245, 240, 0.84)',
            }}
          />
        </>
      )}

      <div className="nx-view-enter relative z-10 mx-auto w-full max-w-4xl px-4 pb-24 pt-3 sm:px-6">
        {/* Sticky compact top bar (respects safe-area top & stays compact on mobile) */}
        <div className="sticky top-0 z-20 -mx-4 flex items-center justify-between gap-3 border-b border-[var(--nx-border)] bg-[var(--nx-bg)]/92 px-4 py-2.5 backdrop-blur-md sm:-mx-6 sm:px-6">
          <button
            type="button"
            onClick={handleBack}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--nx-radius)] px-3 py-2 text-sm font-medium text-[var(--nx-text)] hover:bg-[var(--nx-surface-alt)] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Notes
          </button>

          <div
            role="status"
            aria-live="polite"
            className="flex items-center gap-1.5 text-xs text-[var(--nx-text-muted)] whitespace-nowrap"
          >
            {saveState === 'saving' ? (
              <span>Saving…</span>
            ) : saveState === 'error' ? (
              <span className="text-red-600">Save failed</span>
            ) : (
              <>
                <Check className="h-3.5 w-3.5 text-[var(--nx-accent)]" aria-hidden="true" />
                <span>Saved</span>
              </>
            )}
          </div>
        </div>

        {/* Customizable Editor Toolbar */}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {visibleToolbar.map(renderToolbarBtn)}
          {note.wallpaper && (
            <button
              type="button"
              onClick={() => commitNote((cur) => ({ ...cur, wallpaper: undefined }))}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[calc(var(--nx-radius)-2px)] border border-[var(--nx-border)] bg-[var(--nx-surface)] px-3 py-2 text-xs font-medium text-[var(--nx-text-muted)] hover:text-[var(--nx-text)] whitespace-nowrap cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              Remove wallpaper
            </button>
          )}
        </div>

        {uploadError && (
          <p className="mt-2 text-xs text-red-600" role="alert">
            {uploadError}
          </p>
        )}

        {/* Color Syntax Quick Reference */}
        {colorHintOpen && (
          <div className="nx-popover-enter mt-3 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-[var(--nx-text)]">
                Inline color syntax
              </p>
              <button
                type="button"
                onClick={() => setColorHintOpen(false)}
                aria-label="Close color reference"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-md text-[var(--nx-text-muted)] hover:text-[var(--nx-text)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1 text-xs text-[var(--nx-text-muted)]">
              Type <code className="font-mono">colorname(text)</code> or{' '}
              <code className="font-mono">#f80(text)</code> /{' '}
              <code className="font-mono">#ff8800(text)</code> and it converts immediately when you type the closing bracket.
            </p>
            <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1.5 text-xs">
              {Object.entries(colorMap).map(([name, hex]) => (
                <span key={name} className="inline-flex items-center gap-1.5 font-mono">
                  <span
                    className="inline-block h-2.5 w-2.5 rounded-full border border-black/15"
                    style={{ backgroundColor: hex }}
                    aria-hidden="true"
                  />
                  <span style={{ color: activeTheme.isDark && name === 'black' ? '#d4d4d8' : undefined }}>
                    {name}
                  </span>
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Note Title */}
        <div className="mt-6">
          <input
            type="text"
            value={note.title}
            onChange={(e) => commitNote((cur) => ({ ...cur, title: e.target.value }), true)}
            placeholder="Untitled note"
            aria-label="Note title"
            className="w-full border-0 bg-transparent text-2xl font-semibold tracking-tight text-[var(--nx-text)] placeholder:text-[var(--nx-text-muted)]/60 outline-none sm:text-3xl"
            style={{ fontFamily: 'var(--nx-font-display)' }}
          />
          <p className="mt-1.5 text-xs text-[var(--nx-text-muted)] tabular-nums">
            Created {formatShortDate(note.createdAt)} · Updated {formatShortDate(note.updatedAt)}
          </p>
        </div>

        {/* Blocks Canvas */}
        <div className="mt-6 space-y-4">
          {note.blocks.map((block, index) => (
            <div key={block.id} className="group relative">
              {/* Block Controls (always tappable on touch devices) */}
              <div className="mb-1 flex items-center justify-end gap-1 opacity-80 hover:opacity-100 focus-within:opacity-100 transition-opacity">
                <button
                  type="button"
                  onClick={() => moveBlock(index, -1)}
                  disabled={index === 0}
                  aria-label="Move block up"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-md text-[var(--nx-text-muted)] hover:bg-[var(--nx-surface-alt)] disabled:opacity-30 cursor-pointer"
                >
                  <ArrowUp className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => moveBlock(index, 1)}
                  disabled={index === note.blocks.length - 1}
                  aria-label="Move block down"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-md text-[var(--nx-text-muted)] hover:bg-[var(--nx-surface-alt)] disabled:opacity-30 cursor-pointer"
                >
                  <ArrowDown className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => deleteBlock(block.id)}
                  aria-label="Delete block"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-md text-[var(--nx-text-muted)] hover:bg-red-50 hover:text-red-600 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>

              {block.type === 'text' && (
                <TextBlockEditor
                  spans={block.spans}
                  colorMap={colorMap}
                  fontFamily={editorFontStack}
                  fontSize={settings.editorFontSize}
                  onChange={(nextSpans, coalesce) =>
                    updateBlock(block.id, { ...block, spans: nextSpans }, coalesce)
                  }
                />
              )}

              {block.type === 'box' && (() => {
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
                  className="nx-item-enter p-4"
                  style={{
                    backgroundColor: block.backgroundColor,
                    border: `1px solid ${block.borderColor}`,
                    borderRadius: block.borderRadius,
                    color: boxTextColor,
                  }}
                >
                  <div className="flex items-start justify-between gap-2">
                    {block.title && (
                      <h3 className="text-sm font-semibold">{block.title}</h3>
                    )}
                    <button
                      type="button"
                      onClick={() => setBoxPopup({ mode: 'edit', block })}
                      className="ml-auto shrink-0 min-h-[44px] rounded-md px-3 py-2 text-xs font-medium opacity-85 hover:opacity-100 hover:bg-black/10 cursor-pointer"
                    >
                      Edit style
                    </button>
                  </div>
                  <textarea
                    value={block.text}
                    onChange={(e) =>
                      updateBlock(block.id, { ...block, text: e.target.value }, true)
                    }
                    rows={Math.max(2, block.text.split('\n').length)}
                    placeholder="Write inside this box…"
                    aria-label={block.title || 'Box text'}
                    className="mt-1.5 w-full resize-none border-0 bg-transparent text-sm leading-relaxed outline-none"
                    style={{
                      fontFamily: editorFontStack,
                      color: 'inherit',
                    }}
                  />
                </div>
                );
              })()}

              {block.type === 'image' && (
                <ImageBlockView
                  block={block}
                  onChange={(updated) => updateBlock(block.id, updated, true)}
                />
              )}

              {block.type === 'poster' && (
                <Suspense
                  fallback={
                    <div className="flex h-40 items-center justify-center rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] text-sm text-[var(--nx-text-muted)]">
                      Loading poster…
                    </div>
                  }
                >
                  <LazyPosterBlock
                    block={block}
                    templates={posterTemplates}
                    customFonts={customFonts}
                    onChange={(updated) => updateBlock(block.id, updated, true)}
                  />
                </Suspense>
              )}
            </div>
          ))}
        </div>

        {/* Hidden file inputs */}
        <input
          ref={imageInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleInsertImageFile}
        />
        <input
          ref={wallpaperInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleWallpaperFile}
        />

        {/* Box Create / Edit Popup */}
        {boxPopup && (
          <BoxPopup
            initial={boxPopup.block}
            defaultBg={activeTheme.colors.surfaceAlt}
            defaultBorder={activeTheme.colors.border}
            defaultRadius={activeTheme.cornerRadius}
            onCancel={() => setBoxPopup(null)}
            onSave={(value) => {
              if (boxPopup.mode === 'edit' && boxPopup.block) {
                updateBlock(boxPopup.block.id, {
                  ...boxPopup.block,
                  ...value,
                });
              } else {
                const newBox: BoxBlock = {
                  id: createId('box'),
                  type: 'box',
                  ...value,
                };
                commitNote((cur) => ({ ...cur, blocks: [...cur.blocks, newBox] }));
              }
              setBoxPopup(null);
            }}
          />
        )}
      </div>
    </div>
  );
};

export default NoteEditor;
