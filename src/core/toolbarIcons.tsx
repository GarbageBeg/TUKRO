import React from 'react';
import {
  Anchor,
  Award,
  Bold,
  BookOpen,
  Bookmark,
  Box,
  Calendar,
  CalendarDays,
  Camera,
  CheckSquare,
  Code,
  Compass,
  FilePlus2,
  Flame,
  Folder,
  Globe,
  Hash,
  Heading2,
  Heart,
  Highlighter,
  Image as ImageIcon,
  Italic,
  Layers,
  LayoutGrid,
  LayoutTemplate,
  Lightbulb,
  Link as LinkIcon,
  List,
  Lock,
  MessageSquareWarning,
  Moon,
  Music,
  Palette,
  Paperclip,
  PenTool,
  Pin,
  Plus,
  Quote,
  Redo2,
  Rocket,
  Scissors,
  Search,
  Settings,
  Sigma,
  SlidersHorizontal,
  Sparkles,
  SquareSigma,
  Star,
  Sun,
  Tag,
  Terminal,
  Trash2,
  Type,
  Undo2,
  Wallpaper,
  Wand2,
  Zap,
} from 'lucide-react';
import type {
  EditorToolbarItemId,
  HomeToolbarItemId,
  ToolbarButtonStyle,
} from '../types/settings';
import { useMediaBlobUrl } from './imageUtils';

export const PRESET_TOOLBAR_ICONS: {
  id: string;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'star', label: 'Star', Icon: Star },
  { id: 'heart', label: 'Heart', Icon: Heart },
  { id: 'sparkles', label: 'Sparkles', Icon: Sparkles },
  { id: 'lightbulb', label: 'Idea', Icon: Lightbulb },
  { id: 'bookmark', label: 'Bookmark', Icon: Bookmark },
  { id: 'pin', label: 'Pin', Icon: Pin },
  { id: 'tag', label: 'Tag', Icon: Tag },
  { id: 'flame', label: 'Flame', Icon: Flame },
  { id: 'zap', label: 'Zap', Icon: Zap },
  { id: 'rocket', label: 'Rocket', Icon: Rocket },
  { id: 'pen', label: 'Pen', Icon: PenTool },
  { id: 'wand', label: 'Wand', Icon: Wand2 },
  { id: 'palette', label: 'Palette', Icon: Palette },
  { id: 'camera', label: 'Camera', Icon: Camera },
  { id: 'compass', label: 'Compass', Icon: Compass },
  { id: 'layers', label: 'Layers', Icon: Layers },
  { id: 'folder', label: 'Folder', Icon: Folder },
  { id: 'book', label: 'Book', Icon: BookOpen },
  { id: 'calendar', label: 'Calendar', Icon: Calendar },
  { id: 'paperclip', label: 'Clip', Icon: Paperclip },
  { id: 'scissors', label: 'Cut', Icon: Scissors },
  { id: 'terminal', label: 'Terminal', Icon: Terminal },
  { id: 'hash', label: 'Hash', Icon: Hash },
  { id: 'sun', label: 'Sun', Icon: Sun },
  { id: 'moon', label: 'Moon', Icon: Moon },
  { id: 'music', label: 'Music', Icon: Music },
  { id: 'award', label: 'Award', Icon: Award },
  { id: 'anchor', label: 'Anchor', Icon: Anchor },
  { id: 'globe', label: 'Globe', Icon: Globe },
];

export const PRESET_SYMBOL_GLYPHS = [
  '✦',
  '★',
  '✎',
  '❖',
  'Ω',
  '∑',
  '№',
  '§',
  '📌',
  '🎨',
  '📷',
  '💡',
  '🔥',
  '✅',
  '📝',
  '🔖',
];

const DEFAULT_EDITOR_ICONS: Record<
  EditorToolbarItemId,
  React.ComponentType<{ className?: string }>
