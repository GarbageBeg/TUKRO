import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Copy,
  Download,
  ImagePlus,
  Maximize2,
  Move,
  Pencil,
  Trash2,
} from 'lucide-react';
import type {
  PosterBlock as PosterBlockData,
  PosterImageFit,
  PosterPanelSide,
} from '../types/document';
import type { CustomFontRecord, PosterTemplate } from '../types/settings';
import { compressAndStoreImage, useMediaBlobUrl } from '../storage/backup';
import { createId, triggerHaptic, useBackHandler, useLongPress } from '../ui/utils';
import { buildPosterTextureStyle } from './gridAndExport';
import { PosterStudioModal, type PosterStudioTab } from './PosterStudioModal';
import { ResizableBox } from './ResizableBox';
import { resolveFontStack } from './syntax';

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

const DEFAULT_POSTER_HEIGHT = 280;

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
  const charsPerLine = isVertical ? (inGrid ? 28 : 48) : inGrid ? 20 : 30;
  const estimatedLines = Math.max(
    1,
    paragraphs.reduce((sum, p) => sum + Math.max(1, Math.ceil(p.length / charsPerLine)), 0),
  );

  let targetShare = safeBaseShare;
  if (!hasImage) {
    targetShare = isVertical
      ? clamp(24 + estimatedLines * 6.5, 28, 72)
      : clamp(38 + estimatedLines * 3.2, 42, 72);
  } else if (isVertical) {
    const densityFactor = clamp((len - 20) / 260, 0, 1);
    const lineFactor = clamp((estimatedLines - 1) / 8, 0, 1);
    const pressure = Math.max(densityFactor, lineFactor);
    targetShare = Math.round(clamp(22 + pressure * 44, 22, 68));
  } else {
    const densityFactor = clamp((len - 30) / 300, 0, 1);
    const lineFactor = clamp((estimatedLines - 2) / 10, 0, 1);
    const pressure = Math.max(densityFactor, lineFactor);
    targetShare = Math.round(clamp(Math.min(safeBaseShare, 32) + pressure * 32, 28, 64));
  }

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

      {!readOnly && (
        <PosterStudioModal
          open={studioOpen}
          studioTab={studioTab}
          onChangeTab={setStudioTab}
          onClose={() => setStudioOpen(false)}
          block={block}
          posterHeight={posterHeight}
          autoAdapt={autoAdapt}
          imageFit={imageFit}
          posX={posX}
          posY={posY}
          zoom={zoom}
          templates={templates}
          customFonts={customFonts}
          customTextureUrl={customTextureUrl ?? undefined}
          posterTags={posterTags}
          tagSuggestions={tagSuggestions}
          tagDraft={tagDraft}
          onChangeTagDraft={setTagDraft}
          onAddTag={addPosterTag}
          onRemoveTag={removePosterTag}
          patchBlock={patchBlock}
          onApplyTemplate={applyTemplate}
          onPickImage={() => fileRef.current?.click()}
          onPickCustomTexture={() => textureFileRef.current?.click()}
          renderPreview={() => renderPosterCard(Math.min(posterHeight, 260), true)}
          canSaveTemplate={Boolean(onSaveTemplate)}
          onOpenSaveModal={handleOpenSaveModal}
          saveModalOpen={saveModalOpen}
          onCloseSaveModal={() => setSaveModalOpen(false)}
          templateName={templateName}
          onChangeTemplateName={setTemplateName}
          includeImage={includeImage}
          onChangeIncludeImage={setIncludeImage}
          savingTemplate={savingTemplate}
          templateMsg={templateMsg}
          onConfirmSaveTemplate={handleConfirmSaveTemplate}
          customTemplates={customTemplates}
          onDeleteTemplate={onDeleteTemplate}
        />
      )}
    </div>
  );
};

export default PosterBlock;
