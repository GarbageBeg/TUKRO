import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Copy,
  Download,
  Maximize2,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { BoxBlock, ImageBlock, NoteBlock, PosterBlock } from '../types/document';
import type { CustomFontRecord, LightboxGesturesConfig } from '../types/settings';
import { useBackHandler } from '../core/backStack';
import { resolveFontStack } from '../core/constants';
import { DEFAULT_LIGHTBOX_GESTURES } from '../core/defaults';
import { exportBoxPngFile, exportPosterPngFile } from '../core/exportNotes';
import { triggerHaptic } from '../core/haptics';
import { useMediaBlobUrl } from '../core/imageUtils';
import { buildPosterTextureStyle } from '../core/textures';

interface ReadingLightboxProps {
  blocks: NoteBlock[];
  initialBlockId: string;
  customFonts: CustomFontRecord[];
  gestures?: LightboxGesturesConfig;
  onClose: () => void;
}

type LightboxBlock = PosterBlock | BoxBlock | ImageBlock;

function contrastText(bgHex: string): string {
  const hex = bgHex.replace('#', '');
  if (/^[0-9a-fA-F]{6}$/.test(hex)) {
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255 < 0.5 ? '#f4f4f5' : '#1f1e1b';
  }
  return '#1f1e1b';
}

const LightboxPosterStage: React.FC<{
  poster: PosterBlock;
  customFonts: CustomFontRecord[];
}> = ({ poster, customFonts }) => {
  const imageUrl = useMediaBlobUrl(poster.imageBlobId);
  const customTextureUrl = useMediaBlobUrl(
    poster.textureId === 'custom' ? poster.customTextureBlobId : undefined,
  );
  const panelTex = buildPosterTextureStyle(
    {
      textureId: poster.textureId,
      customTextureUrl,
      opacity: poster.textureOpacity,
      scale: poster.textureScale,
      blend: poster.textureBlend,
      target: poster.textureTarget,
    },
    'panel',
  );
  const imageTex = buildPosterTextureStyle(
    {
      textureId: poster.textureId,
      customTextureUrl,
      opacity: poster.textureOpacity,
      scale: poster.textureScale,
      blend: poster.textureBlend,
      target: poster.textureTarget,
    },
    'image',
  );

  const side = poster.panelSide;
  const isVerticalSplit = side === 'top' || side === 'bottom';
  const fontStack = resolveFontStack(poster.font, customFonts);
  const fit = poster.imageFit ?? 'contain';
  const posX = poster.imagePositionX ?? 50;
  const posY = poster.imagePositionY ?? 50;
  const imgZoom = fit === 'crop' ? Math.min(3, Math.max(1, poster.imageZoom ?? 1)) : 1;

  const panelEl = (
    <div
      className="relative flex min-w-0 shrink-0 flex-col justify-between overflow-hidden p-4 sm:p-7"
      style={{
        backgroundColor: poster.panelBackgroundColor,
        color: poster.textColor,
        fontFamily: fontStack,
        width: isVerticalSplit ? '100%' : `${Math.min(62, Math.max(28, poster.panelWidth))}%`,
        minHeight: isVerticalSplit ? '36%' : undefined,
      }}
    >
      {panelTex && <div className="pointer-events-none absolute inset-0" style={panelTex} />}
      <div className="relative z-10 space-y-2.5">
        {poster.title && (
          <h3 className="text-lg font-semibold leading-snug">{poster.title}</h3>
        )}
        <p
          className="whitespace-pre-wrap break-words leading-relaxed"
          style={{ fontSize: `${Math.max(14, poster.textSize)}px` }}
        >
          {poster.text}
        </p>
      </div>
      {poster.tags && poster.tags.length > 0 && (
        <p className="relative z-10 mt-4 text-xs opacity-75">
          {poster.tags.map((t) => `#${t}`).join(' · ')}
        </p>
      )}
    </div>
  );

  const imageEl = (
    <div className="relative flex flex-1 items-center justify-center overflow-hidden p-3">
      {imageUrl ? (
        <img
          src={imageUrl}
          alt={poster.title || 'Poster artwork'}
          draggable={false}
          className="max-h-full max-w-full select-none"
          style={{
            width: fit === 'contain' || fit === 'scale-down' ? 'auto' : '100%',
            height: fit === 'contain' || fit === 'scale-down' ? 'auto' : '100%',
            objectFit: fit === 'crop' ? 'cover' : fit,
            objectPosition: `${posX}% ${posY}%`,
            transform: imgZoom !== 1 ? `scale(${imgZoom})` : undefined,
            transformOrigin: `${posX}% ${posY}%`,
          }}
        />
      ) : (
        <div className="flex h-48 w-full items-center justify-center text-xs opacity-50">
          No image attached
        </div>
      )}
      {imageTex && <div className="pointer-events-none absolute inset-0" style={imageTex} />}
    </div>
  );

  return (
    <div
      className={`flex w-[min(92vw,820px)] min-h-[340px] max-h-[72dvh] overflow-hidden rounded-2xl shadow-2xl ${
        isVerticalSplit ? 'flex-col' : 'flex-row'
      }`}
      style={{
        backgroundColor: poster.backgroundColor,
        border: `1.5px solid ${poster.borderColor}`,
      }}
    >
      {(side === 'left' || side === 'top') && panelEl}
      {imageEl}
      {(side === 'right' || side === 'bottom') && panelEl}
    </div>
  );
};