> = {
  undo: Undo2,
  redo: Redo2,
  addText: Type,
  addBox: Box,
  addImage: ImageIcon,
  addPoster: LayoutTemplate,
  wallpaper: Wallpaper,
  colorHint: Palette,
  heading: Heading2,
  bold: Bold,
  italic: Italic,
  bulletList: List,
  taskList: CheckSquare,
  quote: Quote,
  code: Code,
  link: LinkIcon,
  inlineMath: Sigma,
  mathBlock: SquareSigma,
  highlight: Highlighter,
  callout: MessageSquareWarning,
  templates: FilePlus2,
};

const PRESET_ICON_MAP = new Map(PRESET_TOOLBAR_ICONS.map((p) => [p.id, p.Icon]));

export const ToolbarButtonIconView: React.FC<{
  itemId: EditorToolbarItemId;
  custom?: ToolbarButtonStyle;
  iconClass?: string;
}> = ({ itemId, custom, iconClass = 'h-3.5 w-3.5' }) => {
  const imageBlobId = custom?.iconType === 'image' ? custom.iconValue : undefined;
  const imageUrl = useMediaBlobUrl(imageBlobId);

  if (custom?.iconType === 'image' && imageUrl) {
    return (
      <img
        src={imageUrl}
        alt=""
        aria-hidden="true"
        className={`${iconClass} shrink-0 rounded-sm object-contain`}
      />
    );
  }

  if (custom?.iconType === 'emoji' && custom.iconValue?.trim()) {
    return (
      <span
        aria-hidden="true"
        className="inline-flex shrink-0 items-center justify-center leading-none"
        style={{ fontSize: '1.05em' }}
      >
        {custom.iconValue.trim().slice(0, 4)}
      </span>
    );
  }

  if (custom?.iconType === 'preset' && custom.iconValue) {
    const PresetIcon = PRESET_ICON_MAP.get(custom.iconValue);
    if (PresetIcon) {
      return <PresetIcon className={`${iconClass} shrink-0`} aria-hidden="true" />;
    }
  }

  const DefaultIcon = DEFAULT_EDITOR_ICONS[itemId] ?? Type;
  return <DefaultIcon className={`${iconClass} shrink-0`} aria-hidden="true" />;
};

const DEFAULT_HOME_ICONS: Record<
  HomeToolbarItemId,
  React.ComponentType<{ className?: string }>
> = {
  newNote: Plus,
  daily: CalendarDays,
  viewToggle: LayoutGrid,
  search: Search,
  filters: SlidersHorizontal,
  quickCapture: Zap,
  templates: LayoutTemplate,
  trash: Trash2,
  lockVault: Lock,
  settings: Settings,
};

export const HomeToolbarButtonIconView: React.FC<{
  itemId: HomeToolbarItemId;
  custom?: ToolbarButtonStyle;
  iconClass?: string;
  fallbackIcon?: React.ComponentType<{ className?: string }>;
}> = ({ itemId, custom, iconClass = 'h-4 w-4', fallbackIcon }) => {
  const imageBlobId = custom?.iconType === 'image' ? custom.iconValue : undefined;
  const imageUrl = useMediaBlobUrl(imageBlobId);

  if (custom?.iconType === 'image' && imageUrl) {
    return (
      <img
        src={imageUrl}
        alt=""
        aria-hidden="true"
        className={`${iconClass} shrink-0 rounded-sm object-contain`}
      />
    );
  }

  if (custom?.iconType === 'emoji' && custom.iconValue?.trim()) {
    return (
      <span
        aria-hidden="true"
        className="inline-flex shrink-0 items-center justify-center leading-none"
        style={{ fontSize: '1.05em' }}
      >
        {custom.iconValue.trim().slice(0, 4)}
      </span>
    );
  }

  if (custom?.iconType === 'preset' && custom.iconValue) {
    const PresetIcon = PRESET_ICON_MAP.get(custom.iconValue);
    if (PresetIcon) {
      return <PresetIcon className={`${iconClass} shrink-0`} aria-hidden="true" />;
    }
  }

  const DefaultIcon = fallbackIcon ?? DEFAULT_HOME_ICONS[itemId] ?? Plus;
  return <DefaultIcon className={`${iconClass} shrink-0`} aria-hidden="true" />;
};
