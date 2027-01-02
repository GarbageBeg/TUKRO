export type DailyMode = 'box' | 'note' | null;
export type DailyBoxOrder = 'newest' | 'oldest';
export type HomeViewMode = 'cards' | 'list' | 'gallery';
export type HomeToolbarPosition = 'top' | 'bottom' | 'left' | 'right';
export type AnimationSpeed = 'ultra-slow' | 'slow' | 'normal' | 'fast' | 'snappiest' | 'off';
export type AnimationEasing =
  | 'ease-out'
  | 'smooth'
  | 'snappy'
  | 'spring'
  | 'gentle-spring'
  | 'elastic'
  | 'decelerate'
  | 'linear';
export type SettingsLayoutMode = 'hub' | 'list' | 'tabs';
export type UserProfileMode = 'normal' | 'advanced' | 'power';
export type UserProfileSnapshot = Partial<
  Omit<
    AppSettings,
    | 'id'
    | 'userProfile'
    | 'userProfileSelected'
    | 'profileSnapshots'
    | 'pinHash'
    | 'pinSalt'
    | 'recoveryHash'
    | 'showcaseNoteSeeded'
    | 'appOpenCount'
    | 'lastOpenedAt'
  >
>;
export type SettingsConfigSectionId =
  | 'workspace'
  | 'appearance'
  | 'home'
  | 'reading'
  | 'animations'
  | 'toolbar'
  | 'presets'
  | 'profiles';
export type MorphStrength = 'off' | 'subtle' | 'fluid' | 'expressive';
export type OpeningAnimationStyle =
  | 'morph-icon'
  | 'letter-bloom'
  | 'glass-ripple'
  | 'zoom-wipe'
  | 'none';
export type OpeningAnimationFrequency = 'per-session' | 'every-open';
export type AnimationPresetStyle =
  | 'fade-lift'
  | 'scale-pop'
  | 'slide-up'
  | 'spring-bounce'
  | 'blur-in'
  | 'glide-left'
  | 'flip-in'
  | 'gentle'
  | 'zoom-fade'
  | 'slide-down'
  | 'ribbon-sweep'
  | 'drift-up'
  | 'none';
export type TitleAlign = 'left' | 'center' | 'right';
export type NoteOpenMode = 'read-non-empty' | 'always-edit';

export type SwipeActionId =
  | 'none'
  | 'delete'
  | 'pin'
  | 'folder'
  | 'tags'
  | 'edit'
  | 'read';

export type ReadingGestureActionId =
  | 'none'
  | 'nextNote'
  | 'prevNote'
  | 'enterEdit'
  | 'goHome'
  | 'openAppearance'
  | 'toggleImmersive'
  | 'openSearch';

export interface ReadingGestureBinding {
  enabled: boolean;
  action: ReadingGestureActionId;
}

export interface ReadingGesturesConfig {
  enabled: boolean;
  swipeLeft: ReadingGestureBinding;
  swipeRight: ReadingGestureBinding;
  pinch: ReadingGestureBinding;
  /** 0.4 (gentle / easier trigger) to 1.6 (firm / deliberate gesture). */
  sensitivity: number;
  showHints: boolean;
}

export type HomeFolderLayout = 'bar' | 'cards' | 'grouped' | 'grid' | 'index';
export type HomeSortBy = 'updated' | 'created' | 'title';
export type HomeLongPressMode =
  | 'menu'
  | 'select'
  | 'pin'
  | 'folder'
  | 'tags'
  | 'edit'
  | 'delete'
  | 'none';

export type NewNoteButtonPosition =
  | 'bottom-right'
  | 'bottom-center'
  | 'bottom-left'
  | 'top-right'
  | 'middle-right'
  | 'middle-left';

export type NewNoteGestureActionId =
  | 'menu'
  | 'note'
  | 'folder'
  | 'daily'
  | 'scratchpad'
  | 'templates'
  | 'search'
  | 'filters'
  | 'settings'
  | 'none';

export interface NewNoteButtonConfig {
  position: NewNoteButtonPosition;
  offsetX: number;
  offsetY: number;
  longPressAction: NewNoteGestureActionId;
  swipeUpAction: NewNoteGestureActionId;
  swipeDownAction: NewNoteGestureActionId;
  swipeLeftAction: NewNoteGestureActionId;
  swipeRightAction: NewNoteGestureActionId;
}

