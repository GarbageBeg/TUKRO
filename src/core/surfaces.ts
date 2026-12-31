import type {
  BlurCustomOptions,
  BlurStyleId,
  SurfaceStyleId,
  SwipeActionId,
} from '../types/settings';

export interface SurfaceStyleMeta {
  id: SurfaceStyleId;
  label: string;
  description: string;
}

export interface BlurStyleMeta {
  id: BlurStyleId;
  label: string;
  filter: string;
  description: string;
}

export const SURFACE_STYLES: SurfaceStyleMeta[] = [
  { id: 'solid-paper', label: 'Solid Paper', description: 'Classic crisp archival surface' },
  { id: 'soft-tinted', label: 'Soft Tinted', description: 'Muted secondary tint with gentle contrast' },
  { id: 'frosted-glass', label: 'Frosted Glass', description: 'Translucent layer ideal over wallpapers' },
  { id: 'crystal-clear', label: 'Crystal Clear', description: 'Airy transparent pane with crisp rim' },
  { id: 'smoked-glass', label: 'Smoked Glass', description: 'Deeper translucent glaze for contrast' },
  { id: 'satin-matte', label: 'Satin Matte', description: 'Smooth matte finish with inner softness' },
  { id: 'hairline-minimal', label: 'Hairline Minimal', description: 'Ultra-clean flat card with thin rule' },
  { id: 'outlined-brutal', label: 'Outlined Bold', description: 'Strong ink border with crisp offset' },
  { id: 'neumorphic', label: 'Soft Sculpted', description: 'Raised dual-shadow tactile panel' },
  { id: 'paper-grain', label: 'Paper Grain', description: 'Fine organic noise stationery texture' },
  { id: 'dot-grid', label: 'Dot Grid', description: 'Subtle bullet-journal dot pattern' },
  { id: 'lined-ledger', label: 'Lined Ledger', description: 'Fine horizontal ruled notebook lines' },
  { id: 'graph-paper', label: 'Graph Paper', description: 'Delicate drafting square grid' },
  { id: 'warm-sepia', label: 'Warm Sepia', description: 'Vintage toned reading card finish' },
  { id: 'high-contrast', label: 'High Contrast', description: 'Maximum legibility border and backing' },
  { id: 'elevated-floating', label: 'Elevated Float', description: 'Lifted depth with soft ambient shadow' },
];

export const BLUR_STYLES: BlurStyleMeta[] = [
  { id: 'none', label: 'None', filter: 'none', description: 'Sharp and fastest rendering' },
  { id: 'micro', label: 'Micro (2px)', filter: 'blur(2px)', description: 'Whisper-light optical softening' },
  { id: 'soft', label: 'Soft (6px)', filter: 'blur(6px)', description: 'Gentle frosted readability' },
  { id: 'frost', label: 'Frost (12px)', filter: 'blur(12px)', description: 'Balanced classic frost' },
  { id: 'deep', label: 'Deep Glass (20px)', filter: 'blur(20px)', description: 'Rich atmospheric diffusion' },
  { id: 'ultra', label: 'Ultra Frost (30px)', filter: 'blur(30px)', description: 'Heavy cloud-like dispersion' },
  { id: 'saturated', label: 'Saturated Glass', filter: 'blur(14px) saturate(165%)', description: 'Luminous vivid tint bleed' },
  { id: 'dimmed', label: 'Dimmed Matte', filter: 'blur(10px) brightness(0.88)', description: 'Low-glare darkened frost' },
  { id: 'vibrant', label: 'Vibrant Tint', filter: 'blur(18px) saturate(185%) contrast(1.04)', description: 'High-clarity chromatic glass' },
  { id: 'haze', label: 'Clear Haze', filter: 'blur(4px) brightness(1.04) saturate(120%)', description: 'Bright airy veil over images' },
];

export function blurOptionsFromPreset(id?: BlurStyleId): BlurCustomOptions {
  switch (id) {
    case 'micro':
      return { radius: 2, saturation: 100, brightness: 100, contrast: 100 };
    case 'soft':
      return { radius: 6, saturation: 105, brightness: 100, contrast: 100 };
    case 'frost':
      return { radius: 12, saturation: 120, brightness: 100, contrast: 100 };
    case 'deep':
      return { radius: 20, saturation: 130, brightness: 100, contrast: 100 };
    case 'ultra':
      return { radius: 30, saturation: 140, brightness: 100, contrast: 100 };
    case 'saturated':
      return { radius: 14, saturation: 165, brightness: 100, contrast: 100 };
    case 'dimmed':
      return { radius: 10, saturation: 100, brightness: 88, contrast: 100 };
    case 'vibrant':
      return { radius: 18, saturation: 185, brightness: 100, contrast: 104 };
    case 'haze':
      return { radius: 4, saturation: 120, brightness: 104, contrast: 100 };
    default:
      return { radius: 0, saturation: 100, brightness: 100, contrast: 100 };
  }
}

export function computeBlurFilter(opts?: Partial<BlurCustomOptions>): {
  filter: string;
  active: boolean;
} {
  const radius = Math.max(0, Math.min(40, opts?.radius ?? 0));
  const saturation = Math.max(80, Math.min(200, opts?.saturation ?? 100));
  const brightness = Math.max(60, Math.min(130, opts?.brightness ?? 100));
  const contrast = Math.max(80, Math.min(130, opts?.contrast ?? 100));
  if (radius === 0 && saturation === 100 && brightness === 100 && contrast === 100) {
    return { filter: 'none', active: false };
  }
  const parts: string[] = [];
  if (radius > 0) parts.push(`blur(${radius}px)`);
  if (saturation !== 100) parts.push(`saturate(${saturation}%)`);
  if (brightness !== 100) parts.push(`brightness(${(brightness / 100).toFixed(2)})`);
  if (contrast !== 100) parts.push(`contrast(${(contrast / 100).toFixed(2)})`);
  return { filter: parts.join(' '), active: true };
}

export const SWIPE_ACTION_META: Record<SwipeActionId, { label: string; color: string; short: string }> = {
  none: { label: 'Disabled (no action)', short: 'Off', color: '#6b7280' },
  delete: { label: 'Delete note', short: 'Delete', color: '#dc2626' },
  pin: { label: 'Pin / Unpin', short: 'Pin', color: '#2563eb' },
  folder: { label: 'Move to folder', short: 'Folder', color: '#0f766e' },
  tags: { label: 'Manage tags', short: 'Tags', color: '#7c3aed' },
  edit: { label: 'Open in Edit mode', short: 'Edit', color: '#2c4a3e' },
  read: { label: 'Open in Reading mode', short: 'Read', color: '#475569' },
};

export const EXTENSION_PERMISSION_META = {
  'note:read': {
    label: 'Read active note text',
    detail: 'Can receive the title and plain text of the note currently open.',
  },
  'note:insert': {
    label: 'Insert text into active note',
    detail: 'Can append or insert formatted Markdown text into your open note.',
  },
  'storage:widget': {
    label: 'Save private widget data',
    detail: 'Can save small key-value data locally for this extension only.',
  },
  'audio:playback': {
    label: 'Play audio & lock-screen controls',
    detail: 'Plays local audio files (or optional streams) and integrates with Media Session controls.',
  },
  'storage:local': {
    label: 'Save playlist, lyrics & settings',
    detail: 'Stores playlist metadata, attached lyrics, preferences, and optional cached audio locally.',
  },
} as const;
