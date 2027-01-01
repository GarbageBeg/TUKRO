import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BookmarkPlus,
  Check,
  Copy,
  Download,
  Image as ImageIcon,
  ImagePlus,
  Layers,
  LayoutPanelTop,
  Maximize2,
  Move,
  Palette,
  Pencil,
  Plus,
  RotateCcw,
  Sparkles,
  Tag,
  Trash2,
  Type,
  Upload,
  X,
} from 'lucide-react';
import type {
  PosterBlock as PosterBlockData,
  PosterImageFit,
  PosterPanelSide,
  PosterTextureBlend,
  PosterTextureTarget,
} from '../types/document';
import type { CustomFontRecord, PosterTemplate } from '../types/settings';
import { useBackHandler } from '../core/backStack';
import { resolveFontStack, SYSTEM_FONTS } from '../core/constants';
import { createId } from '../core/dates';
import { compressAndStoreImage, useMediaBlobUrl } from '../core/imageUtils';
import { useLongPress } from '../core/longPress';
import { buildPosterTextureStyle, POSTER_TEXTURES } from '../core/textures';
import { triggerHaptic } from '../core/haptics';
import { ResizableBox } from './ResizableBox';

interface PosterBlockProps {
  block: PosterBlockData;
  templates: PosterTemplate[];
  customFonts: CustomFontRecord[];
  allTags?: string[];
  readOnly?: boolean;
  inGrid?: boolean;
  onChange: (updated: PosterBlockData) => void;
  onOpenLightbox?: () => void;
  onDuplicate?: () => void;
  onExportPng?: () => void;
  onSaveTemplate?: (
    template: PosterTemplate,
    includeImage: boolean,
    sourceImageBlobId?: string,
  ) => Promise<void>;
  onDeleteTemplate?: (templateId: string) => Promise<void>;
}

type PosterStudioTab = 'content' | 'layout' | 'style' | 'media' | 'texture' | 'tags';

const DEFAULT_POSTER_HEIGHT = 280;

const IMAGE_FIT_OPTIONS: Array<{ id: PosterImageFit; label: string }> = [
  { id: 'contain', label: 'Contain' },
  { id: 'cover', label: 'Cover' },
  { id: 'fill', label: 'Fill' },
  { id: 'scale-down', label: 'Scale down' },
  { id: 'crop', label: 'Crop' },
];

const POSTER_COLOR_PALETTES: Array<{
  name: string;
  bg: string;
  panelBg: string;
  border: string;
  text: string;
}> = [
  { name: 'Editorial Cream', bg: '#f1ece2', panelBg: '#fbf8f2', border: '#d8cfbe', text: '#24201b' },
  { name: 'Midnight Gold', bg: '#141821', panelBg: '#1c222e', border: '#353e4f', text: '#f4efe6' },
  { name: 'Sage Linen', bg: '#e3ece6', panelBg: '#f4f8f5', border: '#bdd0c3', text: '#1d2d24' },
  { name: 'Terracotta Ink', bg: '#f3e5dd', panelBg: '#fbf4ef', border: '#dfc2b2', text: '#3a221a' },
  { name: 'Slate Blueprint', bg: '#182436', panelBg: '#1e2e45', border: '#385073', text: '#e7f0fc' },
  { name: 'Gallery Crisp', bg: '#f4f5f7', panelBg: '#ffffff', border: '#dcdfe6', text: '#18191c' },
];

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function computeAdaptivePanelMetrics(
  baseSize: number,
  basePanelWidth: number,
  text: string,
  title: string,
  panelSide: PosterPanelSide,
  inGrid: boolean,
  autoAdapt: boolean,
  hasImage: boolean,
): { fontSize: number; panelSharePct: number; estimatedLines: number } {
  const safeBaseShare = clamp(basePanelWidth || 40, 22, 72);
  if (!autoAdapt) {
    return { fontSize: baseSize, panelSharePct: safeBaseShare, estimatedLines: 4 };
  }

  const combined = `${title ? `${title}\n` : ''}${text}`.trim();
  const len = combined.length;
  const paragraphs = combined ? combined.split('\n') : [''];
  const isVertical = panelSide === 'top' || panelSide === 'bottom';
  // Estimate wrapped lines conservatively for phone/grid widths
  const charsPerLine = isVertical ? (inGrid ? 28 : 48) : inGrid ? 20 : 30;
  const estimatedLines = Math.max(
    1,
    paragraphs.reduce((sum, p) => sum + Math.max(1, Math.ceil(p.length / charsPerLine)), 0),
  );

  // Smooth continuous panel share growth: compact for short notes, generous for long copy
  let targetShare = safeBaseShare;
  if (!hasImage) {
    targetShare = isVertical ? clamp(24 + estimatedLines * 6.5, 28, 72) : clamp(38 + estimatedLines * 3.2, 42, 72);
  } else if (isVertical) {
    // Vertical top/bottom split: smoothly grow from compact caption to comfortable reading pane
    const densityFactor = clamp((len - 20) / 260, 0, 1);
    const lineFactor = clamp((estimatedLines - 1) / 8, 0, 1);
    const pressure = Math.max(densityFactor, lineFactor);
    targetShare = Math.round(clamp(22 + pressure * 44, 22, 68));
  } else {
    // Horizontal left/right split: grow from compact sidebar up to 64%
    const densityFactor = clamp((len - 30) / 300, 0, 1);
    const lineFactor = clamp((estimatedLines - 2) / 10, 0, 1);
    const pressure = Math.max(densityFactor, lineFactor);
    targetShare = Math.round(clamp(Math.min(safeBaseShare, 32) + pressure * 32, 28, 64));
  }

  // Smooth continuous font scaling paired with panel growth
  let scale = inGrid ? 0.92 : 1;
  if (len > 0 && len <= 26 && estimatedLines <= 2 && !inGrid) {
    scale *= 1.06;
  } else if (len > 40 || estimatedLines > 2) {
    const shrinkPressure = clamp(
      Math.max((len - 40) / 420, (estimatedLines - 2) / 14),
      0,
      1,
    );
    scale *= 1 - shrinkPressure * (isVertical ? 0.28 : 0.26);
  }

  const minReadable = inGrid ? 11 : 12;
  const maxAllowed = Math.max(baseSize, Math.round(baseSize * 1.08));
  const fontSize = clamp(Math.round(baseSize * scale), minReadable, maxAllowed);

  return {
    fontSize,
    panelSharePct: targetShare,
    estimatedLines,
  };
}