export interface HomeCustomizationConfig {
  showFolders: boolean;
  folderLayout: HomeFolderLayout;
  showFolderCounts: boolean;
  showEmptyFolders: boolean;
  sortBy: HomeSortBy;
  reverseOrder: boolean;
  pinnedFirst: boolean;
  scrollDirection: 'vertical' | 'horizontal';
  startAtEnd: boolean;
  longPressMode: HomeLongPressMode;
  showGreeting?: boolean;
  showContinueCard?: boolean;
  showQuoteOnHome?: boolean;
  showDailySetupPrompt?: boolean;
  showQuickShortcuts?: boolean;
  minimalFocus?: boolean;
  useClassicToolbar?: boolean;
  newNoteButton?: NewNoteButtonConfig;
}

export type LightboxGestureSensitivity = 'gentle' | 'balanced' | 'firm';

export interface LightboxGesturesConfig {
  swipeNavigate: boolean;
  swipeDownClose: boolean;
  pinchDoubleTapZoom: boolean;
  edgeTapNavigate: boolean;
  sensitivity: LightboxGestureSensitivity;
}

export type ScrollAnimationStyle =
  | 'none'
  | 'fade-rise'
  | 'scale-reveal'
  | 'glide-sides'
  | 'editorial-tilt'
  | 'parallax-drift'
  | 'card-stack'
  | 'bounce-settle'
  | 'blur-soft'
  | 'focus-dim'
  | 'slide-up-skew'
  | 'zoom-out-settle'
  | 'horizon-wipe'
  | 'flip-card';

export interface ScrollAnimationConfig {
  style: ScrollAnimationStyle;
  /** 0.4 (subtle) to 1.6 (expressive). */
  intensity: number;
  repeat: boolean;
  smoothScroll: boolean;
  progressBar: boolean;
}

export type SurfaceStyleId =
  | 'solid-paper'
  | 'soft-tinted'
  | 'frosted-glass'
  | 'crystal-clear'
  | 'smoked-glass'
  | 'satin-matte'
  | 'hairline-minimal'
  | 'outlined-brutal'
  | 'neumorphic'
  | 'paper-grain'
  | 'dot-grid'
  | 'lined-ledger'
  | 'graph-paper'
  | 'warm-sepia'
  | 'high-contrast'
  | 'elevated-floating';

export type BlurStyleId =
  | 'none'
  | 'micro'
  | 'soft'
  | 'frost'
  | 'deep'
  | 'ultra'
  | 'saturated'
  | 'dimmed'
  | 'vibrant'
  | 'haze';

export type ExtensionPermission =
  | 'note:read'
  | 'note:insert'
  | 'storage:widget'
  | 'audio:playback'
  | 'storage:local';

export type HomeToolbarItemId =
  | 'newNote'
  | 'daily'
  | 'viewToggle'
  | 'search'
  | 'filters'
  | 'quickCapture'
  | 'templates'
  | 'trash'
  | 'lockVault'
  | 'settings';

export type HomeToolbarSurface = 'solid' | 'tinted' | 'frosted' | 'minimal';

export type EditorToolbarItemId =
  | 'undo'
  | 'redo'
  | 'addText'
  | 'addBox'
  | 'addImage'
  | 'addPoster'
  | 'wallpaper'
  | 'colorHint'
  | 'heading'
  | 'bold'
  | 'italic'
  | 'bulletList'
  | 'taskList'
  | 'quote'
  | 'code'
  | 'link'
  | 'inlineMath'
  | 'mathBlock'
  | 'highlight'
  | 'callout'
  | 'templates'
  | 'addWidget';

export type ToolbarButtonSize = 'compact' | 'medium' | 'large';

export interface ToolbarButtonStyle {
  label?: string;
  iconType?: 'default' | 'preset' | 'emoji' | 'image';
  iconValue?: string;
  bgColor?: string;
  textColor?: string;
  borderColor?: string;
}

export interface HomeCardOptions {
  size: 'compact' | 'medium' | 'large';
  cornerRadius: number;
  shadow: 'none' | 'soft' | 'lifted';
  spacing: number;
  showTitle: boolean;
  showDate: boolean;
  showPreview: boolean;
  showThumbnail: boolean;
  useWallpaperBackground: boolean;
}

export interface HomeListOptions {
  rowDensity: 'compact' | 'comfortable' | 'spacious';
  cornerRadius: number;
  shadow: 'none' | 'soft' | 'lifted';
  spacing: number;
  showTitle: boolean;
  showDate: boolean;
  showPreview: boolean;
  showThumbnail: boolean;
  useWallpaperBackground: boolean;
}

