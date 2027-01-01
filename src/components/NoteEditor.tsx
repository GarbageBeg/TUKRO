import React, {
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowDown,
  ArrowDownUp,
  ArrowLeft,
  ArrowUp,
  Blocks,
  BookmarkPlus,
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  FileDown,
  Folder,
  Grid3x3,
  History,
  Keyboard,
  Lock,
  Maximize2,
  Minimize2,
  MoreHorizontal,
  Pencil,
  Pin,
  Rows3,
  SlidersHorizontal,
  Sparkles,
  Tag,
  Trash2,
  Type,
  Unlock,
  X,
} from 'lucide-react';
import type {
  BoxBlock,
  FolderRecord,
  ImageBlock,
  NoteBlock,
  NoteDocument,
  NoteSnapshotRecord,
  NoteTemplateRecord,
  PosterBlock as PosterBlockData,
  ReadSortDirection,
  ReadSortMode,
  ReaderTypographyConfig,
} from '../types/document';
import type {
  AddonRecord,
  AppSettings,
  CustomFontRecord,
  EditorToolbarItemId,
  ExtensionPermission,
  MarkdownTemplateDef,
  PosterTemplate,
  ReadingGestureActionId,
  ThemeDefinition,
  WallpaperAnimationId,
  WallpaperEffectsConfig,
} from '../types/settings';
import { useBackHandler } from '../core/backStack';
import {
  buildColorMap,
  convertAllColorSyntaxInText,
  mergeAdjacentSpans,
  replaceRangeWithSpan,
  resolveColorToken,
} from '../core/colorSyntax';
import { EDITOR_TOOLBAR_META, resolveFontStack, SYSTEM_FONTS } from '../core/constants';
import { createId, formatShortDate } from '../core/dates';
import { db, extractNotePlainText, isNoteEmpty, saveNoteSnapshot } from '../core/db';
import {
  DEFAULT_READER_TYPOGRAPHY,
  DEFAULT_READING_GESTURES,
  DEFAULT_SCROLL_ANIMATION,
} from '../core/defaults';
import {
  computeNoteStats,
  exportNoteMarkdownFile,
  exportPosterPngFile,
} from '../core/exportNotes';
import { triggerHaptic } from '../core/haptics';
import {
  createHistory,
  pushHistory,
  redoHistory,
  undoHistory,
  type HistoryState,
} from '../core/history';
import { compressAndStoreImage, useMediaBlobUrl } from '../core/imageUtils';
import {
  normalizeFixedGridBlocks,
  normalizeNoteLayoutMode,
  sortBlocksForReading,
} from '../core/gridLayout';
import { useKeyboardOffset } from '../core/keyboard';
import { useLongPress } from '../core/longPress';
import { buildPosterTextureStyle } from '../core/textures';
import { ToolbarButtonIconView } from '../core/toolbarIcons';
import {
  normalizeWallpaperEffects,
  WALLPAPER_ANIMATION_OPTIONS,
} from '../core/wallpaperEffects';
import { BoxPopup } from './BoxPopup';
import { FixedGridView } from './FixedGridView';
import { FolderPickerModal, TagEditorModal } from './FolderTagModals';
import { MarkdownView, toggleTaskCheckboxInSpans } from './MarkdownView';
import { NoteSnapshotModal } from './NoteSnapshotModal';
import { ReadingLightbox } from './ReadingLightbox';
import { ResizableBox } from './ResizableBox';
import { SandboxedWidgetFrame } from './SandboxedWidgetFrame';
import { TextBlockEditor } from './TextBlockEditor';
import { WallpaperBackdrop } from './WallpaperBackdrop';
import { ScrollProgressBar } from './ScrollProgressBar';
import { useScrollMotion } from '../hooks/useScrollMotion';
import { useReadingGestures } from '../hooks/useReadingGestures';

const PERMISSION_LABELS: Record<ExtensionPermission, { label: string; desc: string }> = {
  'note:read': {
    label: 'Read active note',
    desc: 'Allows the widget to read the current note title and plain text.',
  },
  'note:insert': {
    label: 'Insert into note',
    desc: 'Allows the widget to append Markdown or results to the end of the note.',
  },
  'storage:widget': {
    label: 'Private widget storage',
    desc: 'Allows the widget to save its own local history or state offline.',
  },
  'audio:playback': {
    label: 'Audio playback',
    desc: 'Plays local audio files or optional streams with lock-screen controls.',
  },
  'storage:local': {
    label: 'Local storage',
    desc: 'Saves playlist metadata, lyrics, customization settings, and optional cached audio.',
  },
};

function hasUnapprovedPermissions(addon: AddonRecord): boolean {
  const approved = new Set(addon.approvedPermissions ?? []);
  return (addon.requestedPermissions ?? []).some((p) => !approved.has(p));
}

const LazyPosterBlock = React.lazy(() => import('./PosterBlock'));

interface NoteEditorProps {
  initialNote: NoteDocument;
  initialMode?: 'read' | 'edit';
  folders: FolderRecord[];
  allTags: string[];
  markdownTemplates: MarkdownTemplateDef[];
  widgetAddons: AddonRecord[];
  settings: AppSettings;
  activeTheme: ThemeDefinition;
  posterTemplates: PosterTemplate[];
  customFonts: CustomFontRecord[];
  onBack: () => void;
  onNoteSaved: (note: NoteDocument) => void;
  onCreateFolder: (name: string) => Promise<FolderRecord | null>;
  onAssignFolder: (noteId: string, folderId: string | undefined) => Promise<void>;
  onSaveTags: (noteId: string, tags: string[]) => Promise<void>;
  onTogglePin: (noteId: string) => Promise<void>;
  onToggleAddon: (
    addon: AddonRecord,
    enabled: boolean,
    approvedPermissions?: ExtensionPermission[],
  ) => Promise<void>;
  onSavePosterTemplate: (
    template: PosterTemplate,
    includeImage: boolean,
    sourceImageBlobId?: string,
  ) => Promise<void>;
  onDeletePosterTemplate: (templateId: string) => Promise<void>;
  onUpdateSettings?: (patch: Partial<AppSettings>) => Promise<void>;
  onTrashNote?: (noteId: string) => Promise<void>;
  onToggleLock?: (noteId: string) => Promise<void>;
  prevNoteId?: string;
  nextNoteId?: string;
  onNavigateNote?: (noteId: string, mode?: 'read' | 'edit') => void;
  onOpenSearch?: () => void;
}

