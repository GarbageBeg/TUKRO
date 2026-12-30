import React, { useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ImagePlus,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import type { PosterBlock as PosterBlockData } from '../types/document';
import type { CustomFontRecord, PosterTemplate } from '../types/settings';
import { useBackHandler } from '../core/backStack';
import { resolveFontStack, SYSTEM_FONTS } from '../core/constants';
import { compressAndStoreImage, useMediaBlobUrl } from '../core/imageUtils';
import { ResizableBox } from './ResizableBox';

interface PosterBlockProps {
  block: PosterBlockData;
  templates: PosterTemplate[];
  customFonts: CustomFontRecord[];
  readOnly?: boolean;
  onChange: (updated: PosterBlockData) => void;
}

const DEFAULT_POSTER_HEIGHT = 280;

export const PosterBlock: React.FC<PosterBlockProps> = ({
  block,
  templates,
  customFonts,
  readOnly = false,
  onChange,
}) => {
  const [controlsOpen, setControlsOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  useBackHandler(!readOnly && controlsOpen, () => setControlsOpen(false));
  const fileRef = useRef<HTMLInputElement>(null);
  const imageUrl = useMediaBlobUrl(block.imageBlobId);

  const fontStack = resolveFontStack(block.font, customFonts);
  const posterHeight = block.height ?? DEFAULT_POSTER_HEIGHT;
  const posterWidthPct = block.widthPct ?? 100;
  const isCustomSized = block.height !== undefined || (block.widthPct !== undefined && block.widthPct !== 100);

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

  const applyTemplate = (tpl: PosterTemplate) => {
    if (readOnly) return;
    onChange({
      ...block,
      templateId: tpl.id,
      panelSide: tpl.panelSide,
      panelWidth: tpl.panelWidth,
      backgroundColor: tpl.backgroundColor,
      panelBackgroundColor: tpl.panelBackgroundColor,
      borderColor: tpl.borderColor,
      textColor: tpl.textColor,
      font: tpl.font,
      textSize: tpl.textSize,
      imageBlobId: tpl.defaultImageBlobId ?? block.imageBlobId,
    });
  };

  const renderPosterCard = (liveHeight: number) => {
    const imagePane = (
      <div
        className="relative flex min-h-[140px] flex-1 flex-col items-center justify-center overflow-hidden p-4"
        style={{ backgroundColor: block.backgroundColor }}
      >
        {imageUrl ? (
          <>
            <img
              src={imageUrl}
              alt={block.title || 'Poster image'}
              className="h-full w-full rounded-md object-contain"
              draggable={false}
            />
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
            className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-6 py-8 text-center transition hover:opacity-90 cursor-pointer"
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
      </div>
    );

    const sidePanel = (
      <div
        className="flex shrink-0 flex-col justify-between overflow-y-auto p-4 sm:p-5"
        style={{
          backgroundColor: block.panelBackgroundColor,
          color: block.textColor,
          flexBasis: `${block.panelWidth}%`,
          borderLeft: block.panelSide === 'right' ? `1px solid ${block.borderColor}` : 'none',
          borderRight: block.panelSide === 'left' ? `1px solid ${block.borderColor}` : 'none',
        }}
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
            rows={4}
            aria-label="Poster text"
            className="h-full w-full flex-1 resize-none border-0 bg-transparent outline-none focus:outline-none leading-relaxed"
            style={{
              fontFamily: fontStack,
              fontSize: block.textSize,
              color: block.textColor,
            }}
          />
        )}
      </div>
    );

    return (
      <div
        className="overflow-hidden rounded-[var(--nx-radius)] border shadow-sm"
        style={{ borderColor: block.borderColor }}
      >
        <div
          className="flex flex-col sm:flex-row sm:items-stretch"
          style={{ height: liveHeight }}
        >
          {block.panelSide === 'left' ? (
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
        minHeight={180}
        maxHeight={760}
        minWidthPct={50}
        maxWidthPct={100}
        resizable={!readOnly}
        showReset={!readOnly && isCustomSized}
        onResizeCommit={({ height, widthPct }) =>
          onChange({ ...block, height, widthPct })
        }
        onReset={() => onChange({ ...block, height: undefined, widthPct: undefined })}
      >
        {({ height }) => renderPosterCard(height)}
      </ResizableBox>

      {/* Editing action bar (completely hidden in Reading mode) */}
      {!readOnly && (
        <>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() =>
                onChange({
                  ...block,
                  panelSide: block.panelSide === 'left' ? 'right' : 'left',
                })
              }
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-[var(--nx-border)] bg-[var(--nx-surface)] px-3 py-2 font-medium text-[var(--nx-text)] hover:border-[var(--nx-accent)] whitespace-nowrap cursor-pointer"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
              Panel on {block.panelSide === 'left' ? 'left' : 'right'}
            </button>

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

            {error && <span className="text-red-600">{error}</span>}
          </div>

          {controlsOpen && (
            <div className="nx-popover-enter nx-surface-card grid grid-cols-1 gap-3 rounded-[var(--nx-radius)] p-4 sm:grid-cols-2 lg:grid-cols-4">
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
                <span className="text-xs font-medium text-[var(--nx-text-muted)]">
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
                <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                  Panel width ({block.panelWidth}%)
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
                <span className="text-xs font-medium text-[var(--nx-text-muted)]">Panel background</span>
                <input
                  type="color"
                  value={block.panelBackgroundColor}
                  onChange={(e) => onChange({ ...block, panelBackgroundColor: e.target.value })}
                  className="mt-1 h-9 w-full cursor-pointer rounded border border-[var(--nx-border)] bg-transparent p-0.5"
                />
              </label>

              <label className="block">
                <span className="text-xs font-medium text-[var(--nx-text-muted)]">Frame background</span>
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
          )}
        </>
      )}
    </div>
  );
};

export default PosterBlock;