export interface HomeGalleryOptions {
  columns: 'auto' | '2' | '3' | '4';
  aspectRatio: 'square' | 'portrait' | 'landscape' | 'tall';
  imageFit: 'cover' | 'contain';
  captionPlacement: 'overlay' | 'below' | 'none';
  cornerRadius: number;
  shadow: 'none' | 'soft' | 'lifted';
  spacing: number;
  showDate: boolean;
  showPreview: boolean;
  useWallpaperBackground: boolean;
}

export interface TitleBarSettings {
  visible: boolean;
  text: string;
  font: string;
  color: string;
  align: TitleAlign;
}

export interface UiTextConfig {
  greetingText: string; // empty = auto time-of-day greeting
  searchPlaceholder: string;
  emptyTitle: string;
  emptySubtitle: string;
  newNoteLabel: string;
}

export type WidgetWidthSpan = 'compact' | 'half' | 'full';

export interface CustomWidgetDef {
  id: string;
  title: string;
  kind: 'text' | 'html';
  content: string;
  height?: number; // px (100–480)
  accentColor?: string;
  createdAt: number;
  updatedAt: number;
}

export interface HomeWidgetItem {
  id: string;
  kind: 'builtin' | 'custom';
  builtInType?: import('./document').BuiltInWidgetType;
  customWidgetId?: string;
  enabled: boolean;
  title?: string;
  width: WidgetWidthSpan;
  accentColor?: string;
  height?: number;
  scratchpadText?: string;
  tasks?: import('./document').WidgetBlockTaskItem[];
}

export interface QuoteSettings {
  enabled: boolean;
  frequency: 'daily' | 'perOpen';
}

export interface BlurCustomOptions {
  radius: number; // 0–40 px
  saturation: number; // 80–200 %
  brightness: number; // 60–130 %
  contrast: number; // 80–130 %
}

export interface AnimationSettings {
  speed: AnimationSpeed;
  easing: AnimationEasing;
  respectReducedMotion: boolean;
  /** Mochy-style global speed multiplier (0.5x slower to 2.5x snappier). */
  speedMultiplier?: number;
  customDurationMs?: number; // 80–700 ms override
  style?: AnimationPresetStyle;
  intensity?: number; // 0.4–1.8 multiplier
  staggerCards?: boolean;
  interactiveMotion?: boolean;
}

export interface MorphingConfig {
  cardMorph: MorphStrength;
  toolbarMorph: MorphStrength;
  cornerMorph: boolean;
}

export interface OpeningAnimationConfig {
  style: OpeningAnimationStyle;
  frequency: OpeningAnimationFrequency;
  speedMultiplier: number; // 0.5–2.0
  showWordmark: boolean;
}

export type WallpaperAnimationId =
  | 'none'
  | 'bokeh'
  | 'rain'
  | 'snow'
  | 'grid'
  | 'aurora'
  | 'fireflies'
  | 'starfield'
  | 'waves'
  | 'confetti'
  | 'nebula'
  | 'embers'
  | 'constellation'
  | 'dust'
  | 'sunbeams'
  | 'ripples'
  | 'matrix'
  | 'shootingStars';

export interface WallpaperEffectsConfig {
  blur: number; // 0–24 px
  brightness: number; // 50–140 %
  contrast: number; // 70–140 %
  saturation: number; // 0–180 %
  vignette: number; // 0–80 %
  grain: number; // 0–40 %
  tintColor: string; // '' or #hex
  tintOpacity: number; // 0–65 %
  animation: WallpaperAnimationId;
  animOpacity: number; // 10–100 %
  animSpeed: number; // 0.3–2.5
  animDensity: number; // 0.3–2.0
  animBlur: number; // 0–16 px
  animColor: string; // '' or #hex
  showAnimWithoutWallpaper?: boolean;
}

export interface ToolbarConfig<T extends string> {
  order: T[];
  hidden: T[];
  rows?: number;
  columns?: 'auto' | number;
  buttonSize?: ToolbarButtonSize;
  compressed?: boolean;
  showLabels?: boolean;
  surface?: HomeToolbarSurface;
  opacity?: number;
  compactSpacing?: boolean;
  items?: Partial<Record<T, ToolbarButtonStyle>>;
}

export type MotionCategoryId =
  | 'sheets'
  | 'pages'
  | 'cards'
  | 'bars'
  | 'tabs'
  | 'taps'
  | 'fades'
  | 'scroll'
  | 'opening'
  | 'newNote';