const LightboxBoxStage: React.FC<{ box: BoxBlock }> = ({ box }) => {
  const color = contrastText(box.backgroundColor);
  const customTextureUrl = useMediaBlobUrl(
    box.textureId === 'custom' ? box.customTextureBlobId : undefined,
  );
  const boxTex = buildPosterTextureStyle(
    {
      textureId: box.textureId,
      customTextureUrl,
      opacity: box.textureOpacity,
      scale: box.textureScale,
      blend: box.textureBlend,
      target: 'panel',
    },
    'panel',
  );
  return (
    <div
      className="relative w-[min(92vw,680px)] max-h-[72dvh] overflow-y-auto overflow-x-hidden p-6 sm:p-8 shadow-2xl"
      style={{
        backgroundColor: box.backgroundColor,
        border: `1.5px solid ${box.borderColor}`,
        borderRadius: Math.max(12, box.borderRadius),
        color,
      }}
    >
      {boxTex && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0" style={boxTex} />
      )}
      <div className="relative z-10">
        {(box.title || box.date) && (
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            {box.title && (
              <h3 className="text-xl font-semibold tracking-tight">{box.title}</h3>
            )}
            {box.date && (
              <span className="font-mono text-xs opacity-70 tabular-nums">{box.date}</span>
            )}
          </div>
        )}
        <div className="whitespace-pre-wrap break-words text-base leading-relaxed">
          {box.text || 'Empty box'}
        </div>
        {box.tags && box.tags.length > 0 && (
          <p className="mt-5 text-xs opacity-70">{box.tags.map((t) => `#${t}`).join(' · ')}</p>
        )}
      </div>
    </div>
  );
};

const LightboxImageStage: React.FC<{ image: ImageBlock }> = ({ image }) => {
  const url = useMediaBlobUrl(image.blobId);
  return (
    <figure className="flex max-h-[74dvh] max-w-[92vw] flex-col items-center overflow-hidden rounded-2xl border border-white/15 bg-black/40 p-2 shadow-2xl">
      {url ? (
        <img
          src={url}
          alt={image.alt || 'Note image'}
          draggable={false}
          className="max-h-[65dvh] max-w-[88vw] select-none rounded-xl object-contain"
        />
      ) : (
        <div className="flex h-48 w-72 items-center justify-center text-sm text-white/60">
          Image unavailable
        </div>
      )}
      {image.caption && (
        <figcaption className="px-3 py-2 text-center text-xs text-white/80">
          {image.caption}
        </figcaption>
      )}
    </figure>
  );
};

