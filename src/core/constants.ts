import type {
  EditorToolbarItemId,
  HomeToolbarItemId,
  ReadingGestureActionId,
  ScrollAnimationStyle,
} from '../types/settings';

export const SYSTEM_FONTS: { id: string; label: string; stack: string }[] = [
  {
    id: 'system-sans',
    label: 'Humanist Sans (System)',
    stack: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
  },
  {
    id: 'editorial-serif',
    label: 'Editorial Serif (System)',
    stack: 'Georgia, "Iowan Old Style", "Palatino Linotype", "Book Antiqua", serif',
  },
  {
    id: 'system-mono',
    label: 'Monospace (System)',
    stack: 'ui-monospace, "Cascadia Code", "Liberation Mono", Menlo, Consolas, monospace',
  },
  {
    id: 'plus-jakarta-sans',
    label: 'Plus Jakarta Sans',
    stack: '"Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif',
  },
  {
    id: 'dm-sans',
    label: 'DM Sans',
    stack: '"DM Sans", ui-sans-serif, system-ui, sans-serif',
  },
  {
    id: 'outfit',
    label: 'Outfit',
    stack: '"Outfit", ui-sans-serif, system-ui, sans-serif',
  },
  {
    id: 'fraunces',
    label: 'Fraunces',
    stack: '"Fraunces", Georgia, serif',
  },
  {
    id: 'playfair-display',
    label: 'Playfair Display',
    stack: '"Playfair Display", Georgia, serif',
  },
  {
    id: 'lora',
    label: 'Lora',
    stack: '"Lora", Georgia, serif',
  },
  {
    id: 'caveat',
    label: 'Caveat (Handwritten)',
    stack: '"Caveat", "Comic Sans MS", cursive',
  },
  {
    id: 'jetbrains-mono',
    label: 'JetBrains Mono',
    stack: '"JetBrains Mono", ui-monospace, Menlo, Consolas, monospace',
  },
];

export const BUILTIN_COLOR_NAMES: Record<string, string> = {
  red: '#c0392b',
  crimson: '#b91c1c',
  orange: '#d97706',
  amber: '#b45309',
  yellow: '#a16207',
  gold: '#9a6b16',
  green: '#15803d',
  emerald: '#047857',
  forest: '#2c4a3e',
  teal: '#0f766e',
  cyan: '#0e7490',
  blue: '#1d4ed8',
  navy: '#1e3a8a',
  indigo: '#4338ca',
  purple: '#6d28d9',
  violet: '#7e22ce',
  pink: '#be185d',
  rose: '#be123c',
  brown: '#7c4a2d',
  gray: '#57534e',
  grey: '#57534e',
  slate: '#475569',
  black: '#111827',
  white: '#ffffff',
};

export const HOME_TOOLBAR_META: Record<HomeToolbarItemId, { label: string; shortLabel: string }> = {
  newNote: { label: 'New note', shortLabel: 'New' },
  daily: { label: 'Daily', shortLabel: 'Daily' },
  viewToggle: { label: 'View mode', shortLabel: 'View' },
  search: { label: 'Search', shortLabel: 'Search' },
  filters: { label: 'Filters', shortLabel: 'Filter' },
  quickCapture: { label: 'Quick note', shortLabel: 'Quick' },
  templates: { label: 'Templates', shortLabel: 'Tpls' },
  trash: { label: 'Trash bin', shortLabel: 'Trash' },
  lockVault: { label: 'Lock vault', shortLabel: 'Lock' },
  settings: { label: 'Settings', shortLabel: 'Prefs' },
};

export const EDITOR_TOOLBAR_META: Record<EditorToolbarItemId, { label: string }> = {
  undo: { label: 'Undo' },
  redo: { label: 'Redo' },
  addText: { label: 'Text' },
  addBox: { label: 'Box' },
  addImage: { label: 'Image' },
  addPoster: { label: 'Poster' },
  wallpaper: { label: 'Wallpaper' },
  colorHint: { label: 'Colors' },
  heading: { label: 'Heading' },
  bold: { label: 'Bold' },
  italic: { label: 'Italic' },
  bulletList: { label: 'List' },
  taskList: { label: 'Tasks' },
  quote: { label: 'Quote' },
  code: { label: 'Code' },
  link: { label: 'Link' },
  inlineMath: { label: 'Math $' },
  mathBlock: { label: 'Block $$' },
  highlight: { label: 'Highlight' },
  callout: { label: 'Callout' },
  templates: { label: 'Templates' },
};