export type NewNoteAnimationStyle =
  | 'expand-fade'
  | 'slide-up'
  | 'scale-pop'
  | 'cross-fade'
  | 'off';

export type NewNoteMorphStyle =
  | 'pill-bloom'
  | 'icon-pop'
  | 'glass-ripple'
  | 'crisp-snap'
  | 'off';

export type NewNoteTakeoverStyle =
  | 'radial-bloom'
  | 'sheet-zoom'
  | 'curtain-wipe'
  | 'velvet-dissolve'
  | 'none';

export type MotionCurveMode = 'spring' | 'curve';

export type MotionCurvePresetId =
  | 'mochy'
  | 'smooth'
  | 'snappy'
  | 'bouncy'
  | 'gentle'
  | 'ease'
  | 'sharp'
  | 'overshoot';

export interface MotionCurveConfig {
  mode: MotionCurveMode;
  durationMs: number; // 80–1200 ms
  bounce: number; // 0–60 (%)
  bezier: [number, number, number, number];
  presetId?: MotionCurvePresetId;
}

export type MotionCurvesMap = Record<MotionCategoryId, MotionCurveConfig>;

export type HapticStrength = 'light' | 'medium' | 'crisp';

export interface AppSettings {
  id: 'app-settings';
  activeThemeId: string;
  homeView: HomeViewMode;
  homeToolbarPosition: HomeToolbarPosition;
  homeWallpaper?: string; // optional mediaBlobs id
  homeWallpaperScrim: number; // 0 to 85 (%)
  homeWallpaperFit: 'cover' | 'contain';
  wallpaperEffects?: WallpaperEffectsConfig;
  appSurface: SurfaceStyleId;
  noteSurface: SurfaceStyleId;
  blurStyle: BlurStyleId;
  blurOptions?: BlurCustomOptions;
  swipeLeftAction: SwipeActionId;
  swipeRightAction: SwipeActionId;
  defaultNoteMode: NoteOpenMode;
  cards: HomeCardOptions;
  list: HomeListOptions;
  gallery: HomeGalleryOptions;
  titleBar: TitleBarSettings;
  toolbarHome: ToolbarConfig<HomeToolbarItemId>;
  toolbarEditor: ToolbarConfig<EditorToolbarItemId>;
  dailyMode: DailyMode;
  dailyBoxOrder: DailyBoxOrder;
  dailyAutoCreate: boolean;
  quotes: QuoteSettings;
  animation: AnimationSettings;
  motionCurves?: Partial<MotionCurvesMap>;
  newNoteAnimation?: NewNoteAnimationStyle;
  newNoteMorph?: NewNoteMorphStyle;
  newNoteTakeover?: NewNoteTakeoverStyle;
  morphing?: MorphingConfig;
  openingAnimation?: OpeningAnimationConfig;
  settingsLayout?: SettingsLayoutMode;
  userProfile?: UserProfileMode;
  userProfileSelected?: boolean;
  profileSnapshots?: Partial<Record<UserProfileMode, UserProfileSnapshot>>;
  scrollAnimation?: ScrollAnimationConfig;
  readingGestures?: ReadingGesturesConfig;
  homeCustomization?: HomeCustomizationConfig;
  lightboxGestures?: LightboxGesturesConfig;
  editorFont: string;
  editorFontSize: number;
  fontDisplay?: string;
  fontNoteTitle?: string;
  fontBody?: string;
  uiText?: UiTextConfig;
  customWidgets?: CustomWidgetDef[];
  homeWidgets?: HomeWidgetItem[];
  immersiveMode: boolean;
  performanceMode?: boolean;
  keepKeyboardOpen?: boolean;
  hapticsEnabled?: boolean;
  hapticStrength?: HapticStrength;
  readerTypography?: import('./document').ReaderTypographyConfig;
  pinHash?: string;
  pinSalt?: string;
  recoveryHash?: string;
  autoLockMinutes?: number;
  showcaseNoteSeeded?: boolean;
  folderBarDefaultMigrated?: boolean;
  appOpenCount: number;
  lastOpenedAt: number;
}

export interface ThemeColors {
  background: string;
  surface: string;
  surfaceAlt: string;
  text: string;
  textMuted: string;
  accent: string;
  accentContrast: string;
  border: string;
}

