import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowDownUp,
  ArrowLeft,
  ArrowUp,
  Blocks,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Folder,
  Grid3x3,
  Maximize2,
  Minimize2,
  MoreHorizontal,
  Pencil,
  Pin,
  Rows3,
  Sparkles,
  Tag,
  Trash2,
  Type,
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
  WallpaperEffectsConfig,
} from '../types/settings';
import {
  useKeyboardOffset,
  useReadingGestures,
  useScrollMotion,
} from '../animations/motion';
import { ScrollProgressBar } from '../animations/ScrollProgressBar';
import { WallpaperBackdrop } from '../animations/WallpaperBackdrop';
import { normalizeWallpaperEffects } from '../animations/wallpapers';
import { compressAndStoreImage, useMediaBlobUrl } from '../storage/backup';
import { db, extractNotePlainText, isNoteEmpty, saveNoteSnapshot } from '../storage/db';
import {
  DEFAULT_READER_TYPOGRAPHY,
  DEFAULT_READING_GESTURES,
  DEFAULT_SCROLL_ANIMATION,
} from '../storage/defaults';
import { FolderPickerModal, TagEditorModal } from '../ui/FolderTagModals';
import { WidgetCardContent, WidgetInsertModal } from '../ui/WidgetsSystem';
import { createId, formatShortDate, triggerHaptic, useBackHandler } from '../ui/utils';
import { BoxPopup } from './BoxPopup';
import { FixedGridView } from './FixedGridView';
import { MarkdownView, toggleTaskCheckboxInSpans } from './MarkdownView';
import {
  BoxCardBlock,
  hasUnapprovedPermissions,
  ImageBlockView,
  MoreActionsMenu,
  NoteColorPickerPanel,
  NoteExtensionsPanel,
  NoteTemplatesPickerPanel,
  NoteWallpaperFxPanel,
  PendingPermissionModal,
  ReaderTypographyPanel,
} from './NoteEditorPanels';
import { FloatingEditorToolbar, FocusModeDock } from './NoteEditorToolbar';
import { NoteSnapshotModal } from './NoteSnapshotModal';
import { ReadingLightbox } from './ReadingLightbox';
import { TextBlockEditor } from './TextBlockEditor';
import {
  computeNoteStats,
  exportNoteMarkdownFile,
  exportPosterPngFile,
  normalizeFixedGridBlocks,
  normalizeNoteLayoutMode,
  sortBlocksForReading,
} from './gridAndExport';
import {
  buildColorMap,
  convertAllColorSyntaxInText,
  createHistory,
  mergeAdjacentSpans,
  pushHistory,
  redoHistory,
  replaceRangeWithSpan,
  resolveColorToken,
  resolveFontStack,
  SYSTEM_FONTS,
  undoHistory,
  type HistoryState,
} from './syntax';

const LazyPosterBlock = React.lazy(() => import('./PosterBlock'));

