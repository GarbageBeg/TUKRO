export type PosterImageFit = 'contain' | 'cover' | 'fill' | 'scale-down' | 'crop';
export type PosterPanelSide = 'top' | 'right' | 'bottom' | 'left';
export type PosterTextureId =
  | 'none'
  | 'paper-grain'
  | 'linen'
  | 'canvas-weave'
  | 'halftone'
  | 'stripes'
  | 'blueprint'
  | 'marble'
  | 'custom';
export type PosterTextureTarget = 'both' | 'panel' | 'image';
export type PosterTextureBlend = 'soft-light' | 'multiply' | 'overlay' | 'normal';

export type ReadSortMode = 'default' | 'az' | 'type' | 'tag' | 'time';
export type ReadSortDirection = 'asc' | 'desc';

export interface BlockGridLayout {
  col: number; // 1–12 legacy grid compatibility
  colSpan: number; // 1–8 column span in Fixed Grid
  row: number; // 1+ starting row
  rowSpan?: number; // row span in Fixed Grid
  // Fixed Row × Column cell placement (1-indexed)
  cellRow?: number;
  cellCol?: number;
}

export interface TextSpan {
  text: string;
  color?: string;
}

export interface TextBlock {
  id: string;
  type: 'text';
  spans: TextSpan[];
  createdAt?: number;
  updatedAt?: number;
  grid?: BlockGridLayout;
}

export interface BoxBlock {
  id: string;
  type: 'box';
  title?: string;
  date?: string;
  tags?: string[];
  backgroundColor: string;
  borderColor: string;
  borderRadius: number;
  text: string;
  textureId?: PosterTextureId;
  customTextureBlobId?: string;
  textureOpacity?: number; // 5–85 (%)
  textureScale?: number; // 0.5–2.5
  textureBlend?: PosterTextureBlend;
  createdAt?: number;
  updatedAt?: number;
  grid?: BlockGridLayout;
}

export interface ImageBlock {
  id: string;
  type: 'image';
  blobId: string;
  alt: string;
  caption?: string;
  createdAt?: number;
  updatedAt?: number;
  grid?: BlockGridLayout;
}

export interface PosterBlock {
  id: string;
  type: 'poster';
  templateId?: string;
  title?: string;
  tags?: string[];
  panelSide: PosterPanelSide;
  panelWidth: number; // percentage 25–60
  autoAdaptText?: boolean; // smart height & typography fit (especially for top/bottom panels)
  height?: number; // px (180–760), optional user-resized height
  widthPct?: number; // percentage (50–100), optional user-resized width
  text: string;
  font: string;
  textColor: string;
  textSize: number; // px
  backgroundColor: string;
  panelBackgroundColor: string;
  borderColor: string;
  imageBlobId?: string;
  imageFit?: PosterImageFit;
  imagePositionX?: number; // 0–100 focal X (%)
  imagePositionY?: number; // 0–100 focal Y (%)
  imageZoom?: number; // 1–3 crop zoom multiplier
  textureId?: PosterTextureId;
  customTextureBlobId?: string;
  textureOpacity?: number; // 5–85 (%)
  textureScale?: number; // 0.5–2.5
  textureTarget?: PosterTextureTarget;
  textureBlend?: PosterTextureBlend;
  createdAt?: number;
  updatedAt?: number;
  grid?: BlockGridLayout;
}

export type BuiltInWidgetType =
  | 'clock'
  | 'quote'
  | 'tasks'
  | 'stats'
  | 'scratchpad'
  | 'pinned';

export interface WidgetBlockTaskItem {
  id: string;
  text: string;
  done: boolean;
}

export interface WidgetBlock {
  id: string;
  type: 'widget';
  kind: 'builtin' | 'text' | 'html';
  builtInType?: BuiltInWidgetType;
  customWidgetId?: string;
  title?: string;
  content?: string; // Markdown text for kind='text', HTML for kind='html', scratchpad text for builtInType='scratchpad'
  tasks?: WidgetBlockTaskItem[];
  accentColor?: string;
  height?: number; // px (100–520)
  createdAt?: number;
  updatedAt?: number;
  grid?: BlockGridLayout;
}

export type NoteBlock = TextBlock | BoxBlock | ImageBlock | PosterBlock | WidgetBlock;

export interface FolderRecord {
  id: string;
  name: string;
  color?: string;
  createdAt: number;
}

export interface WidgetBoxSize {
  height?: number; // px (110–640)
  widthPct?: number; // percentage (45–100)
}

export type FixedGridGap = 'compact' | 'balanced' | 'airy';

export interface FixedGridConfig {
  rows: number; // 1–12
  cols: number; // 1–8
  autoSpace?: boolean; // auto-reflow row heights to fit content with even gaps (default true)
  gap?: FixedGridGap; // spacing preset between grid items
}

export interface ReaderTypographyConfig {
  lineHeight: number; // 1.35–2.0
  letterSpacing: number; // -0.02 to 0.08 em
  pageWidth: 'narrow' | 'balanced' | 'wide';
  fontOverride: 'theme' | 'sans' | 'serif' | 'mono';
}

export interface NoteSnapshotRecord {
  id: string;
  noteId: string;
  savedAt: number;
  label: string;
  title: string;
  layoutMode?: 'flow' | 'fixed' | 'grid';
  fixedGrid?: FixedGridConfig;
  blocks: NoteBlock[];
  wordCount: number;
}

export interface BoxStylePreset {
  id: string;
  name: string;
  builtIn?: boolean;
  backgroundColor: string;
  borderColor: string;
  borderRadius: number;
  textureId?: PosterTextureId;
  customTextureBlobId?: string;
  textureOpacity?: number;
  textureScale?: number;
  textureBlend?: PosterTextureBlend;
  createdAt: number;
}

export interface NoteTemplateRecord {
  id: string;
  name: string;
  description: string;
  builtIn?: boolean;
  layoutMode?: 'flow' | 'fixed';
  fixedGrid?: FixedGridConfig;
  tags?: string[];
  blocks: NoteBlock[];
  createdAt: number;
}

export interface NoteDocument {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  wallpaper?: string; // optional mediaBlobs id
  wallpaperEffects?: import('./settings').WallpaperEffectsConfig;
  dailyDate?: string; // YYYY-MM-DD when in daily note mode
  isDailyLog?: boolean; // true for the single Daily Log note in daily box mode
  folderId?: string;
  tags?: string[];
  pinned?: boolean;
  /** Soft-delete timestamp when moved to Trash (permanently purged after 30 days). */
  trashedAt?: number;
  /** Requires PIN unlock to inspect or edit when vault lock is active. */
  locked?: boolean;
  /** Layout mode for note blocks: classic vertical flow or fixed row/column grid ('grid' migrated to 'fixed'). */
  layoutMode?: 'flow' | 'fixed' | 'grid';
  /** Fixed grid dimensions when layoutMode === 'fixed'. */
  fixedGrid?: FixedGridConfig;
  /** Preferred reading-mode block auto-sort mode (non-destructive). */
  readSortMode?: ReadSortMode;
  /** Preferred reading-mode sort direction. */
  readSortDir?: ReadSortDirection;
  /** Per-note extension override: true forces on, false forces off, omitted follows global toggle. */
  addonOverrides?: Record<string, boolean>;
  /** Saved drag-resized dimensions for extension widget boxes in this note. */
  widgetBoxSizes?: Record<string, WidgetBoxSize>;
  blocks: NoteBlock[];
}