export const ANIMATION_DURATION_MS: Record<
  'ultra-slow' | 'slow' | 'normal' | 'fast' | 'snappiest' | 'off',
  number
> = {
  'ultra-slow': 600,
  slow: 420,
  normal: 260,
  fast: 150,
  snappiest: 95,
  off: 0,
};

export const ANIMATION_EASING_CSS: Record<
  'ease-out' | 'smooth' | 'snappy' | 'spring' | 'gentle-spring' | 'elastic' | 'decelerate' | 'linear',
  string
> = {
  'ease-out': 'cubic-bezier(0.22, 1, 0.36, 1)',
  smooth: 'cubic-bezier(0.32, 0.72, 0, 1)',
  snappy: 'cubic-bezier(0.2, 0.9, 0.3, 1)',
  spring: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
  'gentle-spring': 'cubic-bezier(0.28, 1.24, 0.48, 1)',
  elastic: 'cubic-bezier(0.22, 1.65, 0.44, 0.98)',
  decelerate: 'cubic-bezier(0, 0, 0.2, 1)',
  linear: 'linear',
};

export const READING_GESTURE_ACTION_META: Record<
  ReadingGestureActionId,
  { label: string; shortLabel: string }
> = {
  none: { label: 'Do nothing', shortLabel: 'Off' },
  nextNote: { label: 'Next note', shortLabel: 'Next note' },
  prevNote: { label: 'Previous note', shortLabel: 'Previous note' },
  enterEdit: { label: 'Switch to Edit mode', shortLabel: 'Edit mode' },
  goHome: { label: 'Back to Home', shortLabel: 'Home' },
  openAppearance: { label: 'Open Reader style', shortLabel: 'Reader style' },
  toggleImmersive: { label: 'Toggle focus chrome', shortLabel: 'Focus mode' },
  openSearch: { label: 'Open quick search', shortLabel: 'Search' },
};

export const SCROLL_ANIMATION_META: {
  id: ScrollAnimationStyle;
  label: string;
  desc: string;
}[] = [
  { id: 'none', label: 'Off', desc: 'Instant static scroll' },
  { id: 'fade-rise', label: 'Fade & Rise', desc: 'Soft upward entrance' },
  { id: 'scale-reveal', label: 'Scale Reveal', desc: 'Gentle zoom-in settle' },
  { id: 'glide-sides', label: 'Side Glide', desc: 'Alternating lateral slide' },
  { id: 'editorial-tilt', label: 'Editorial Tilt', desc: 'Subtle 3D page tilt' },
  { id: 'parallax-drift', label: 'Parallax Drift', desc: 'Smooth live scroll depth' },
  { id: 'card-stack', label: 'Deck Stack', desc: 'Layered card lift settle' },
  { id: 'bounce-settle', label: 'Spring Settle', desc: 'Playful tactile overshoot' },
  { id: 'blur-soft', label: 'Soft Focus', desc: 'Gentle focus-in reveal' },
  { id: 'focus-dim', label: 'Spotlight', desc: 'Emphasizes centered items' },
  { id: 'slide-up-skew', label: 'Kinetic Skew', desc: 'Subtle slant straighten' },
  { id: 'zoom-out-settle', label: 'Pull-Back', desc: 'Gentle scale-down settle' },
  { id: 'horizon-wipe', label: 'Horizon Wipe', desc: 'Clean clip-path reveal' },
  { id: 'flip-card', label: 'Page Flip', desc: 'Perspective card unfold' },
];

export function resolveFontStack(
  fontValue: string,
  customFonts: { id: string; name: string }[] = [],
): string {
  const sys = SYSTEM_FONTS.find((f) => f.id === fontValue || f.stack === fontValue);
  if (sys) return sys.stack;
  const custom = customFonts.find((f) => f.id === fontValue || f.name === fontValue);
  if (custom) {
    return `"${custom.id}", ${SYSTEM_FONTS[0].stack}`;
  }
  return fontValue || SYSTEM_FONTS[0].stack;
}
