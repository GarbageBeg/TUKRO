import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BookmarkPlus,
  Calendar,
  Check,
  ImagePlus,
  Layers,
  Palette,
  Pencil,
  Plus,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import type {
  BoxBlock,
  BoxStylePreset,
  PosterTextureBlend,
  PosterTextureId,
} from '../types/document';
import { createId } from '../core/dates';
import { db } from '../core/db';
import { DEFAULT_BOX_PRESETS } from '../core/defaults';
import { triggerHaptic } from '../core/haptics';
import { compressAndStoreImage, useMediaBlobUrl } from '../core/imageUtils';
import { buildPosterTextureStyle, POSTER_TEXTURES } from '../core/textures';

interface BoxPopupProps {
  initial?: Partial<BoxBlock>;
  allTags?: string[];
  defaultBg: string;
  defaultBorder: string;
  defaultRadius: number;
  onSave: (value: Omit<BoxBlock, 'id' | 'type'>) => void;
  onCancel: () => void;
}

type BoxEditorTab = 'write' | 'style' | 'texture' | 'tags';

function normalizeTag(raw: string): string {
  return raw.trim().toLowerCase().replace(/^#+/, '').replace(/\s+/g, '-');
}

function getContrastTextColor(bgHex: string): string {
  const hex = bgHex.replace('#', '');
  if (/^[0-9a-fA-F]{6}$/.test(hex)) {
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return luminance < 0.5 ? '#f4f4f5' : '#1f1e1b';
  }
  return '#1f1e1b';
}

export const BoxPopup: React.FC<BoxPopupProps> = ({
  initial,
  allTags = [],
  defaultBg,
  defaultBorder,
  defaultRadius,
  onSave,
  onCancel,
}) => {
  const [activeTab, setActiveTab] = useState<BoxEditorTab>('write');
  const [title, setTitle] = useState(initial?.title ?? '');
  const [text, setText] = useState(initial?.text ?? '');
  const [date, setDate] = useState(initial?.date ?? '');
  const [tags, setTags] = useState<string[]>(initial?.tags ?? []);
  const [tagDraft, setTagDraft] = useState('');
  const [backgroundColor, setBackgroundColor] = useState(initial?.backgroundColor ?? defaultBg);
  const [borderColor, setBorderColor] = useState(initial?.borderColor ?? defaultBorder);
  const [borderRadius, setBorderRadius] = useState(initial?.borderRadius ?? defaultRadius);
  const [textureId, setTextureId] = useState<PosterTextureId>(initial?.textureId ?? 'none');
  const [customTextureBlobId, setCustomTextureBlobId] = useState<string | undefined>(
    initial?.customTextureBlobId,
  );
  const [textureOpacity, setTextureOpacity] = useState(initial?.textureOpacity ?? 28);
  const [textureScale, setTextureScale] = useState(initial?.textureScale ?? 1);
  const [textureBlend, setTextureBlend] = useState<PosterTextureBlend>(
    initial?.textureBlend ?? 'soft-light',
  );
  const [uploadingTexture, setUploadingTexture] = useState(false);
  const [textureError, setTextureError] = useState('');
  const textureFileRef = useRef<HTMLInputElement | null>(null);
  const customTextureUrl = useMediaBlobUrl(
    textureId === 'custom' ? customTextureBlobId : undefined,
  );
  const [presets, setPresets] = useState<BoxStylePreset[]>(DEFAULT_BOX_PRESETS);
  const [savingPresetOpen, setSavingPresetOpen] = useState(false);
  const [presetNameDraft, setPresetNameDraft] = useState('');

  useEffect(() => {
    let active = true;
    db.boxPresets
      .orderBy('createdAt')
      .toArray()
      .then((rows) => {
        if (active && rows.length > 0) setPresets(rows);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleSaveCustomPreset = async () => {
    const clean = presetNameDraft.trim();
    if (!clean) return;
    const rec: BoxStylePreset = {
      id: createId('boxpre'),
      name: clean,
      builtIn: false,
      backgroundColor,
      borderColor,
      borderRadius,
      textureId: textureId !== 'none' ? textureId : undefined,
      customTextureBlobId: textureId === 'custom' ? customTextureBlobId : undefined,
      textureOpacity: textureId !== 'none' ? textureOpacity : undefined,
      textureScale: textureId !== 'none' ? textureScale : undefined,
      textureBlend: textureId !== 'none' ? textureBlend : undefined,
      createdAt: Date.now(),
    };
    await db.boxPresets.put(rec);
    triggerHaptic('success');
    setPresets((prev) => [...prev, rec]);
    setPresetNameDraft('');
    setSavingPresetOpen(false);
  };

  const handleDeleteCustomPreset = async (id: string) => {
    await db.boxPresets.delete(id);
    triggerHaptic('warning');
    setPresets((prev) => prev.filter((p) => p.id !== id));
  };

  const addTag = (raw: string) => {
    const clean = normalizeTag(raw);
    if (!clean || tags.includes(clean)) return;
    setTags((prev) => [...prev, clean]);
    setTagDraft('');
  };

  const removeTag = (tag: string) => {
    setTags((prev) => prev.filter((t) => t !== tag));
  };

  const suggestions = allTags.filter((t) => !tags.includes(t)).slice(0, 12);
  const previewTextColor = getContrastTextColor(backgroundColor);

  const previewTextureStyle = buildPosterTextureStyle(
    {
      textureId,
      customTextureUrl,
      opacity: textureOpacity,
      scale: textureScale,
      blend: textureBlend,
      target: 'panel',
    },
    'panel',
  );

  const handleCustomTexturePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingTexture(true);
    setTextureError('');
    try {
      const record = await compressAndStoreImage(file, {
        maxWidth: 960,
        maxHeight: 960,
        quality: 0.8,
      });
      setCustomTextureBlobId(record.id);
      setTextureId('custom');
      triggerHaptic('success');
    } catch (err) {
      triggerHaptic('warning');
      setTextureError(err instanceof Error ? err.message : 'Could not import texture image.');
    } finally {
      setUploadingTexture(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const now = Date.now();
    onSave({
      title: title.trim() || undefined,
      date: date.trim() || undefined,
      tags: tags.length > 0 ? tags : undefined,
      backgroundColor,
      borderColor,
      borderRadius,
      text,
      textureId: textureId !== 'none' ? textureId : undefined,
      customTextureBlobId: textureId === 'custom' ? customTextureBlobId : undefined,
      textureOpacity: textureId !== 'none' ? textureOpacity : undefined,
      textureScale: textureId !== 'none' ? textureScale : undefined,
      textureBlend: textureId !== 'none' ? textureBlend : undefined,
      createdAt: initial?.createdAt ?? now,
      updatedAt: now,
    });
  };

  const content = (
    <form
      onSubmit={handleSubmit}
      className="nx-backdrop-enter fixed inset-0 z-[70] flex h-[100dvh] w-screen flex-col bg-[var(--nx-bg)] pt-[var(--safe-top)] pb-[var(--safe-bottom)] text-[var(--nx-text)]"
      role="dialog"
      aria-modal="true"
      aria-label={initial ? 'Full-screen box editor' : 'Create box'}
    >
      {/* Top Studio Header */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[var(--nx-border)] bg-[var(--nx-surface)]/95 px-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close full-screen box editor"
            className="nx-press min-h-[44px] min-w-[44px] flex items-center justify-center rounded-[var(--nx-radius)] text-[var(--nx-text-muted)] hover:bg-[var(--nx-surface-alt)] hover:text-[var(--nx-text)] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
          <h2
            className="truncate text-base font-semibold tracking-tight text-[var(--nx-text)]"
            style={{ fontFamily: 'var(--nx-font-display)' }}
          >
            {initial ? 'Edit box' : 'New box'}
          </h2>
        </div>

        <button
          type="submit"
          className="nx-press inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-[var(--nx-radius)] bg-[var(--nx-accent)] px-4 text-sm font-semibold text-[var(--nx-accent-contrast)] whitespace-nowrap cursor-pointer"
        >
          <Check className="h-4 w-4" aria-hidden="true" />
          <span>{initial ? 'Done' : 'Insert box'}</span>
        </button>
      </header>

      {/* Main Full-Screen Workspace */}
      <div className="nx-tab-enter mx-auto flex min-h-0 w-full max-w-4xl flex-1 flex-col overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
        {/* Live Interactive Box Preview */}
        <section aria-label="Box preview" className="shrink-0">
          <div
            className="nx-transition relative overflow-hidden p-4 sm:p-5 shadow-sm"
            style={{
              backgroundColor,
              border: `1px solid ${borderColor}`,
              borderRadius,
              color: previewTextColor,
            }}
          >
            {previewTextureStyle && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-0"
                style={previewTextureStyle}
              />
            )}
            <div className="relative z-10">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                {title.trim() ? (
                  <h3 className="text-base font-semibold">{title}</h3>
                ) : (
                  <span className="text-xs font-medium opacity-55">Box preview</span>
                )}
                {date.trim() && <span className="text-xs opacity-70 tabular-nums">{date}</span>}
              </div>
              <div className="mt-2 max-h-36 overflow-y-auto whitespace-pre-wrap break-words text-sm leading-relaxed opacity-90">
                {text.trim() || 'Start typing below to fill this box…'}
              </div>
              {tags.length > 0 && (
                <p className="mt-2.5 text-xs opacity-75">
                  {tags.map((t) => `#${t}`).join(' · ')}
                </p>
              )}
            </div>
          </div>
        </section>

        {/* Hidden custom texture file input */}
        <input
          ref={textureFileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => void handleCustomTexturePick(e)}
        />

        {/* Segmented Control Bar */}
        <nav
          aria-label="Box editor sections"
          className="mt-4 flex shrink-0 items-center gap-1 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-1"
        >
          {(
            [
              { id: 'write', label: 'Write', Icon: Pencil },
              { id: 'style', label: 'Style', Icon: Palette },
              { id: 'texture', label: 'Texture', Icon: Layers },
              { id: 'tags', label: `Tags${tags.length > 0 ? ` (${tags.length})` : ''}`, Icon: Tag },
            ] as const
          ).map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                aria-pressed={active}
                className={`nx-press flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-[calc(var(--nx-radius)-3px)] px-3 text-xs font-semibold whitespace-nowrap cursor-pointer ${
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

        {/* Active Tab Controls */}
        <div className="mt-4 flex flex-1 flex-col gap-4 pb-6">
          {activeTab === 'write' && (
            <div className="flex flex-1 flex-col gap-3.5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <label className="block sm:col-span-2">
                  <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                    Header (optional)
                  </span>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Box title or topic…"
                    className="mt-1 w-full min-h-[44px] rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] px-3.5 text-sm font-medium text-[var(--nx-text)] focus:border-[var(--nx-accent)] focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="flex items-center gap-1 text-xs font-medium text-[var(--nx-text-muted)]">
                    <Calendar className="h-3 w-3" aria-hidden="true" />
                    Date label (optional)
                  </span>
                  <input
                    type="text"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    placeholder="e.g. 2026-12-31"
                    className="mt-1 w-full min-h-[44px] rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] px-3 text-sm text-[var(--nx-text)] focus:border-[var(--nx-accent)] focus:outline-none"
                  />
                </label>
              </div>

              <label className="flex flex-1 flex-col">
                <span className="text-xs font-medium text-[var(--nx-text-muted)]">Content</span>
                <textarea
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="Write inside this box…"
                  autoFocus
                  className="mt-1 min-h-[220px] w-full flex-1 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-4 text-base leading-relaxed text-[var(--nx-text)] focus:border-[var(--nx-accent)] focus:outline-none"
                />
              </label>
            </div>
          )}

          {activeTab === 'style' && (
            <div className="space-y-5">
              {/* Quick Theme Swatches & Custom Saved Presets */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--nx-text)]">
                    Box presets ({presets.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('tap');
                      setSavingPresetOpen((v) => !v);
                    }}
                    className="nx-press inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-[var(--nx-border)] bg-[var(--nx-surface)] px-2.5 text-xs font-medium text-[var(--nx-text)] hover:border-[var(--nx-accent)] cursor-pointer"
                  >
                    <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Save current style</span>
                  </button>
                </div>

                {savingPresetOpen && (
                  <div className="flex items-center gap-2 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-2.5">
                    <input
                      type="text"
                      value={presetNameDraft}
                      onChange={(e) => setPresetNameDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void handleSaveCustomPreset();
                        }
                      }}
                      placeholder="Preset name (e.g. Warm Highlight)…"
                      aria-label="New box preset name"
                      className="min-h-[38px] min-w-0 flex-1 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)] outline-none focus:border-[var(--nx-accent)]"
                    />
                    <button
                      type="button"
                      onClick={() => void handleSaveCustomPreset()}
                      disabled={!presetNameDraft.trim()}
                      className="nx-press min-h-[38px] rounded-md bg-[var(--nx-accent)] px-3 text-xs font-semibold text-[var(--nx-accent-contrast)] disabled:opacity-40 cursor-pointer"
                    >
                      Save
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {presets.map((preset) => {
                    const selected =
                      backgroundColor.toLowerCase() === preset.backgroundColor.toLowerCase() &&
                      borderColor.toLowerCase() === preset.borderColor.toLowerCase();
                    return (
                      <div key={preset.id} className="group relative flex items-stretch">
                        <button
                          type="button"
                          onClick={() => {
                            triggerHaptic('tick');
                            setBackgroundColor(preset.backgroundColor);
                            setBorderColor(preset.borderColor);
                            setBorderRadius(preset.borderRadius);
                            if (preset.textureId) {
                              setTextureId(preset.textureId);
                              setCustomTextureBlobId(preset.customTextureBlobId);
                              setTextureOpacity(preset.textureOpacity ?? 28);
                              setTextureScale(preset.textureScale ?? 1);
                              setTextureBlend(preset.textureBlend ?? 'soft-light');
                            } else {
                              setTextureId('none');
                            }
                          }}
                          aria-pressed={selected}
                          className={`nx-press flex min-h-[48px] flex-1 items-center gap-2.5 rounded-[var(--nx-radius)] border px-3 text-left text-xs font-medium cursor-pointer ${
                            selected
                              ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                              : 'border-[var(--nx-border)] bg-[var(--nx-surface)] text-[var(--nx-text)] hover:border-[var(--nx-accent)]'
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className="h-5 w-5 shrink-0 border"
                            style={{
                              backgroundColor: preset.backgroundColor,
                              borderColor: preset.borderColor,
                              borderRadius: Math.min(8, Math.max(2, Math.round(preset.borderRadius / 2))),
                            }}
                          />
                          <span className="truncate">{preset.name}</span>
                        </button>
                        {!preset.builtIn && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteCustomPreset(preset.id)}
                            aria-label={`Delete preset ${preset.name}`}
                            className="ml-1 flex min-h-[44px] min-w-[34px] items-center justify-center rounded-md text-[var(--nx-text-muted)] hover:bg-red-50 hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Custom Colors */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-3">
                  <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                    Background color
                  </span>
                  <div className="mt-2 flex items-center gap-3">
                    <input
                      type="color"
                      value={backgroundColor}
                      onChange={(e) => setBackgroundColor(e.target.value)}
                      className="h-10 w-12 cursor-pointer rounded border border-[var(--nx-border)] bg-transparent p-0.5"
                    />
                    <span className="font-mono text-xs text-[var(--nx-text)] tabular-nums">
                      {backgroundColor}
                    </span>
                  </div>
                </label>

                <label className="block rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-3">
                  <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                    Border color
                  </span>
                  <div className="mt-2 flex items-center gap-3">
                    <input
                      type="color"
                      value={borderColor}
                      onChange={(e) => setBorderColor(e.target.value)}
                      className="h-10 w-12 cursor-pointer rounded border border-[var(--nx-border)] bg-transparent p-0.5"
                    />
                    <span className="font-mono text-xs text-[var(--nx-text)] tabular-nums">
                      {borderColor}
                    </span>
                  </div>
                </label>
              </div>

              {/* Corner Radius */}
              <div className="rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between text-xs font-medium">
                  <span className="text-[var(--nx-text-muted)]">Corner radius</span>
                  <span className="font-mono text-[var(--nx-text)] tabular-nums">
                    {borderRadius}px
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={28}
                  value={borderRadius}
                  onChange={(e) => setBorderRadius(Number(e.target.value))}
                  aria-label="Box corner radius"
                  className="w-full accent-[var(--nx-accent)]"
                />
                <div className="grid grid-cols-4 gap-1.5 pt-1">
                  {[
                    { label: 'Sharp', val: 0 },
                    { label: 'Crisp', val: 8 },
                    { label: 'Soft', val: 16 },
                    { label: 'Round', val: 24 },
                  ].map((r) => (
                    <button
                      key={r.label}
                      type="button"
                      onClick={() => setBorderRadius(r.val)}
                      className={`min-h-[36px] rounded-md border text-xs font-medium cursor-pointer ${
                        borderRadius === r.val
                          ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                          : 'border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)]'
                      }`}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'texture' && (
            <div className="space-y-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--nx-text)]">
                    Built-in &amp; custom surface texture
                  </span>
                  {textureId !== 'none' && (
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic('tick');
                        setTextureId('none');
                      }}
                      className="text-xs font-medium text-[var(--nx-text-muted)] hover:text-[var(--nx-accent)] cursor-pointer"
                    >
                      Clear texture
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {POSTER_TEXTURES.map((tex) => {
                    const active = textureId === tex.id;
                    const swatchStyle = buildPosterTextureStyle(
                      {
                        textureId: tex.id,
                        opacity: Math.max(45, textureOpacity),
                        scale: 1,
                        blend: 'normal',
                        target: 'panel',
                      },
                      'panel',
                    );
                    return (
                      <button
                        key={tex.id}
                        type="button"
                        onClick={() => {
                          triggerHaptic('tick');
                          setTextureId(tex.id);
                        }}
                        aria-pressed={active}
                        className={`nx-press flex min-h-[48px] items-center gap-2.5 rounded-[var(--nx-radius)] border px-3 text-left text-xs font-medium cursor-pointer ${
                          active
                            ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                            : 'border-[var(--nx-border)] bg-[var(--nx-surface)] text-[var(--nx-text)] hover:border-[var(--nx-accent)]'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className="relative h-6 w-6 shrink-0 overflow-hidden rounded border border-[var(--nx-border)]"
                          style={{ backgroundColor }}
                        >
                          {swatchStyle && (
                            <span
                              className="absolute inset-0"
                              style={swatchStyle}
                            />
                          )}
                        </span>
                        <span className="truncate">{tex.label}</span>
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('tap');
                      textureFileRef.current?.click();
                    }}
                    disabled={uploadingTexture}
                    aria-pressed={textureId === 'custom'}
                    className={`nx-press flex min-h-[48px] items-center gap-2 rounded-[var(--nx-radius)] border px-3 text-left text-xs font-medium cursor-pointer disabled:opacity-50 ${
                      textureId === 'custom'
                        ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                        : 'border-dashed border-[var(--nx-border)] bg-[var(--nx-surface)] text-[var(--nx-text)] hover:border-[var(--nx-accent)]'
                    }`}
                  >
                    <ImagePlus className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">
                      {uploadingTexture
                        ? 'Importing…'
                        : customTextureBlobId
                          ? 'Replace image'
                          : 'Custom image'}
                    </span>
                  </button>
                </div>

                {textureError && (
                  <p className="text-xs text-red-500">{textureError}</p>
                )}
              </div>

              {textureId !== 'none' && (
                <div className="space-y-4 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs font-medium">
                      <span className="text-[var(--nx-text-muted)]">Texture intensity</span>
                      <span className="font-mono text-[var(--nx-text)] tabular-nums">
                        {textureOpacity}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={5}
                      max={85}
                      step={1}
                      value={textureOpacity}
                      onChange={(e) => setTextureOpacity(Number(e.target.value))}
                      aria-label="Box texture opacity"
                      className="w-full accent-[var(--nx-accent)]"
                    />
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs font-medium">
                      <span className="text-[var(--nx-text-muted)]">Pattern scale</span>
                      <span className="font-mono text-[var(--nx-text)] tabular-nums">
                        {textureScale.toFixed(1)}×
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.5}
                      max={2.5}
                      step={0.1}
                      value={textureScale}
                      onChange={(e) => setTextureScale(Number(e.target.value))}
                      aria-label="Box texture scale"
                      className="w-full accent-[var(--nx-accent)]"
                    />
                  </div>

                  <div className="space-y-2">
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                      Blend mode
                    </span>
                    <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                      {(
                        [
                          { id: 'soft-light', label: 'Soft Light' },
                          { id: 'multiply', label: 'Multiply' },
                          { id: 'overlay', label: 'Overlay' },
                          { id: 'normal', label: 'Normal' },
                        ] as { id: PosterTextureBlend; label: string }[]
                      ).map((mode) => (
                        <button
                          key={mode.id}
                          type="button"
                          onClick={() => {
                            triggerHaptic('tick');
                            setTextureBlend(mode.id);
                          }}
                          aria-pressed={textureBlend === mode.id}
                          className={`min-h-[40px] rounded-md border text-xs font-medium cursor-pointer ${
                            textureBlend === mode.id
                              ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                              : 'border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)]'
                          }`}
                        >
                          {mode.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'tags' && (
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={tagDraft}
                  onChange={(e) => setTagDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addTag(tagDraft);
                    }
                  }}
                  placeholder="Add box tag (e.g. ideas, summary)…"
                  aria-label="New box tag"
                  className="min-h-[44px] min-w-0 flex-1 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] px-3.5 text-sm text-[var(--nx-text)] focus:border-[var(--nx-accent)] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => addTag(tagDraft)}
                  disabled={!tagDraft.trim()}
                  className="nx-press inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] px-4 text-xs font-semibold text-[var(--nx-text)] disabled:opacity-40 cursor-pointer"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Add
                </button>
              </div>

              {tags.length > 0 && (
                <div className="space-y-1.5">
                  <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                    Active tags
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {tags.map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => removeTag(tag)}
                        aria-label={`Remove tag ${tag}`}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] px-3 text-xs font-medium text-[var(--nx-text)] hover:border-red-400 cursor-pointer"
                      >
                        <Tag className="h-3.5 w-3.5 text-[var(--nx-text-muted)]" aria-hidden="true" />
                        #{tag}
                        <X className="h-3.5 w-3.5 text-[var(--nx-text-muted)]" aria-hidden="true" />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {suggestions.length > 0 && (
                <div className="space-y-1.5">
                  <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                    Suggestions from your notes
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {suggestions.map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => addTag(tag)}
                        className="min-h-[38px] rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] px-3 text-xs text-[var(--nx-text-muted)] hover:border-[var(--nx-accent)] hover:text-[var(--nx-text)] cursor-pointer"
                      >
                        + {tag}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </form>
  );

  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
};