const AdaptiveBoxTextarea: React.FC<{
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

const ImageBlockView: React.FC<{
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

const BoxCardBlock: React.FC<{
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

export const NoteEditor: React.FC<NoteEditorProps> = ({
  initialNote,
  initialMode,
  folders,
  allTags,
  markdownTemplates,
  widgetAddons,
  settings,
  activeTheme,
  posterTemplates,
  customFonts,
  onBack,
  onNoteSaved,
  onCreateFolder,
  onAssignFolder,
  onSaveTags,
  onTogglePin,
  onToggleAddon,
  onSavePosterTemplate,
  onDeletePosterTemplate,
  onUpdateSettings,
  onTrashNote,
  onToggleLock,
  prevNoteId,
  nextNoteId,
  onNavigateNote,
  onOpenSearch,
}) => {
  const computeInitialMode = (n: NoteDocument): 'read' | 'edit' => {
    if (initialMode) return initialMode;
    if (settings.defaultNoteMode === 'read-non-empty' && !isNoteEmpty(n)) return 'read';
    return 'edit';
  };

  const [history, setHistory] = useState<HistoryState<NoteDocument>>(() =>
    createHistory(initialNote),
  );
  const [mode, setMode] = useState<'read' | 'edit'>(() => computeInitialMode(initialNote));
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'error'>('saved');
  const [boxPopup, setBoxPopup] = useState<{ mode: 'create' | 'edit'; block?: BoxBlock } | null>(
    null,
  );
  const [colorHintOpen, setColorHintOpen] = useState(false);
  const [pickerHex, setPickerHex] = useState('#c0392b');
  const [pickerText, setPickerText] = useState('');
  const [pickerHighlight, setPickerHighlight] = useState(false);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [widgetsOpen, setWidgetsOpen] = useState(false);
  const [manageWidgetsOpen, setManageWidgetsOpen] = useState(false);
  const [pendingApprovalAddon, setPendingApprovalAddon] = useState<AddonRecord | null>(null);
  const [folderModalOpen, setFolderModalOpen] = useState(false);
  const [tagModalOpen, setTagModalOpen] = useState(false);
  const [wallFxOpen, setWallFxOpen] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const [readerTypoOpen, setReaderTypoOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [snapshotsOpen, setSnapshotsOpen] = useState(false);
  const [lightboxBlockId, setLightboxBlockId] = useState<string | null>(null);
  const [activeBlockId, setActiveBlockId] = useState<string | null>(null);
  const [statusToast, setStatusToast] = useState('');
  const [toolbarCompressed, setToolbarCompressed] = useState<boolean>(
    () => settings.toolbarEditor.compressed ?? true,
  );
  const [uploadError, setUploadError] = useState('');

  const { bottomOffset, keyboardOpen } = useKeyboardOffset();

  const readingGesturesCfg = settings.readingGestures ?? DEFAULT_READING_GESTURES;
  const scrollAnimCfg = settings.scrollAnimation ?? DEFAULT_SCROLL_ANIMATION;
  const anyOverlayOpen =
    Boolean(lightboxBlockId) ||
    Boolean(boxPopup) ||
    templatesOpen ||
    widgetsOpen ||
    manageWidgetsOpen ||
    folderModalOpen ||
    tagModalOpen ||
    wallFxOpen ||
    moreMenuOpen ||
    snapshotsOpen ||
    Boolean(pendingApprovalAddon);

  const handleReadingGestureAction = useCallback(
    (action: ReadingGestureActionId) => {
      switch (action) {
        case 'nextNote':
          if (nextNoteId && onNavigateNote) onNavigateNote(nextNoteId, 'read');
          break;
        case 'prevNote':
          if (prevNoteId && onNavigateNote) onNavigateNote(prevNoteId, 'read');
          break;
        case 'enterEdit':
          setMode('edit');
          break;
        case 'goHome':
          onBack();
          break;
        case 'openAppearance':
          setReaderTypoOpen((v) => !v);
          break;
        case 'toggleImmersive':
          setFocusMode((v) => !v);
          break;
        case 'openSearch':
          if (onOpenSearch) onOpenSearch();
          else onBack();
          break;
        default:
          break;
      }
    },
    [nextNoteId, onBack, onNavigateNote, onOpenSearch, prevNoteId],
  );

  const canRunReadingGesture = useCallback(
    (action: ReadingGestureActionId) => {
      if (action === 'nextNote') return Boolean(nextNoteId && onNavigateNote);
      if (action === 'prevNote') return Boolean(prevNoteId && onNavigateNote);
      if (action === 'none') return false;
      return true;
    },
    [nextNoteId, onNavigateNote, prevNoteId],
  );

  const readingGestures = useReadingGestures({
    enabled: mode === 'read' && !anyOverlayOpen,
    config: readingGesturesCfg,
    canExecute: canRunReadingGesture,
    onAction: handleReadingGestureAction,
  });

  useScrollMotion({
    style: scrollAnimCfg.style,
    repeat: scrollAnimCfg.repeat,
    performanceMode: Boolean(settings.performanceMode),
    refreshKey: `${history.present.id}-${mode}-${history.present.layoutMode ?? 'flow'}-${history.present.blocks.length}`,
  });

  useEffect(() => {
    if (settings.toolbarEditor.compressed !== undefined) {
      setToolbarCompressed(settings.toolbarEditor.compressed);
    }
  }, [settings.toolbarEditor.compressed]);

  useBackHandler(Boolean(boxPopup), () => setBoxPopup(null));
  useBackHandler(colorHintOpen, () => setColorHintOpen(false));
  useBackHandler(templatesOpen, () => setTemplatesOpen(false));
  useBackHandler(widgetsOpen, () => setWidgetsOpen(false));
  useBackHandler(wallFxOpen, () => setWallFxOpen(false));
  useBackHandler(readerTypoOpen, () => setReaderTypoOpen(false));
  useBackHandler(moreMenuOpen, () => setMoreMenuOpen(false));
  useBackHandler(snapshotsOpen, () => setSnapshotsOpen(false));
  useBackHandler(Boolean(lightboxBlockId), () => setLightboxBlockId(null));
  useBackHandler(Boolean(pendingApprovalAddon), () => setPendingApprovalAddon(null));

  const lastEditTimeRef = useRef<number>(0);
  const saveTimerRef = useRef<number | null>(null);
  const isInitialMountRef = useRef(true);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const wallpaperInputRef = useRef<HTMLInputElement>(null);
  const activeSelectionRef = useRef<{
    blockId: string;
    start: number;
    end: number;
    text: string;
  } | null>(null);
  const lastFocusedEditableRef = useRef<HTMLTextAreaElement | HTMLInputElement | null>(null);
  const keepKeyboardOpen = Boolean(settings.keepKeyboardOpen);

  const refocusLastEditable = useCallback(() => {
    if (!keepKeyboardOpen || mode !== 'edit') return;
    window.requestAnimationFrame(() => {
      const target = lastFocusedEditableRef.current;
      if (target && target.isConnected && !target.disabled) {
        target.focus({ preventScroll: true });
      }
    });
  }, [keepKeyboardOpen, mode]);

  const toggleKeepKeyboard = () => {
    if (!onUpdateSettings) return;
    triggerHaptic('tap');
    const next = !keepKeyboardOpen;
    void onUpdateSettings({ keepKeyboardOpen: next });
    flashStatus(next ? 'Keyboard stays visible in Edit mode' : 'Keyboard auto-hide restored');
    if (next) {
      window.requestAnimationFrame(() => {
        const target = lastFocusedEditableRef.current;
        if (target && target.isConnected && !target.disabled) {
          target.focus({ preventScroll: true });
        }
      });
    }
  };

  const note = history.present;
  const wallpaperUrl = useMediaBlobUrl(note.wallpaper);

  const colorMap = useMemo(
    () => buildColorMap(activeTheme.namedColors),
    [activeTheme.namedColors],
  );
  const readerTypo: ReaderTypographyConfig = useMemo(
    () => ({
      ...DEFAULT_READER_TYPOGRAPHY,
      ...(settings.readerTypography ?? {}),
    }),
    [settings.readerTypography],
  );

  const effectiveReadFontStack = useMemo(() => {
    if (readerTypo.fontOverride === 'sans') return SYSTEM_FONTS[0].stack;
    if (readerTypo.fontOverride === 'serif') return SYSTEM_FONTS[1].stack;
    if (readerTypo.fontOverride === 'mono') return SYSTEM_FONTS[2].stack;
    return resolveFontStack(settings.editorFont, customFonts);
  }, [customFonts, readerTypo.fontOverride, settings.editorFont]);

  const editorFontStack = useMemo(
    () => resolveFontStack(settings.editorFont, customFonts),
    [customFonts, settings.editorFont],
  );
  const noteStats = useMemo(() => computeNoteStats(note), [note]);

  const flashStatus = useCallback((msg: string) => {
    setStatusToast(msg);
    window.setTimeout(() => {
      setStatusToast((cur) => (cur === msg ? '' : cur));
    }, 2200);
  }, []);

  const folderName = useMemo(
    () => (note.folderId ? folders.find((f) => f.id === note.folderId)?.name : undefined),
    [folders, note.folderId],
  );
  const plainTextForWidgets = useMemo(() => extractNotePlainText(note), [note]);

  const activeWidgetAddons = useMemo(() => {
    const overrides = note.addonOverrides ?? {};
    return widgetAddons.filter((addon) => {
      const ov = overrides[addon.id];
      const wanted = ov === true || (ov === undefined && addon.enabled);
      return wanted && !hasUnapprovedPermissions(addon);
    });
  }, [note.addonOverrides, widgetAddons]);

  // Sync when switching to another note id
  useEffect(() => {
    setHistory(createHistory(initialNote));
    setMode(computeInitialMode(initialNote));
    isInitialMountRef.current = true;
    setSaveState('saved');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialNote.id]);

  // Keep locked state synced if PIN setup/unlock updates it externally
  useEffect(() => {
    setHistory((prev) => {
      if (prev.present.id !== initialNote.id) return prev;
      if (Boolean(prev.present.locked) === Boolean(initialNote.locked)) return prev;
      return {
        ...prev,
        present: { ...prev.present, locked: initialNote.locked },
      };
    });
  }, [initialNote.id, initialNote.locked]);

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

  // Flush pending autosave when app goes background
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

  const setAddonOverrideForNote = useCallback(
    (addonId: string, state: 'default' | 'on' | 'off') => {
      commitNote((cur) => {
        const next = { ...(cur.addonOverrides ?? {}) };
        if (state === 'default') delete next[addonId];
        else next[addonId] = state === 'on';
        return {
          ...cur,
          addonOverrides: Object.keys(next).length > 0 ? next : undefined,
        };
      });
    },
    [commitNote],
  );

  const handleRequestEnableAddonForNote = (addon: AddonRecord) => {
    if (hasUnapprovedPermissions(addon)) {
      setPendingApprovalAddon(addon);
      return;
    }
    setAddonOverrideForNote(addon.id, 'on');
  };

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
    const stamped: NoteBlock = { ...nextBlock, updatedAt: Date.now() };
    commitNote(
      (cur) => ({
        ...cur,
        blocks: cur.blocks.map((b) => (b.id === blockId ? stamped : b)),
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

  const swapBlocks = (fromIndex: number, toIndex: number) => {
    commitNote((cur) => {
      if (
        fromIndex === toIndex ||
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= cur.blocks.length ||
        toIndex >= cur.blocks.length
      ) {
        return cur;
      }
      const next = [...cur.blocks];
      [next[fromIndex], next[toIndex]] = [next[toIndex], next[fromIndex]];
      return { ...cur, blocks: next };
    });
  };

  const duplicateBlock = (blockId: string) => {
    const now = Date.now();
    commitNote((cur) => {
      const idx = cur.blocks.findIndex((b) => b.id === blockId);
      if (idx === -1) return cur;
      const src = cur.blocks[idx];
      const clone: NoteBlock = {
        ...JSON.parse(JSON.stringify(src)),
        id: createId(src.type === 'poster' ? 'poster' : src.type === 'box' ? 'box' : src.type === 'image' ? 'imgb' : 'txt'),
        createdAt: now,
        updatedAt: now,
      };
      const next = [...cur.blocks];
      next.splice(idx + 1, 0, clone);
      return { ...cur, blocks: next };
    });
    triggerHaptic('snap');
    flashStatus('Block duplicated');
  };

  const insertMarkdownSnippet = useCallback(
    (snippet: string) => {
      commitNote((cur) => {
        const parsed = convertAllColorSyntaxInText(snippet, colorMap).spans;
        const idx = [...cur.blocks].map((b) => b.type).lastIndexOf('text');
        if (idx === -1) {
          return {
            ...cur,
            blocks: [
              ...cur.blocks,
              { id: createId('txt'), type: 'text', spans: mergeAdjacentSpans(parsed) },
            ],
          };
        }
        const blk = cur.blocks[idx];
        if (blk.type !== 'text') return cur;
        const lastSpan = blk.spans[blk.spans.length - 1];
        const needsNewline =
          lastSpan && lastSpan.text.length > 0 && !lastSpan.text.endsWith('\n');
        const prefixSpans = needsNewline ? [{ text: '\n' }] : [];
        const nextSpans = mergeAdjacentSpans([...blk.spans, ...prefixSpans, ...parsed]);
        const nextBlocks = [...cur.blocks];
        nextBlocks[idx] = { ...blk, spans: nextSpans };
        return { ...cur, blocks: nextBlocks };
      });
    },
    [colorMap, commitNote],
  );

  const openColorPickerPanel = useCallback(() => {
    setColorHintOpen((prev) => {
      const next = !prev;
      if (next && activeSelectionRef.current?.text) {
        setPickerText(activeSelectionRef.current.text);
      }
      return next;
    });
  }, []);

  const handleApplyManualColor = () => {
    const resolved =
      resolveColorToken(pickerHex, colorMap) ||
      (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(pickerHex.trim()) ? pickerHex.trim() : '#c0392b');
    const chosenText = pickerText.trim() || activeSelectionRef.current?.text?.trim() || 'Colored text';
    const sel = activeSelectionRef.current;

    commitNote((cur) => {
      if (sel && sel.text && sel.end > sel.start && !pickerHighlight) {
        const targetIdx = cur.blocks.findIndex((b) => b.id === sel.blockId && b.type === 'text');
        if (targetIdx !== -1) {
          const target = cur.blocks[targetIdx];
          if (target.type === 'text') {
            const nextSpans = mergeAdjacentSpans(
              replaceRangeWithSpan(target.spans, sel.start, sel.end, {
                text: chosenText,
                color: resolved,
              }),
            );
            const nextBlocks = [...cur.blocks];
            nextBlocks[targetIdx] = { ...target, spans: nextSpans };
            return { ...cur, blocks: nextBlocks };
          }
        }
      }

      const coloredSpans = pickerHighlight
        ? [{ text: '==' }, { text: chosenText, color: resolved }, { text: '==' }]
        : [{ text: chosenText, color: resolved }];

      const preferredIdx = sel
        ? cur.blocks.findIndex((b) => b.id === sel.blockId && b.type === 'text')
        : -1;
      const idx =
        preferredIdx !== -1
          ? preferredIdx
          : [...cur.blocks].map((b) => b.type).lastIndexOf('text');

      if (idx === -1) {
        return {
          ...cur,
          blocks: [
            ...cur.blocks,
            { id: createId('txt'), type: 'text', spans: mergeAdjacentSpans(coloredSpans) },
          ],
        };
      }
      const blk = cur.blocks[idx];
      if (blk.type !== 'text') return cur;
      const lastSpan = blk.spans[blk.spans.length - 1];
      const needsSpace =
        lastSpan && lastSpan.text.length > 0 && !/[\s\n]$/.test(lastSpan.text);
      const nextSpans = mergeAdjacentSpans([
        ...blk.spans,
        ...(needsSpace ? [{ text: ' ' }] : []),
        ...coloredSpans,
      ]);
      const nextBlocks = [...cur.blocks];
      nextBlocks[idx] = { ...blk, spans: nextSpans };
      return { ...cur, blocks: nextBlocks };
    }, false);

    setPickerText('');
    activeSelectionRef.current = null;
    setColorHintOpen(false);
  };

  const handleAddText = () => {
    const now = Date.now();
    commitNote((cur) => ({
      ...cur,
      blocks: [
        ...cur.blocks,
        { id: createId('txt'), type: 'text', spans: [{ text: '' }], createdAt: now, updatedAt: now },
      ],
    }));
  };

  const handleAddPoster = () => {
    const now = Date.now();
    const tpl = posterTemplates[0];
    const poster: PosterBlockData = {
      id: createId('poster'),
      type: 'poster',
      templateId: tpl?.id,
      panelSide: tpl?.panelSide ?? 'right',
      panelWidth: tpl?.panelWidth ?? 42,
      autoAdaptText: tpl?.autoAdaptText ?? true,
      height: tpl?.height,
      widthPct: tpl?.widthPct,
      backgroundColor: tpl?.backgroundColor ?? activeTheme.colors.surfaceAlt,
      panelBackgroundColor: tpl?.panelBackgroundColor ?? activeTheme.colors.surface,
      borderColor: tpl?.borderColor ?? activeTheme.colors.border,
      textColor: tpl?.textColor ?? activeTheme.colors.text,
      font: tpl?.font ?? 'editorial-serif',
      textSize: tpl?.textSize ?? 16,
      text: tpl?.sampleText ?? 'Add your poster note here.',
      imageBlobId: tpl?.defaultImageBlobId,
      imageFit: tpl?.imageFit ?? 'contain',
      imagePositionX: tpl?.imagePositionX ?? 50,
      imagePositionY: tpl?.imagePositionY ?? 50,
      imageZoom: tpl?.imageZoom ?? 1,
      textureId: tpl?.textureId,
      customTextureBlobId: tpl?.customTextureBlobId,
      textureOpacity: tpl?.textureOpacity,
      textureScale: tpl?.textureScale,
      textureTarget: tpl?.textureTarget,
      textureBlend: tpl?.textureBlend,
      createdAt: now,
      updatedAt: now,
    };
    commitNote((cur) => ({ ...cur, blocks: [...cur.blocks, poster] }));
  };

  const layoutMode = normalizeNoteLayoutMode(note.layoutMode);
  const isFixedMode = layoutMode === 'fixed';

  const handleSelectLayoutMode = (target: 'flow' | 'fixed') => {
    commitNote((cur) => {
      if (target === 'flow') {
        return { ...cur, layoutMode: 'flow' };
      }
      const cfg = cur.fixedGrid ?? { rows: 2, cols: 2 };
      return {
        ...cur,
        layoutMode: 'fixed',
        fixedGrid: cfg,
        blocks: normalizeFixedGridBlocks(cur.blocks, cfg.cols),
      };
    });
  };

  const handleInsertImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadError('');
    try {
      const record = await compressAndStoreImage(file);
      const now = Date.now();
      const imgBlock: ImageBlock = {
        id: createId('imgb'),
        type: 'image',
        blobId: record.id,
        alt: file.name,
        caption: '',
        createdAt: now,
        updatedAt: now,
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
      const record = await compressAndStoreImage(file, {
        maxWidth: 1920,
        maxHeight: 1920,
        quality: 0.8,
      });
      commitNote((cur) => ({ ...cur, wallpaper: record.id }));
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Could not set wallpaper.');
    }
  };

  const handleBack = async () => {
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const finalNote: NoteDocument = { ...note, updatedAt: Date.now() };
    await db.notes.put(finalNote);
    if (history.past.length > 0) {
      await saveNoteSnapshot(finalNote, 'Auto checkpoint').catch(() => null);
    }
    onNoteSaved(finalNote);
    onBack();
  };

  const handleExportMarkdown = async () => {
    setMoreMenuOpen(false);
    try {
      const res = await exportNoteMarkdownFile(note);
      if (res !== 'cancelled') {
        triggerHaptic('success');
        flashStatus(res === 'shared' ? 'Shared Markdown file' : 'Exported Markdown (.md)');
      }
    } catch (err) {
      triggerHaptic('warning');
      setUploadError(err instanceof Error ? err.message : 'Could not export Markdown.');
    }
  };

  const handleExportPosterPng = async (poster: PosterBlockData) => {
    try {
      const res = await exportPosterPngFile(poster, customFonts);
      if (res !== 'cancelled') {
        triggerHaptic('success');
        flashStatus(res === 'shared' ? 'Shared PNG poster' : 'Saved poster PNG');
      }
    } catch (err) {
      triggerHaptic('warning');
      setUploadError(err instanceof Error ? err.message : 'Could not render poster PNG.');
    }
  };

  const handleSaveNoteAsTemplate = async () => {
    setMoreMenuOpen(false);
    const tpl: NoteTemplateRecord = {
      id: createId('ntpl'),
      name: note.title.trim() || 'Custom Template',
      description: `${note.blocks.length} blocks · ${layoutMode === 'fixed' ? 'Fixed Grid' : 'Flow layout'}`,
      builtIn: false,
      layoutMode: layoutMode === 'fixed' ? 'fixed' : 'flow',
      fixedGrid: note.fixedGrid,
      tags: note.tags,
      blocks: JSON.parse(JSON.stringify(note.blocks)),
      createdAt: Date.now(),
    };
    await db.noteTemplates.put(tpl);
    triggerHaptic('success');
    flashStatus(`Saved template “${tpl.name}”`);
  };

  const updateReaderTypo = (patch: Partial<ReaderTypographyConfig>) => {
    if (!onUpdateSettings) return;
    triggerHaptic('tap');
    void onUpdateSettings({
      readerTypography: { ...readerTypo, ...patch },
    });
  };

  const handleToolbarWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      e.currentTarget.scrollLeft += e.deltaY;
    }
  };

  const visibleToolbar = useMemo(
    () =>
      settings.toolbarEditor.order.filter(
        (id) => !settings.toolbarEditor.hidden.includes(id),
      ),
    [settings.toolbarEditor],
  );

  const compressedQuickTools = useMemo(() => {
    const priority: EditorToolbarItemId[] = [
      'undo',
      'redo',
      'addText',
      'addBox',
      'addPoster',
      'colorHint',
      'taskList',
      'heading',
    ];
    const picked: EditorToolbarItemId[] = [];
    for (const id of priority) {
      if (visibleToolbar.includes(id) && picked.length < 7) {
        picked.push(id);
      }
    }
    for (const id of visibleToolbar) {
      if (!picked.includes(id) && picked.length < 7) {
        picked.push(id);
      }
    }
    return picked;
  }, [visibleToolbar]);

  const toggleToolbarCompressed = () => {
    const next = !toolbarCompressed;
    setToolbarCompressed(next);
    if (onUpdateSettings) {
      void onUpdateSettings({
        toolbarEditor: { ...settings.toolbarEditor, compressed: next },
      });
    }
  };

  const tbRows = Math.min(4, Math.max(1, settings.toolbarEditor.rows ?? 1));
  const tbCols = settings.toolbarEditor.columns ?? 'auto';
  const tbSize = settings.toolbarEditor.buttonSize ?? 'medium';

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

  const renderEditorToolBtn = (id: EditorToolbarItemId, forceIconOnly = false) => {
    if (id === 'templates' && markdownTemplates.length === 0) {
      return null;
    }

    const custom = settings.toolbarEditor.items?.[id];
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

    let onClick: (() => void) | undefined;
    let disabled = false;
    let isActive = false;

    switch (id) {
      case 'undo':
        onClick = handleUndo;
        disabled = history.past.length === 0;
        break;
      case 'redo':
        onClick = handleRedo;
        disabled = history.future.length === 0;
        break;
      case 'addText':
        onClick = handleAddText;
        break;
      case 'addBox':
        onClick = () => setBoxPopup({ mode: 'create' });
        break;
      case 'addImage':
        onClick = () => imageInputRef.current?.click();
        break;
      case 'addPoster':
        onClick = handleAddPoster;
        break;
      case 'wallpaper':
        onClick = () => wallpaperInputRef.current?.click();
        break;
      case 'colorHint':
        onClick = openColorPickerPanel;
        isActive = colorHintOpen;
        break;
      case 'heading':
        onClick = () => insertMarkdownSnippet('## ');
        break;
      case 'bold':
        onClick = () => insertMarkdownSnippet('**bold text**');
        break;
      case 'italic':
        onClick = () => insertMarkdownSnippet('*italic text*');
        break;
      case 'bulletList':
        onClick = () => insertMarkdownSnippet('- ');
        break;
      case 'taskList':
        onClick = () => insertMarkdownSnippet('- [ ] ');
        break;
      case 'quote':
        onClick = () => insertMarkdownSnippet('> ');
        break;
      case 'code':
        onClick = () => insertMarkdownSnippet('```\ncode\n```');
        break;
      case 'link':
        onClick = () => insertMarkdownSnippet('[link text](https://example.com)');
        break;
      case 'inlineMath':
        onClick = () => insertMarkdownSnippet('$x^2$');
        break;
      case 'mathBlock':
        onClick = () => insertMarkdownSnippet('$$\nE = mc^2\n$$');
        break;
      case 'highlight':
        onClick = () => insertMarkdownSnippet('==highlight==');
        break;
      case 'callout':
        onClick = () => insertMarkdownSnippet(':::note\nCallout text\n:::');
        break;
      case 'templates':
        onClick = () => setTemplatesOpen((v) => !v);
        isActive = templatesOpen;
        break;
      default:
        return null;
    }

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

    const handleToolClick = () => {
      onClick?.();
      if (!opensOverlay) {
        refocusLastEditable();
      }
    };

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
        onClick={handleToolClick}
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

  const activeWallFx = normalizeWallpaperEffects(
    note.wallpaperEffects ?? settings.wallpaperEffects,
  );
  const updateNoteWallFx = (patch: Partial<WallpaperEffectsConfig>) => {
    commitNote((cur) => ({
      ...cur,
      wallpaperEffects: {
        ...normalizeWallpaperEffects(cur.wallpaperEffects ?? settings.wallpaperEffects),
        ...patch,
      },
    }));
  };

  return (
    <div
      className="relative min-h-[100dvh]"
      {...readingGestures.gestureHandlers}
      onFocusCapture={(e) => {
        const el = e.target;
        if (
          el instanceof HTMLTextAreaElement ||
          (el instanceof HTMLInputElement && (el.type === 'text' || el.type === 'search' || !el.type))
        ) {
          lastFocusedEditableRef.current = el;
        }
      }}
    >
      <ScrollProgressBar enabled={Boolean(scrollAnimCfg.progressBar)} />

      {/* Live Reading Gesture HUD */}
      {mode === 'read' && readingGestures.hud && (
        <div
          aria-live="polite"
          className={`nx-gesture-hud pointer-events-none fixed left-1/2 top-20 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold shadow-lg backdrop-blur-md ${
            readingGestures.hud.ready
              ? 'border-[var(--nx-accent)] bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)]'
              : 'border-[var(--nx-border)] bg-[var(--nx-surface)]/92 text-[var(--nx-text)]'
          }`}
        >
          {readingGestures.hud.kind === 'swipeRight' && (
            <ChevronLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          <span className="whitespace-nowrap">{readingGestures.hud.label}</span>
          {readingGestures.hud.kind === 'swipeLeft' && (
            <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          )}
        </div>
      )}

      {/* Brief Gesture Feedback Toast */}
      {mode === 'read' && !readingGestures.hud && readingGestures.flashMsg && (
        <div
          aria-live="polite"
          className="nx-gesture-hud pointer-events-none fixed left-1/2 top-20 z-50 -translate-x-1/2 rounded-full border border-[var(--nx-border)] bg-[var(--nx-surface)]/95 px-3.5 py-1.5 text-xs font-medium text-[var(--nx-text)] shadow-md backdrop-blur-md"
        >
          {readingGestures.flashMsg}
        </div>
      )}

      {/* Per-note Wallpaper, Visual Effects & Top-Layer Animation */}
      {(wallpaperUrl || note.wallpaperEffects?.animation) && (
        <WallpaperBackdrop
          imageUrl={wallpaperUrl}
          fit="cover"
          scrimPct={activeTheme.isDark ? 64 : 74}
          isDark={activeTheme.isDark}
          accentColor={activeTheme.colors.accent}
          effects={activeWallFx}
          respectReducedMotion={settings.animation.respectReducedMotion}
          performanceMode={Boolean(settings.performanceMode)}
        />
      )}

      <div
        style={
          readingGestures.dragOffsetX !== 0
            ? {
                transform: `translate3d(${readingGestures.dragOffsetX}px, 0, 0)`,
                transition: 'none',
              }
            : {
                transform: 'translate3d(0, 0, 0)',
                transition: 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)',
              }
        }
        className={`nx-view-enter relative z-10 mx-auto w-full ${
          isFixedMode
            ? `flex min-h-[100dvh] flex-col px-2.5 pt-2 sm:px-4 ${
                mode === 'edit'
                  ? toolbarCompressed
                    ? 'pb-16'
                    : tbRows > 1 || typeof tbCols === 'number'
                      ? 'pb-44'
                      : 'pb-28'
                  : 'pb-3'
              }`
            : `max-w-4xl px-4 pt-3 sm:px-6 ${
                mode === 'edit'
                  ? toolbarCompressed
                    ? 'pb-24'
                    : tbRows > 1 || typeof tbCols === 'number'
                      ? 'pb-56'
                      : 'pb-40'
                  : 'pb-20'
              }`
        }`}
      >
        {/* Sticky compact top bar */}
        <div
          className={`nx-sticky-bar nx-blur-bar flex shrink-0 items-center justify-between gap-2 border-b border-[var(--nx-border)] py-2 transition-opacity duration-200 ${
            isFixedMode
              ? '-mx-2.5 px-2.5 sm:-mx-4 sm:px-4'
              : '-mx-4 px-3 sm:-mx-6 sm:px-5'
          } ${focusMode ? 'opacity-25 hover:opacity-100 focus-within:opacity-100' : ''}`}
        >
          <button
            type="button"
            onClick={() => {
              triggerHaptic('tap');
              void handleBack();
            }}
            className="nx-press inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--nx-radius)] px-2.5 py-2 text-sm font-medium text-[var(--nx-text)] hover:bg-[var(--nx-surface-alt)] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Notes</span>
          </button>

          <div className="flex items-center gap-1">
            {/* Reading / Edit Mode Toggle */}
            <button
              type="button"
              onClick={() => {
                triggerHaptic('tap');
                setMode((m) => (m === 'read' ? 'edit' : 'read'));
              }}
              aria-label={mode === 'read' ? 'Switch to Edit mode' : 'Switch to Reading mode'}
              className={`nx-press inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--nx-radius)] border px-3 text-xs font-semibold whitespace-nowrap cursor-pointer ${
                mode === 'read'
                  ? 'border-[var(--nx-accent)] bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)]'
                  : 'border-[var(--nx-border)] bg-[var(--nx-surface)] text-[var(--nx-text)]'
              }`}
            >
              {mode === 'read' ? (
                <>
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  Edit
                </>
              ) : (
                <>
                  <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  Read
                </>
              )}
            </button>

            {/* Flow / Fixed Grid Layout Switcher */}
            <div
              className="inline-flex overflow-hidden rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)]"
              role="group"
              aria-label="Note layout mode"
            >
              {(
                [
                  { id: 'flow', label: 'Flow', Icon: Rows3 },
                  { id: 'fixed', label: 'Grid', Icon: Grid3x3 },
                ] as const
              ).map(({ id, label, Icon }) => {
                const active = layoutMode === id;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={active}
                    aria-label={`${label} layout`}
                    title={`${label} layout`}
                    onClick={() => {
                      triggerHaptic('tap');
                      handleSelectLayoutMode(id);
                    }}
                    className={`nx-press inline-flex min-h-[42px] items-center gap-1 px-2.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                        : 'text-[var(--nx-text-muted)] hover:text-[var(--nx-text)]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="hidden md:inline">{label}</span>
                  </button>
                );
              })}
            </div>

            {mode === 'read' && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('tap');
                  setReaderTypoOpen((v) => !v);
                }}
                aria-label="Reader typography controls"
                aria-expanded={readerTypoOpen}
                title="Reader typography & spacing"
                className={`nx-press min-h-[44px] min-w-[44px] flex items-center justify-center rounded-[var(--nx-radius)] cursor-pointer ${
                  readerTypoOpen
                    ? 'bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                    : 'text-[var(--nx-text-muted)]'
                }`}
              >
                <Type className="h-4 w-4" aria-hidden="true" />
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                triggerHaptic('tap');
                setFocusMode((v) => !v);
              }}
              aria-label={focusMode ? 'Exit focus mode' : 'Enter focus mode'}
              aria-pressed={focusMode}
              title={focusMode ? 'Exit focus mode' : 'Focus mode'}
              className={`nx-press min-h-[44px] min-w-[44px] hidden sm:flex items-center justify-center rounded-[var(--nx-radius)] cursor-pointer ${
                focusMode
                  ? 'bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                  : 'text-[var(--nx-text-muted)]'
              }`}
            >
              {focusMode ? (
                <Minimize2 className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Maximize2 className="h-4 w-4" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={async () => {
                triggerHaptic('tap');
                commitNote((cur) => ({ ...cur, pinned: !cur.pinned }));
                await onTogglePin(note.id);
              }}
              aria-label={note.pinned ? 'Unpin note' : 'Pin note'}
              className={`nx-press min-h-[44px] min-w-[44px] hidden md:flex items-center justify-center rounded-[var(--nx-radius)] cursor-pointer ${
                note.pinned
                  ? 'text-[var(--nx-accent)] bg-[var(--nx-surface-alt)]'
                  : 'text-[var(--nx-text-muted)]'
              }`}
            >
              <Pin className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => {
                triggerHaptic('tap');
                setFolderModalOpen(true);
              }}
              aria-label="Assign folder"
              className="nx-press min-h-[44px] min-w-[44px] hidden md:flex items-center justify-center rounded-[var(--nx-radius)] text-[var(--nx-text-muted)] cursor-pointer"
            >
              <Folder className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => {
                triggerHaptic('tap');
                setTagModalOpen(true);
              }}
              aria-label="Manage tags"
              className="nx-press min-h-[44px] min-w-[44px] hidden md:flex items-center justify-center rounded-[var(--nx-radius)] text-[var(--nx-text-muted)] cursor-pointer"
            >
              <Tag className="h-4 w-4" aria-hidden="true" />
            </button>

            {mode === 'edit' && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('tap');
                  setWallFxOpen((v) => !v);
                }}
                aria-label="Wallpaper effects and animations"
                aria-expanded={wallFxOpen}
                title="Wallpaper effects & animations"
                className={`nx-press min-h-[44px] min-w-[44px] flex items-center justify-center rounded-[var(--nx-radius)] cursor-pointer ${
                  wallFxOpen
                    ? 'bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                    : 'text-[var(--nx-text-muted)]'
                }`}
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
              </button>
            )}

            {widgetAddons.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('tap');
                  setWidgetsOpen((v) => !v);
                }}
                aria-label="Toggle extensions"
                aria-expanded={widgetsOpen}
                className={`nx-press min-h-[44px] min-w-[44px] flex items-center justify-center rounded-[var(--nx-radius)] cursor-pointer ${
                  widgetsOpen
                    ? 'bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                    : 'text-[var(--nx-text-muted)]'
                }`}
              >
                <Blocks className="h-4 w-4" aria-hidden="true" />
              </button>
            )}

            {/* Studio Actions Drawer Trigger */}
            <button
              type="button"
              onClick={() => {
                triggerHaptic('tap');
                setMoreMenuOpen((v) => !v);
              }}
              aria-label="More note actions"
              aria-expanded={moreMenuOpen}
              title="History, Export, Lock, Templates & Trash"
              className={`nx-press min-h-[44px] min-w-[44px] flex items-center justify-center rounded-[var(--nx-radius)] cursor-pointer ${
                moreMenuOpen
                  ? 'bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                  : 'text-[var(--nx-text-muted)]'
              }`}
            >
              <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
            </button>

            <div
              role="status"
              aria-live="polite"
              className="hidden sm:flex items-center gap-1 pl-1 text-xs text-[var(--nx-text-muted)] whitespace-nowrap"
            >
              {saveState === 'saving' ? (
                <span>Saving…</span>
              ) : saveState === 'error' ? (
                <span className="text-red-600">Error</span>
              ) : (
                <Check className="h-4 w-4 text-[var(--nx-accent)]" aria-label="Saved" />
              )}
            </div>
          </div>
        </div>

        {(uploadError || statusToast) && (
          <div className="mt-2.5 flex items-center justify-between gap-2 text-xs">
            {uploadError ? (
              <p className="text-red-600" role="alert">
                {uploadError}
              </p>
            ) : (
              <p className="font-medium text-[var(--nx-accent)]" role="status">
                {statusToast}
              </p>
            )}
          </div>
        )}

        {/* Studio Actions Menu Drawer */}
        {moreMenuOpen && (
          <div className="nx-popover-enter nx-surface-card mt-3 rounded-[var(--nx-radius)] p-3 space-y-2">
            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-semibold text-[var(--nx-text)]">Note studio actions</span>
              <button
                type="button"
                onClick={() => setMoreMenuOpen(false)}
                aria-label="Close actions"
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-md text-[var(--nx-text-muted)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('tap');
                  setMoreMenuOpen(false);
                  setFocusMode((v) => !v);
                }}
                className="nx-press flex min-h-[44px] items-center gap-2 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-xs font-medium text-[var(--nx-text)] hover:border-[var(--nx-accent)] cursor-pointer"
              >
                {focusMode ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                <span>{focusMode ? 'Exit focus' : 'Focus mode'}</span>
              </button>
              {mode === 'edit' && onUpdateSettings && (
                <button
                  type="button"
                  aria-pressed={keepKeyboardOpen}
                  onMouseDown={(e) => {
                    if (keepKeyboardOpen) e.preventDefault();
                  }}
                  onClick={() => {
                    setMoreMenuOpen(false);
                    toggleKeepKeyboard();
                  }}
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
                onClick={() => {
                  triggerHaptic('tap');
                  setMoreMenuOpen(false);
                  setSnapshotsOpen(true);
                }}
                className="nx-press flex min-h-[44px] items-center gap-2 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-xs font-medium text-[var(--nx-text)] hover:border-[var(--nx-accent)] cursor-pointer"
              >
                <History className="h-3.5 w-3.5" />
                <span>Version history</span>
              </button>
              <button
                type="button"
                onClick={() => void handleExportMarkdown()}
                className="nx-press flex min-h-[44px] items-center gap-2 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-xs font-medium text-[var(--nx-text)] hover:border-[var(--nx-accent)] cursor-pointer"
              >
                <FileDown className="h-3.5 w-3.5" />
                <span>Export Markdown</span>
              </button>
              <button
                type="button"
                onClick={() => void handleSaveNoteAsTemplate()}
                className="nx-press flex min-h-[44px] items-center gap-2 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-xs font-medium text-[var(--nx-text)] hover:border-[var(--nx-accent)] cursor-pointer"
              >
                <BookmarkPlus className="h-3.5 w-3.5" />
                <span>Save template</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMoreMenuOpen(false);
                  setFolderModalOpen(true);
                }}
                className="nx-press flex md:hidden min-h-[44px] items-center gap-2 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-xs font-medium text-[var(--nx-text)] cursor-pointer"
              >
                <Folder className="h-3.5 w-3.5" />
                <span>Folder</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMoreMenuOpen(false);
                  setTagModalOpen(true);
                }}
                className="nx-press flex md:hidden min-h-[44px] items-center gap-2 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-xs font-medium text-[var(--nx-text)] cursor-pointer"
              >
                <Tag className="h-3.5 w-3.5" />
                <span>Tags</span>
              </button>
              {onToggleLock && (
                <button
                  type="button"
                  onClick={async () => {
                    triggerHaptic('tap');
                    setMoreMenuOpen(false);
                    await onToggleLock(note.id);
                  }}
                  className="nx-press flex min-h-[44px] items-center gap-2 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-xs font-medium text-[var(--nx-text)] hover:border-[var(--nx-accent)] cursor-pointer"
                >
                  {note.locked ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                  <span>{note.locked ? 'Unlock note' : 'PIN lock note'}</span>
                </button>
              )}
              {onTrashNote && (
                <button
                  type="button"
                  onClick={async () => {
                    triggerHaptic('warning');
                    setMoreMenuOpen(false);
                    await onTrashNote(note.id);
                  }}
                  className="nx-press flex min-h-[44px] items-center gap-2 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-xs font-medium text-red-600 hover:border-red-400 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Move to trash</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Reading Mode Typography & Spacing Controls */}
        {readerTypoOpen && mode === 'read' && (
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
                onClick={() => setReaderTypoOpen(false)}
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
                  onChange={(e) => updateReaderTypo({ lineHeight: Number(e.target.value) })}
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
                  onChange={(e) => updateReaderTypo({ letterSpacing: Number(e.target.value) })}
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
                      onClick={() => updateReaderTypo({ pageWidth: w })}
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
                      onClick={() => updateReaderTypo({ fontOverride: f })}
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
        )}

        {/* Active Extensions Drawer */}
        {widgetsOpen && widgetAddons.length > 0 && (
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
                  onClick={() => setManageWidgetsOpen((v) => !v)}
                  aria-expanded={manageWidgetsOpen || activeWidgetAddons.length === 0}
                  className="nx-press inline-flex min-h-[38px] items-center gap-1.5 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] px-2.5 text-xs font-medium text-[var(--nx-text)] cursor-pointer"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                  For this note
                </button>
              </div>

              {(manageWidgetsOpen || activeWidgetAddons.length === 0) && (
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
                                if (opt === 'on') handleRequestEnableAddonForNote(addon);
                                else setAddonOverrideForNote(addon.id, opt);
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
                    commitNote((cur) => ({
                      ...cur,
                      widgetBoxSizes: {
                        ...(cur.widgetBoxSizes ?? {}),
                        [addon.id]: { height, widthPct },
                      },
                    }))
                  }
                  onReset={() =>
                    commitNote((cur) => {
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
                        onInsertText={(markdown) => {
                          insertMarkdownSnippet(markdown);
                        }}
                      />
                    </div>
                  )}
                </ResizableBox>
              );
            })}
          </div>
        )}

        {/* Per-Note Wallpaper Effects & Top-Layer Animations Panel */}
        {wallFxOpen && mode === 'edit' && (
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
                  onClick={() => wallpaperInputRef.current?.click()}
                  className="nx-press min-h-[36px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs font-medium text-[var(--nx-text)] cursor-pointer"
                >
                  {note.wallpaper ? 'Change photo' : 'Pick wallpaper'}
                </button>
                {note.wallpaper && (
                  <button
                    type="button"
                    onClick={() => commitNote((cur) => ({ ...cur, wallpaper: undefined }))}
                    className="nx-press min-h-[36px] rounded-md border border-[var(--nx-border)] px-2.5 text-xs text-red-600 cursor-pointer"
                  >
                    Remove photo
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setWallFxOpen(false)}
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
                    onClick={() => updateNoteWallFx({ animation: opt.id as WallpaperAnimationId })}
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
                  onChange={(e) => updateNoteWallFx({ blur: Number(e.target.value) })}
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
                  onChange={(e) => updateNoteWallFx({ animOpacity: Number(e.target.value) })}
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
                  onChange={(e) => updateNoteWallFx({ animSpeed: Number(e.target.value) })}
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
                  onChange={(e) => updateNoteWallFx({ animDensity: Number(e.target.value) })}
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
                  onChange={(e) => updateNoteWallFx({ animBlur: Number(e.target.value) })}
                  className="mt-1.5 w-full accent-[var(--nx-accent)]"
                />
              </label>

              <label className="block">
                <span className="block text-[11px] text-[var(--nx-text-muted)]">Anim color</span>
                <input
                  type="color"
                  value={/^#[0-9a-fA-F]{6}$/.test(activeWallFx.animColor) ? activeWallFx.animColor : activeTheme.colors.accent}
                  onChange={(e) => updateNoteWallFx({ animColor: e.target.value })}
                  className="mt-1 h-7 w-full cursor-pointer rounded border border-[var(--nx-border)] bg-transparent p-0.5"
                />
              </label>
            </div>
          </div>
        )}

        {/* Manual Color Picker & Inline Color Syntax Reference */}
        {colorHintOpen && mode === 'edit' && (
          <div className="nx-popover-enter nx-surface-card mt-3 rounded-[var(--nx-radius)] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[var(--nx-text)]">
                Text Color Picker
              </p>
              <button
                type="button"
                onClick={() => setColorHintOpen(false)}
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
                onChange={(e) => setPickerHex(e.target.value)}
                aria-label="Pick custom text color"
                className="h-10 w-10 shrink-0 rounded-md border border-[var(--nx-border)] bg-transparent p-0.5 cursor-pointer"
              />
              <input
                type="text"
                value={pickerHex}
                onChange={(e) => setPickerHex(e.target.value)}
                placeholder="#c0392b or red"
                aria-label="Hex or color name"
                className="min-h-[40px] w-28 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 font-mono text-xs text-[var(--nx-text)] outline-none focus:border-[var(--nx-accent)]"
              />
              <input
                type="text"
                value={pickerText}
                onChange={(e) => setPickerText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleApplyManualColor();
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
                  onChange={(e) => setPickerHighlight(e.target.checked)}
                  className="h-4 w-4 accent-[var(--nx-accent)]"
                />
                Highlight
              </label>
              <button
                type="button"
                onClick={handleApplyManualColor}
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
                    onClick={() => setPickerHex(hex)}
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
                    <span style={{ color: activeTheme.isDark && name === 'black' ? '#d4d4d8' : undefined }}>
                      {name}
                    </span>
                  </button>
                );
              })}
            </div>

            <p className="text-[11px] text-[var(--nx-text-muted)]">
              Shortcut: type or paste <code className="font-mono">colorname(text)</code> or{' '}
              <code className="font-mono">#ff8800(text)</code> directly in any note — or enable the <strong className="font-medium text-[var(--nx-text)]">Color Text Studio</strong> extension.
            </p>
          </div>
        )}

        {/* Markdown Templates Picker */}
        {templatesOpen && mode === 'edit' && (
          <div className="nx-popover-enter nx-surface-card mt-3 rounded-[var(--nx-radius)] p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-[var(--nx-text)]">Insert Markdown template</p>
              <button
                type="button"
                onClick={() => setTemplatesOpen(false)}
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
                  onClick={() => {
                    insertMarkdownSnippet(tpl.content);
                    setTemplatesOpen(false);
                  }}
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
        )}

        {/* Note Title & Metadata */}
        <div className={isFixedMode ? 'mt-2.5 shrink-0' : 'mt-6'}>
          {mode === 'read' ? (
            <h1
              className={`font-semibold tracking-tight text-[var(--nx-text)] ${
                isFixedMode ? 'text-xl sm:text-2xl' : 'text-2xl sm:text-3xl'
              }`}
              style={{ fontFamily: 'var(--nx-font-display)' }}
            >
              {note.title || 'Untitled note'}
            </h1>
          ) : (
            <input
              type="text"
              value={note.title}
              onChange={(e) => commitNote((cur) => ({ ...cur, title: e.target.value }), true)}
              placeholder="Untitled note"
              aria-label="Note title"
              className={`w-full border-0 bg-transparent font-semibold tracking-tight text-[var(--nx-text)] placeholder:text-[var(--nx-text-muted)]/60 outline-none ${
                isFixedMode ? 'text-xl sm:text-2xl' : 'text-2xl sm:text-3xl'
              }`}
              style={{ fontFamily: 'var(--nx-font-display)' }}
            />
          )}
          <p className="mt-1 text-xs text-[var(--nx-text-muted)] tabular-nums">
            {[
              `Updated ${formatShortDate(note.updatedAt)}`,
              folderName || null,
              ...(note.tags ?? []).map((t) => `#${t}`),
              `${noteStats.words} words`,
              noteStats.readMinutes > 0 ? `${noteStats.readMinutes} min read` : null,
              noteStats.tasksTotal > 0 ? `${noteStats.tasksDone}/${noteStats.tasksTotal} tasks` : null,
              note.locked ? 'Locked' : null,
              mode === 'read' ? 'Reading mode' : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>

          {/* Reading Mode Sort Bar (A-Z, Type, Tag, Time) */}
          {mode === 'read' && (
            <div
              className="nx-scroll-x mt-3 flex items-center justify-between gap-2 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)]/90 px-2.5 py-1.5"
              role="region"
              aria-label="Reading sort options"
            >
              <div className="flex items-center gap-1">
                <span className="mr-1 inline-flex items-center gap-1 text-[11px] font-medium text-[var(--nx-text-muted)] whitespace-nowrap shrink-0">
                  <ArrowDownUp className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Sort</span>
                </span>
                {(
                  [
                    { id: 'default', label: 'Default' },
                    { id: 'az', label: 'A–Z' },
                    { id: 'type', label: 'Type' },
                    { id: 'tag', label: 'Tag' },
                    { id: 'time', label: 'Time' },
                  ] as { id: ReadSortMode; label: string }[]
                ).map((opt) => {
                  const active = (note.readSortMode ?? 'default') === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        commitNote(
                          (cur) => ({
                            ...cur,
                            readSortMode: opt.id,
                            readSortDir: cur.readSortDir ?? (opt.id === 'time' ? 'desc' : 'asc'),
                          }),
                          true,
                        )
                      }
                      className={`nx-press min-h-[36px] shrink-0 rounded-md px-2.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
                        active
                          ? 'bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)] shadow-sm'
                          : 'text-[var(--nx-text-muted)] hover:bg-[var(--nx-surface-alt)] hover:text-[var(--nx-text)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              {(note.readSortMode ?? 'default') !== 'default' && (
                <button
                  type="button"
                  onClick={() =>
                    commitNote(
                      (cur) => ({
                        ...cur,
                        readSortDir: (cur.readSortDir ?? 'asc') === 'asc' ? 'desc' : 'asc',
                      }),
                      true,
                    )
                  }
                  aria-label="Toggle sort order"
                  className="nx-press inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs font-medium text-[var(--nx-text)] whitespace-nowrap cursor-pointer"
                >
                  {(note.readSortDir ?? 'asc') === 'asc' ? (
                    <>
                      <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Asc</span>
                    </>
                  ) : (
                    <>
                      <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Desc</span>
                    </>
                  )}
                </button>
              )}
            </div>
          )}
        </div>

        {/* Blocks Area (Flow or Fixed Row×Col Grid) */}
        <div
          className={
            isFixedMode
              ? 'mt-2.5 flex min-h-0 flex-1 flex-col'
              : 'mt-6'
          }
        >
          {(() => {
            const readSortMode: ReadSortMode = note.readSortMode ?? 'default';
            const readSortDir: ReadSortDirection = note.readSortDir ?? 'asc';
            const displayedBlocks =
              mode === 'read'
                ? sortBlocksForReading(note.blocks, readSortMode, readSortDir)
                : note.blocks;

            const renderBlockBody = (block: NoteBlock) => {
              if (block.type === 'text') {
                return mode === 'read' ? (
                  <MarkdownView
                    spans={block.spans}
                    colorMap={colorMap}
                    fontFamily={effectiveReadFontStack}
                    fontSize={settings.editorFontSize}
                    lineHeight={readerTypo.lineHeight}
                    letterSpacing={readerTypo.letterSpacing}
                    pageWidth={readerTypo.pageWidth}
                    onToggleTaskLine={(lineIndex, nextChecked) => {
                      triggerHaptic('tick');
                      const nextSpans = toggleTaskCheckboxInSpans(
                        block.spans,
                        lineIndex,
                        nextChecked,
                      );
                      updateBlock(block.id, { ...block, spans: nextSpans }, false);
                    }}
                  />
                ) : (
                  <TextBlockEditor
                    spans={block.spans}
                    colorMap={colorMap}
                    fontFamily={editorFontStack}
                    fontSize={settings.editorFontSize}
                    onChange={(nextSpans, coalesce) =>
                      updateBlock(block.id, { ...block, spans: nextSpans }, coalesce)
                    }
                    onSelectionSnapshot={(sel) => {
                      activeSelectionRef.current = {
                        blockId: block.id,
                        start: sel.start,
                        end: sel.end,
                        text: sel.text,
                      };
                    }}
                  />
                );
              }

              if (block.type === 'box') {
                return (
                  <BoxCardBlock
                    block={block}
                    readOnly={mode === 'read'}
                    inGrid={isFixedMode}
                    fontFamily={editorFontStack}
                    onChangeText={(nextText) =>
                      updateBlock(block.id, { ...block, text: nextText }, true)
                    }
                    onOpenFullScreen={() => setBoxPopup({ mode: 'edit', block })}
                    onOpenLightbox={() => setLightboxBlockId(block.id)}
                  />
                );
              }

              if (block.type === 'image') {
                return (
                  <ImageBlockView
                    block={block}
                    readOnly={mode === 'read'}
                    onChange={(updated) => updateBlock(block.id, updated, true)}
                    onOpenLightbox={() => setLightboxBlockId(block.id)}
                  />
                );
              }

              return (
                <Suspense
                  fallback={
                    <div className="nx-surface-card flex h-40 items-center justify-center rounded-[var(--nx-radius)] text-sm text-[var(--nx-text-muted)]">
                      Loading poster…
                    </div>
                  }
                >
                  <LazyPosterBlock
                    block={block}
                    templates={posterTemplates}
                    customFonts={customFonts}
                    allTags={allTags}
                    readOnly={mode === 'read'}
                    inGrid={isFixedMode}
                    onChange={(updated) => updateBlock(block.id, updated, true)}
                    onOpenLightbox={() => setLightboxBlockId(block.id)}
                    onDuplicate={() => duplicateBlock(block.id)}
                    onExportPng={() => void handleExportPosterPng(block)}
                    onSaveTemplate={onSavePosterTemplate}
                    onDeleteTemplate={onDeletePosterTemplate}
                  />
                </Suspense>
              );
            };

            if (isFixedMode) {
              return (
                <FixedGridView
                  blocks={displayedBlocks}
                  config={note.fixedGrid ?? { rows: 2, cols: 2 }}
                  readOnly={mode === 'read'}
                  onConfigChange={(nextCfg) =>
                    commitNote(
                      (cur) => ({
                        ...cur,
                        fixedGrid: nextCfg,
                        blocks: normalizeFixedGridBlocks(cur.blocks, nextCfg.cols),
                      }),
                      false,
                    )
                  }
                  onBlocksChange={(nextBlocks) =>
                    commitNote((cur) => ({ ...cur, blocks: nextBlocks }), false)
                  }
                  onMoveBlock={moveBlock}
                  onSwapBlocks={swapBlocks}
                  onDuplicateBlock={duplicateBlock}
                  onDeleteBlock={deleteBlock}
                  onQuickAddBlock={(kind) => {
                    if (kind === 'text') handleAddText();
                    else if (kind === 'box') setBoxPopup({ mode: 'create' });
                    else handleAddPoster();
                  }}
                  renderBlock={(block) => renderBlockBody(block)}
                />
              );
            }

            return (
              <div
                className="mx-auto w-full space-y-5"
                style={
                  mode === 'read'
                    ? {
                        maxWidth:
                          readerTypo.pageWidth === 'narrow'
                            ? '60ch'
                            : readerTypo.pageWidth === 'wide'
                              ? '100%'
                              : '74ch',
                      }
                    : undefined
                }
              >
                {displayedBlocks.map((block, index) => (
                  <div
                    key={block.id}
                    onFocus={() => setActiveBlockId(block.id)}
                    onMouseEnter={() => {
                      if (focusMode) setActiveBlockId(block.id);
                    }}
                    className={`nx-scroll-item group relative transition-opacity duration-200 ${
                      focusMode && activeBlockId && activeBlockId !== block.id
                        ? 'opacity-45 hover:opacity-100 focus-within:opacity-100'
                        : ''
                    }`}
                  >
                    {mode === 'edit' && !focusMode && (
                      <div className="mb-1 flex items-center justify-end gap-1 opacity-80">
                        <button
                          type="button"
                          onClick={() => {
                            triggerHaptic('tick');
                            moveBlock(index, -1);
                          }}
                          disabled={index === 0}
                          aria-label="Move block up"
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-md text-[var(--nx-text-muted)] hover:bg-[var(--nx-surface-alt)] disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            triggerHaptic('tick');
                            moveBlock(index, 1);
                          }}
                          disabled={index === note.blocks.length - 1}
                          aria-label="Move block down"
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-md text-[var(--nx-text-muted)] hover:bg-[var(--nx-surface-alt)] disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => duplicateBlock(block.id)}
                          aria-label="Duplicate block"
                          title="Duplicate block"
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-md text-[var(--nx-text-muted)] hover:bg-[var(--nx-surface-alt)] cursor-pointer"
                        >
                          <Copy className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            triggerHaptic('warning');
                            deleteBlock(block.id);
                          }}
                          aria-label="Delete block"
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-md text-[var(--nx-text-muted)] hover:bg-red-50 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                    {renderBlockBody(block)}
                  </div>
                ))}
              </div>
            );
          })()}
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

        {/* Full-Screen Box Studio */}
        {boxPopup && (
          <BoxPopup
            initial={boxPopup.block}
            allTags={allTags}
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

        {folderModalOpen && (
          <FolderPickerModal
            note={note}
            folders={folders}
            onClose={() => setFolderModalOpen(false)}
            onAssignFolder={async (noteId, fid) => {
              commitNote((cur) => ({ ...cur, folderId: fid }));
              await onAssignFolder(noteId, fid);
            }}
            onCreateFolder={onCreateFolder}
          />
        )}

        {tagModalOpen && (
          <TagEditorModal
            note={note}
            allTags={allTags}
            onClose={() => setTagModalOpen(false)}
            onSaveTags={async (noteId, nextTags) => {
              commitNote((cur) => ({ ...cur, tags: nextTags }));
              await onSaveTags(noteId, nextTags);
            }}
          />
        )}

        {pendingApprovalAddon &&
          (() => {
            const modalNode = (
              <div
                className="nx-backdrop-enter fixed inset-0 z-[75] flex items-center justify-center bg-black/45 p-4"
                role="dialog"
                aria-modal="true"
                aria-label={`Approve permissions for ${pendingApprovalAddon.name}`}
                onClick={() => setPendingApprovalAddon(null)}
              >
                <div
                  className="nx-popover-enter nx-surface-card w-full max-w-md rounded-[var(--nx-radius)] p-5 shadow-xl"
                  onClick={(e) => e.stopPropagation()}
                >
                  <h3 className="text-sm font-semibold text-[var(--nx-text)]">
                    Allow “{pendingApprovalAddon.widgetTitle || pendingApprovalAddon.name}” permissions?
                  </h3>
                  <p className="mt-1 text-xs text-[var(--nx-text-muted)]">
                    This widget runs in an isolated offline sandbox. Approve its requested access before turning it on for this note:
                  </p>
                  <ul className="mt-3 space-y-2">
                    {(pendingApprovalAddon.requestedPermissions ?? []).map((perm) => {
                      const info = PERMISSION_LABELS[perm];
                      return (
                        <li
                          key={perm}
                          className="rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 py-2"
                        >
                          <div className="text-xs font-semibold text-[var(--nx-text)]">
                            {info?.label || perm}
                          </div>
                          <div className="text-[11px] text-[var(--nx-text-muted)]">
                            {info?.desc || perm}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                  <div className="mt-4 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setPendingApprovalAddon(null)}
                      className="nx-press min-h-[40px] rounded-[var(--nx-radius)] border border-[var(--nx-border)] px-3.5 text-xs font-medium text-[var(--nx-text)] cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const target = pendingApprovalAddon;
                        setPendingApprovalAddon(null);
                        await onToggleAddon(
                          target,
                          target.enabled,
                          target.requestedPermissions ?? [],
                        );
                        setAddonOverrideForNote(target.id, 'on');
                      }}
                      className="nx-press min-h-[40px] rounded-[var(--nx-radius)] bg-[var(--nx-accent)] px-4 text-xs font-semibold text-[var(--nx-accent-contrast)] cursor-pointer"
                    >
                      Approve &amp; Enable
                    </button>
                  </div>
                </div>
              </div>
            );
            return typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode;
          })()}
      </div>

      {/* Focus Mode Minimal Floating Telemetry & Exit Bar */}
      {focusMode && (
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
              {noteStats.words}w · {noteStats.chars}c · {noteStats.readMinutes || 1}m
            </span>
            <button
              type="button"
              onClick={() => {
                triggerHaptic('tap');
                setFocusMode(false);
              }}
              className="nx-press inline-flex min-h-[32px] items-center gap-1 rounded-full bg-[var(--nx-accent)] px-3 text-[11px] font-semibold text-[var(--nx-accent-contrast)] cursor-pointer"
            >
              <Minimize2 className="h-3 w-3" aria-hidden="true" />
              <span>Exit focus</span>
            </button>
          </div>
        </div>
      )}

      {/* Version History Modal */}
      {snapshotsOpen && (
        <NoteSnapshotModal
          note={note}
          onClose={() => setSnapshotsOpen(false)}
          onRestoreSnapshot={(snap: NoteSnapshotRecord) => {
            void saveNoteSnapshot(note, 'Before restore').then(() => {
              commitNote(
                (cur) => ({
                  ...cur,
                  title: snap.title,
                  layoutMode: snap.layoutMode ?? cur.layoutMode,
                  fixedGrid: snap.fixedGrid ?? cur.fixedGrid,
                  blocks: JSON.parse(JSON.stringify(snap.blocks)),
                }),
                false,
              );
              setSnapshotsOpen(false);
              flashStatus('Restored version checkpoint');
            });
          }}
        />
      )}

      {/* Reading Lightbox (Poster / Box / Image) */}
      {lightboxBlockId && (
        <ReadingLightbox
          blocks={note.blocks}
          initialBlockId={lightboxBlockId}
          customFonts={customFonts}
          gestures={settings.lightboxGestures}
          onClose={() => setLightboxBlockId(null)}
        />
      )}

      {/* Redesigned Floating Collapsible Editor Toolbar (Edit mode only, hidden in Focus mode) */}
      {mode === 'edit' && !focusMode && (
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
              /* Compressed: Single Compact Quick-Tool Row + Expand button */
              <div className="nx-scroll-x flex items-center gap-1" onWheel={handleToolbarWheel}>
                <div className="flex items-center gap-1">
                  {compressedQuickTools.map((id) => renderEditorToolBtn(id, true))}
                </div>
                <span
                  aria-hidden="true"
                  className="mx-0.5 h-5 w-px shrink-0 bg-[var(--nx-border)]"
                />
                <button
                  type="button"
                  onClick={toggleToolbarCompressed}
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
              /* Expanded: Full Customized Toolbar + Compress Toggle */
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-3 border-b border-[var(--nx-border)]/70 px-1 pb-1">
                  <span className="text-[11px] font-medium text-[var(--nx-text-muted)]">
                    Toolbar ({visibleToolbar.length})
                  </span>
                  <div className="flex items-center gap-1.5">
                    {note.wallpaper && (
                      <button
                        type="button"
                        onClick={() => commitNote((cur) => ({ ...cur, wallpaper: undefined }))}
                        className="nx-press inline-flex min-h-[30px] items-center gap-1 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2 text-[11px] font-medium text-[var(--nx-text)] cursor-pointer"
                      >
                        <X className="h-3 w-3" aria-hidden="true" />
                        <span>Clear wall</span>
                      </button>
                    )}
                    {onUpdateSettings && (
                      <button
                        type="button"
                        aria-pressed={keepKeyboardOpen}
                        onMouseDown={(e) => e.preventDefault()}
                        onPointerDown={(e) => e.preventDefault()}
                        onClick={toggleKeepKeyboard}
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
                      onMouseDown={(e) => {
                        if (keepKeyboardOpen) e.preventDefault();
                      }}
                      onClick={toggleToolbarCompressed}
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
                    {visibleToolbar.map((id) => renderEditorToolBtn(id, false))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default NoteEditor;