interface NoteEditorProps {
  initialNote: NoteDocument;
  initialMode?: 'read' | 'edit';
  isNewNote?: boolean;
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

export const NoteEditor: React.FC<NoteEditorProps> = ({
  initialNote,
  initialMode,
  isNewNote = false,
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
  const [widgetPickerOpen, setWidgetPickerOpen] = useState(false);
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
  const editorContainerRef = useRef<HTMLDivElement>(null);
  const lastFocusedEditableRef = useRef<HTMLTextAreaElement | HTMLInputElement | null>(null);
  const keepKeyboardOpen = Boolean(settings.keepKeyboardOpen);

  const findFocusableEditable = useCallback((): HTMLTextAreaElement | HTMLInputElement | null => {
    const saved = lastFocusedEditableRef.current;
    if (saved && saved.isConnected && !saved.disabled) return saved;
    const root = editorContainerRef.current;
    if (!root) return null;
    const fallback = root.querySelector<HTMLTextAreaElement | HTMLInputElement>(
      'textarea:not(:disabled), input[type="text"]:not(:disabled), input:not([type]):not(:disabled)',
    );
    if (fallback && fallback.isConnected) {
      lastFocusedEditableRef.current = fallback;
      return fallback;
    }
    return null;
  }, []);

  const refocusLastEditable = useCallback(
    (force = false) => {
      if ((!keepKeyboardOpen && !force) || mode !== 'edit') return;
      const immediate = findFocusableEditable();
      if (immediate) {
        try {
          immediate.focus({ preventScroll: true });
        } catch {
          immediate.focus();
        }
      }
      window.requestAnimationFrame(() => {
        const active = document.activeElement;
        if (
          active instanceof HTMLTextAreaElement ||
          (active instanceof HTMLInputElement && (active.type === 'text' || active.type === 'search' || !active.type))
        ) {
          return;
        }
        const target = findFocusableEditable();
        if (target) {
          try {
            target.focus({ preventScroll: true });
          } catch {
            target.focus();
          }
        }
      });
    },
    [findFocusableEditable, keepKeyboardOpen, mode],
  );

  const flashStatus = useCallback((msg: string) => {
    setStatusToast(msg);
    window.setTimeout(() => {
      setStatusToast((cur) => (cur === msg ? '' : cur));
    }, 2200);
  }, []);

  const toggleKeepKeyboard = () => {
    if (!onUpdateSettings) return;
    triggerHaptic('tap');
    const next = !keepKeyboardOpen;
    void onUpdateSettings({ keepKeyboardOpen: next });
    flashStatus(next ? 'Keyboard stays visible in Edit mode' : 'Keyboard auto-hide restored');
    if (next) {
      refocusLastEditable(true);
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

  useEffect(() => {
    setHistory(createHistory(initialNote));
    setMode(computeInitialMode(initialNote));
    isInitialMountRef.current = true;
    setSaveState('saved');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialNote.id]);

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
      'addWidget',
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

  const handleToolAction = (id: EditorToolbarItemId) => {
    switch (id) {
      case 'undo':
        handleUndo();
        break;
      case 'redo':
        handleRedo();
        break;
      case 'addText':
        handleAddText();
        break;
      case 'addBox':
        setBoxPopup({ mode: 'create' });
        break;
      case 'addImage':
        imageInputRef.current?.click();
        break;
      case 'addPoster':
        handleAddPoster();
        break;
      case 'addWidget':
        setWidgetPickerOpen(true);
        break;
      case 'wallpaper':
        wallpaperInputRef.current?.click();
        break;
      case 'colorHint':
        openColorPickerPanel();
        break;
      case 'heading':
        insertMarkdownSnippet('## ');
        break;
      case 'bold':
        insertMarkdownSnippet('**bold text**');
        break;
      case 'italic':
        insertMarkdownSnippet('*italic text*');
        break;
      case 'bulletList':
        insertMarkdownSnippet('- ');
        break;
      case 'taskList':
        insertMarkdownSnippet('- [ ] ');
        break;
      case 'quote':
        insertMarkdownSnippet('> ');
        break;
      case 'code':
        insertMarkdownSnippet('```\ncode\n```');
        break;
      case 'link':
        insertMarkdownSnippet('[link text](https://example.com)');
        break;
      case 'inlineMath':
        insertMarkdownSnippet('$x^2$');
        break;
      case 'mathBlock':
        insertMarkdownSnippet('$$\nE = mc^2\n$$');
        break;
      case 'highlight':
        insertMarkdownSnippet('==highlight==');
        break;
      case 'callout':
        insertMarkdownSnippet(':::note\nCallout text\n:::');
        break;
      case 'templates':
        setTemplatesOpen((v) => !v);
        break;
      default:
        break;
    }
  };

  const tbRows = Math.min(4, Math.max(1, settings.toolbarEditor.rows ?? 1));
  const tbCols = settings.toolbarEditor.columns ?? 'auto';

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

    if (block.type === 'widget') {
      return (
        <div
          className="nx-surface-card rounded-[var(--nx-radius)] p-3.5"
          style={block.accentColor ? { borderColor: block.accentColor } : undefined}
        >
          <WidgetCardContent
            kind={block.kind}
            builtInType={block.builtInType}
            title={block.title}
            content={block.content ?? ''}
            tasks={block.tasks ?? []}
            accentColor={block.accentColor}
            height={block.height}
            activeTheme={activeTheme}
            onChangeTasks={(nextTasks) =>
              updateBlock(block.id, { ...block, tasks: nextTasks }, false)
            }
            onChangeContent={
              block.kind === 'builtin'
                ? (nextText) => updateBlock(block.id, { ...block, content: nextText }, true)
                : undefined
            }
          />
        </div>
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

  const newNoteAnimClass = (() => {
    if (!isNewNote || settings.performanceMode) return 'nx-view-enter';
    switch (settings.newNoteAnimation ?? 'expand-fade') {
      case 'expand-fade':
        return 'nx-new-note-expand-fade';
      case 'slide-up':
        return 'nx-new-note-slide-up';
      case 'scale-pop':
        return 'nx-new-note-scale-pop';
      case 'cross-fade':
        return 'nx-new-note-cross-fade';
      case 'off':
        return '';
      default:
        return 'nx-new-note-expand-fade';
    }
  })();

  return (
    <div
      ref={editorContainerRef}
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

      {mode === 'read' && !readingGestures.hud && readingGestures.flashMsg && (
        <div
          aria-live="polite"
          className="nx-gesture-hud pointer-events-none fixed left-1/2 top-20 z-50 -translate-x-1/2 rounded-full border border-[var(--nx-border)] bg-[var(--nx-surface)]/95 px-3.5 py-1.5 text-xs font-medium text-[var(--nx-text)] shadow-md backdrop-blur-md"
        >
          {readingGestures.flashMsg}
        </div>
      )}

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
        className={`${newNoteAnimClass} relative z-10 mx-auto w-full ${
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

        {moreMenuOpen && (
          <MoreActionsMenu
            mode={mode}
            focusMode={focusMode}
            keepKeyboardOpen={keepKeyboardOpen}
            noteLocked={note.locked}
            canUpdateSettings={Boolean(onUpdateSettings)}
            hasLockToggle={Boolean(onToggleLock)}
            hasTrash={Boolean(onTrashNote)}
            onClose={() => setMoreMenuOpen(false)}
            onToggleFocus={() => {
              triggerHaptic('tap');
              setMoreMenuOpen(false);
              setFocusMode((v) => !v);
            }}
            onToggleKeepKeyboard={() => {
              setMoreMenuOpen(false);
              toggleKeepKeyboard();
            }}
            onOpenSnapshots={() => {
              triggerHaptic('tap');
              setMoreMenuOpen(false);
              setSnapshotsOpen(true);
            }}
            onExportMarkdown={() => void handleExportMarkdown()}
            onSaveAsTemplate={() => void handleSaveNoteAsTemplate()}
            onOpenFolders={() => {
              setMoreMenuOpen(false);
              setFolderModalOpen(true);
            }}
            onOpenTags={() => {
              setMoreMenuOpen(false);
              setTagModalOpen(true);
            }}
            onToggleLock={async () => {
              if (!onToggleLock) return;
              triggerHaptic('tap');
              setMoreMenuOpen(false);
              await onToggleLock(note.id);
            }}
            onTrash={async () => {
              if (!onTrashNote) return;
              triggerHaptic('warning');
              setMoreMenuOpen(false);
              await onTrashNote(note.id);
            }}
          />
        )}

        {readerTypoOpen && mode === 'read' && (
          <ReaderTypographyPanel
            readerTypo={readerTypo}
            onUpdate={updateReaderTypo}
            onClose={() => setReaderTypoOpen(false)}
          />
        )}

        {widgetsOpen && widgetAddons.length > 0 && (
          <NoteExtensionsPanel
            note={note}
            widgetAddons={widgetAddons}
            activeWidgetAddons={activeWidgetAddons}
            activeTheme={activeTheme}
            plainTextForWidgets={plainTextForWidgets}
            manageOpen={manageWidgetsOpen}
            onToggleManage={() => setManageWidgetsOpen((v) => !v)}
            onRequestEnable={handleRequestEnableAddonForNote}
            onSetOverride={setAddonOverrideForNote}
            onCommitNote={(updater) => commitNote(updater)}
            onInsertMarkdown={insertMarkdownSnippet}
          />
        )}

        {wallFxOpen && mode === 'edit' && (
          <NoteWallpaperFxPanel
            hasWallpaper={Boolean(note.wallpaper)}
            activeWallFx={activeWallFx}
            accentFallback={activeTheme.colors.accent}
            onPickWallpaper={() => wallpaperInputRef.current?.click()}
            onRemoveWallpaper={() => commitNote((cur) => ({ ...cur, wallpaper: undefined }))}
            onUpdateFx={updateNoteWallFx}
            onClose={() => setWallFxOpen(false)}
          />
        )}

        {colorHintOpen && mode === 'edit' && (
          <NoteColorPickerPanel
            pickerHex={pickerHex}
            pickerText={pickerText}
            pickerHighlight={pickerHighlight}
            colorMap={colorMap}
            isDarkTheme={activeTheme.isDark}
            onChangeHex={setPickerHex}
            onChangeText={setPickerText}
            onChangeHighlight={setPickerHighlight}
            onApply={handleApplyManualColor}
            onClose={() => setColorHintOpen(false)}
          />
        )}

        {templatesOpen && mode === 'edit' && (
          <NoteTemplatesPickerPanel
            markdownTemplates={markdownTemplates}
            onInsert={(content) => {
              insertMarkdownSnippet(content);
              setTemplatesOpen(false);
            }}
            onClose={() => setTemplatesOpen(false)}
          />
        )}

        <div className={isFixedMode ? 'mt-2.5 shrink-0' : 'mt-6'}>
          {mode === 'read' ? (
            <h1
              className={`font-semibold tracking-tight text-[var(--nx-text)] ${
                isFixedMode ? 'text-xl sm:text-2xl' : 'text-2xl sm:text-3xl'
              }`}
              style={{ fontFamily: 'var(--nx-font-note-title, var(--nx-font-display))' }}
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
              style={{ fontFamily: 'var(--nx-font-note-title, var(--nx-font-display))' }}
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

        <div className={isFixedMode ? 'mt-2.5 flex min-h-0 flex-1 flex-col' : 'mt-6'}>
          {isFixedMode ? (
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
          ) : (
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
          )}
        </div>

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

        {pendingApprovalAddon && (
          <PendingPermissionModal
            addon={pendingApprovalAddon}
            onCancel={() => setPendingApprovalAddon(null)}
            onApprove={async () => {
              const target = pendingApprovalAddon;
              setPendingApprovalAddon(null);
              await onToggleAddon(
                target,
                target.enabled,
                target.requestedPermissions ?? [],
              );
              setAddonOverrideForNote(target.id, 'on');
            }}
          />
        )}
      </div>

      {focusMode && (
        <FocusModeDock
          words={noteStats.words}
          chars={noteStats.chars}
          readMinutes={noteStats.readMinutes}
          keyboardOpen={keyboardOpen}
          bottomOffset={bottomOffset}
          onExitFocus={() => setFocusMode(false)}
        />
      )}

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

      {lightboxBlockId && (
        <ReadingLightbox
          blocks={note.blocks}
          initialBlockId={lightboxBlockId}
          customFonts={customFonts}
          gestures={settings.lightboxGestures}
          onClose={() => setLightboxBlockId(null)}
        />
      )}

      {mode === 'edit' && !focusMode && (
        <FloatingEditorToolbar
          toolbarConfig={settings.toolbarEditor}
          visibleToolbar={visibleToolbar}
          compressedQuickTools={compressedQuickTools}
          toolbarCompressed={toolbarCompressed}
          hasMarkdownTemplates={markdownTemplates.length > 0}
          canUndo={history.past.length > 0}
          canRedo={history.future.length > 0}
          colorHintOpen={colorHintOpen}
          templatesOpen={templatesOpen}
          hasWallpaper={Boolean(note.wallpaper)}
          keepKeyboardOpen={keepKeyboardOpen}
          canUpdateSettings={Boolean(onUpdateSettings)}
          keyboardOpen={keyboardOpen}
          bottomOffset={bottomOffset}
          onToggleCompressed={toggleToolbarCompressed}
          onClearWallpaper={() => commitNote((cur) => ({ ...cur, wallpaper: undefined }))}
          onToggleKeepKeyboard={toggleKeepKeyboard}
          onToolAction={handleToolAction}
          onRefocusLastEditable={() => refocusLastEditable(false)}
        />
      )}

      <WidgetInsertModal
        open={widgetPickerOpen}
        customWidgets={settings.customWidgets ?? []}
        onClose={() => setWidgetPickerOpen(false)}
        onInsert={(widgetBlock) => {
          commitNote(
            (cur) => ({
              ...cur,
              blocks: [...cur.blocks, widgetBlock],
            }),
            false,
          );
          flashStatus(`Added ${widgetBlock.title || 'widget'}`);
        }}
      />
    </div>
  );
};

export default NoteEditor;