export const ReadingLightbox: React.FC<ReadingLightboxProps> = ({
  blocks,
  initialBlockId,
  customFonts,
  gestures,
  onClose,
}) => {
  useBackHandler(true, onClose);
  const cfg = gestures ?? DEFAULT_LIGHTBOX_GESTURES;
  const swipeThreshold =
    cfg.sensitivity === 'gentle' ? 40 : cfg.sensitivity === 'firm' ? 104 : 68;

  const items = useMemo(
    () =>
      blocks.filter(
        (b): b is LightboxBlock =>
          b.type === 'poster' || b.type === 'box' || b.type === 'image',
      ),
    [blocks],
  );

  const [activeIndex, setActiveIndex] = useState(() => {
    const idx = items.findIndex((b) => b.id === initialBlockId);
    return idx >= 0 ? idx : 0;
  });

  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [isDraggingStage, setIsDraggingStage] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [copied, setCopied] = useState(false);
  const [exporting, setExporting] = useState(false);

  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const dragOriginRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const swipeOriginRef = useRef<{ x: number; y: number; moved: boolean; time: number } | null>(null);
  const pinchStartRef = useRef<{ dist: number; zoom: number } | null>(null);
  const pinchOccurredRef = useRef(false);

  const activeItem = items[activeIndex];

  const resetView = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  const stepItem = useCallback(
    (delta: -1 | 1) => {
      if (items.length <= 1) return;
      triggerHaptic('tick');
      resetView();
      setActiveIndex((prev) => (prev + delta + items.length) % items.length);
    },
    [items.length, resetView],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') stepItem(-1);
      else if (e.key === 'ArrowRight') stepItem(1);
      else if (e.key === '+' || e.key === '=') setZoom((z) => Math.min(3, +(z + 0.35).toFixed(2)));
      else if (e.key === '-') {
        setZoom((z) => {
          const next = Math.max(1, +(z - 0.35).toFixed(2));
          if (next <= 1.02) setPan({ x: 0, y: 0 });
          return next;
        });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [stepItem]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 2) {
      pinchOccurredRef.current = true;
      swipeOriginRef.current = null;
      setDragOffset({ x: 0, y: 0 });
      setIsDraggingStage(false);
      if (cfg.pinchDoubleTapZoom) {
        const pts = Array.from(pointersRef.current.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        pinchStartRef.current = { dist: Math.max(1, dist), zoom };
      }
      dragOriginRef.current = null;
    } else if (pointersRef.current.size === 1) {
      pinchOccurredRef.current = false;
      if (zoom > 1.05) {
        dragOriginRef.current = {
          x: e.clientX,
          y: e.clientY,
          panX: pan.x,
          panY: pan.y,
        };
        swipeOriginRef.current = null;
      } else {
        dragOriginRef.current = null;
        swipeOriginRef.current = {
          x: e.clientX,
          y: e.clientY,
          moved: false,
          time: Date.now(),
        };
        setIsDraggingStage(true);
      }
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 2 && pinchStartRef.current && cfg.pinchDoubleTapZoom) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const nextZoom = Math.min(
        3,
        Math.max(1, +(pinchStartRef.current.zoom * (dist / pinchStartRef.current.dist)).toFixed(2)),
      );
      setZoom(nextZoom);
      if (nextZoom <= 1.02) setPan({ x: 0, y: 0 });
    } else if (pointersRef.current.size === 1 && dragOriginRef.current && zoom > 1.05) {
      const dx = e.clientX - dragOriginRef.current.x;
      const dy = e.clientY - dragOriginRef.current.y;
      setPan({
        x: Math.max(-320, Math.min(320, dragOriginRef.current.panX + dx)),
        y: Math.max(-320, Math.min(320, dragOriginRef.current.panY + dy)),
      });
    } else if (pointersRef.current.size === 1 && swipeOriginRef.current && zoom <= 1.05) {
      const dx = e.clientX - swipeOriginRef.current.x;
      const dy = e.clientY - swipeOriginRef.current.y;
      if (Math.hypot(dx, dy) > 10) swipeOriginRef.current.moved = true;
      if (Math.abs(dx) >= Math.abs(dy)) {
        if (cfg.swipeNavigate && items.length > 1) {
          setDragOffset({ x: dx * 0.65, y: 0 });
        }
      } else if (cfg.swipeDownClose && dy > 0) {
        setDragOffset({ x: 0, y: dy * 0.8 });
      }
    }
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    const wasLastPointer = pointersRef.current.size === 1;
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) pinchStartRef.current = null;
    if (pointersRef.current.size === 0) dragOriginRef.current = null;

    if (wasLastPointer && swipeOriginRef.current && !pinchOccurredRef.current && zoom <= 1.05) {
      const start = swipeOriginRef.current;
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      const absX = Math.abs(dx);
      const absY = Math.abs(dy);

      if (e.type === 'pointerup') {
        if (cfg.swipeNavigate && items.length > 1 && absX >= swipeThreshold && absX > absY * 1.15) {
          stepItem(dx < 0 ? 1 : -1);
        } else if (cfg.swipeDownClose && dy >= swipeThreshold + 16 && absY > absX * 1.2) {
          triggerHaptic('tap');
          onClose();
        } else if (cfg.edgeTapNavigate && items.length > 1 && !start.moved && Date.now() - start.time < 320) {
          const rect = e.currentTarget.getBoundingClientRect();
          const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
          if (relX <= 0.22) stepItem(-1);
          else if (relX >= 0.78) stepItem(1);
        }
      }
      swipeOriginRef.current = null;
    }
    if (pointersRef.current.size === 0) {
      setDragOffset({ x: 0, y: 0 });
      setIsDraggingStage(false);
    }
  };

  const handleDoubleClick = () => {
    if (!cfg.pinchDoubleTapZoom) return;
    triggerHaptic('tap');
    if (zoom > 1.05) {
      resetView();
    } else {
      setZoom(1.85);
    }
  };

  const handleCopyText = async () => {
    if (!activeItem) return;
    const textToCopy =
      activeItem.type === 'image'
        ? activeItem.caption || activeItem.alt || ''
        : [activeItem.title, activeItem.text].filter(Boolean).join('\n\n');
    if (!textToCopy.trim()) return;
    try {
      await navigator.clipboard.writeText(textToCopy);
      triggerHaptic('success');
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setStatusMsg('Clipboard access unavailable here.');
    }
  };

  const handleExportPng = async () => {
    if (!activeItem || activeItem.type === 'image' || exporting) return;
    setExporting(true);
    setStatusMsg('');
    try {
      const res =
        activeItem.type === 'poster'
          ? await exportPosterPngFile(activeItem, customFonts)
          : await exportBoxPngFile(activeItem);
      if (res !== 'cancelled') {
        triggerHaptic('success');
        setStatusMsg(res === 'shared' ? 'Opened share sheet' : 'Saved PNG image');
      }
    } catch (err) {
      triggerHaptic('warning');
      setStatusMsg(err instanceof Error ? err.message : 'Could not export PNG.');
    } finally {
      setExporting(false);
    }
  };

  if (!activeItem) return null;

  const titleText =
    activeItem.type === 'image'
      ? activeItem.caption || activeItem.alt || 'Image preview'
      : activeItem.title || (activeItem.type === 'poster' ? 'Poster preview' : 'Box preview');

  const overlay = (
    <div
      className="nx-backdrop-enter fixed inset-0 z-[90] flex h-[100dvh] w-screen flex-col bg-zinc-950/92 text-white backdrop-blur-md pt-[var(--safe-top)] pb-[var(--safe-bottom)]"
      role="dialog"
      aria-modal="true"
      aria-label="Reading Lightbox"
    >
      {/* Top Bar */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-white/10 px-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={() => {
              triggerHaptic('tap');
              onClose();
            }}
            aria-label="Close lightbox"
            className="nx-press min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-white/80 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold">{titleText}</h2>
            <p className="text-[11px] text-white/60 tabular-nums">
              {activeIndex + 1} / {items.length} · {Math.round(zoom * 100)}%
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              triggerHaptic('tap');
              setZoom((z) => {
                const next = Math.max(1, +(z - 0.35).toFixed(2));
                if (next <= 1.02) setPan({ x: 0, y: 0 });
                return next;
              });
            }}
            disabled={zoom <= 1}
            aria-label="Zoom out"
            className="nx-press min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-white/15 bg-white/5 text-white/85 disabled:opacity-35 cursor-pointer"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              triggerHaptic('tap');
              setZoom((z) => Math.min(3, +(z + 0.35).toFixed(2)));
            }}
            disabled={zoom >= 3}
            aria-label="Zoom in"
            className="nx-press min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-white/15 bg-white/5 text-white/85 disabled:opacity-35 cursor-pointer"
          >
            <ZoomIn className="h-4 w-4" />
          </button>
          {zoom > 1.02 && (
            <button
              type="button"
              onClick={() => {
                triggerHaptic('tap');
                resetView();
              }}
              aria-label="Reset zoom"
              className="nx-press min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-white/15 bg-white/5 text-white/85 cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          )}
        </div>
      </header>

      {/* Interactive Gesture Stage (arrow-free) */}
      <div
        className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden p-4 select-none touch-none"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUpOrCancel}
        onPointerCancel={handlePointerUpOrCancel}
        onDoubleClick={handleDoubleClick}
        onWheel={(e) => {
          const delta = e.deltaY < 0 ? 0.18 : -0.18;
          setZoom((z) => {
            const next = Math.min(3, Math.max(1, +(z + delta).toFixed(2)));
            if (next <= 1.02) setPan({ x: 0, y: 0 });
            return next;
          });
        }}
      >
        <div
          className={isDraggingStage ? '' : 'transition-[transform,opacity] duration-200 ease-out'}
          style={{
            transform: `translate3d(${pan.x + dragOffset.x}px, ${pan.y + dragOffset.y}px, 0) scale(${zoom})`,
            opacity: dragOffset.y > 0 ? Math.max(0.35, 1 - dragOffset.y / 280) : 1,
          }}
        >
          {activeItem.type === 'poster' && (
            <LightboxPosterStage poster={activeItem} customFonts={customFonts} />
          )}
          {activeItem.type === 'box' && <LightboxBoxStage box={activeItem} />}
          {activeItem.type === 'image' && <LightboxImageStage image={activeItem} />}
        </div>
      </div>

      {/* Bottom Action Bar */}
      <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-white/10 px-4 py-2.5 sm:px-6">
        <span className="flex items-center gap-1.5 text-xs text-white/65">
          <Maximize2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            {statusMsg ||
              [
                cfg.swipeNavigate && items.length > 1 ? 'Swipe left/right' : '',
                cfg.edgeTapNavigate && items.length > 1 ? 'tap edges' : '',
                cfg.swipeDownClose ? 'swipe down to close' : '',
                cfg.pinchDoubleTapZoom ? 'pinch/double-tap zoom' : '',
              ]
                .filter(Boolean)
                .join(' · ') ||
              'Use top controls to zoom or close'}
          </span>
        </span>

        <div className="flex items-center gap-2">
          {(activeItem.type !== 'image' || activeItem.caption) && (
            <button
              type="button"
              onClick={handleCopyText}
              className="nx-press inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3.5 text-xs font-semibold text-white hover:bg-white/15 cursor-pointer"
            >
              {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
              <span>{copied ? 'Copied' : 'Copy text'}</span>
            </button>
          )}
          {activeItem.type !== 'image' && (
            <button
              type="button"
              onClick={handleExportPng}
              disabled={exporting}
              className="nx-press inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-white px-4 text-xs font-semibold text-zinc-900 hover:bg-white/90 disabled:opacity-50 cursor-pointer"
            >
              <Download className="h-4 w-4" />
              <span>{exporting ? 'Rendering…' : 'Export PNG'}</span>
            </button>
          )}
        </div>
      </footer>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(overlay, document.body) : overlay;
};