export const PosterBlock: React.FC<PosterBlockProps> = ({
  block,
  templates,
  customFonts,
  allTags = [],
  readOnly = false,
  inGrid = false,
  onChange,
  onOpenLightbox,
  onDuplicate,
  onExportPng,
  onSaveTemplate,
  onDeleteTemplate,
}) => {
  const [studioOpen, setStudioOpen] = useState(false);
  const [studioTab, setStudioTab] = useState<PosterStudioTab>('content');
  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [templateName, setTemplateName] = useState('');
  const [tagDraft, setTagDraft] = useState('');
  const [includeImage, setIncludeImage] = useState(true);
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [templateMsg, setTemplateMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [panning, setPanning] = useState(false);

  useBackHandler(!readOnly && studioOpen, () => setStudioOpen(false));
  useBackHandler(!readOnly && saveModalOpen, () => setSaveModalOpen(false));

  const fileRef = useRef<HTMLInputElement>(null);
  const textureFileRef = useRef<HTMLInputElement>(null);
  const imageFrameRef = useRef<HTMLDivElement>(null);
  const inlineTextareaRef = useRef<HTMLTextAreaElement>(null);
  const panRef = useRef<{
    startX: number;
    startY: number;
    startPosX: number;
    startPosY: number;
    width: number;
    height: number;
  } | null>(null);

  const imageUrl = useMediaBlobUrl(block.imageBlobId);
  const customTextureUrl = useMediaBlobUrl(block.customTextureBlobId);

  const fontStack = resolveFontStack(block.font, customFonts);
  const autoAdapt = block.autoAdaptText ?? true;
  const posterHeight = block.height ?? (inGrid ? 196 : DEFAULT_POSTER_HEIGHT);
  const posterWidthPct = inGrid ? 100 : (block.widthPct ?? 100);
  const isCustomSized =
    block.height !== undefined || (!inGrid && block.widthPct !== undefined && block.widthPct !== 100);

  const imageFit: PosterImageFit = block.imageFit ?? 'contain';
  const posX = clamp(block.imagePositionX ?? 50, 0, 100);
  const posY = clamp(block.imagePositionY ?? 50, 0, 100);
  const zoom = clamp(block.imageZoom ?? 1, 1, 3);
  const isCropActive = imageFit === 'crop' && Boolean(imageUrl);

  const customTemplates = templates.filter((t) => !t.builtIn && !t.addonId);
  const posterTags = block.tags ?? [];
  const tagSuggestions = allTags.filter((t) => !posterTags.includes(t)).slice(0, 10);

  const adaptiveMetrics = useMemo(
    () =>
      computeAdaptivePanelMetrics(
        block.textSize,
        block.panelWidth,
        block.text,
        block.title ?? '',
        block.panelSide,
        inGrid,
        autoAdapt,
        Boolean(imageUrl),
      ),
    [autoAdapt, block.panelSide, block.panelWidth, block.text, block.textSize, block.title, imageUrl, inGrid],
  );
  const adaptedFontSize = adaptiveMetrics.fontSize;
  const adaptedPanelShare = adaptiveMetrics.panelSharePct;

  useEffect(() => {
    const el = inlineTextareaRef.current;
    if (!el) return;
    const syncHeight = () => {
      el.style.height = 'auto';
      el.style.height = `${Math.max(el.scrollHeight, 44)}px`;
    };
    syncHeight();

    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      syncHeight();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [block.text, block.title, adaptedFontSize, adaptedPanelShare, block.panelSide, inGrid, autoAdapt]);

  const longPress = useLongPress({
    enabled: !readOnly && !studioOpen,
    onLongPress: () => setStudioOpen(true),
  });

  const patchBlock = (patch: Partial<PosterBlockData>) => {
    onChange({
      ...block,
      ...patch,
      updatedAt: Date.now(),
    });
  };

  const addPosterTag = (raw: string) => {
    const clean = raw.trim().toLowerCase().replace(/^#+/, '').replace(/\s+/g, '-');
    if (!clean || posterTags.includes(clean)) return;
    patchBlock({ tags: [...posterTags, clean] });
    setTagDraft('');
  };

  const removePosterTag = (tag: string) => {
    const next = posterTags.filter((t) => t !== tag);
    patchBlock({ tags: next.length > 0 ? next : undefined });
  };

  const handleImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (readOnly) return;
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    setError('');
    try {
      const stored = await compressAndStoreImage(file);
      patchBlock({ imageBlobId: stored.id });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not import image.');
    } finally {
      setUploading(false);
    }
  };

  const handleCustomTexturePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (readOnly) return;
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    try {
      const stored = await compressAndStoreImage(file, {
        maxWidth: 640,
        maxHeight: 640,
        quality: 0.85,
      });
      patchBlock({
        textureId: 'custom',
        customTextureBlobId: stored.id,
        textureOpacity: block.textureOpacity ?? 34,
        textureScale: block.textureScale ?? 1,
        textureTarget: block.textureTarget ?? 'both',
        textureBlend: block.textureBlend ?? 'soft-light',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not import texture image.');
    }
  };

  const applyTemplate = (tpl: PosterTemplate) => {
    if (readOnly) return;
    patchBlock({
      templateId: tpl.id,
      panelSide: tpl.panelSide,
      panelWidth: tpl.panelWidth,
      autoAdaptText: tpl.autoAdaptText ?? block.autoAdaptText ?? true,
      height: tpl.height ?? block.height,
      widthPct: tpl.widthPct ?? block.widthPct,
      backgroundColor: tpl.backgroundColor,
      panelBackgroundColor: tpl.panelBackgroundColor,
      borderColor: tpl.borderColor,
      textColor: tpl.textColor,
      font: tpl.font,
      textSize: tpl.textSize,
      imageFit: tpl.imageFit ?? 'contain',
      imagePositionX: tpl.imagePositionX ?? 50,
      imagePositionY: tpl.imagePositionY ?? 50,
      imageZoom: tpl.imageZoom ?? 1,
      imageBlobId: tpl.defaultImageBlobId ?? block.imageBlobId,
      textureId: tpl.textureId ?? 'none',
      customTextureBlobId: tpl.customTextureBlobId ?? block.customTextureBlobId,
      textureOpacity: tpl.textureOpacity ?? 28,
      textureScale: tpl.textureScale ?? 1,
      textureTarget: tpl.textureTarget ?? 'both',
      textureBlend: tpl.textureBlend ?? 'soft-light',
    });
  };

  const handleOpenSaveModal = () => {
    setTemplateName(block.title?.trim() || 'My Poster Style');
    setIncludeImage(Boolean(block.imageBlobId));
    setTemplateMsg(null);
    setSaveModalOpen(true);
  };

  const handleConfirmSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveTemplate) return;
    const cleanName = templateName.trim();
    if (!cleanName) {
      setTemplateMsg({ kind: 'err', text: 'Please enter a template name.' });
      return;
    }
    setSavingTemplate(true);
    setTemplateMsg(null);
    try {
      const tpl: PosterTemplate = {
        id: createId('ptpl'),
        name: cleanName,
        builtIn: false,
        panelSide: block.panelSide,
        panelWidth: block.panelWidth,
        autoAdaptText: autoAdapt,
        height: block.height,
        widthPct: block.widthPct,
        backgroundColor: block.backgroundColor,
        panelBackgroundColor: block.panelBackgroundColor,
        borderColor: block.borderColor,
        textColor: block.textColor,
        font: block.font,
        textSize: block.textSize,
        sampleText: block.text.trim() || 'Write poster text…',
        imageFit,
        imagePositionX: posX,
        imagePositionY: posY,
        imageZoom: zoom,
        textureId: block.textureId,
        customTextureBlobId: block.customTextureBlobId,
        textureOpacity: block.textureOpacity,
        textureScale: block.textureScale,
        textureTarget: block.textureTarget,
        textureBlend: block.textureBlend,
      };
      await onSaveTemplate(
        tpl,
        includeImage && Boolean(block.imageBlobId),
        block.imageBlobId,
      );
      patchBlock({ templateId: tpl.id });
      setTemplateMsg({ kind: 'ok', text: `Saved “${cleanName}” to your templates.` });
      window.setTimeout(() => {
        setSaveModalOpen(false);
        setTemplateMsg(null);
      }, 900);
    } catch (err) {
      setTemplateMsg({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Could not save template.',
      });
    } finally {
      setSavingTemplate(false);
    }
  };

  // Interactive non-destructive crop panning
  const handlePanStart = (e: React.PointerEvent<HTMLImageElement>) => {
    if (readOnly || !isCropActive) return;
    e.preventDefault();
    e.stopPropagation();
    const rect = imageFrameRef.current?.getBoundingClientRect();
    panRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      startPosX: posX,
      startPosY: posY,
      width: Math.max(80, rect?.width || 240),
      height: Math.max(80, rect?.height || 240),
    };
    setPanning(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePanMove = (e: React.PointerEvent<HTMLImageElement>) => {
    const st = panRef.current;
    if (!st) return;
    e.preventDefault();
    const sensitivity = 100 / Math.max(1, zoom * 0.85);
    const nextX = clamp(
      Math.round((st.startPosX - ((e.clientX - st.startX) / st.width) * sensitivity) * 10) / 10,
      0,
      100,
    );
    const nextY = clamp(
      Math.round((st.startPosY - ((e.clientY - st.startY) / st.height) * sensitivity) * 10) / 10,
      0,
      100,
    );
    patchBlock({
      imageFit: 'crop',
      imagePositionX: nextX,
      imagePositionY: nextY,
      imageZoom: zoom,
    });
  };

  const handlePanEnd = (e: React.PointerEvent<HTMLImageElement>) => {
    if (!panRef.current) return;
    panRef.current = null;
    setPanning(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const getImageStyle = (): React.CSSProperties => {
    if (imageFit === 'crop') {
      return {
        objectFit: 'cover',
        objectPosition: `${posX}% ${posY}%`,
        transform: zoom !== 1 ? `scale(${zoom})` : undefined,
        transformOrigin: `${posX}% ${posY}%`,
        touchAction: readOnly ? 'auto' : 'none',
      };
    }
    return {
      objectFit: imageFit,
      objectPosition: '50% 50%',
    };
  };

  const renderPosterCard = (liveHeight: number, forceStage = false) => {
    const isVerticalSplit = block.panelSide === 'top' || block.panelSide === 'bottom';
    const tightPadding = imageFit === 'cover' || imageFit === 'fill' || imageFit === 'crop';
    const useAutoVerticalPanel = isVerticalSplit && autoAdapt;

    const textureInput = {
      textureId: block.textureId,
      customTextureUrl,
      opacity: block.textureOpacity,
      scale: block.textureScale,
      blend: block.textureBlend,
      target: block.textureTarget,
    };
    const imageTextureStyle = buildPosterTextureStyle(textureInput, 'image');
    const panelTextureStyle = buildPosterTextureStyle(textureInput, 'panel');

    const imagePane = (
      <div
        ref={imageFrameRef}
        className={`relative flex min-h-0 min-w-0 flex-1 flex-col items-center justify-center overflow-hidden ${
          isVerticalSplit ? (autoAdapt ? 'min-h-[140px]' : 'min-h-[100px]') : 'min-h-[140px]'
        } ${tightPadding ? 'p-0' : inGrid && !forceStage ? 'p-1.5 sm:p-2' : 'p-3'}`}
        style={{ backgroundColor: block.backgroundColor }}
      >
        {imageUrl ? (
          <>
            <img
              src={imageUrl}
              alt={block.title || 'Poster image'}
              onPointerDown={handlePanStart}
              onPointerMove={handlePanMove}
              onPointerUp={handlePanEnd}
              onPointerCancel={handlePanEnd}
              className={`h-full w-full select-none ${
                tightPadding ? '' : 'rounded-md'
              } ${
                !readOnly && isCropActive
                  ? panning
                    ? 'cursor-grabbing'
                    : 'cursor-grab'
                  : ''
              }`}
              style={getImageStyle()}
              draggable={false}
            />
            {!readOnly && isCropActive && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded bg-black/65 px-2 py-1 text-[11px] font-medium text-white"
              >
                <Move className="h-3 w-3" />
                Drag to pan · {zoom.toFixed(1)}×
              </div>
            )}
            {!readOnly && (
              <div className="absolute bottom-2.5 right-2.5 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="min-h-[38px] rounded-md bg-black/65 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-black/80 cursor-pointer"
                >
                  Replace
                </button>
                <button
                  type="button"
                  onClick={() => patchBlock({ imageBlobId: undefined })}
                  aria-label="Remove poster image"
                  className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-md bg-black/65 text-white hover:bg-black/80 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            )}
          </>
        ) : readOnly ? (
          <div
            className="flex h-full w-full items-center justify-center text-xs opacity-50"
            style={{ color: block.textColor }}
          >
            No image
          </div>
        ) : (
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className={`flex flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed text-center transition hover:opacity-90 cursor-pointer ${
              inGrid && !forceStage ? 'm-2 px-3 py-4' : 'm-3 px-6 py-7'
            }`}
            style={{
              borderColor: block.borderColor,
              color: block.textColor,
              opacity: 0.78,
            }}
          >
            <ImagePlus className="h-6 w-6" aria-hidden="true" />
            <span className="text-sm font-medium">
              {uploading ? 'Importing…' : 'Add poster image'}
            </span>
            <span className="text-xs opacity-75">Compressed and stored locally</span>
          </button>
        )}
        {imageTextureStyle && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-[2]"
            style={imageTextureStyle}
          />
        )}
      </div>
    );

    const sidePanel = (
      <div
        className={`relative flex min-h-0 min-w-0 shrink-0 flex-col transition-[flex-basis] duration-150 ease-out ${
          autoAdapt && !forceStage ? 'overflow-visible' : 'overflow-hidden'
        }`}
        style={{
          backgroundColor: block.panelBackgroundColor,
          color: block.textColor,
          flexBasis: useAutoVerticalPanel
            ? 'auto'
            : `${Math.min(62, Math.max(28, autoAdapt ? adaptedPanelShare : block.panelWidth))}%`,
          borderLeft: block.panelSide === 'right' ? `1px solid ${block.borderColor}` : 'none',
          borderRight: block.panelSide === 'left' ? `1px solid ${block.borderColor}` : 'none',
          borderTop: block.panelSide === 'bottom' ? `1px solid ${block.borderColor}` : 'none',
          borderBottom: block.panelSide === 'top' ? `1px solid ${block.borderColor}` : 'none',
        }}
      >
        {panelTextureStyle && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-0"
            style={panelTextureStyle}
          />
        )}
        <div
          className={`relative z-10 flex min-h-0 flex-1 flex-col justify-between ${
            autoAdapt && !forceStage ? 'overflow-visible' : 'overflow-y-auto'
          } ${
            useAutoVerticalPanel
              ? inGrid && !forceStage
                ? 'px-3 py-2.5'
                : 'px-4 py-3.5 sm:px-5 sm:py-4'
              : inGrid && !forceStage
                ? 'p-2.5 sm:p-3.5'
                : 'p-4 sm:p-5'
          }`}
        >
          <div className="min-w-0 flex-1 flex flex-col">
            {block.title && (
              <div
                className="mb-1 font-semibold leading-snug tracking-tight"
                style={{
                  fontFamily: fontStack,
                  fontSize: Math.max(13, Math.round(adaptedFontSize * 1.08)),
                  color: block.textColor,
                }}
              >
                {block.title}
              </div>
            )}

            {readOnly || forceStage ? (
              <div
                className="w-full flex-1 whitespace-pre-wrap break-words leading-relaxed"
                style={{
                  fontFamily: fontStack,
                  fontSize: adaptedFontSize,
                  color: block.textColor,
                }}
              >
                {block.text}
              </div>
            ) : (
              <textarea
                ref={forceStage ? undefined : inlineTextareaRef}
                value={block.text}
                onChange={(e) => patchBlock({ text: e.target.value })}
                placeholder="Write poster text…"
                rows={
                  autoAdapt
                    ? Math.min(10, Math.max(1, adaptiveMetrics.estimatedLines))
                    : 4
                }
                aria-label="Poster text"
                className="w-full flex-1 resize-none overflow-hidden border-0 bg-transparent outline-none focus:outline-none leading-relaxed"
                style={{
                  fontFamily: fontStack,
                  fontSize: adaptedFontSize,
                  color: block.textColor,
                }}
              />
            )}
          </div>

          {posterTags.length > 0 && (
            <div
              className="mt-2 pt-2 text-[11px] opacity-75"
              style={{
                borderTop: `1px solid ${block.borderColor}`,
                color: block.textColor,
              }}
            >
              {posterTags.map((t) => `#${t}`).join(' · ')}
            </div>
          )}
        </div>
      </div>
    );

    const panelFirst = block.panelSide === 'left' || block.panelSide === 'top';
    const useMinHeight = autoAdapt && !forceStage;

    return (
      <div
        onClick={
          readOnly && !forceStage && onOpenLightbox
            ? () => {
                triggerHaptic('tap');
                onOpenLightbox();
              }
            : undefined
        }
        className={`relative overflow-hidden rounded-[var(--nx-radius)] border shadow-sm ${
          readOnly && !forceStage && onOpenLightbox ? 'cursor-zoom-in' : ''
        }`}
        style={{ borderColor: block.borderColor }}
      >
        {!readOnly && !forceStage && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              triggerHaptic('tap');
              setStudioOpen(true);
            }}
            aria-label="Edit poster full screen"
            title="Edit poster full screen (or long press)"
            className="nx-press absolute right-2 top-2 z-20 inline-flex min-h-[34px] items-center gap-1 rounded-md border border-black/15 bg-black/60 px-2 text-[11px] font-semibold text-white backdrop-blur-sm hover:bg-black/80 whitespace-nowrap cursor-pointer"
          >
            <Pencil className="h-3 w-3" aria-hidden="true" />
            <span>Edit</span>
            <Maximize2 className="h-3 w-3 opacity-80" aria-hidden="true" />
          </button>
        )}
        <div
          className={
            isVerticalSplit
              ? 'flex flex-col items-stretch'
              : 'flex flex-row items-stretch'
          }
          style={useMinHeight ? { minHeight: liveHeight } : { height: liveHeight }}
        >
          {panelFirst ? (
            <>
              {sidePanel}
              {imagePane}
            </>
          ) : (
            <>
              {imagePane}
              {sidePanel}
            </>
          )}
        </div>
      </div>
    );
  };

  return (
    <div
      className={`nx-item-enter space-y-2 transition-transform duration-150 ${
        longPress.pressing ? 'scale-[0.985]' : ''
      }`}
      {...longPress.handlers}
    >
      {/* Hidden file inputs */}
      {!readOnly && (
        <>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleImagePick}
          />
          <input
            ref={textureFileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleCustomTexturePick}
          />
        </>
      )}

      <ResizableBox
        height={posterHeight}
        widthPct={posterWidthPct}
        minHeight={inGrid ? 130 : 180}
        maxHeight={760}
        minWidthPct={inGrid ? 100 : 50}
        maxWidthPct={100}
        resizable={!readOnly}
        showReset={!readOnly && isCustomSized}
        onResizeCommit={({ height, widthPct }) =>
          patchBlock({
            height,
            widthPct: inGrid ? block.widthPct : widthPct,
          })
        }
        onReset={() => patchBlock({ height: undefined, widthPct: undefined })}
      >
        {({ height }) => renderPosterCard(height)}
      </ResizableBox>

      {/* Compact Inline Action Row (Edit mode only) */}
      {!readOnly && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <div
              className="inline-flex overflow-hidden rounded-md border border-[var(--nx-border)] bg-[var(--nx-surface)]"
              role="group"
              aria-label="Poster panel position"
            >
              {(
                [
                  { side: 'top', label: 'Top', Icon: ArrowUp },
                  { side: 'right', label: 'Right', Icon: ArrowRight },
                  { side: 'bottom', label: 'Bottom', Icon: ArrowDown },
                  { side: 'left', label: 'Left', Icon: ArrowLeft },
                ] as { side: PosterPanelSide; label: string; Icon: React.ComponentType<{ className?: string }> }[]
              ).map(({ side, label, Icon }) => {
                const active = block.panelSide === side;
                return (
                  <button
                    key={side}
                    type="button"
                    aria-pressed={active}
                    aria-label={`Move poster panel to ${label}`}
                    title={`Panel on ${label}`}
                    onClick={() => patchBlock({ panelSide: side })}
                    className={`nx-press inline-flex min-h-[40px] items-center gap-1 px-2 text-xs font-medium whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                        : 'text-[var(--nx-text-muted)] hover:text-[var(--nx-text)]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">{label}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                triggerHaptic('tap');
                setStudioOpen(true);
              }}
              aria-label="Edit poster full screen"
              title="Open full-screen poster editor (or long press poster)"
              className="nx-press inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-[var(--nx-accent)]/60 bg-[var(--nx-surface)] px-3 text-xs font-semibold text-[var(--nx-accent)] hover:bg-[var(--nx-surface-alt)] whitespace-nowrap cursor-pointer"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Edit poster</span>
              <Maximize2 className="h-3 w-3 opacity-75" aria-hidden="true" />
            </button>

            {onDuplicate && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  triggerHaptic('tap');
                  onDuplicate();
                }}
                aria-label="Duplicate poster"
                title="Duplicate poster"
                className="nx-press inline-flex min-h-[40px] items-center gap-1 rounded-md border border-[var(--nx-border)] bg-[var(--nx-surface)] px-2.5 text-xs font-medium text-[var(--nx-text)] hover:border-[var(--nx-accent)] whitespace-nowrap cursor-pointer"
              >
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Duplicate</span>
              </button>
            )}

            {onExportPng && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  triggerHaptic('tap');
                  onExportPng();
                }}
                aria-label="Export poster as PNG"
                title="Export poster as PNG"
                className="nx-press inline-flex min-h-[40px] items-center gap-1 rounded-md border border-[var(--nx-border)] bg-[var(--nx-surface)] px-2.5 text-xs font-medium text-[var(--nx-text)] hover:border-[var(--nx-accent)] whitespace-nowrap cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">PNG</span>
              </button>
            )}
          </div>

          {error && <span className="text-red-600">{error}</span>}
        </div>
      )}

      {/* Full-Screen Modern Poster Studio (Portaled above all containers) */}
      {studioOpen &&
        !readOnly &&
        (() => {
          const studioNode = (
            <div
              className="nx-backdrop-enter fixed inset-0 z-[70] flex h-[100dvh] w-screen flex-col bg-[var(--nx-bg)] pt-[var(--safe-top)] pb-[var(--safe-bottom)] text-[var(--nx-text)]"
              role="dialog"
              aria-modal="true"
              aria-label="Full-screen poster studio"
            >
              {/* Studio Top Bar */}
              <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-[var(--nx-border)] bg-[var(--nx-surface)]/95 px-3 sm:px-6">
                <div className="flex min-w-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setStudioOpen(false)}
                    aria-label="Close full-screen poster editor"
                    className="nx-press min-h-[44px] min-w-[44px] flex items-center justify-center rounded-[var(--nx-radius)] text-[var(--nx-text-muted)] hover:bg-[var(--nx-surface-alt)] hover:text-[var(--nx-text)] cursor-pointer"
                  >
                    <X className="h-5 w-5" />
                  </button>
                  <h2
                    className="truncate text-base font-semibold tracking-tight text-[var(--nx-text)]"
                    style={{ fontFamily: 'var(--nx-font-display)' }}
                  >
                    Poster studio
                  </h2>
                </div>

                <div className="flex items-center gap-2">
                  {onSaveTemplate && (
                    <button
                      type="button"
                      onClick={handleOpenSaveModal}
                      className="nx-press inline-flex min-h-[40px] items-center gap-1.5 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-xs font-medium text-[var(--nx-text)] hover:border-[var(--nx-accent)] whitespace-nowrap cursor-pointer"
                    >
                      <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="hidden sm:inline">Save template</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setStudioOpen(false)}
                    className="nx-press inline-flex min-h-[40px] items-center gap-1.5 rounded-[var(--nx-radius)] bg-[var(--nx-accent)] px-4 text-xs font-semibold text-[var(--nx-accent-contrast)] whitespace-nowrap cursor-pointer"
                  >
                    <Check className="h-4 w-4" aria-hidden="true" />
                    <span>Done</span>
                  </button>
                </div>
              </header>

              {/* Studio Body */}
              <div className="nx-tab-enter mx-auto flex min-h-0 w-full max-w-5xl flex-1 flex-col overflow-y-auto px-4 py-4 sm:px-6">
                {/* Live Poster Preview Stage */}
                <section aria-label="Live poster stage" className="shrink-0">
                  {renderPosterCard(Math.min(posterHeight, 260), true)}
                </section>

            {/* Modern Tab Switcher */}
            <nav
              aria-label="Poster studio sections"
              className="nx-scroll-x mt-4 flex shrink-0 items-center gap-1 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-1"
            >
              {(
                [
                  { id: 'content', label: 'Content', Icon: Type },
                  { id: 'layout', label: 'Layout', Icon: LayoutPanelTop },
                  { id: 'style', label: 'Style', Icon: Palette },
                  { id: 'media', label: 'Media', Icon: ImageIcon },
                  { id: 'texture', label: 'Texture', Icon: Layers },
                  { id: 'tags', label: 'Templates & Tags', Icon: Tag },
                ] as const
              ).map(({ id, label, Icon }) => {
                const active = studioTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setStudioTab(id)}
                    aria-pressed={active}
                    className={`nx-press inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-[calc(var(--nx-radius)-3px)] px-3 text-xs font-semibold whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)] shadow-sm'
                        : 'text-[var(--nx-text-muted)] hover:text-[var(--nx-text)]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </nav>

            {/* Tab Panels */}
            <div className="mt-4 flex-1 space-y-4 pb-6">
              {studioTab === 'content' && (
                <div className="space-y-4">
                  <label className="block">
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                      Poster title (optional)
                    </span>
                    <input
                      type="text"
                      value={block.title ?? ''}
                      onChange={(e) => patchBlock({ title: e.target.value || undefined })}
                      placeholder="Headline or caption title…"
                      className="mt-1 min-h-[44px] w-full rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] px-3.5 text-sm font-medium text-[var(--nx-text)] outline-none focus:border-[var(--nx-accent)]"
                    />
                  </label>

                  <label className="block">
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                      Poster text
                    </span>
                    <textarea
                      value={block.text}
                      onChange={(e) => patchBlock({ text: e.target.value })}
                      rows={5}
                      placeholder="Write poster text…"
                      className="mt-1 w-full rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-3.5 text-base leading-relaxed text-[var(--nx-text)] outline-none focus:border-[var(--nx-accent)]"
                    />
                  </label>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <label className="block rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-3">
                      <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                        Font family
                      </span>
                      <select
                        value={block.font}
                        onChange={(e) => patchBlock({ font: e.target.value })}
                        className="mt-1.5 w-full min-h-[42px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)]"
                      >
                        {SYSTEM_FONTS.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.label}
                          </option>
                        ))}
                        {customFonts.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.name} (Custom)
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="block rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-3">
                      <span className="flex items-center justify-between text-xs font-medium text-[var(--nx-text-muted)] tabular-nums">
                        <span>Base text size</span>
                        <span className="font-mono text-[var(--nx-text)]">{block.textSize}px</span>
                      </span>
                      <input
                        type="range"
                        min={12}
                        max={30}
                        value={block.textSize}
                        onChange={(e) => patchBlock({ textSize: Number(e.target.value) })}
                        className="mt-3 w-full accent-[var(--nx-accent)]"
                      />
                    </label>
                  </div>
                </div>
              )}

              {studioTab === 'layout' && (
                <div className="space-y-4">
                  {/* Auto-Adapt Text Panel Toggle */}
                  <label className="flex items-center justify-between gap-4 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-4 cursor-pointer">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-sm font-semibold text-[var(--nx-text)]">
                        <Sparkles className="h-4 w-4 text-[var(--nx-accent)]" aria-hidden="true" />
                        <span>Auto-adapt poster text</span>
                      </div>
                      <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
                        Automatically fits top and bottom text panels to content and scales dense copy inside grids.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={autoAdapt}
                      onChange={(e) => patchBlock({ autoAdaptText: e.target.checked })}
                      className="h-5 w-5 shrink-0 accent-[var(--nx-accent)]"
                    />
                  </label>

                  {/* 4-Side Panel Placement */}
                  <div className="rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-4 space-y-2.5">
                    <span className="text-xs font-semibold text-[var(--nx-text)]">
                      Text panel placement
                    </span>
                    <div className="grid grid-cols-4 gap-2" role="group" aria-label="Panel side">
                      {(
                        [
                          { side: 'top', label: 'Top', Icon: ArrowUp },
                          { side: 'right', label: 'Right', Icon: ArrowRight },
                          { side: 'bottom', label: 'Bottom', Icon: ArrowDown },
                          { side: 'left', label: 'Left', Icon: ArrowLeft },
                        ] as { side: PosterPanelSide; label: string; Icon: React.ComponentType<{ className?: string }> }[]
                      ).map(({ side, label, Icon }) => {
                        const active = block.panelSide === side;
                        return (
                          <button
                            key={side}
                            type="button"
                            aria-pressed={active}
                            onClick={() => patchBlock({ panelSide: side })}
                            className={`nx-press flex min-h-[44px] items-center justify-center gap-1.5 rounded-md border text-xs font-semibold cursor-pointer ${
                              active
                                ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                                : 'border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)]'
                            }`}
                          >
                            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Proportions */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <label className="block rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-3.5">
                      <span className="flex items-center justify-between text-xs font-medium text-[var(--nx-text-muted)] tabular-nums">
                        <span>
                          {block.panelSide === 'top' || block.panelSide === 'bottom'
                            ? 'Manual panel height'
                            : 'Panel width'}
                        </span>
                        <span className="font-mono text-[var(--nx-text)]">{block.panelWidth}%</span>
                      </span>
                      <input
                        type="range"
                        min={25}
                        max={60}
                        value={block.panelWidth}
                        onChange={(e) => patchBlock({ panelWidth: Number(e.target.value) })}
                        className="mt-3 w-full accent-[var(--nx-accent)]"
                      />
                    </label>

                    <label className="block rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-3.5">
                      <span className="flex items-center justify-between text-xs font-medium text-[var(--nx-text-muted)] tabular-nums">
                        <span>Poster height</span>
                        <span className="font-mono text-[var(--nx-text)]">{posterHeight}px</span>
                      </span>
                      <input
                        type="range"
                        min={160}
                        max={640}
                        step={10}
                        value={posterHeight}
                        onChange={(e) => patchBlock({ height: Number(e.target.value) })}
                        className="mt-3 w-full accent-[var(--nx-accent)]"
                      />
                    </label>
                  </div>
                </div>
              )}

              {studioTab === 'style' && (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <span className="text-xs font-semibold text-[var(--nx-text)]">
                      Modern poster palettes
                    </span>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {POSTER_COLOR_PALETTES.map((pal) => (
                        <button
                          key={pal.name}
                          type="button"
                          onClick={() =>
                            patchBlock({
                              backgroundColor: pal.bg,
                              panelBackgroundColor: pal.panelBg,
                              borderColor: pal.border,
                              textColor: pal.text,
                            })
                          }
                          className="nx-press flex min-h-[48px] items-center gap-2.5 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] px-3 text-left text-xs font-medium text-[var(--nx-text)] hover:border-[var(--nx-accent)] cursor-pointer"
                        >
                          <span
                            aria-hidden="true"
                            className="flex h-6 w-6 shrink-0 overflow-hidden rounded border"
                            style={{ borderColor: pal.border }}
                          >
                            <span className="w-1/2 h-full" style={{ backgroundColor: pal.bg }} />
                            <span className="w-1/2 h-full" style={{ backgroundColor: pal.panelBg }} />
                          </span>
                          <span className="truncate">{pal.name}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {(
                      [
                        ['textColor', 'Text color'],
                        ['panelBackgroundColor', 'Panel bg'],
                        ['backgroundColor', 'Frame bg'],
                        ['borderColor', 'Border color'],
                      ] as const
                    ).map(([field, label]) => (
                      <label
                        key={field}
                        className="block rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-3"
                      >
                        <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                          {label}
                        </span>
                        <div className="mt-2 flex items-center gap-2">
                          <input
                            type="color"
                            value={block[field]}
                            onChange={(e) => patchBlock({ [field]: e.target.value })}
                            className="h-9 w-11 cursor-pointer rounded border border-[var(--nx-border)] bg-transparent p-0.5"
                          />
                          <span className="truncate font-mono text-[11px] text-[var(--nx-text-muted)]">
                            {block[field]}
                          </span>
                        </div>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {studioTab === 'media' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center gap-2 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-3.5">
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="nx-press inline-flex min-h-[42px] items-center gap-1.5 rounded-[var(--nx-radius)] bg-[var(--nx-accent)] px-4 text-xs font-semibold text-[var(--nx-accent-contrast)] cursor-pointer"
                    >
                      <ImagePlus className="h-4 w-4" aria-hidden="true" />
                      <span>{block.imageBlobId ? 'Replace poster image' : 'Choose poster image'}</span>
                    </button>
                    {block.imageBlobId && (
                      <button
                        type="button"
                        onClick={() => patchBlock({ imageBlobId: undefined })}
                        className="nx-press inline-flex min-h-[42px] items-center gap-1.5 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3.5 text-xs font-medium text-red-600 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Remove image</span>
                      </button>
                    )}
                  </div>

                  <div className="rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[var(--nx-text)]">Image fit</span>
                      <span className="text-[11px] text-[var(--nx-text-muted)]">
                        {imageFit === 'crop'
                          ? 'Drag preview image above to pan focus'
                          : 'Choose how the photo fills the frame'}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Poster image fit mode">
                      {IMAGE_FIT_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => patchBlock({ imageFit: opt.id })}
                          aria-pressed={imageFit === opt.id}
                          className={`min-h-[40px] rounded-md border px-3 text-xs font-medium whitespace-nowrap cursor-pointer ${
                            imageFit === opt.id
                              ? 'border-[var(--nx-accent)] bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)]'
                              : 'border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)] hover:border-[var(--nx-accent)]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    {imageFit === 'crop' && (
                      <div className="flex flex-wrap items-center gap-3 pt-2">
                        <label className="flex flex-1 min-w-[180px] items-center gap-2 text-xs text-[var(--nx-text-muted)]">
                          <span className="whitespace-nowrap tabular-nums">
                            Zoom {zoom.toFixed(1)}×
                          </span>
                          <input
                            type="range"
                            min={1}
                            max={3}
                            step={0.05}
                            value={zoom}
                            onChange={(e) =>
                              patchBlock({
                                imageFit: 'crop',
                                imageZoom: Number(e.target.value),
                                imagePositionX: posX,
                                imagePositionY: posY,
                              })
                            }
                            className="w-full accent-[var(--nx-accent)]"
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            patchBlock({
                              imagePositionX: 50,
                              imagePositionY: 50,
                              imageZoom: 1,
                            })
                          }
                          className="inline-flex min-h-[38px] items-center gap-1 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-xs text-[var(--nx-text)] cursor-pointer"
                        >
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Reset crop</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {studioTab === 'texture' && (
                <div className="space-y-4 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--nx-text)]">
                      <Layers className="h-3.5 w-3.5 text-[var(--nx-accent)]" aria-hidden="true" />
                      Surface texture
                    </span>
                    <button
                      type="button"
                      onClick={() => textureFileRef.current?.click()}
                      className="nx-press inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-xs font-medium text-[var(--nx-text)] hover:border-[var(--nx-accent)] cursor-pointer"
                    >
                      <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {block.customTextureBlobId ? 'Replace custom texture' : 'Upload custom texture'}
                      </span>
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1.5" role="group" aria-label="Poster texture presets">
                    {POSTER_TEXTURES.map((tex) => {
                      const active = (block.textureId ?? 'none') === tex.id;
                      return (
                        <button
                          key={tex.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() =>
                            patchBlock({
                              textureId: tex.id,
                              textureOpacity: block.textureOpacity ?? 30,
                              textureScale: block.textureScale ?? 1,
                              textureTarget: block.textureTarget ?? 'both',
                              textureBlend: block.textureBlend ?? 'soft-light',
                            })
                          }
                          className={`nx-press inline-flex min-h-[40px] items-center gap-1.5 rounded-md border px-3 text-xs font-medium cursor-pointer ${
                            active
                              ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                              : 'border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)] hover:border-[var(--nx-accent)]'
                          }`}
                        >
                          {tex.dataUri && (
                            <span
                              aria-hidden="true"
                              className="h-3.5 w-3.5 rounded border border-black/15 bg-[var(--nx-surface)]"
                              style={{
                                backgroundImage: tex.dataUri,
                                backgroundSize: `${Math.min(18, tex.baseTilePx)}px ${Math.min(18, tex.baseTilePx)}px`,
                              }}
                            />
                          )}
                          <span>{tex.label}</span>
                        </button>
                      );
                    })}

                    {block.customTextureBlobId && (
                      <button
                        type="button"
                        aria-pressed={block.textureId === 'custom'}
                        onClick={() => patchBlock({ textureId: 'custom' })}
                        className={`nx-press inline-flex min-h-[40px] items-center gap-1.5 rounded-md border px-3 text-xs font-medium cursor-pointer ${
                          block.textureId === 'custom'
                            ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                            : 'border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)] hover:border-[var(--nx-accent)]'
                        }`}
                      >
                        {customTextureUrl && (
                          <img
                            src={customTextureUrl}
                            alt=""
                            aria-hidden="true"
                            className="h-4 w-4 rounded object-cover"
                          />
                        )}
                        <span>Custom</span>
                      </button>
                    )}
                  </div>

                  {block.textureId && block.textureId !== 'none' && (
                    <div className="grid grid-cols-1 gap-3 pt-2 sm:grid-cols-2 lg:grid-cols-4">
                      <label className="block">
                        <span className="flex items-center justify-between text-xs font-medium text-[var(--nx-text-muted)] tabular-nums">
                          <span>Opacity</span>
                          <span className="font-mono text-[var(--nx-text)]">
                            {block.textureOpacity ?? 30}%
                          </span>
                        </span>
                        <input
                          type="range"
                          min={5}
                          max={85}
                          step={1}
                          value={block.textureOpacity ?? 30}
                          onChange={(e) => patchBlock({ textureOpacity: Number(e.target.value) })}
                          className="mt-2 w-full accent-[var(--nx-accent)]"
                        />
                      </label>

                      <label className="block">
                        <span className="flex items-center justify-between text-xs font-medium text-[var(--nx-text-muted)] tabular-nums">
                          <span>Scale</span>
                          <span className="font-mono text-[var(--nx-text)]">
                            {(block.textureScale ?? 1).toFixed(1)}×
                          </span>
                        </span>
                        <input
                          type="range"
                          min={0.5}
                          max={2.5}
                          step={0.1}
                          value={block.textureScale ?? 1}
                          onChange={(e) => patchBlock({ textureScale: Number(e.target.value) })}
                          className="mt-2 w-full accent-[var(--nx-accent)]"
                        />
                      </label>

                      <label className="block">
                        <span className="text-xs font-medium text-[var(--nx-text-muted)]">Apply to</span>
                        <select
                          value={block.textureTarget ?? 'both'}
                          onChange={(e) =>
                            patchBlock({ textureTarget: e.target.value as PosterTextureTarget })
                          }
                          className="mt-1 w-full min-h-[40px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2 text-xs text-[var(--nx-text)]"
                        >
                          <option value="both">Whole poster</option>
                          <option value="panel">Text panel only</option>
                          <option value="image">Image frame only</option>
                        </select>
                      </label>

                      <label className="block">
                        <span className="text-xs font-medium text-[var(--nx-text-muted)]">Blend</span>
                        <select
                          value={block.textureBlend ?? 'soft-light'}
                          onChange={(e) =>
                            patchBlock({ textureBlend: e.target.value as PosterTextureBlend })
                          }
                          className="mt-1 w-full min-h-[40px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2 text-xs text-[var(--nx-text)]"
                        >
                          <option value="soft-light">Soft light</option>
                          <option value="multiply">Multiply</option>
                          <option value="overlay">Overlay</option>
                          <option value="normal">Normal</option>
                        </select>
                      </label>
                    </div>
                  )}
                </div>
              )}

              {studioTab === 'tags' && (
                <div className="space-y-4">
                  {/* Template Selector */}
                  <div className="rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-4 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[var(--nx-text)]">
                        Poster template
                      </span>
                      {onSaveTemplate && (
                        <button
                          type="button"
                          onClick={handleOpenSaveModal}
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs font-medium text-[var(--nx-text)] cursor-pointer"
                        >
                          <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Save current style</span>
                        </button>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {templates.map((tpl) => {
                        const selected = block.templateId === tpl.id;
                        return (
                          <button
                            key={tpl.id}
                            type="button"
                            onClick={() => applyTemplate(tpl)}
                            className={`min-h-[38px] rounded-md border px-3 text-xs font-medium cursor-pointer ${
                              selected
                                ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                                : 'border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)]'
                            }`}
                          >
                            {tpl.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Poster Tags */}
                  <div className="rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-4 space-y-3">
                    <span className="block text-xs font-semibold text-[var(--nx-text)]">
                      Poster tags
                    </span>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={tagDraft}
                        onChange={(e) => setTagDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            addPosterTag(tagDraft);
                          }
                        }}
                        placeholder="Add tag to poster (e.g. travel, mood)…"
                        aria-label="New poster tag"
                        className="min-h-[42px] min-w-0 flex-1 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-xs text-[var(--nx-text)] outline-none focus:border-[var(--nx-accent)]"
                      />
                      <button
                        type="button"
                        onClick={() => addPosterTag(tagDraft)}
                        disabled={!tagDraft.trim()}
                        className="nx-press inline-flex min-h-[42px] shrink-0 items-center gap-1 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-xs font-medium text-[var(--nx-text)] disabled:opacity-40 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Add</span>
                      </button>
                    </div>
                    {posterTags.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {posterTags.map((tag) => (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => removePosterTag(tag)}
                            aria-label={`Remove poster tag ${tag}`}
                            className="inline-flex min-h-[36px] items-center gap-1 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)] cursor-pointer"
                          >
                            <Tag className="h-3 w-3 text-[var(--nx-text-muted)]" aria-hidden="true" />
                            #{tag}
                            <X className="h-3 w-3 text-[var(--nx-text-muted)]" aria-hidden="true" />
                          </button>
                        ))}
                      </div>
                    )}
                    {tagSuggestions.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] text-[var(--nx-text-muted)]">Existing tags:</span>
                        {tagSuggestions.map((tag) => (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => addPosterTag(tag)}
                            className="min-h-[34px] rounded border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-[11px] text-[var(--nx-text-muted)] hover:text-[var(--nx-text)] cursor-pointer"
                          >
                            + {tag}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
              </div>
            </div>
          );
          return typeof document !== 'undefined' ? createPortal(studioNode, document.body) : studioNode;
        })()}

      {/* Save as Poster Template Dialog */}
      {saveModalOpen &&
        (() => {
          const modalNode = (
            <div
              className="nx-backdrop-enter fixed inset-0 z-[80] flex items-center justify-center bg-black/45 p-4"
              role="dialog"
              aria-modal="true"
              aria-label="Save poster as template"
              onClick={() => setSaveModalOpen(false)}
            >
              <div
                className="nx-popover-enter nx-surface-card w-full max-w-md rounded-[var(--nx-radius)] p-5 shadow-xl"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[var(--nx-text)]">
                    Save poster as template
                  </h3>
                  <button
                    type="button"
                    onClick={() => setSaveModalOpen(false)}
                    aria-label="Close"
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-md text-[var(--nx-text-muted)] cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <form onSubmit={handleConfirmSaveTemplate} className="mt-3 space-y-3">
                  <label className="block">
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                      Template name
                    </span>
                    <input
                      type="text"
                      value={templateName}
                      onChange={(e) => setTemplateName(e.target.value)}
                      placeholder="e.g. Travel Journal Spread"
                      autoFocus
                      className="mt-1 min-h-[44px] w-full rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-sm text-[var(--nx-text)] outline-none focus:border-[var(--nx-accent)]"
                    />
                  </label>

                  {block.imageBlobId && (
                    <label className="flex min-h-[44px] items-center gap-2.5 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 py-2 text-xs text-[var(--nx-text)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeImage}
                        onChange={(e) => setIncludeImage(e.target.checked)}
                        className="h-4 w-4 accent-[var(--nx-accent)]"
                      />
                      <span>Include a saved copy of the current image</span>
                    </label>
                  )}

                  <p className="text-[11px] leading-relaxed text-[var(--nx-text-muted)]">
                    Saves colors, typography, panel side &amp; width, auto-adapt text, textures, and crop framing locally on this device.
                  </p>

                  {templateMsg && (
                    <p
                      className={`flex items-center gap-1.5 text-xs ${
                        templateMsg.kind === 'ok' ? 'text-[var(--nx-accent)]' : 'text-red-600'
                      }`}
                      role="status"
                    >
                      {templateMsg.kind === 'ok' && <Check className="h-3.5 w-3.5" />}
                      {templateMsg.text}
                    </p>
                  )}

                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setSaveModalOpen(false)}
                      className="nx-press min-h-[42px] rounded-[var(--nx-radius)] border border-[var(--nx-border)] px-3.5 text-xs font-medium text-[var(--nx-text)] cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={savingTemplate}
                      className="nx-press min-h-[42px] rounded-[var(--nx-radius)] bg-[var(--nx-accent)] px-4 text-xs font-semibold text-[var(--nx-accent-contrast)] disabled:opacity-50 cursor-pointer"
                    >
                      {savingTemplate ? 'Saving…' : 'Save template'}
                    </button>
                  </div>
                </form>

                {onDeleteTemplate && customTemplates.length > 0 && (
                  <div className="mt-4 border-t border-[var(--nx-border)] pt-3">
                    <p className="text-xs font-semibold text-[var(--nx-text)]">
                      Your saved templates
                    </p>
                    <ul className="mt-2 max-h-36 space-y-1.5 overflow-y-auto">
                      {customTemplates.map((tpl) => (
                        <li
                          key={tpl.id}
                          className="flex items-center justify-between gap-2 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 py-1.5 text-xs"
                        >
                          <span className="truncate text-[var(--nx-text)]">{tpl.name}</span>
                          <button
                            type="button"
                            onClick={() => onDeleteTemplate(tpl.id)}
                            aria-label={`Delete template ${tpl.name}`}
                            className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded text-[var(--nx-text-muted)] hover:bg-red-50 hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          );
          return typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode;
        })()}
    </div>
  );
};

export default PosterBlock;
