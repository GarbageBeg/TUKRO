import React from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BookmarkPlus,
  Check,
  Image as ImageIcon,
  ImagePlus,
  Layers,
  LayoutPanelTop,
  Palette,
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
import { SYSTEM_FONTS } from './syntax';
import { POSTER_TEXTURES } from './gridAndExport';

export type PosterStudioTab = 'content' | 'layout' | 'style' | 'media' | 'texture' | 'tags';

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

interface PosterStudioModalProps {
  open: boolean;
  studioTab: PosterStudioTab;
  onChangeTab: (tab: PosterStudioTab) => void;
  onClose: () => void;
  block: PosterBlockData;
  posterHeight: number;
  autoAdapt: boolean;
  imageFit: PosterImageFit;
  posX: number;
  posY: number;
  zoom: number;
  templates: PosterTemplate[];
  customFonts: CustomFontRecord[];
  customTextureUrl?: string;
  posterTags: string[];
  tagSuggestions: string[];
  tagDraft: string;
  onChangeTagDraft: (v: string) => void;
  onAddTag: (raw: string) => void;
  onRemoveTag: (tag: string) => void;
  patchBlock: (patch: Partial<PosterBlockData>) => void;
  onApplyTemplate: (tpl: PosterTemplate) => void;
  onPickImage: () => void;
  onPickCustomTexture: () => void;
  renderPreview: () => React.ReactNode;
  canSaveTemplate: boolean;
  onOpenSaveModal: () => void;
  // Save template dialog
  saveModalOpen: boolean;
  onCloseSaveModal: () => void;
  templateName: string;
  onChangeTemplateName: (v: string) => void;
  includeImage: boolean;
  onChangeIncludeImage: (v: boolean) => void;
  savingTemplate: boolean;
  templateMsg: { kind: 'ok' | 'err'; text: string } | null;
  onConfirmSaveTemplate: (e: React.FormEvent) => void;
  customTemplates: PosterTemplate[];
  onDeleteTemplate?: (templateId: string) => Promise<void>;
}

export const PosterStudioModal: React.FC<PosterStudioModalProps> = ({
  open,
  studioTab,
  onChangeTab,
  onClose,
  block,
  posterHeight,
  autoAdapt,
  imageFit,
  posX,
  posY,
  zoom,
  templates,
  customFonts,
  customTextureUrl,
  posterTags,
  tagSuggestions,
  tagDraft,
  onChangeTagDraft,
  onAddTag,
  onRemoveTag,
  patchBlock,
  onApplyTemplate,
  onPickImage,
  onPickCustomTexture,
  renderPreview,
  canSaveTemplate,
  onOpenSaveModal,
  saveModalOpen,
  onCloseSaveModal,
  templateName,
  onChangeTemplateName,
  includeImage,
  onChangeIncludeImage,
  savingTemplate,
  templateMsg,
  onConfirmSaveTemplate,
  customTemplates,
  onDeleteTemplate,
}) => {
  const studioNode = open ? (
    <div
      className="nx-backdrop-enter fixed inset-0 z-[70] flex h-[100dvh] w-screen flex-col bg-[var(--nx-bg)] pt-[var(--safe-top)] pb-[var(--safe-bottom)] text-[var(--nx-text)]"
      role="dialog"
      aria-modal="true"
      aria-label="Full-screen poster studio"
    >
      <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-[var(--nx-border)] bg-[var(--nx-surface)]/95 px-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={onClose}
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
          {canSaveTemplate && (
            <button
              type="button"
              onClick={onOpenSaveModal}
              className="nx-press inline-flex min-h-[40px] items-center gap-1.5 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-xs font-medium text-[var(--nx-text)] hover:border-[var(--nx-accent)] whitespace-nowrap cursor-pointer"
            >
              <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Save template</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="nx-press inline-flex min-h-[40px] items-center gap-1.5 rounded-[var(--nx-radius)] bg-[var(--nx-accent)] px-4 text-xs font-semibold text-[var(--nx-accent-contrast)] whitespace-nowrap cursor-pointer"
          >
            <Check className="h-4 w-4" aria-hidden="true" />
            <span>Done</span>
          </button>
        </div>
      </header>

      <div className="nx-tab-enter mx-auto flex min-h-0 w-full max-w-5xl flex-1 flex-col overflow-y-auto px-4 py-4 sm:px-6">
        <section aria-label="Live poster stage" className="shrink-0">
          {renderPreview()}
        </section>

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
                onClick={() => onChangeTab(id)}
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
                  onClick={onPickImage}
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
                  onClick={onPickCustomTexture}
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
              <div className="rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--nx-text)]">
                    Poster template
                  </span>
                  {canSaveTemplate && (
                    <button
                      type="button"
                      onClick={onOpenSaveModal}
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
                        onClick={() => onApplyTemplate(tpl)}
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

              <div className="rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-4 space-y-3">
                <span className="block text-xs font-semibold text-[var(--nx-text)]">
                  Poster tags
                </span>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={tagDraft}
                    onChange={(e) => onChangeTagDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        onAddTag(tagDraft);
                      }
                    }}
                    placeholder="Add tag to poster (e.g. travel, mood)…"
                    aria-label="New poster tag"
                    className="min-h-[42px] min-w-0 flex-1 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-xs text-[var(--nx-text)] outline-none focus:border-[var(--nx-accent)]"
                  />
                  <button
                    type="button"
                    onClick={() => onAddTag(tagDraft)}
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
                        onClick={() => onRemoveTag(tag)}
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
                        onClick={() => onAddTag(tag)}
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
  ) : null;

  const saveModalNode = saveModalOpen ? (
    <div
      className="nx-backdrop-enter fixed inset-0 z-[80] flex items-center justify-center bg-black/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Save poster as template"
      onClick={onCloseSaveModal}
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
            onClick={onCloseSaveModal}
            aria-label="Close"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-md text-[var(--nx-text-muted)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={onConfirmSaveTemplate} className="mt-3 space-y-3">
          <label className="block">
            <span className="text-xs font-medium text-[var(--nx-text-muted)]">
              Template name
            </span>
            <input
              type="text"
              value={templateName}
              onChange={(e) => onChangeTemplateName(e.target.value)}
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
                onChange={(e) => onChangeIncludeImage(e.target.checked)}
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
              onClick={onCloseSaveModal}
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
  ) : null;

  return (
    <>
      {studioNode && (typeof document !== 'undefined' ? createPortal(studioNode, document.body) : studioNode)}
      {saveModalNode && (typeof document !== 'undefined' ? createPortal(saveModalNode, document.body) : saveModalNode)}
    </>
  );
};
