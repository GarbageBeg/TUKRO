export interface TextSpan {
  text: string;
  color?: string;
}

export interface TextBlock {
  id: string;
  type: 'text';
  spans: TextSpan[];
}

export interface BoxBlock {
  id: string;
  type: 'box';
  title?: string;
  date?: string;
  backgroundColor: string;
  borderColor: string;
  borderRadius: number;
  text: string;
}

export interface ImageBlock {
  id: string;
  type: 'image';
  blobId: string;
  alt: string;
  caption?: string;
}

export interface PosterBlock {
  id: string;
  type: 'poster';
  templateId?: string;
  title?: string;
  panelSide: 'left' | 'right';
  panelWidth: number; // percentage 25–60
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
}

export type NoteBlock = TextBlock | BoxBlock | ImageBlock | PosterBlock;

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

export interface NoteDocument {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  wallpaper?: string; // optional mediaBlobs id
  dailyDate?: string; // YYYY-MM-DD when in daily note mode
  isDailyLog?: boolean; // true for the single Daily Log note in daily box mode
  folderId?: string;
  tags?: string[];
  pinned?: boolean;
  /** Per-note extension override: true forces on, false forces off, omitted follows global toggle. */
  addonOverrides?: Record<string, boolean>;
  /** Saved drag-resized dimensions for extension widget boxes in this note. */
  widgetBoxSizes?: Record<string, WidgetBoxSize>;
  blocks: NoteBlock[];
}
