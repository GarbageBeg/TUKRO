import type { BlurStyleId, SurfaceStyleId, SwipeActionId } from '../types/settings';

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
} as const;
