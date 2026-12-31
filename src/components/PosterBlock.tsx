import React, { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BookmarkPlus,
  Check,
  ImagePlus,
  Layers,
  Move,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Tag,
  Trash2,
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
import { buildPosterTextureStyle, POSTER_TEXTURES } from '../core/textures';
import { ResizableBox } from './ResizableBox';

interface PosterBlockProps {
  block: PosterBlockData;
  templates: PosterTemplate[];
  customFonts: CustomFontRecord[];
  allTags?: string[];
  readOnly?: boolean;
  inGrid?: boolean;
  onChange: (updated: PosterBlockData) => void;
  onSaveTemplate?: (
    template: PosterTemplate,
    includeImage: boolean,
    sourceImageBlobId?: string,
  ) => Promise<void>;
  onDeleteTemplate?: (templateId: string) => Promise<void>;
}

const DEFAULT_POSTER_HEIGHT = 280;

const IMAGE_FIT_OPTIONS: Array<{ id: PosterImageFit; label: string }> = [
  { id: 'contain', label: 'Contain' },
  { id: 'cover', label: 'Cover' },
  { id: 'fill', label: 'Fill' },
  { id: 'scale-down', label: 'Scale down' },
  { id: 'crop', label: 'Crop' },
];

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

export const PosterBlock: React.FC<PosterBlockProps> = ({
  block,
  templates,
  customFonts,
  allTags = [],
  readOnly = false,
  inGrid = false,
  onChange,
  onSaveTemplate,
  onDeleteTemplate,
}) => {
  const [controlsOpen, setControlsOpen] = useState(false);
  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [templateName, setTemplateName] = useState('');
  const [tagDraft, setTagDraft] = useState('');
  const [includeImage, setIncludeImage] = useState(true);
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [templateMsg, setTemplateMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [panning, setPanning] = useState(false);

  useBackHandler(!readOnly && controlsOpen, () => setControlsOpen(false));
  useBackHandler(!readOnly && saveModalOpen, () => setSaveModalOpen(false));

  const fileRef = useRef<HTMLInputElement>(null);
  const textureFileRef = useRef<HTMLInputElement>(null);
  const imageFrameRef = useRef<HTMLDivElement>(null);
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
  const posterHeight = block.height ?? DEFAULT_POSTER_HEIGHT;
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
  const tagSuggestions = allTags.filter((t) => !posterTags.includes(t)).slice(0, 8);

  const addPosterTag = (raw: string) => {
    const clean = raw.trim().toLowerCase().replace(/^#+/, '').replace(/\s+/g, '-');
    if (!clean || posterTags.includes(clean)) return;
    onChange({ ...block, tags: [...posterTags, clean] });
    setTagDraft('');
  };

  const removePosterTag = (tag: string) => {
    const next = posterTags.filter((t) => t !== tag);
    onChange({ ...block, tags: next.length > 0 ? next : undefined });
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
      onChange({ ...block, imageBlobId: stored.id });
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
      onChange({
        ...block,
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
    onChange({
      ...block,
      templateId: tpl.id,
      panelSide: tpl.panelSide,
      panelWidth: tpl.panelWidth,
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
      onChange({ ...block, templateId: tpl.id });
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
    onChange({
      ...block,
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

  const renderPosterCard = (liveHeight: number) => {
    const isVerticalSplit = block.panelSide === 'top' || block.panelSide === 'bottom';
    const tightPadding = imageFit === 'cover' || imageFit === 'fill' || imageFit === 'crop';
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
          isVerticalSplit ? 'min-h-[80px]' : 'min-h-[110px]'
        } ${tightPadding ? 'p-0' : inGrid ? 'p-1.5 sm:p-2' : 'p-3'}`}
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
              <div className="absolute bottom-3 right-3 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="min-h-[44px] rounded-md bg-black/65 px-3 py-2 text-xs font-medium text-white hover:bg-black/80 cursor-pointer"
                >
                  Replace
                </button>
                <button
                  type="button"
                  onClick={() => onChange({ ...block, imageBlobId: undefined })}
                  aria-label="Remove poster image"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-md bg-black/65 text-white hover:bg-black/80 cursor-pointer"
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
              inGrid ? 'm-2 px-3 py-4' : 'm-3 px-6 py-8'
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
        {!readOnly && (
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleImagePick}
          />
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
        className="relative flex min-h-0 min-w-0 shrink-0 flex-col overflow-hidden"
        style={{
          backgroundColor: block.panelBackgroundColor,
          color: block.textColor,
          flexBasis: `${block.panelWidth}%`,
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
          className={`relative z-10 flex min-h-0 flex-1 flex-col justify-between overflow-y-auto ${
            inGrid ? 'p-2.5 sm:p-3.5' : 'p-4 sm:p-5'
          }`}
        >
          {readOnly ? (
            <div
              className="w-full flex-1 whitespace-pre-wrap break-words leading-relaxed"
              style={{
                fontFamily: fontStack,
                fontSize: block.textSize,
                color: block.textColor,
              }}
            >
              {block.text}
            </div>
          ) : (
            <textarea
              value={block.text}
              onChange={(e) => onChange({ ...block, text: e.target.value })}
              placeholder="Write poster text…"
              rows={isVerticalSplit ? 2 : 4}
              aria-label="Poster text"
              className="h-full w-full flex-1 resize-none border-0 bg-transparent outline-none focus:outline-none leading-relaxed"
              style={{
                fontFamily: fontStack,
                fontSize: block.textSize,
                color: block.textColor,
              }}
            />
          )}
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

    return (
      <div
        className="overflow-hidden rounded-[var(--nx-radius)] border shadow-sm"
        style={{ borderColor: block.borderColor }}
      >
        <div
          className={
            isVerticalSplit
              ? 'flex flex-col items-stretch'
              : 'flex flex-col sm:flex-row sm:items-stretch'
          }
          style={{ height: liveHeight }}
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
    <div className="nx-item-enter space-y-2">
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
          onChange({
            ...block,
            height,
            widthPct: inGrid ? block.widthPct : widthPct,
          })
        }
        onReset={() => onChange({ ...block, height: undefined, widthPct: undefined })}
      >
        {({ height }) => renderPosterCard(height)}
      </ResizableBox>

      {/* Editing action bar (completely hidden in Reading mode) */}
      {!readOnly && (
        <>
          <div className="flex flex-wrap items-center gap-2 text-xs">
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
                    onClick={() => onChange({ ...block, panelSide: side })}
                    className={`nx-press inline-flex min-h-[42px] items-center gap-1 px-2.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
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
              onClick={() => setControlsOpen((v) => !v)}
              aria-expanded={controlsOpen}
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-md border px-3 py-2 font-medium whitespace-nowrap cursor-pointer ${
                controlsOpen
                  ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                  : 'border-[var(--nx-border)] bg-[var(--nx-surface)] text-[var(--nx-text)] hover:border-[var(--nx-accent)]'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              Customize poster
            </button>

            {onSaveTemplate && (
              <button
                type="button"
                onClick={handleOpenSaveModal}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-[var(--nx-border)] bg-[var(--nx-surface)] px-3 py-2 font-medium text-[var(--nx-text)] hover:border-[var(--nx-accent)] whitespace-nowrap cursor-pointer"
              >
                <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
                Save as template
              </button>
            )}

            {error && <span className="text-red-600">{error}</span>}
          </div>

          {controlsOpen && (
            <div className="nx-popover-enter nx-surface-card space-y-4 rounded-[var(--nx-radius)] p-4">
              {/* Image Fit & Crop Controls */}
              <div className="space-y-2.5 border-b border-[var(--nx-border)] pb-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--nx-text)]">Image fit</span>
                  <span className="text-[11px] text-[var(--nx-text-muted)]">
                    {imageFit === 'crop'
                      ? 'Drag the image to pan focus'
                      : 'Choose how the photo fills the frame'}
                  </span>
                </div>
                <div
                  className="flex flex-wrap gap-1.5"
                  role="group"
                  aria-label="Poster image fit mode"
                >
                  {IMAGE_FIT_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChange({ ...block, imageFit: opt.id })}
                      aria-pressed={imageFit === opt.id}
                      className={`min-h-[38px] rounded-md border px-3 text-xs font-medium whitespace-nowrap cursor-pointer ${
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
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <label className="flex flex-1 min-w-[160px] items-center gap-2 text-xs text-[var(--nx-text-muted)]">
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
                          onChange({
                            ...block,
                            imageFit: 'crop',
                            imageZoom: Number(e.target.value),
                            imagePositionX: posX,
                            imagePositionY: posY,
                          })
                        }
                        className="w-full accent-[var(--nx-accent)]"
                      />
                    </label>
                    <span className="text-[11px] tabular-nums text-[var(--nx-text-muted)]">
                      Focus {Math.round(posX)}% × {Math.round(posY)}%
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onChange({
                          ...block,
                          imagePositionX: 50,
                          imagePositionY: 50,
                          imageZoom: 1,
                        })
                      }
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-md border border-[var(--nx-border)] px-2.5 text-xs text-[var(--nx-text)] hover:border-[var(--nx-accent)] cursor-pointer"
                    >
                      <RotateCcw className="h-3 w-3" aria-hidden="true" />
                      Reset crop
                    </button>
                  </div>
                )}
              </div>

              {/* Style & Typography Grid */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <label className="block">
                  <span className="text-xs font-medium text-[var(--nx-text-muted)]">Template</span>
                  <select
                    value={block.templateId ?? ''}
                    onChange={(e) => {
                      const tpl = templates.find((t) => t.id === e.target.value);
                      if (tpl) applyTemplate(tpl);
                    }}
                    className="mt-1 w-full min-h-[44px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)]"
                  >
                    <option value="">Custom</option>
                    {templates.map((tpl) => (
                      <option key={tpl.id} value={tpl.id}>
                        {tpl.name}
                        {!tpl.builtIn && !tpl.addonId ? ' (Saved)' : ''}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="text-xs font-medium text-[var(--nx-text-muted)]">Font</span>
                  <select
                    value={block.font}
                    onChange={(e) => onChange({ ...block, font: e.target.value })}
                    className="mt-1 w-full min-h-[44px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)]"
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

                <label className="block">
                  <span className="text-xs font-medium text-[var(--nx-text-muted)] tabular-nums">
                    Text size ({block.textSize}px)
                  </span>
                  <input
                    type="range"
                    min={12}
                    max={28}
                    value={block.textSize}
                    onChange={(e) => onChange({ ...block, textSize: Number(e.target.value) })}
                    className="mt-2.5 w-full accent-[var(--nx-accent)]"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-medium text-[var(--nx-text-muted)] tabular-nums">
                    {block.panelSide === 'top' || block.panelSide === 'bottom'
                      ? `Panel height (${block.panelWidth}%)`
                      : `Panel width (${block.panelWidth}%)`}
                  </span>
                  <input
                    type="range"
                    min={25}
                    max={60}
                    value={block.panelWidth}
                    onChange={(e) => onChange({ ...block, panelWidth: Number(e.target.value) })}
                    className="mt-2.5 w-full accent-[var(--nx-accent)]"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-medium text-[var(--nx-text-muted)]">Text color</span>
                  <input
                    type="color"
                    value={block.textColor}
                    onChange={(e) => onChange({ ...block, textColor: e.target.value })}
                    className="mt-1 h-9 w-full cursor-pointer rounded border border-[var(--nx-border)] bg-transparent p-0.5"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                    Panel background
                  </span>
                  <input
                    type="color"
                    value={block.panelBackgroundColor}
                    onChange={(e) => onChange({ ...block, panelBackgroundColor: e.target.value })}
                    className="mt-1 h-9 w-full cursor-pointer rounded border border-[var(--nx-border)] bg-transparent p-0.5"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                    Frame background
                  </span>
                  <input
                    type="color"
                    value={block.backgroundColor}
                    onChange={(e) => onChange({ ...block, backgroundColor: e.target.value })}
                    className="mt-1 h-9 w-full cursor-pointer rounded border border-[var(--nx-border)] bg-transparent p-0.5"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-medium text-[var(--nx-text-muted)]">Border color</span>
                  <input
                    type="color"
                    value={block.borderColor}
                    onChange={(e) => onChange({ ...block, borderColor: e.target.value })}
                    className="mt-1 h-9 w-full cursor-pointer rounded border border-[var(--nx-border)] bg-transparent p-0.5"
                  />
                </label>
              </div>

              {/* Surface Texture & Custom Texture Upload */}
              <div className="space-y-3 border-t border-[var(--nx-border)] pt-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--nx-text)]">
                    <Layers className="h-3.5 w-3.5 text-[var(--nx-accent)]" aria-hidden="true" />
                    Surface texture
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => textureFileRef.current?.click()}
                      className="nx-press inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs font-medium text-[var(--nx-text)] hover:border-[var(--nx-accent)] cursor-pointer"
                    >
                      <Upload className="h-3 w-3" aria-hidden="true" />
                      {block.customTextureBlobId ? 'Replace custom texture' : 'Upload custom texture'}
                    </button>
                    <input
                      ref={textureFileRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleCustomTexturePick}
                    />
                  </div>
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
                          onChange({
                            ...block,
                            textureId: tex.id,
                            textureOpacity: block.textureOpacity ?? 30,
                            textureScale: block.textureScale ?? 1,
                            textureTarget: block.textureTarget ?? 'both',
                            textureBlend: block.textureBlend ?? 'soft-light',
                          })
                        }
                        className={`nx-press inline-flex min-h-[36px] items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium cursor-pointer ${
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
                      onClick={() => onChange({ ...block, textureId: 'custom' })}
                      className={`nx-press inline-flex min-h-[36px] items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium cursor-pointer ${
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
                          className="h-3.5 w-3.5 rounded object-cover"
                        />
                      )}
                      <span>Custom</span>
                    </button>
                  )}
                </div>

                {block.textureId && block.textureId !== 'none' && (
                  <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2 lg:grid-cols-4">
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
                        onChange={(e) =>
                          onChange({ ...block, textureOpacity: Number(e.target.value) })
                        }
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
                        onChange={(e) =>
                          onChange({ ...block, textureScale: Number(e.target.value) })
                        }
                        className="mt-2 w-full accent-[var(--nx-accent)]"
                      />
                    </label>

                    <label className="block">
                      <span className="text-xs font-medium text-[var(--nx-text-muted)]">Apply to</span>
                      <select
                        value={block.textureTarget ?? 'both'}
                        onChange={(e) =>
                          onChange({
                            ...block,
                            textureTarget: e.target.value as PosterTextureTarget,
                          })
                        }
                        className="mt-1 w-full min-h-[38px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2 text-xs text-[var(--nx-text)]"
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
                          onChange({
                            ...block,
                            textureBlend: e.target.value as PosterTextureBlend,
                          })
                        }
                        className="mt-1 w-full min-h-[38px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2 text-xs text-[var(--nx-text)]"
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

              {/* Poster Tags */}
              <div className="space-y-2 border-t border-[var(--nx-border)] pt-3.5">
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
                    className="min-h-[38px] min-w-0 flex-1 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)] outline-none focus:border-[var(--nx-accent)]"
                  />
                  <button
                    type="button"
                    onClick={() => addPosterTag(tagDraft)}
                    disabled={!tagDraft.trim()}
                    className="nx-press inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-xs font-medium text-[var(--nx-text)] disabled:opacity-40 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Add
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
                        className="inline-flex min-h-[32px] items-center gap-1 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)] cursor-pointer"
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
                        className="min-h-[30px] rounded border border-[var(--nx-border)] px-2 text-[11px] text-[var(--nx-text-muted)] hover:text-[var(--nx-text)] cursor-pointer"
                      >
                        + {tag}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Save as Poster Template Dialog */}
          {saveModalOpen && (
            <div
              className="nx-backdrop-enter fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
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
                    Saves colors, typography, panel side &amp; width, saved size, image fit ({imageFit}), and crop framing locally on this device.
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
          )}
        </>
      )}
    </div>
  );
};

export default PosterBlock;