export interface ThemeDefinition {
  id: string;
  name: string;
  isDark: boolean;
  builtIn?: boolean;
  addonId?: string;
  colors: ThemeColors;
  /** Optional custom named colors usable with colorname(text) syntax in the editor. */
  namedColors: Record<string, string>;
  fontBody: string;
  fontDisplay: string;
  spacingScale: number; // 0.85 to 1.25
  cornerRadius: number; // px
  animationSpeed: AnimationSpeed;
  animationEasing: AnimationEasing;
}

export interface QuoteItem {
  id: string;
  text: string;
  author?: string;
  addonId?: string;
  createdAt: number;
}

export interface PosterTemplate {
  id: string;
  name: string;
  builtIn?: boolean;
  addonId?: string;
  panelSide: import('./document').PosterPanelSide;
  panelWidth: number;
  autoAdaptText?: boolean;
  height?: number;
  widthPct?: number;
  backgroundColor: string;
  panelBackgroundColor: string;
  borderColor: string;
  textColor: string;
  font: string;
  textSize: number;
  sampleText: string;
  defaultImageBlobId?: string;
  imageFit?: import('./document').PosterImageFit;
  imagePositionX?: number;
  imagePositionY?: number;
  imageZoom?: number;
  textureId?: import('./document').PosterTextureId;
  customTextureBlobId?: string;
  textureOpacity?: number;
  textureScale?: number;
  textureTarget?: import('./document').PosterTextureTarget;
  textureBlend?: import('./document').PosterTextureBlend;
}

export interface MarkdownTemplateDef {
  id: string;
  name: string;
  description?: string;
  content: string;
}

export interface ToolbarLayoutAddon {
  id: string;
  name: string;
  addonId: string;
  target: 'home' | 'editor';
  order: string[];
  hidden: string[];
}

export interface CustomFontRecord {
  id: string; // font family id
  name: string;
  format: 'woff2' | 'ttf';
  blob: Blob;
  addonId?: string;
  createdAt: number;
}

export interface MediaBlobRecord {
  id: string;
  mimeType: string;
  blob: Blob;
  width?: number;
  height?: number;
  addonId?: string;
  createdAt: number;
}

export interface WidgetStorageRecord {
  key: string; // `${addonId}::${localKey}`
  addonId: string;
  value: string;
  updatedAt: number;
}

export interface AddonPackageManifest {
  format: 'notesxfast-addon';
  version: number;
  id: string;
  name: string;
  description?: string;
  author?: string;
  kind?: 'data' | 'widget' | 'hybrid';
  permissions?: ExtensionPermission[];
  widget?: {
    title: string;
    height?: number;
    html: string;
  };
  markdownTemplates?: MarkdownTemplateDef[];
  themes?: Omit<ThemeDefinition, 'builtIn' | 'addonId'>[];
  posterTemplates?: Omit<PosterTemplate, 'builtIn' | 'addonId'>[];
  quotes?: { id?: string; text: string; author?: string }[];
  toolbarLayouts?: {
    id: string;
    name: string;
    target: 'home' | 'editor';
    order: string[];
    hidden?: string[];
  }[];
  fonts?: {
    id: string;
    name: string;
    format: 'woff2' | 'ttf';
    file: string; // relative path inside zip
  }[];
}

export interface AddonRecord {
  id: string;
  name: string;
  version: number;
  description: string;
  author?: string;
  builtIn?: boolean;
  kind?: 'data' | 'widget' | 'hybrid';
  enabled: boolean;
  installedAt: number;
  requestedPermissions?: ExtensionPermission[];
  approvedPermissions?: ExtensionPermission[];
  widgetTitle?: string;
  widgetHeight?: number;
  widgetHtml?: string;
  markdownTemplates?: MarkdownTemplateDef[];
  counts: {
    themes: number;
    posterTemplates: number;
    quotes: number;
    fonts: number;
    toolbarLayouts: number;
    markdownTemplates?: number;
    widgets?: number;
  };
}

export interface BackupPayload {
  format: 'notesxfast-backup';
  version: number;
  exportedAt: string;
  notes: import('./document').NoteDocument[];
  folders?: import('./document').FolderRecord[];
  snapshots?: import('./document').NoteSnapshotRecord[];
  boxPresets?: import('./document').BoxStylePreset[];
  noteTemplates?: import('./document').NoteTemplateRecord[];
  settings: AppSettings;
  themes: ThemeDefinition[];
  quotes: QuoteItem[];
  posterTemplates?: PosterTemplate[];
  addons?: AddonRecord[];
  toolbarLayouts?: ToolbarLayoutAddon[];
}
