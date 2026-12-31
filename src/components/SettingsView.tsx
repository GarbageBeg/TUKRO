import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Blocks,
  BookOpen,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  Database,
  FilePenLine,
  Home,
  Image as ImageIcon,
  Images,
  LayoutGrid,
  List,
  Lock,
  Music,
  Palette,
  Pin,
  PinOff,
  Quote,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Type,
  Unlock,
  Upload,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import type {
  AddonRecord,
  AnimationEasing,
  AnimationPresetStyle,
  AnimationSpeed,
  AppSettings,
  BlurCustomOptions,
  CustomFontRecord,
  ExtensionPermission,
  HapticStrength,
  HomeToolbarPosition,
  HomeViewMode,
  NoteOpenMode,
  QuoteItem,
  ReadingGestureActionId,
  ReadingGesturesConfig,
  ScrollAnimationConfig,
  SurfaceStyleId,
  SwipeActionId,
  ThemeDefinition,
  TitleAlign,
  ToolbarLayoutAddon,
  WallpaperAnimationId,
  WallpaperEffectsConfig,
} from '../types/settings';
import {
  ANIMATION_DURATION_MS,
  READING_GESTURE_ACTION_META,
  SCROLL_ANIMATION_META,
  SYSTEM_FONTS,
} from '../core/constants';
import { DEFAULT_READER_TYPOGRAPHY, DEFAULT_READING_GESTURES, DEFAULT_SCROLL_ANIMATION } from '../core/defaults';
import type { ReaderTypographyConfig } from '../types/document';
import { createId } from '../core/dates';
import { db, registerCustomFont } from '../core/db';
import { compressAndStoreImage, useMediaBlobUrl } from '../core/imageUtils';
import { configureHaptics, triggerHaptic } from '../core/haptics';
import {
  blurOptionsFromPreset,
  SURFACE_STYLES,
  SWIPE_ACTION_META,
} from '../core/surfaces';
import {
  DEFAULT_WALLPAPER_EFFECTS,
  normalizeWallpaperEffects,
  WALLPAPER_ANIMATION_OPTIONS,
} from '../core/wallpaperEffects';
import { AddonsPanel } from './AddonsPanel';
import { BackupPanel } from './BackupPanel';
import { PWAInstallCard } from './PWAInstallButton';
import { QuoteManager } from './QuoteManager';
import { ThemeEditor } from './ThemeEditor';
import { ToolbarCustomizer } from './ToolbarCustomizer';
import { WallpaperBackdrop } from './WallpaperBackdrop';

import { MusicSettingsPanel } from './music/MusicSettingsPanel';
import {
  DEFAULT_MUSIC_SETTINGS,
  type MusicPlayerSettings,
} from '../types/music';
import {
  MUSIC_SETTINGS_EVENT,
  clearAllMusicMediaBlobs,
  loadMusicSettings,
  saveMusicSettings,
} from '../core/musicStorage';

type SettingsSection =
  | 'appearance'
  | 'home'
  | 'editor'
  | 'reading'
  | 'music'
  | 'daily'
  | 'toolbar'
  | 'quotes'
  | 'animations'
  | 'fonts'
  | 'extensions'
  | 'data';

const SECTIONS: { id: SettingsSection; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'appearance', label: 'Appearance', icon: Palette },
  { id: 'home', label: 'Home screen', icon: Home },
  { id: 'editor', label: 'Editor', icon: FilePenLine },
  { id: 'reading', label: 'Reading mode', icon: BookOpen },
  { id: 'music', label: 'Music', icon: Music },
  { id: 'daily', label: 'Daily notes', icon: CalendarDays },
  { id: 'toolbar', label: 'Toolbar', icon: Wrench },
  { id: 'quotes', label: 'Quotes', icon: Quote },
  { id: 'animations', label: 'Animations', icon: Sparkles },
  { id: 'fonts', label: 'Fonts', icon: Type },
  { id: 'extensions', label: 'Extensions', icon: Blocks },
  { id: 'data', label: 'Data', icon: Database },
];

interface SearchableSettingItem {
  id: string;
  section: SettingsSection;
  title: string;
  summary: string;
  keywords: string;
}

const SEARCHABLE_SETTINGS: SearchableSettingItem[] = [
  {
    id: 'themes',
    section: 'appearance',
    title: 'Color themes & named colors',
    summary: 'Switch presets or edit palette colors and colorname(text) syntax tokens.',
    keywords: 'theme dark light palette color accent background named colors',
  },
  {
    id: 'surfaces',
    section: 'appearance',
    title: 'Wallpaper effects, top animations, styles & blur',
    summary: 'Add Bokeh, Rain, Snow, Grid, Aurora, Fireflies, Starfield, Waves & Petals overlays, blur/vignette/grain/tint effects, and Surface Styles.',
    keywords: 'surface style expand drawer blur slider radius saturation brightness contrast vignette grain tint bokeh rain snow grid aurora fireflies starfield waves confetti petals wallpaper animation',
  },
  {
    id: 'home-view',
    section: 'home',
    title: 'Home view, cards, list & gallery',
    summary: 'Choose Cards, List, or Gallery defaults, thumbnails, spacing, and title bar.',
    keywords: 'cards list gallery columns aspect thumbnail title bar home position',
  },
  {
    id: 'home-gestures',
    section: 'home',
    title: 'Home card swipes & note opening mode',
    summary: 'Configure left/right card swipe actions on Home and open in Reading vs Edit mode.',
    keywords: 'swipe home card pin delete reading edit mode open behavior',
  },
  {
    id: 'reading-mode',
    section: 'reading',
    title: 'Reading mode gestures, typography & progress bar',
    summary: 'Customize swipe left/right, two-finger pinch, sensitivity, line spacing, page width, font face, and reading progress hairline.',
    keywords: 'reading mode gesture swipe pinch next previous note sensitivity typography line height letter spacing width font progress bar',
  },
  {
    id: 'music-player',
    section: 'music',
    title: 'Music & Lyrics player, presets, gestures & progress bar',
    summary: 'Toggle the built-in music bar, customize button layout & presets, pick progress bar style (including whole-bar scrub), set swipe gestures, embedded lyrics, and external media bridge.',
    keywords: 'music lyrics player bar audio mp3 flac wav ogg folder embedded lrc lrclib preset button order progress full-bar gesture swipe external spotify android bridge',
  },
  {
    id: 'editor-font',
    section: 'editor',
    title: 'Editor font & text size',
    summary: 'Pick typography and base reading/writing font size in notes.',
    keywords: 'font size typography writing reading editor',
  },
  {
    id: 'daily-notes',
    section: 'daily',
    title: 'Daily notes & log mode',
    summary: 'Single Daily Log box mode vs note-per-day, newest/oldest order, auto-create.',
    keywords: 'daily log journal auto create order newest oldest',
  },
  {
    id: 'toolbar-studio',
    section: 'toolbar',
    title: 'Collapsible toolbar rows, columns, size & icons',
    summary: 'Customize multi-row/column editor dock, compress/expand quick row, button sizes, icons, and colors.',
    keywords: 'toolbar rows columns size icon emoji image color button label reorder hide compress expand',
  },
  {
    id: 'quotes',
    section: 'quotes',
    title: 'Inspiration quotes',
    summary: 'Enable daily or per-open quotes and add your own custom quotes.',
    keywords: 'quote daily open inspiration',
  },
  {
    id: 'animations',
    section: 'animations',
    title: 'Whole-app animations, scroll motion & tactile haptics',
    summary: 'Pick scroll reveal styles, parallax, spotlight focus, smooth scroll, progress bar, speed, and haptics.',
    keywords: 'animation scroll parallax spotlight fade tilt deck bounce smooth progress bar performance lag motion style speed duration intensity haptics',
  },
  {
    id: 'custom-fonts',
    section: 'fonts',
    title: 'Import offline fonts',
    summary: 'Load local .ttf and .woff2 font files directly into IndexedDB.',
    keywords: 'font ttf woff2 upload custom offline',
  },
  {
    id: 'extensions',
    section: 'extensions',
    title: 'Extensions, widgets & developer guide',
    summary: 'Enable built-in tools, install ZIP/JSON packs, and view extension guide.',
    keywords: 'extension addon widget plugin zip json guide pack studio color converter',
  },
  {
    id: 'pin-vault',
    section: 'data',
    title: 'Private PIN Vault & auto-lock',
    summary: 'Protect individual notes offline with a salted SHA-256 PIN, recovery phrase, and auto-lock timer.',
    keywords: 'pin lock vault security privacy password recovery unlock auto-lock',
  },
  {
    id: 'backup-install',
    section: 'data',
    title: 'Offline backup & app install',
    summary: 'Export or restore complete JSON backups and install NOTESxFAST offline.',
    keywords: 'backup export import restore json data pwa install offline',
  },
];

interface SettingsViewProps {
  settings: AppSettings;
  activeTheme: ThemeDefinition;
  themes: ThemeDefinition[];
  quotes: QuoteItem[];
  customFonts: CustomFontRecord[];
  addons: AddonRecord[];
  toolbarLayouts: ToolbarLayoutAddon[];
  initialSection?: SettingsSection;
  onBack: () => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onSelectTheme: (themeId: string) => Promise<void>;
  onSaveTheme: (theme: ThemeDefinition) => Promise<void>;
  onDeleteTheme: (themeId: string) => Promise<void>;
  onSaveQuote: (quote: QuoteItem) => Promise<void>;
  onDeleteQuote: (id: string) => Promise<void>;
  onToggleAddon: (
    addon: AddonRecord,
    enabled: boolean,
    approvedPermissions?: ExtensionPermission[],
  ) => Promise<void>;
  onDataChanged: () => Promise<void>;
  onDailyOrderChange: (order: 'newest' | 'oldest') => Promise<void>;
  isVaultUnlocked?: boolean;
  onOpenPinSetup?: () => void;
  onOpenPinRemove?: () => void;
  onLockVaultNow?: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  activeTheme,
  themes,
  quotes,
  customFonts,
  addons,
  toolbarLayouts,
  initialSection,
  onBack,
  onUpdateSettings,
  onSelectTheme,
  onSaveTheme,
  onDeleteTheme,
  onSaveQuote,
  onDeleteQuote,
  onToggleAddon,
  onDataChanged,
  onDailyOrderChange,
  isVaultUnlocked = false,
  onOpenPinSetup,
  onOpenPinRemove,
  onLockVaultNow,
}) => {
  const [section, setSection] = useState<SettingsSection>(initialSection ?? 'appearance');
  const [musicSettings, setMusicSettings] = useState<MusicPlayerSettings>(() => loadMusicSettings());
  const [musicCacheMsg, setMusicCacheMsg] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [stylesExpanded, setStylesExpanded] = useState(false);
  const [pinnedPreview, setPinnedPreview] = useState(true);
  const [stickyHeaderHeight, setStickyHeaderHeight] = useState(112);
  const [animPreviewKey, setAnimPreviewKey] = useState(0);
  const [fontError, setFontError] = useState('');
  const [fontMessage, setFontMessage] = useState('');
  const [wallError, setWallError] = useState('');
  const fontInputRef = useRef<HTMLInputElement>(null);
  const homeWallpaperInputRef = useRef<HTMLInputElement>(null);
  const stickyHeaderRef = useRef<HTMLDivElement>(null);
  const homeWallpaperUrl = useMediaBlobUrl(settings.homeWallpaper);

  useEffect(() => {
    const el = stickyHeaderRef.current;
    if (!el) return;
    const updateHeight = () => {
      setStickyHeaderHeight(Math.round(el.getBoundingClientRect().height));
    };
    updateHeight();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(updateHeight);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const syncMusic = (ev: Event) => {
      const detail = (ev as CustomEvent<MusicPlayerSettings>).detail;
      if (detail) setMusicSettings(detail);
      else setMusicSettings(loadMusicSettings());
    };
    window.addEventListener(MUSIC_SETTINGS_EVENT, syncMusic);
    return () => window.removeEventListener(MUSIC_SETTINGS_EVENT, syncMusic);
  }, []);

  useEffect(() => {
    if (initialSection) setSection(initialSection);
  }, [initialSection]);

  const musicPalette = useMemo(() => {
    if (musicSettings.theme === 'light') {
      return {
        bg: '#f7f5f0',
        text: '#1f1e1b',
        accent: '#2c4a3e',
        progress: '#2c4a3e',
        border: '#ddd8cd',
        muted: '#66635b',
      };
    }
    if (musicSettings.theme === 'custom') {
      return {
        bg: musicSettings.customColors.background,
        text: musicSettings.customColors.text,
        accent: musicSettings.customColors.accent,
        progress: musicSettings.customColors.progress,
        border: `color-mix(in srgb, ${musicSettings.customColors.text} 16%, transparent)`,
        muted: `color-mix(in srgb, ${musicSettings.customColors.text} 62%, transparent)`,
      };
    }
    return {
      bg: '#1c1e23',
      text: '#eceae4',
      accent: '#7aa2f7',
      progress: '#7aa2f7',
      border: '#2e323c',
      muted: '#a09c93',
    };
  }, [musicSettings.customColors, musicSettings.theme]);

  const handleUpdateMusicSettings = (patch: Partial<MusicPlayerSettings>) => {
    const next: MusicPlayerSettings = { ...musicSettings, ...patch };
    setMusicSettings(next);
    saveMusicSettings(next);
  };

  const handleResetMusicSettings = () => {
    const next: MusicPlayerSettings = {
      ...DEFAULT_MUSIC_SETTINGS,
      customPresets: musicSettings.customPresets,
    };
    setMusicSettings(next);
    saveMusicSettings(next);
  };

  const handleClearMusicCache = () => {
    void clearAllMusicMediaBlobs().then(() => {
      setMusicCacheMsg('Cleared cached offline audio & cover files.');
      window.setTimeout(() => setMusicCacheMsg(''), 3000);
    });
  };

  const blurOptions: BlurCustomOptions = useMemo(
    () => settings.blurOptions ?? blurOptionsFromPreset(settings.blurStyle),
    [settings.blurOptions, settings.blurStyle],
  );

  const updateBlurOptions = (patch: Partial<BlurCustomOptions>) => {
    const next: BlurCustomOptions = {
      ...blurOptions,
      ...patch,
    };
    void onUpdateSettings({ blurOptions: next });
  };

  const wallpaperFx = useMemo(
    () => normalizeWallpaperEffects(settings.wallpaperEffects),
    [settings.wallpaperEffects],
  );

  const updateWallpaperFx = (patch: Partial<WallpaperEffectsConfig>) => {
    void onUpdateSettings({
      wallpaperEffects: {
        ...wallpaperFx,
        ...patch,
      },
    });
  };

  const searchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const tokens = q.split(/\s+/).filter(Boolean);
    return SEARCHABLE_SETTINGS.filter((item) => {
      const hay = `${item.title} ${item.summary} ${item.keywords} ${item.section}`.toLowerCase();
      return tokens.every((t) => hay.includes(t));
    });
  }, [searchQuery]);

  const handleHomeWallpaperUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setWallError('');
    try {
      const record = await compressAndStoreImage(file, {
        maxWidth: 1920,
        maxHeight: 1920,
        quality: 0.82,
      });
      await onUpdateSettings({ homeWallpaper: record.id });
    } catch (err) {
      setWallError(err instanceof Error ? err.message : 'Could not load wallpaper image.');
    }
  };

  const handleFontUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setFontError('');
    setFontMessage('');
    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.woff2') && !lower.endsWith('.ttf')) {
      setFontError('Please choose a .woff2 or .ttf font file.');
      return;
    }
    try {
      const format = lower.endsWith('.woff2') ? 'woff2' : 'ttf';
      const displayName = file.name.replace(/\.(woff2|ttf)$/i, '').replace(/[_-]+/g, ' ').trim();
      const record: CustomFontRecord = {
        id: createId('font'),
        name: displayName || 'Custom Font',
        format,
        blob: file,
        createdAt: Date.now(),
      };
      await db.fontBlobs.put(record);
      await registerCustomFont(record);
      await onDataChanged();
      setFontMessage(`Loaded font “${record.name}”.`);
    } catch {
      setFontError('Could not load this font file.');
    }
  };

  const handleDeleteFont = async (id: string) => {
    await db.fontBlobs.delete(id);
    await onDataChanged();
  };

  const cardBg = 'nx-surface-card rounded-[var(--nx-radius)] p-4';

  const isSearching = searchQuery.trim().length > 0;

  return (
    <div className="nx-view-enter mx-auto w-full max-w-6xl px-4 pb-24 pt-3 sm:px-6 lg:px-8">
      {/* Sticky Modern Header + Integrated Search */}
      <div
        ref={stickyHeaderRef}
        className="nx-sticky-bar nx-blur-bar -mx-4 border-b border-[var(--nx-border)] px-4 py-2.5 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onBack}
              className="nx-press inline-flex min-h-[42px] items-center gap-1.5 rounded-[var(--nx-radius)] px-2.5 py-2 text-sm font-medium text-[var(--nx-text)] hover:bg-[var(--nx-surface-alt)] whitespace-nowrap cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Back</span>
            </button>
            <div>
              <h1
                className="text-lg font-semibold leading-tight text-[var(--nx-text)]"
                style={{ fontFamily: 'var(--nx-font-display)' }}
              >
                Settings
              </h1>
              <p className="text-[11px] text-[var(--nx-text-muted)]">
                Changes save automatically offline
              </p>
            </div>
          </div>

          <div className="relative w-full sm:w-72 md:w-80">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--nx-text-muted)]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search settings, toolbar, themes…"
              aria-label="Search settings"
              className="w-full min-h-[42px] rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] pl-9 pr-9 text-xs text-[var(--nx-text)] placeholder:text-[var(--nx-text-muted)] outline-none focus:border-[var(--nx-accent)]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear settings search"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded text-[var(--nx-text-muted)] hover:text-[var(--nx-text)] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Horizontal Tabbed Top Bar */}
        <nav
          aria-label="Settings sections"
          className="nx-scroll-x -mx-4 mt-2.5 flex items-center gap-1 border-t border-[var(--nx-border)]/70 px-4 pt-1.5 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8"
        >
          {SECTIONS.map(({ id, label, icon: Icon }) => {
            const active = !isSearching && section === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setSection(id);
                  setSearchQuery('');
                }}
                aria-current={active ? 'page' : undefined}
                className={`nx-transition inline-flex min-h-[40px] shrink-0 items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-medium whitespace-nowrap cursor-pointer ${
                  active
                    ? 'border-[var(--nx-accent)] text-[var(--nx-accent)]'
                    : 'border-transparent text-[var(--nx-text-muted)] hover:text-[var(--nx-text)]'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Search Filter Results or Active Tab Body */}
      {isSearching ? (
        <section className="mt-6 space-y-4" aria-label="Settings search results">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[var(--nx-text)] tabular-nums">
              {searchMatches.length} matching setting{searchMatches.length === 1 ? '' : 's'}
            </h2>
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="text-xs font-medium text-[var(--nx-accent)] hover:underline cursor-pointer"
            >
              Clear search
            </button>
          </div>

          {searchMatches.length === 0 ? (
            <div className="nx-surface-card rounded-[var(--nx-radius)] p-8 text-center">
              <p className="text-sm font-medium text-[var(--nx-text)]">
                No settings match “{searchQuery.trim()}”
              </p>
              <p className="mt-1 text-xs text-[var(--nx-text-muted)]">
                Try searching for theme, blur, toolbar, rows, font, extension, or backup.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {searchMatches.map((item) => {
                const sectionMeta = SECTIONS.find((s) => s.id === item.section);
                const SectionIcon = sectionMeta?.icon ?? Palette;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSection(item.section);
                      setSearchQuery('');
                    }}
                    className="nx-press nx-surface-card flex flex-col justify-between rounded-[var(--nx-radius)] p-4 text-left cursor-pointer hover:border-[var(--nx-accent)]"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-[var(--nx-accent)]">
                        <span className="inline-flex items-center gap-1.5">
                          <SectionIcon className="h-3.5 w-3.5" aria-hidden="true" />
                          {sectionMeta?.label ?? item.section}
                        </span>
                        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </div>
                      <h3 className="mt-2 text-sm font-semibold text-[var(--nx-text)]">
                        {item.title}
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-[var(--nx-text-muted)]">
                        {item.summary}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      ) : (
        <main className="mt-6 min-w-0 space-y-6">
          {section === 'appearance' && (
            <section key="appearance" className="nx-tab-enter space-y-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-[var(--nx-text)]">Appearance &amp; Themes</h2>
                <button
                  type="button"
                  onClick={() => setPinnedPreview((v) => !v)}
                  aria-pressed={pinnedPreview}
                  className="nx-press inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-[var(--nx-border)] bg-[var(--nx-surface)] px-2.5 text-xs font-medium text-[var(--nx-text-muted)] hover:text-[var(--nx-text)] whitespace-nowrap cursor-pointer"
                >
                  {pinnedPreview ? (
                    <>
                      <Pin className="h-3.5 w-3.5 text-[var(--nx-accent)]" aria-hidden="true" />
                      <span>Preview pinned</span>
                    </>
                  ) : (
                    <>
                      <PinOff className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Pin preview</span>
                    </>
                  )}
                </button>
              </div>

              {/* Sticky Live Surface, Wallpaper Effects & Top-Layer Animation Preview */}
              <div
                className={
                  pinnedPreview
                    ? 'sticky z-20 -mx-1 rounded-[calc(var(--nx-radius)+4px)] border border-[var(--nx-border)] bg-[var(--nx-bg)]/92 p-1.5 shadow-lg backdrop-blur-md'
                    : ''
                }
                style={pinnedPreview ? { top: stickyHeaderHeight + 8 } : undefined}
              >
                <div className="relative flex min-h-[124px] sm:min-h-[144px] items-center justify-center overflow-hidden rounded-[var(--nx-radius)] border border-[var(--nx-border)] p-3.5 sm:p-4">
                  <WallpaperBackdrop
                    imageUrl={homeWallpaperUrl}
                    fit={settings.homeWallpaperFit}
                    scrimPct={settings.homeWallpaperScrim}
                    isDark={activeTheme.isDark}
                    accentColor={activeTheme.colors.accent}
                    effects={wallpaperFx}
                    contained={true}
                    respectReducedMotion={settings.animation.respectReducedMotion}
                  />
                  <div className="nx-surface-card relative z-10 mx-auto w-full max-w-md rounded-[var(--nx-radius)] p-3.5 sm:p-4">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-sm font-semibold text-[var(--nx-text)]">
                        Live Style &amp; Wallpaper Preview
                      </div>
                      <span className="rounded border border-[var(--nx-border)] bg-[var(--nx-bg)]/75 px-1.5 py-0.5 text-[10px] font-medium text-[var(--nx-text-muted)] tabular-nums">
                        {blurOptions.radius === 0 ? 'No blur' : `${blurOptions.radius}px glass`}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--nx-text-muted)] tabular-nums">
                      App: {SURFACE_STYLES.find((s) => s.id === settings.appSurface)?.label ?? settings.appSurface} · Note:{' '}
                      {SURFACE_STYLES.find((s) => s.id === settings.noteSurface)?.label ?? settings.noteSurface} ·{' '}
                      {wallpaperFx.animation === 'none'
                        ? 'Anim off'
                        : `${WALLPAPER_ANIMATION_OPTIONS.find((a) => a.id === wallpaperFx.animation)?.label ?? wallpaperFx.animation} overlay`}
                    </p>
                  </div>
                </div>
              </div>

              {/* Immersive mode */}
              <div className={cardBg}>
                <label className="flex min-h-[44px] items-center justify-between gap-4 cursor-pointer">
                  <div>
                    <div className="text-sm font-medium text-[var(--nx-text)]">Immersive mode</div>
                    <div className="text-xs text-[var(--nx-text-muted)]">
                      Hide the Android status bar and draw under it. Turn off to show the status bar and add safe top spacing.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.immersiveMode}
                    onChange={(e) => onUpdateSettings({ immersiveMode: e.target.checked })}
                    className="h-5 w-5 shrink-0 accent-[var(--nx-accent)] cursor-pointer"
                  />
                </label>
              </div>

              {/* Custom Home Wallpaper */}
              <div className={`${cardBg} space-y-4`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-[var(--nx-text)]">Home screen wallpaper</h3>
                    <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
                      Stored locally on your device. Pairs smoothly with frosted or crystal note surfaces and blur modes.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => homeWallpaperInputRef.current?.click()}
                      className="nx-press inline-flex min-h-[44px] items-center gap-2 rounded-[var(--nx-radius)] bg-[var(--nx-accent)] px-4 text-xs font-medium text-[var(--nx-accent-contrast)] cursor-pointer"
                    >
                      <ImageIcon className="h-4 w-4" aria-hidden="true" />
                      {homeWallpaperUrl ? 'Change wallpaper' : 'Choose wallpaper'}
                    </button>
                    {settings.homeWallpaper && (
                      <button
                        type="button"
                        onClick={() => onUpdateSettings({ homeWallpaper: undefined })}
                        className="nx-press inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--nx-radius)] border border-[var(--nx-border)] px-3.5 text-xs font-medium text-[var(--nx-text)] cursor-pointer"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                        Remove
                      </button>
                    )}
                    <input
                      ref={homeWallpaperInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleHomeWallpaperUpload}
                    />
                  </div>
                </div>

                {wallError && (
                  <p className="text-xs text-red-600" role="alert">{wallError}</p>
                )}

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <label className="block">
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                      Wallpaper scrim / tint ({settings.homeWallpaperScrim}%)
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={85}
                      value={settings.homeWallpaperScrim}
                      onChange={(e) =>
                        onUpdateSettings({ homeWallpaperScrim: Number(e.target.value) })
                      }
                      className="mt-2.5 w-full accent-[var(--nx-accent)]"
                    />
                  </label>
                  <label className="block">
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">Image fit</span>
                    <select
                      value={settings.homeWallpaperFit}
                      onChange={(e) =>
                        onUpdateSettings({
                          homeWallpaperFit: e.target.value as 'cover' | 'contain',
                        })
                      }
                      className="mt-1 w-full min-h-[44px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)]"
                    >
                      <option value="cover">Fill screen (cover)</option>
                      <option value="contain">Fit whole image</option>
                    </select>
                  </label>
                </div>

                {/* Wallpaper Effects (Blur, Filters, Vignette, Grain, Tint) */}
                <div className="space-y-3 border-t border-[var(--nx-border)] pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-xs font-semibold text-[var(--nx-text)]">
                        Wallpaper visual effects
                      </h4>
                      <p className="text-[11px] text-[var(--nx-text-muted)]">
                        Apply optical blur, tone filters, vignette, grain, and color tint to wallpapers.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => updateWallpaperFx({
                        blur: DEFAULT_WALLPAPER_EFFECTS.blur,
                        brightness: DEFAULT_WALLPAPER_EFFECTS.brightness,
                        contrast: DEFAULT_WALLPAPER_EFFECTS.contrast,
                        saturation: DEFAULT_WALLPAPER_EFFECTS.saturation,
                        vignette: DEFAULT_WALLPAPER_EFFECTS.vignette,
                        grain: DEFAULT_WALLPAPER_EFFECTS.grain,
                        tintColor: DEFAULT_WALLPAPER_EFFECTS.tintColor,
                        tintOpacity: DEFAULT_WALLPAPER_EFFECTS.tintOpacity,
                      })}
                      className="nx-press min-h-[34px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text-muted)] hover:text-[var(--nx-text)] cursor-pointer"
                    >
                      Reset effects
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <label className="block">
                      <span className="flex justify-between text-xs text-[var(--nx-text-muted)] tabular-nums">
                        <span>Wallpaper blur</span>
                        <span className="font-mono text-[var(--nx-text)]">{wallpaperFx.blur}px</span>
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={24}
                        value={wallpaperFx.blur}
                        onChange={(e) => updateWallpaperFx({ blur: Number(e.target.value) })}
                        className="mt-1.5 w-full accent-[var(--nx-accent)]"
                      />
                    </label>

                    <label className="block">
                      <span className="flex justify-between text-xs text-[var(--nx-text-muted)] tabular-nums">
                        <span>Brightness</span>
                        <span className="font-mono text-[var(--nx-text)]">{wallpaperFx.brightness}%</span>
                      </span>
                      <input
                        type="range"
                        min={50}
                        max={140}
                        value={wallpaperFx.brightness}
                        onChange={(e) => updateWallpaperFx({ brightness: Number(e.target.value) })}
                        className="mt-1.5 w-full accent-[var(--nx-accent)]"
                      />
                    </label>

                    <label className="block">
                      <span className="flex justify-between text-xs text-[var(--nx-text-muted)] tabular-nums">
                        <span>Contrast</span>
                        <span className="font-mono text-[var(--nx-text)]">{wallpaperFx.contrast}%</span>
                      </span>
                      <input
                        type="range"
                        min={70}
                        max={140}
                        value={wallpaperFx.contrast}
                        onChange={(e) => updateWallpaperFx({ contrast: Number(e.target.value) })}
                        className="mt-1.5 w-full accent-[var(--nx-accent)]"
                      />
                    </label>

                    <label className="block">
                      <span className="flex justify-between text-xs text-[var(--nx-text-muted)] tabular-nums">
                        <span>Saturation</span>
                        <span className="font-mono text-[var(--nx-text)]">{wallpaperFx.saturation}%</span>
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={180}
                        value={wallpaperFx.saturation}
                        onChange={(e) => updateWallpaperFx({ saturation: Number(e.target.value) })}
                        className="mt-1.5 w-full accent-[var(--nx-accent)]"
                      />
                    </label>

                    <label className="block">
                      <span className="flex justify-between text-xs text-[var(--nx-text-muted)] tabular-nums">
                        <span>Vignette</span>
                        <span className="font-mono text-[var(--nx-text)]">{wallpaperFx.vignette}%</span>
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={80}
                        value={wallpaperFx.vignette}
                        onChange={(e) => updateWallpaperFx({ vignette: Number(e.target.value) })}
                        className="mt-1.5 w-full accent-[var(--nx-accent)]"
                      />
                    </label>

                    <label className="block">
                      <span className="flex justify-between text-xs text-[var(--nx-text-muted)] tabular-nums">
                        <span>Film grain</span>
                        <span className="font-mono text-[var(--nx-text)]">{wallpaperFx.grain}%</span>
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={40}
                        value={wallpaperFx.grain}
                        onChange={(e) => updateWallpaperFx({ grain: Number(e.target.value) })}
                        className="mt-1.5 w-full accent-[var(--nx-accent)]"
                      />
                    </label>

                    <label className="block">
                      <span className="flex justify-between text-xs text-[var(--nx-text-muted)] tabular-nums">
                        <span>Tint strength</span>
                        <span className="font-mono text-[var(--nx-text)]">{wallpaperFx.tintOpacity}%</span>
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={65}
                        value={wallpaperFx.tintOpacity}
                        onChange={(e) =>
                          updateWallpaperFx({
                            tintOpacity: Number(e.target.value),
                            tintColor: wallpaperFx.tintColor || activeTheme.colors.accent,
                          })
                        }
                        className="mt-1.5 w-full accent-[var(--nx-accent)]"
                      />
                    </label>

                    <label className="block">
                      <span className="block text-xs text-[var(--nx-text-muted)]">Tint color</span>
                      <div className="mt-1 flex items-center gap-1.5">
                        <input
                          type="color"
                          value={
                            /^#[0-9a-fA-F]{6}$/.test(wallpaperFx.tintColor)
                              ? wallpaperFx.tintColor
                              : activeTheme.colors.accent
                          }
                          onChange={(e) =>
                            updateWallpaperFx({
                              tintColor: e.target.value,
                              tintOpacity: wallpaperFx.tintOpacity || 24,
                            })
                          }
                          className="h-9 flex-1 cursor-pointer rounded border border-[var(--nx-border)] bg-transparent p-0.5"
                        />
                        {wallpaperFx.tintColor && (
                          <button
                            type="button"
                            onClick={() => updateWallpaperFx({ tintColor: '', tintOpacity: 0 })}
                            aria-label="Clear tint"
                            className="min-h-[36px] rounded border border-[var(--nx-border)] px-2 text-[11px] text-[var(--nx-text-muted)] cursor-pointer"
                          >
                            Off
                          </button>
                        )}
                      </div>
                    </label>
                  </div>
                </div>

                {/* Top-Layer Wallpaper Animations */}
                <div className="space-y-3 border-t border-[var(--nx-border)] pt-4">
                  <div>
                    <h4 className="text-xs font-semibold text-[var(--nx-text)]">
                      Top-layer wallpaper animations
                    </h4>
                    <p className="text-[11px] text-[var(--nx-text-muted)]">
                      GPU-composited layers (Nebula Drift, Light Rays) plus half-res soft canvas effects (Embers, Constellations, Dust Motes, Ocean Ripples, Matrix Rain, Shooting Stars, Bokeh, Fireflies, Aurora, and more) that auto-pause while scrolling or typing.
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
                    {WALLPAPER_ANIMATION_OPTIONS.map((opt) => {
                      const active = wallpaperFx.animation === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() =>
                            updateWallpaperFx({ animation: opt.id as WallpaperAnimationId })
                          }
                          className={`nx-press min-h-[48px] rounded-[var(--nx-radius)] border px-2.5 py-2 text-left cursor-pointer ${
                            active
                              ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                              : 'border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)]'
                          }`}
                        >
                          <div className="text-xs font-semibold">{opt.label}</div>
                          <div className="mt-0.5 line-clamp-1 text-[10px] text-[var(--nx-text-muted)]">
                            {opt.desc}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {wallpaperFx.animation !== 'none' && (
                    <div className="space-y-3 pt-1">
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                        <label className="block">
                          <span className="flex justify-between text-xs text-[var(--nx-text-muted)] tabular-nums">
                            <span>Opacity</span>
                            <span className="font-mono text-[var(--nx-text)]">{wallpaperFx.animOpacity}%</span>
                          </span>
                          <input
                            type="range"
                            min={10}
                            max={100}
                            value={wallpaperFx.animOpacity}
                            onChange={(e) =>
                              updateWallpaperFx({ animOpacity: Number(e.target.value) })
                            }
                            className="mt-1.5 w-full accent-[var(--nx-accent)]"
                          />
                        </label>

                        <label className="block">
                          <span className="flex justify-between text-xs text-[var(--nx-text-muted)] tabular-nums">
                            <span>Speed</span>
                            <span className="font-mono text-[var(--nx-text)]">
                              {wallpaperFx.animSpeed.toFixed(1)}×
                            </span>
                          </span>
                          <input
                            type="range"
                            min={0.3}
                            max={2.5}
                            step={0.1}
                            value={wallpaperFx.animSpeed}
                            onChange={(e) =>
                              updateWallpaperFx({ animSpeed: Number(e.target.value) })
                            }
                            className="mt-1.5 w-full accent-[var(--nx-accent)]"
                          />
                        </label>

                        <label className="block">
                          <span className="flex justify-between text-xs text-[var(--nx-text-muted)] tabular-nums">
                            <span>Density</span>
                            <span className="font-mono text-[var(--nx-text)]">
                              {wallpaperFx.animDensity.toFixed(1)}×
                            </span>
                          </span>
                          <input
                            type="range"
                            min={0.3}
                            max={2.0}
                            step={0.1}
                            value={wallpaperFx.animDensity}
                            onChange={(e) =>
                              updateWallpaperFx({ animDensity: Number(e.target.value) })
                            }
                            className="mt-1.5 w-full accent-[var(--nx-accent)]"
                          />
                        </label>

                        <label className="block">
                          <span className="flex justify-between text-xs text-[var(--nx-text-muted)] tabular-nums">
                            <span>Overlay blur</span>
                            <span className="font-mono text-[var(--nx-text)]">{wallpaperFx.animBlur}px</span>
                          </span>
                          <input
                            type="range"
                            min={0}
                            max={16}
                            value={wallpaperFx.animBlur}
                            onChange={(e) =>
                              updateWallpaperFx({ animBlur: Number(e.target.value) })
                            }
                            className="mt-1.5 w-full accent-[var(--nx-accent)]"
                          />
                        </label>

                        <label className="block">
                          <span className="block text-xs text-[var(--nx-text-muted)]">Color tint</span>
                          <div className="mt-1 flex items-center gap-1.5">
                            <input
                              type="color"
                              value={
                                /^#[0-9a-fA-F]{6}$/.test(wallpaperFx.animColor)
                                  ? wallpaperFx.animColor
                                  : activeTheme.colors.accent
                              }
                              onChange={(e) => updateWallpaperFx({ animColor: e.target.value })}
                              className="h-9 flex-1 cursor-pointer rounded border border-[var(--nx-border)] bg-transparent p-0.5"
                            />
                            {wallpaperFx.animColor && (
                              <button
                                type="button"
                                onClick={() => updateWallpaperFx({ animColor: '' })}
                                className="min-h-[36px] rounded border border-[var(--nx-border)] px-2 text-[11px] text-[var(--nx-text-muted)] cursor-pointer"
                              >
                                Auto
                              </button>
                            )}
                          </div>
                        </label>
                      </div>

                      <label className="flex min-h-[40px] items-center justify-between gap-3 cursor-pointer">
                        <span className="text-xs text-[var(--nx-text-muted)]">
                          Show wallpaper animation even without a custom wallpaper image
                        </span>
                        <input
                          type="checkbox"
                          checked={wallpaperFx.showAnimWithoutWallpaper !== false}
                          onChange={(e) =>
                            updateWallpaperFx({ showAnimWithoutWallpaper: e.target.checked })
                          }
                          className="h-4 w-4 accent-[var(--nx-accent)] cursor-pointer"
                        />
                      </label>
                    </div>
                  )}
                </div>
              </div>

              {/* Customizable Blur Sliders */}
              <div className={`${cardBg} space-y-4`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-[var(--nx-text)]">
                      Blur &amp; glass sliders
                    </h3>
                    <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
                      Fine-tune backdrop blur radius, color saturation, brightness, and contrast.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSettings({
                          blurStyle: 'frost',
                          blurOptions: {
                            radius: 12,
                            saturation: 125,
                            brightness: 100,
                            contrast: 102,
                          },
                        })
                      }
                      className="nx-press min-h-[38px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs font-medium text-[var(--nx-text)] hover:border-[var(--nx-accent)] cursor-pointer"
                    >
                      Soft frost
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSettings({
                          blurStyle: 'none',
                          blurOptions: {
                            radius: 0,
                            saturation: 100,
                            brightness: 100,
                            contrast: 100,
                          },
                        })
                      }
                      className="nx-press min-h-[38px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs font-medium text-[var(--nx-text-muted)] hover:text-[var(--nx-text)] cursor-pointer"
                    >
                      Reset (Off)
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <label className="block">
                    <span className="flex items-center justify-between text-xs font-medium text-[var(--nx-text-muted)] tabular-nums">
                      <span>Blur radius</span>
                      <span className="font-mono text-[var(--nx-text)]">
                        {blurOptions.radius === 0 ? 'Off (0px)' : `${blurOptions.radius}px`}
                      </span>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={40}
                      step={1}
                      value={blurOptions.radius}
                      onChange={(e) => updateBlurOptions({ radius: Number(e.target.value) })}
                      aria-label="Blur radius in pixels"
                      className="mt-2 w-full accent-[var(--nx-accent)]"
                    />
                  </label>

                  <label className="block">
                    <span className="flex items-center justify-between text-xs font-medium text-[var(--nx-text-muted)] tabular-nums">
                      <span>Glass saturation</span>
                      <span className="font-mono text-[var(--nx-text)]">
                        {blurOptions.saturation}%
                      </span>
                    </span>
                    <input
                      type="range"
                      min={80}
                      max={200}
                      step={2}
                      value={blurOptions.saturation}
                      onChange={(e) => updateBlurOptions({ saturation: Number(e.target.value) })}
                      aria-label="Glass saturation percentage"
                      className="mt-2 w-full accent-[var(--nx-accent)]"
                    />
                  </label>

                  <label className="block">
                    <span className="flex items-center justify-between text-xs font-medium text-[var(--nx-text-muted)] tabular-nums">
                      <span>Glass brightness</span>
                      <span className="font-mono text-[var(--nx-text)]">
                        {blurOptions.brightness}%
                      </span>
                    </span>
                    <input
                      type="range"
                      min={60}
                      max={130}
                      step={1}
                      value={blurOptions.brightness}
                      onChange={(e) => updateBlurOptions({ brightness: Number(e.target.value) })}
                      aria-label="Glass brightness percentage"
                      className="mt-2 w-full accent-[var(--nx-accent)]"
                    />
                  </label>

                  <label className="block">
                    <span className="flex items-center justify-between text-xs font-medium text-[var(--nx-text-muted)] tabular-nums">
                      <span>Glass contrast</span>
                      <span className="font-mono text-[var(--nx-text)]">
                        {blurOptions.contrast}%
                      </span>
                    </span>
                    <input
                      type="range"
                      min={80}
                      max={130}
                      step={1}
                      value={blurOptions.contrast}
                      onChange={(e) => updateBlurOptions({ contrast: Number(e.target.value) })}
                      aria-label="Glass contrast percentage"
                      className="mt-2 w-full accent-[var(--nx-accent)]"
                    />
                  </label>
                </div>
              </div>

              {/* Expandable Surface Styles Button + Animated Accordion Drawer */}
              <div className={cardBg}>
                <button
                  type="button"
                  onClick={() => setStylesExpanded((v) => !v)}
                  aria-expanded={stylesExpanded}
                  className="nx-press flex min-h-[48px] w-full items-center justify-between gap-3 text-left cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[var(--nx-text)]">
                      Surface styles ({SURFACE_STYLES.length} options)
                    </div>
                    <div className="mt-0.5 truncate text-xs text-[var(--nx-text-muted)]">
                      App: {SURFACE_STYLES.find((s) => s.id === settings.appSurface)?.label ?? settings.appSurface} · Note:{' '}
                      {SURFACE_STYLES.find((s) => s.id === settings.noteSurface)?.label ?? settings.noteSurface}
                    </div>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 py-1.5 text-xs font-medium text-[var(--nx-text)]">
                    <span>{stylesExpanded ? 'Hide styles' : 'Choose styles'}</span>
                    <ChevronDown
                      className={`nx-transition h-4 w-4 ${stylesExpanded ? 'rotate-180' : ''}`}
                      aria-hidden="true"
                    />
                  </span>
                </button>

                <div className="nx-accordion" data-open={stylesExpanded ? 'true' : 'false'}>
                  <div className="nx-accordion-inner">
                    <div className="mt-4 space-y-5 border-t border-[var(--nx-border)] pt-4">
                      <div>
                        <h3 className="text-sm font-semibold text-[var(--nx-text)]">
                          App background surface
                        </h3>
                        <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
                          Controls the overall background finish of NOTESxFAST.
                        </p>
                        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                          {SURFACE_STYLES.map((style) => {
                            const active = settings.appSurface === style.id;
                            return (
                              <button
                                key={style.id}
                                type="button"
                                aria-pressed={active}
                                onClick={() =>
                                  onUpdateSettings({ appSurface: style.id as SurfaceStyleId })
                                }
                                className={`nx-press min-h-[52px] rounded-[var(--nx-radius)] border px-3 py-2 text-left cursor-pointer ${
                                  active
                                    ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                                    : 'border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)]'
                                }`}
                              >
                                <div className="text-xs font-semibold">{style.label}</div>
                                <div className="mt-0.5 line-clamp-1 text-[11px] text-[var(--nx-text-muted)]">
                                  {style.description}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div>
                        <h3 className="text-sm font-semibold text-[var(--nx-text)]">
                          Note &amp; card surface
                        </h3>
                        <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
                          Applies to note cards, list rows, gallery tiles, popups, and settings cards.
                        </p>
                        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                          {SURFACE_STYLES.map((style) => {
                            const active = settings.noteSurface === style.id;
                            return (
                              <button
                                key={style.id}
                                type="button"
                                aria-pressed={active}
                                onClick={() =>
                                  onUpdateSettings({ noteSurface: style.id as SurfaceStyleId })
                                }
                                className={`nx-press min-h-[52px] rounded-[var(--nx-radius)] border px-3 py-2 text-left cursor-pointer ${
                                  active
                                    ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                                    : 'border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)]'
                                }`}
                              >
                                <div className="text-xs font-semibold">{style.label}</div>
                                <div className="mt-0.5 line-clamp-1 text-[11px] text-[var(--nx-text-muted)]">
                                  {style.description}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <ThemeEditor
                themes={themes}
                activeThemeId={settings.activeThemeId}
                customFonts={customFonts}
                onSelectTheme={onSelectTheme}
                onSaveTheme={onSaveTheme}
                onDeleteTheme={onDeleteTheme}
              />
            </section>
          )}

          {section === 'home' && (
            <section key="home" className="nx-tab-enter space-y-6">
              <h2 className="text-base font-semibold text-[var(--nx-text)]">Home screen</h2>

              {/* Default View Mode (Cards / List / Gallery) */}
              <div className={`${cardBg} space-y-3`}>
                <div>
                  <h3 className="text-sm font-semibold text-[var(--nx-text)]">Default home view</h3>
                  <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
                    Switch between Cards, List, and customizable Gallery view anytime.
                  </p>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { mode: 'cards', label: 'Cards', Icon: LayoutGrid },
                      { mode: 'list', label: 'List', Icon: List },
                      { mode: 'gallery', label: 'Gallery', Icon: Images },
                    ] as { mode: HomeViewMode; label: string; Icon: React.ComponentType<{ className?: string }> }[]
                  ).map(({ mode, label, Icon }) => {
                    const active = settings.homeView === mode;
                    return (
                      <button
                        key={mode}
                        type="button"
                        aria-pressed={active}
                        onClick={() => onUpdateSettings({ homeView: mode })}
                        className={`nx-press inline-flex min-h-[48px] items-center justify-center gap-2 rounded-[var(--nx-radius)] border px-3 py-2 text-sm font-medium cursor-pointer ${
                          active
                            ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                            : 'border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)]'
                        }`}
                      >
                        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Note Opening Mode & Swipe Gestures */}
              <div className={`${cardBg} space-y-4`}>
                <div>
                  <h3 className="text-sm font-semibold text-[var(--nx-text)]">
                    Gestures &amp; opening behavior
                  </h3>
                  <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
                    Customize left and right card swipes and whether notes open in Reading or Edit mode first.
                  </p>
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <label className="block">
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                      Open existing note in
                    </span>
                    <select
                      value={settings.defaultNoteMode}
                      onChange={(e) =>
                        onUpdateSettings({ defaultNoteMode: e.target.value as NoteOpenMode })
                      }
                      className="mt-1 w-full min-h-[44px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)]"
                    >
                      <option value="read-non-empty">Reading mode when non-empty</option>
                      <option value="always-edit">Always Edit mode</option>
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                      Swipe left action
                    </span>
                    <select
                      value={settings.swipeLeftAction}
                      onChange={(e) =>
                        onUpdateSettings({ swipeLeftAction: e.target.value as SwipeActionId })
                      }
                      className="mt-1 w-full min-h-[44px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)]"
                    >
                      {(Object.keys(SWIPE_ACTION_META) as SwipeActionId[]).map((id) => (
                        <option key={id} value={id}>
                          {SWIPE_ACTION_META[id].label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                      Swipe right action
                    </span>
                    <select
                      value={settings.swipeRightAction}
                      onChange={(e) =>
                        onUpdateSettings({ swipeRightAction: e.target.value as SwipeActionId })
                      }
                      className="mt-1 w-full min-h-[44px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)]"
                    >
                      {(Object.keys(SWIPE_ACTION_META) as SwipeActionId[]).map((id) => (
                        <option key={id} value={id}>
                          {SWIPE_ACTION_META[id].label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>

              {/* Home Buttons Position */}
              <div className={`${cardBg} space-y-3`}>
                <div>
                  <h3 className="text-sm font-semibold text-[var(--nx-text)]">Home buttons position</h3>
                  <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
                    Place New note, Daily, view switcher, Search, and Settings at the top, bottom, or along either side.
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {(
                    [
                      ['top', 'Top'],
                      ['bottom', 'Bottom'],
                      ['left', 'Left side'],
                      ['right', 'Right side'],
                    ] as [HomeToolbarPosition, string][]
                  ).map(([pos, label]) => {
                    const active = (settings.homeToolbarPosition ?? 'top') === pos;
                    return (
                      <button
                        key={pos}
                        type="button"
                        aria-pressed={active}
                        onClick={() => onUpdateSettings({ homeToolbarPosition: pos })}
                        className={`nx-press min-h-[44px] rounded-[var(--nx-radius)] border px-3 py-2 text-sm font-medium cursor-pointer ${
                          active
                            ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                            : 'border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)]'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Title Bar */}
              <div className={`${cardBg} space-y-4`}>
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-sm font-semibold text-[var(--nx-text)]">Title bar</h3>
                  <label className="inline-flex items-center gap-2 text-xs text-[var(--nx-text)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.titleBar.visible}
                      onChange={(e) =>
                        onUpdateSettings({
                          titleBar: { ...settings.titleBar, visible: e.target.checked },
                        })
                      }
                      className="h-4 w-4 accent-[var(--nx-accent)] cursor-pointer"
                    />
                    Show title bar
                  </label>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <label className="block">
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">Title text</span>
                    <input
                      type="text"
                      value={settings.titleBar.text}
                      onChange={(e) =>
                        onUpdateSettings({
                          titleBar: { ...settings.titleBar, text: e.target.value },
                        })
                      }
                      className="mt-1 w-full min-h-[44px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-sm text-[var(--nx-text)]"
                    />
                  </label>

                  <label className="block">
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">Font</span>
                    <select
                      value={settings.titleBar.font}
                      onChange={(e) =>
                        onUpdateSettings({
                          titleBar: { ...settings.titleBar, font: e.target.value },
                        })
                      }
                      className="mt-1 w-full min-h-[44px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)]"
                    >
                      {SYSTEM_FONTS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
                      {customFonts.map((f) => <option key={f.id} value={f.id}>{f.name} (Custom)</option>)}
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">Alignment</span>
                    <select
                      value={settings.titleBar.align}
                      onChange={(e) =>
                        onUpdateSettings({
                          titleBar: { ...settings.titleBar, align: e.target.value as TitleAlign },
                        })
                      }
                      className="mt-1 w-full min-h-[44px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)]"
                    >
                      <option value="left">Left</option>
                      <option value="center">Center</option>
                      <option value="right">Right</option>
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">Color</span>
                    <div className="mt-1 flex items-center gap-2">
                      <input
                        type="color"
                        value={settings.titleBar.color || '#1f1e1b'}
                        onChange={(e) =>
                          onUpdateSettings({
                            titleBar: { ...settings.titleBar, color: e.target.value },
                          })
                        }
                        className="h-11 w-12 rounded border border-[var(--nx-border)] bg-transparent p-0.5 cursor-pointer"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSettings({ titleBar: { ...settings.titleBar, color: '' } })
                        }
                        className="min-h-[44px] px-2 text-xs text-[var(--nx-text-muted)] hover:text-[var(--nx-text)] cursor-pointer"
                      >
                        Auto
                      </button>
                    </div>
                  </label>
                </div>
              </div>

              {/* Card View Customization */}
              <div className={`${cardBg} space-y-4`}>
                <h3 className="text-sm font-semibold text-[var(--nx-text)]">Cards view options</h3>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <label className="block">
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">Card size</span>
                    <select
                      value={settings.cards.size}
                      onChange={(e) =>
                        onUpdateSettings({
                          cards: {
                            ...settings.cards,
                            size: e.target.value as AppSettings['cards']['size'],
                          },
                        })
                      }
                      className="mt-1 w-full min-h-[44px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)]"
                    >
                      <option value="compact">Compact (4 col)</option>
                      <option value="medium">Medium (3 col)</option>
                      <option value="large">Large (2 col)</option>
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">Shadow</span>
                    <select
                      value={settings.cards.shadow}
                      onChange={(e) =>
                        onUpdateSettings({
                          cards: {
                            ...settings.cards,
                            shadow: e.target.value as AppSettings['cards']['shadow'],
                          },
                        })
                      }
                      className="mt-1 w-full min-h-[44px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)]"
                    >
                      <option value="none">None</option>
                      <option value="soft">Soft</option>
                      <option value="lifted">Lifted</option>
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                      Corner radius ({settings.cards.cornerRadius}px)
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={28}
                      value={settings.cards.cornerRadius}
                      onChange={(e) =>
                        onUpdateSettings({
                          cards: { ...settings.cards, cornerRadius: Number(e.target.value) },
                        })
                      }
                      className="mt-2.5 w-full accent-[var(--nx-accent)]"
                    />
                  </label>

                  <label className="block">
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                      Spacing ({settings.cards.spacing}px)
                    </span>
                    <input
                      type="range"
                      min={6}
                      max={32}
                      value={settings.cards.spacing}
                      onChange={(e) =>
                        onUpdateSettings({
                          cards: { ...settings.cards, spacing: Number(e.target.value) },
                        })
                      }
                      className="mt-2.5 w-full accent-[var(--nx-accent)]"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap gap-x-5 gap-y-2 pt-1 text-xs text-[var(--nx-text)]">
                  {(
                    [
                      ['showTitle', 'Show title'],
                      ['showDate', 'Show date'],
                      ['showPreview', 'Show preview'],
                      ['showThumbnail', 'Show thumbnail'],
                      ['useWallpaperBackground', 'Use note wallpaper'],
                    ] as const
                  ).map(([key, label]) => (
                    <label key={key} className="inline-flex min-h-[44px] items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={settings.cards[key]}
                        onChange={(e) =>
                          onUpdateSettings({
                            cards: { ...settings.cards, [key]: e.target.checked },
                          })
                        }
                        className="h-4 w-4 accent-[var(--nx-accent)] cursor-pointer"
                      />
                      {label}
                    </label>
                  ))}
                </div>
              </div>

              {/* List View Customization */}
              <div className={`${cardBg} space-y-4`}>
                <h3 className="text-sm font-semibold text-[var(--nx-text)]">List view options</h3>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <label className="block">
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">Row size</span>
                    <select
                      value={settings.list.rowDensity}
                      onChange={(e) =>
                        onUpdateSettings({
                          list: {
                            ...settings.list,
                            rowDensity: e.target.value as AppSettings['list']['rowDensity'],
                          },
                        })
                      }
                      className="mt-1 w-full min-h-[44px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)]"
                    >
                      <option value="compact">Compact</option>
                      <option value="comfortable">Comfortable</option>
                      <option value="spacious">Spacious</option>
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">Shadow</span>
                    <select
                      value={settings.list.shadow}
                      onChange={(e) =>
                        onUpdateSettings({
                          list: {
                            ...settings.list,
                            shadow: e.target.value as AppSettings['list']['shadow'],
                          },
                        })
                      }
                      className="mt-1 w-full min-h-[44px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)]"
                    >
                      <option value="none">None</option>
                      <option value="soft">Soft</option>
                      <option value="lifted">Lifted</option>
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                      Corner radius ({settings.list.cornerRadius}px)
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={24}
                      value={settings.list.cornerRadius}
                      onChange={(e) =>
                        onUpdateSettings({
                          list: { ...settings.list, cornerRadius: Number(e.target.value) },
                        })
                      }
                      className="mt-2.5 w-full accent-[var(--nx-accent)]"
                    />
                  </label>

                  <label className="block">
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                      Row spacing ({settings.list.spacing}px)
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={24}
                      value={settings.list.spacing}
                      onChange={(e) =>
                        onUpdateSettings({
                          list: { ...settings.list, spacing: Number(e.target.value) },
                        })
                      }
                      className="mt-2.5 w-full accent-[var(--nx-accent)]"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap gap-x-5 gap-y-2 pt-1 text-xs text-[var(--nx-text)]">
                  {(
                    [
                      ['showTitle', 'Show title'],
                      ['showDate', 'Show date'],
                      ['showPreview', 'Show preview'],
                      ['showThumbnail', 'Show thumbnail'],
                      ['useWallpaperBackground', 'Use note wallpaper'],
                    ] as const
                  ).map(([key, label]) => (
                    <label key={key} className="inline-flex min-h-[44px] items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={settings.list[key]}
                        onChange={(e) =>
                          onUpdateSettings({
                            list: { ...settings.list, [key]: e.target.checked },
                          })
                        }
                        className="h-4 w-4 accent-[var(--nx-accent)] cursor-pointer"
                      />
                      {label}
                    </label>
                  ))}
                </div>
              </div>

              {/* Gallery View Customization */}
              <div className={`${cardBg} space-y-4`}>
                <h3 className="text-sm font-semibold text-[var(--nx-text)]">Gallery view options</h3>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <label className="block">
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">Columns</span>
                    <select
                      value={settings.gallery.columns}
                      onChange={(e) =>
                        onUpdateSettings({
                          gallery: {
                            ...settings.gallery,
                            columns: e.target.value as AppSettings['gallery']['columns'],
                          },
                        })
                      }
                      className="mt-1 w-full min-h-[44px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)]"
                    >
                      <option value="auto">Auto (responsive)</option>
                      <option value="2">2 columns</option>
                      <option value="3">3 columns</option>
                      <option value="4">4 columns</option>
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">Tile shape</span>
                    <select
                      value={settings.gallery.aspectRatio}
                      onChange={(e) =>
                        onUpdateSettings({
                          gallery: {
                            ...settings.gallery,
                            aspectRatio: e.target.value as AppSettings['gallery']['aspectRatio'],
                          },
                        })
                      }
                      className="mt-1 w-full min-h-[44px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)]"
                    >
                      <option value="portrait">Portrait (3:4)</option>
                      <option value="tall">Tall (4:5)</option>
                      <option value="square">Square (1:1)</option>
                      <option value="landscape">Landscape (4:3)</option>
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">Image fit</span>
                    <select
                      value={settings.gallery.imageFit}
                      onChange={(e) =>
                        onUpdateSettings({
                          gallery: {
                            ...settings.gallery,
                            imageFit: e.target.value as AppSettings['gallery']['imageFit'],
                          },
                        })
                      }
                      className="mt-1 w-full min-h-[44px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)]"
                    >
                      <option value="cover">Fill tile (crop)</option>
                      <option value="contain">Fit whole image</option>
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">Caption style</span>
                    <select
                      value={settings.gallery.captionPlacement}
                      onChange={(e) =>
                        onUpdateSettings({
                          gallery: {
                            ...settings.gallery,
                            captionPlacement: e.target.value as AppSettings['gallery']['captionPlacement'],
                          },
                        })
                      }
                      className="mt-1 w-full min-h-[44px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)]"
                    >
                      <option value="overlay">Overlay on image</option>
                      <option value="below">Below tile</option>
                      <option value="none">Minimal (none)</option>
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">Shadow</span>
                    <select
                      value={settings.gallery.shadow}
                      onChange={(e) =>
                        onUpdateSettings({
                          gallery: {
                            ...settings.gallery,
                            shadow: e.target.value as AppSettings['gallery']['shadow'],
                          },
                        })
                      }
                      className="mt-1 w-full min-h-[44px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)]"
                    >
                      <option value="none">None</option>
                      <option value="soft">Soft</option>
                      <option value="lifted">Lifted</option>
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                      Corner radius ({settings.gallery.cornerRadius}px)
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={28}
                      value={settings.gallery.cornerRadius}
                      onChange={(e) =>
                        onUpdateSettings({
                          gallery: { ...settings.gallery, cornerRadius: Number(e.target.value) },
                        })
                      }
                      className="mt-2.5 w-full accent-[var(--nx-accent)]"
                    />
                  </label>

                  <label className="block sm:col-span-2">
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                      Spacing ({settings.gallery.spacing}px)
                    </span>
                    <input
                      type="range"
                      min={4}
                      max={28}
                      value={settings.gallery.spacing}
                      onChange={(e) =>
                        onUpdateSettings({
                          gallery: { ...settings.gallery, spacing: Number(e.target.value) },
                        })
                      }
                      className="mt-2.5 w-full accent-[var(--nx-accent)]"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap gap-x-5 gap-y-2 pt-1 text-xs text-[var(--nx-text)]">
                  {(
                    [
                      ['showDate', 'Show date'],
                      ['showPreview', 'Show preview'],
                      ['useWallpaperBackground', 'Use note wallpaper'],
                    ] as const
                  ).map(([key, label]) => (
                    <label key={key} className="inline-flex min-h-[44px] items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={settings.gallery[key]}
                        onChange={(e) =>
                          onUpdateSettings({
                            gallery: { ...settings.gallery, [key]: e.target.checked },
                          })
                        }
                        className="h-4 w-4 accent-[var(--nx-accent)] cursor-pointer"
                      />
                      {label}
                    </label>
                  ))}
                </div>
              </div>
            </section>
          )}

          {section === 'reading' && (() => {
            const rg: ReadingGesturesConfig =
              settings.readingGestures ?? DEFAULT_READING_GESTURES;
            const rt: ReaderTypographyConfig =
              settings.readerTypography ?? DEFAULT_READER_TYPOGRAPHY;
            const sa: ScrollAnimationConfig =
              settings.scrollAnimation ?? DEFAULT_SCROLL_ANIMATION;
            const updateRG = (patch: Partial<ReadingGesturesConfig>) =>
              onUpdateSettings({ readingGestures: { ...rg, ...patch } });
            const updateRT = (patch: Partial<ReaderTypographyConfig>) =>
              onUpdateSettings({ readerTypography: { ...rt, ...patch } });
            const updateSA = (patch: Partial<ScrollAnimationConfig>) =>
              onUpdateSettings({ scrollAnimation: { ...sa, ...patch } });
            const actionKeys = Object.keys(
              READING_GESTURE_ACTION_META,
            ) as ReadingGestureActionId[];
            const sensLabel =
              rg.sensitivity <= 0.7
                ? 'Gentle'
                : rg.sensitivity >= 1.3
                  ? 'Firm'
                  : 'Balanced';
            const previewFont =
              rt.fontOverride === 'serif'
                ? 'Georgia, "Iowan Old Style", serif'
                : rt.fontOverride === 'mono'
                  ? 'ui-monospace, Menlo, monospace'
                  : rt.fontOverride === 'sans'
                    ? 'ui-sans-serif, system-ui, sans-serif'
                    : 'var(--nx-font-body)';

            return (
              <section key="reading" className="nx-tab-enter space-y-5">
                <div>
                  <h2 className="text-base font-semibold text-[var(--nx-text)]">
                    Reading mode
                  </h2>
                  <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
                    Customize reading typography, swipe &amp; pinch navigation gestures, and reading behavior in one place.
                  </p>
                </div>

                {/* Opening mode & Progress */}
                <div className={`${cardBg} grid grid-cols-1 gap-4 sm:grid-cols-2`}>
                  <label className="block">
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                      Default note opening mode
                    </span>
                    <select
                      value={settings.defaultNoteMode}
                      onChange={(e) =>
                        onUpdateSettings({ defaultNoteMode: e.target.value as NoteOpenMode })
                      }
                      className="mt-1 w-full min-h-[44px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)]"
                    >
                      <option value="read-non-empty">Reading mode when non-empty</option>
                      <option value="always-edit">Always Edit mode</option>
                    </select>
                  </label>

                  <div className="flex flex-col justify-center gap-1">
                    <label className="inline-flex min-h-[38px] items-center gap-2 text-xs text-[var(--nx-text)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={sa.progressBar}
                        onChange={(e) => updateSA({ progressBar: e.target.checked })}
                        className="h-4 w-4 accent-[var(--nx-accent)] cursor-pointer"
                      />
                      <span>Show reading progress hairline along top edge</span>
                    </label>
                    <label className="inline-flex min-h-[38px] items-center gap-2 text-xs text-[var(--nx-text)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={sa.smoothScroll}
                        onChange={(e) => updateSA({ smoothScroll: e.target.checked })}
                        className="h-4 w-4 accent-[var(--nx-accent)] cursor-pointer"
                      />
                      <span>Smooth scrolling inside notes</span>
                    </label>
                  </div>
                </div>

                {/* Reading Typography Defaults + Live Preview */}
                <div className={`${cardBg} space-y-4`}>
                  <div>
                    <h3 className="text-sm font-semibold text-[var(--nx-text)]">
                      Typography &amp; page measure
                    </h3>
                    <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
                      Applies automatically whenever you read a note.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <label className="block">
                      <span className="flex items-center justify-between text-xs font-medium text-[var(--nx-text-muted)] tabular-nums">
                        <span>Line height</span>
                        <span className="font-mono text-[var(--nx-text)]">
                          {rt.lineHeight.toFixed(2)}
                        </span>
                      </span>
                      <input
                        type="range"
                        min={1.35}
                        max={2.0}
                        step={0.05}
                        value={rt.lineHeight}
                        onChange={(e) => updateRT({ lineHeight: Number(e.target.value) })}
                        className="mt-2 w-full accent-[var(--nx-accent)]"
                      />
                    </label>

                    <label className="block">
                      <span className="flex items-center justify-between text-xs font-medium text-[var(--nx-text-muted)] tabular-nums">
                        <span>Letter spacing</span>
                        <span className="font-mono text-[var(--nx-text)]">
                          {rt.letterSpacing.toFixed(2)}em
                        </span>
                      </span>
                      <input
                        type="range"
                        min={-0.02}
                        max={0.06}
                        step={0.01}
                        value={rt.letterSpacing}
                        onChange={(e) => updateRT({ letterSpacing: Number(e.target.value) })}
                        className="mt-2 w-full accent-[var(--nx-accent)]"
                      />
                    </label>

                    <div>
                      <span className="block text-xs font-medium text-[var(--nx-text-muted)]">
                        Column width
                      </span>
                      <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                        {(['narrow', 'balanced', 'wide'] as const).map((w) => (
                          <button
                            key={w}
                            type="button"
                            onClick={() => {
                              triggerHaptic('tap');
                              void updateRT({ pageWidth: w });
                            }}
                            aria-pressed={rt.pageWidth === w}
                            className={`nx-press min-h-[40px] rounded-md border text-xs font-medium capitalize cursor-pointer ${
                              rt.pageWidth === w
                                ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                                : 'border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)]'
                            }`}
                          >
                            {w}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <span className="block text-xs font-medium text-[var(--nx-text-muted)]">
                        Reader font face
                      </span>
                      <div className="mt-1.5 grid grid-cols-4 gap-1.5">
                        {(['theme', 'sans', 'serif', 'mono'] as const).map((f) => (
                          <button
                            key={f}
                            type="button"
                            onClick={() => {
                              triggerHaptic('tap');
                              void updateRT({ fontOverride: f });
                            }}
                            aria-pressed={rt.fontOverride === f}
                            className={`nx-press min-h-[40px] rounded-md border text-xs font-medium capitalize cursor-pointer ${
                              rt.fontOverride === f
                                ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                                : 'border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)]'
                            }`}
                          >
                            {f}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)]/70 p-4">
                    <div
                      className="mx-auto text-sm text-[var(--nx-text)]"
                      style={{
                        fontFamily: previewFont,
                        lineHeight: rt.lineHeight,
                        letterSpacing: `${rt.letterSpacing}em`,
                        maxWidth:
                          rt.pageWidth === 'narrow'
                            ? '46ch'
                            : rt.pageWidth === 'wide'
                              ? '100%'
                              : '60ch',
                      }}
                    >
                      A calm page lets ideas settle cleanly. Adjust spacing, width, and reader typeface above until long notes feel effortless on your eyes.
                    </div>
                  </div>
                </div>

                {/* Reading Mode Customizable Gestures */}
                <div className={`${cardBg} space-y-4`}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-semibold text-[var(--nx-text)]">
                        Reading mode gestures
                      </h3>
                      <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
                        Remap swipe left, swipe right, and two-finger pinch actions while reading notes.
                      </p>
                    </div>
                    <label className="inline-flex min-h-[44px] shrink-0 items-center gap-2 text-xs font-medium text-[var(--nx-text)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={rg.enabled}
                        onChange={(e) => updateRG({ enabled: e.target.checked })}
                        className="h-4 w-4 accent-[var(--nx-accent)] cursor-pointer"
                      />
                      <span>{rg.enabled ? 'Enabled' : 'Disabled'}</span>
                    </label>
                  </div>

                  <div className={`space-y-3 ${rg.enabled ? '' : 'opacity-50 pointer-events-none'}`}>
                    {(
                      [
                        {
                          key: 'swipeLeft',
                          title: 'Swipe left',
                          hint: 'Drag across the note to the left',
                          binding: rg.swipeLeft,
                        },
                        {
                          key: 'swipeRight',
                          title: 'Swipe right',
                          hint: 'Drag across the note to the right',
                          binding: rg.swipeRight,
                        },
                        {
                          key: 'pinch',
                          title: 'Two-finger pinch',
                          hint: 'Pinch in or spread out with two fingers',
                          binding: rg.pinch,
                        },
                      ] as const
                    ).map((row) => (
                      <div
                        key={row.key}
                        className="flex flex-col gap-2 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)]/50 p-3 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[var(--nx-text)]">
                            {row.title}
                          </div>
                          <div className="text-[11px] text-[var(--nx-text-muted)]">
                            {row.hint}
                          </div>
                        </div>
                        <div className="flex items-center gap-2.5 sm:shrink-0">
                          <label className="inline-flex min-h-[38px] items-center gap-1.5 text-xs text-[var(--nx-text)] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={row.binding.enabled}
                              onChange={(e) =>
                                updateRG({
                                  [row.key]: { ...row.binding, enabled: e.target.checked },
                                })
                              }
                              className="h-4 w-4 accent-[var(--nx-accent)] cursor-pointer"
                            />
                            <span>On</span>
                          </label>
                          <select
                            aria-label={`${row.title} action`}
                            value={row.binding.action}
                            disabled={!row.binding.enabled}
                            onChange={(e) =>
                              updateRG({
                                [row.key]: {
                                  ...row.binding,
                                  action: e.target.value as ReadingGestureActionId,
                                },
                              })
                            }
                            className="min-h-[40px] min-w-[160px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-surface)] px-2.5 text-xs text-[var(--nx-text)] disabled:opacity-50"
                          >
                            {actionKeys.map((aid) => (
                              <option key={aid} value={aid}>
                                {READING_GESTURE_ACTION_META[aid].label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    ))}

                    <div className="grid grid-cols-1 gap-4 pt-1 sm:grid-cols-2">
                      <label className="block">
                        <span className="flex items-center justify-between text-xs font-medium text-[var(--nx-text-muted)] tabular-nums">
                          <span>Gesture sensitivity</span>
                          <span className="font-mono text-[var(--nx-text)]">
                            {sensLabel} · {rg.sensitivity.toFixed(1)}×
                          </span>
                        </span>
                        <input
                          type="range"
                          min={0.4}
                          max={1.6}
                          step={0.1}
                          value={rg.sensitivity}
                          onChange={(e) =>
                            updateRG({ sensitivity: Number(e.target.value) })
                          }
                          className="mt-2.5 w-full accent-[var(--nx-accent)]"
                        />
                        <div className="mt-1 flex justify-between text-[11px] text-[var(--nx-text-muted)]">
                          <span>Easier trigger</span>
                          <span>More deliberate</span>
                        </div>
                      </label>

                      <label className="inline-flex min-h-[44px] items-center gap-2 self-center text-xs text-[var(--nx-text)] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={rg.showHints}
                          onChange={(e) => updateRG({ showHints: e.target.checked })}
                          className="h-4 w-4 accent-[var(--nx-accent)] cursor-pointer"
                        />
                        <span>Show swipe &amp; pinch edge indicator while gesturing</span>
                      </label>
                    </div>
                  </div>
                </div>
              </section>
            );
          })()}

          {section === 'editor' && (
            <section key="editor" className="nx-tab-enter space-y-4">
              <h2 className="text-base font-semibold text-[var(--nx-text)]">Editor</h2>
              <div className={`${cardBg} grid grid-cols-1 gap-4 sm:grid-cols-2`}>
                <label className="block">
                  <span className="text-xs font-medium text-[var(--nx-text-muted)]">Editor font</span>
                  <select
                    value={settings.editorFont}
                    onChange={(e) => onUpdateSettings({ editorFont: e.target.value })}
                    className="mt-1 w-full min-h-[44px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-sm text-[var(--nx-text)]"
                  >
                    {SYSTEM_FONTS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
                    {customFonts.map((f) => <option key={f.id} value={f.id}>{f.name} (Custom)</option>)}
                  </select>
                </label>

                <label className="block">
                  <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                    Text size ({settings.editorFontSize}px)
                  </span>
                  <input
                    type="range"
                    min={13}
                    max={24}
                    value={settings.editorFontSize}
                    onChange={(e) => onUpdateSettings({ editorFontSize: Number(e.target.value) })}
                    className="mt-3 w-full accent-[var(--nx-accent)]"
                  />
                </label>
              </div>
              <div className={`${cardBg} flex items-center justify-between gap-4`}>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[var(--nx-text)]">
                    Keep keyboard always visible
                  </div>
                  <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
                    Prevents toolbar formatting buttons from dismissing your on-screen keyboard while typing in Edit mode.
                  </p>
                </div>
                <label className="inline-flex min-h-[44px] shrink-0 items-center gap-2 text-xs font-medium text-[var(--nx-text)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(settings.keepKeyboardOpen)}
                    onChange={(e) => onUpdateSettings({ keepKeyboardOpen: e.target.checked })}
                    className="h-4 w-4 accent-[var(--nx-accent)] cursor-pointer"
                  />
                  <span>{settings.keepKeyboardOpen ? 'On' : 'Off'}</span>
                </label>
              </div>
              <p className="text-xs text-[var(--nx-text-muted)] leading-relaxed">
                Notes autosave to IndexedDB ~500 ms after your last edit. Use Ctrl+Z and Ctrl+Y (or Ctrl+Shift+Z) for grouped undo and redo.
              </p>
            </section>
          )}

          {section === 'daily' && (
            <section key="daily" className="nx-tab-enter space-y-4">
              <h2 className="text-base font-semibold text-[var(--nx-text)]">Daily notes</h2>
              <div className={`${cardBg} space-y-4`}>
                <div className="space-y-2">
                  <span className="text-xs font-medium text-[var(--nx-text-muted)]">Mode</span>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => onUpdateSettings({ dailyMode: 'box' })}
                      className={`rounded-[var(--nx-radius)] border p-3.5 text-left cursor-pointer nx-transition ${
                        settings.dailyMode === 'box'
                          ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)]'
                          : 'border-[var(--nx-border)] bg-[var(--nx-bg)]'
                      }`}
                    >
                      <div className="text-sm font-semibold text-[var(--nx-text)]">Daily box mode</div>
                      <div className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
                        One note called “Daily Log” with a new dated box each day.
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => onUpdateSettings({ dailyMode: 'note' })}
                      className={`rounded-[var(--nx-radius)] border p-3.5 text-left cursor-pointer nx-transition ${
                        settings.dailyMode === 'note'
                          ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)]'
                          : 'border-[var(--nx-border)] bg-[var(--nx-bg)]'
                      }`}
                    >
                      <div className="text-sm font-semibold text-[var(--nx-text)]">Daily note mode</div>
                      <div className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
                        Separate note per day, grouped by month on the home screen.
                      </div>
                    </button>
                  </div>
                </div>

                {settings.dailyMode === 'box' && (
                  <label className="block max-w-xs">
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                      Daily Log box order
                    </span>
                    <select
                      value={settings.dailyBoxOrder}
                      onChange={(e) => {
                        const order = e.target.value as 'newest' | 'oldest';
                        onDailyOrderChange(order);
                      }}
                      className="mt-1 w-full min-h-[44px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-sm text-[var(--nx-text)]"
                    >
                      <option value="newest">Newest day first</option>
                      <option value="oldest">Oldest day first</option>
                    </select>
                  </label>
                )}

                <label className="flex items-center justify-between gap-3 pt-1 cursor-pointer">
                  <div>
                    <div className="text-sm font-medium text-[var(--nx-text)]">
                      Create today’s entry automatically on launch
                    </div>
                    <div className="text-xs text-[var(--nx-text-muted)]">
                      When off, today’s entry is created when you tap Daily.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.dailyAutoCreate}
                    onChange={(e) => onUpdateSettings({ dailyAutoCreate: e.target.checked })}
                    className="h-5 w-5 accent-[var(--nx-accent)] cursor-pointer"
                  />
                </label>
              </div>
            </section>
          )}

          {section === 'toolbar' && (
            <section key="toolbar" className="nx-tab-enter space-y-4">
              <h2 className="text-base font-semibold text-[var(--nx-text)]">Toolbar customization</h2>
              <ToolbarCustomizer
                homeConfig={settings.toolbarHome}
                editorConfig={settings.toolbarEditor}
                addonLayouts={toolbarLayouts}
                homePosition={settings.homeToolbarPosition ?? 'top'}
                onChangeHomePosition={(homeToolbarPosition) =>
                  onUpdateSettings({ homeToolbarPosition })
                }
                onChangeHome={(toolbarHome) => onUpdateSettings({ toolbarHome })}
                onChangeEditor={(toolbarEditor) => onUpdateSettings({ toolbarEditor })}
              />
            </section>
          )}

          {section === 'quotes' && (
            <section key="quotes" className="nx-tab-enter space-y-4">
              <h2 className="text-base font-semibold text-[var(--nx-text)]">Quotes</h2>
              <QuoteManager
                quotes={quotes}
                settings={settings.quotes}
                onUpdateSettings={(nextQuotes) => onUpdateSettings({ quotes: nextQuotes })}
                onSaveQuote={onSaveQuote}
                onDeleteQuote={onDeleteQuote}
              />
            </section>
          )}

          {section === 'animations' && (
            <section key="animations" className="nx-tab-enter space-y-5">
              <div>
                <h2 className="text-base font-semibold text-[var(--nx-text)]">Animations &amp; Motion</h2>
                <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
                  Applies across page transitions, note cards, popovers, accordions, and buttons.
                </p>
              </div>

              <div className={`${cardBg} flex items-center justify-between gap-4`}>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[var(--nx-text)]">
                    Performance mode
                  </div>
                  <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
                    Flattens card glass blurs, pauses ambient wallpaper animations, and simplifies card reveals for smoother scrolling on any device.
                  </p>
                </div>
                <label className="inline-flex min-h-[44px] shrink-0 items-center gap-2 text-xs font-medium text-[var(--nx-text)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(settings.performanceMode)}
                    onChange={(e) => onUpdateSettings({ performanceMode: e.target.checked })}
                    className="h-4 w-4 accent-[var(--nx-accent)] cursor-pointer"
                  />
                  <span>{settings.performanceMode ? 'On' : 'Off'}</span>
                </label>
              </div>

              {/* Scroll Animations Gallery */}
              {(() => {
                const sa: ScrollAnimationConfig =
                  settings.scrollAnimation ?? DEFAULT_SCROLL_ANIMATION;
                const updateSA = (patch: Partial<ScrollAnimationConfig>) =>
                  onUpdateSettings({ scrollAnimation: { ...sa, ...patch } });

                return (
                  <div className={`${cardBg} space-y-4`}>
                    <div>
                      <h3 className="text-sm font-semibold text-[var(--nx-text)]">
                        Scroll animations (Home &amp; notes)
                      </h3>
                      <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
                        Choose how cards and note blocks animate smoothly as you scroll.
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
                      {SCROLL_ANIMATION_META.map((opt) => {
                        const active = sa.style === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() => {
                              triggerHaptic('tap');
                              void updateSA({ style: opt.id });
                            }}
                            className={`nx-press min-h-[54px] rounded-[var(--nx-radius)] border px-3 py-2 text-left cursor-pointer ${
                              active
                                ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                                : 'border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)]'
                            }`}
                          >
                            <div className="text-xs font-semibold truncate">{opt.label}</div>
                            <div className="mt-0.5 line-clamp-1 text-[11px] text-[var(--nx-text-muted)]">
                              {opt.desc}
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    <div className="grid grid-cols-1 gap-4 pt-1 sm:grid-cols-2">
                      <label className="block">
                        <span className="flex items-center justify-between text-xs font-medium text-[var(--nx-text-muted)] tabular-nums">
                          <span>Scroll motion intensity</span>
                          <span className="font-mono text-[var(--nx-text)]">
                            {sa.intensity.toFixed(1)}×
                          </span>
                        </span>
                        <input
                          type="range"
                          min={0.4}
                          max={1.6}
                          step={0.1}
                          value={sa.intensity}
                          onChange={(e) => updateSA({ intensity: Number(e.target.value) })}
                          className="mt-2.5 w-full accent-[var(--nx-accent)]"
                        />
                      </label>

                      <div className="flex flex-col gap-1">
                        <label className="inline-flex min-h-[36px] items-center gap-2 text-xs text-[var(--nx-text)] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={sa.smoothScroll}
                            onChange={(e) => updateSA({ smoothScroll: e.target.checked })}
                            className="h-4 w-4 accent-[var(--nx-accent)] cursor-pointer"
                          />
                          <span>Smooth scrolling</span>
                        </label>
                        <label className="inline-flex min-h-[36px] items-center gap-2 text-xs text-[var(--nx-text)] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={sa.repeat}
                            onChange={(e) => updateSA({ repeat: e.target.checked })}
                            className="h-4 w-4 accent-[var(--nx-accent)] cursor-pointer"
                          />
                          <span>Replay animation when scrolling back</span>
                        </label>
                        <label className="inline-flex min-h-[36px] items-center gap-2 text-xs text-[var(--nx-text)] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={sa.progressBar}
                            onChange={(e) => updateSA({ progressBar: e.target.checked })}
                            className="h-4 w-4 accent-[var(--nx-accent)] cursor-pointer"
                          />
                          <span>Show top reading progress hairline</span>
                        </label>
                      </div>
                    </div>
                  </div>
                );
              })()}

              <div className={`${cardBg} space-y-5`}>
                <div>
                  <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                    Animation style
                  </span>
                  <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {(
                      [
                        { id: 'fade-lift', label: 'Fade & Lift', desc: 'Crisp upward settle' },
                        { id: 'scale-pop', label: 'Scale & Pop', desc: 'Centered zoom bloom' },
                        { id: 'slide-up', label: 'Slide Up', desc: 'Pronounced travel' },
                        { id: 'spring-bounce', label: 'Spring Bounce', desc: 'Elastic overshoot' },
                        { id: 'blur-in', label: 'Blur Dissolve', desc: 'Soft optical focus' },
                        { id: 'glide-left', label: 'Glide Lateral', desc: 'Sleek side slide' },
                        { id: 'flip-in', label: 'Editorial Tilt', desc: '3D perspective lift' },
                        { id: 'zoom-fade', label: 'Zoom Fade', desc: 'Subtle depth pull-in' },
                        { id: 'slide-down', label: 'Drop Curtain', desc: 'Calm top-down reveal' },
                        { id: 'ribbon-sweep', label: 'Ribbon Sweep', desc: 'Clean clip-path wipe' },
                        { id: 'drift-up', label: 'Soft Drift', desc: 'Whisper-gentle rise' },
                        { id: 'gentle', label: 'Gentle Fade', desc: 'Opacity dissolve' },
                        { id: 'none', label: 'Off', desc: 'Instant snaps' },
                      ] as { id: AnimationPresetStyle; label: string; desc: string }[]
                    ).map((opt) => {
                      const active = (settings.animation.style ?? 'blur-in') === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => {
                            void onUpdateSettings({
                              animation: { ...settings.animation, style: opt.id },
                            });
                            setAnimPreviewKey((k) => k + 1);
                          }}
                          className={`nx-press min-h-[50px] rounded-[var(--nx-radius)] border px-3 py-2 text-left cursor-pointer ${
                            active
                              ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                              : 'border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)]'
                          }`}
                        >
                          <div className="text-xs font-semibold">{opt.label}</div>
                          <div className="mt-0.5 line-clamp-1 text-[11px] text-[var(--nx-text-muted)]">
                            {opt.desc}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <label className="block">
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">Speed preset</span>
                    <select
                      value={settings.animation.speed}
                      onChange={(e) => {
                        void onUpdateSettings({
                          animation: {
                            ...settings.animation,
                            speed: e.target.value as AnimationSpeed,
                            customDurationMs: undefined,
                          },
                        });
                        setAnimPreviewKey((k) => k + 1);
                      }}
                      className="mt-1 w-full min-h-[44px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-sm text-[var(--nx-text)]"
                    >
                      <option value="ultra-slow">Ultra slow (600ms)</option>
                      <option value="slow">Slow (420ms)</option>
                      <option value="normal">Normal (260ms)</option>
                      <option value="fast">Fast (150ms)</option>
                      <option value="snappiest">Snappiest (95ms)</option>
                      <option value="off">Off (0ms)</option>
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">Easing curve</span>
                    <select
                      value={settings.animation.easing}
                      onChange={(e) => {
                        void onUpdateSettings({
                          animation: {
                            ...settings.animation,
                            easing: e.target.value as AnimationEasing,
                          },
                        });
                        setAnimPreviewKey((k) => k + 1);
                      }}
                      className="mt-1 w-full min-h-[44px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-sm text-[var(--nx-text)]"
                    >
                      <option value="ease-out">Calm ease-out</option>
                      <option value="smooth">Smooth ease-in-out</option>
                      <option value="snappy">Snappy</option>
                      <option value="spring">Spring overshoot</option>
                      <option value="decelerate">Sharp decelerate</option>
                      <option value="linear">Linear</option>
                    </select>
                  </label>

                  <label className="block">
                    <span className="flex items-center justify-between text-xs font-medium text-[var(--nx-text-muted)] tabular-nums">
                      <span>Custom duration</span>
                      <span className="font-mono text-[var(--nx-text)]">
                        {settings.animation.customDurationMs ??
                          ANIMATION_DURATION_MS[settings.animation.speed]}
                        ms
                      </span>
                    </span>
                    <input
                      type="range"
                      min={80}
                      max={700}
                      step={10}
                      value={
                        settings.animation.customDurationMs ??
                        (ANIMATION_DURATION_MS[settings.animation.speed] || 260)
                      }
                      onChange={(e) =>
                        onUpdateSettings({
                          animation: {
                            ...settings.animation,
                            speed:
                              settings.animation.speed === 'off'
                                ? 'normal'
                                : settings.animation.speed,
                            customDurationMs: Number(e.target.value),
                          },
                        })
                      }
                      className="mt-2.5 w-full accent-[var(--nx-accent)]"
                    />
                  </label>

                  <label className="block">
                    <span className="flex items-center justify-between text-xs font-medium text-[var(--nx-text-muted)] tabular-nums">
                      <span>Motion intensity (distance &amp; pop)</span>
                      <span className="font-mono text-[var(--nx-text)]">
                        {(settings.animation.intensity ?? 1).toFixed(1)}×
                      </span>
                    </span>
                    <input
                      type="range"
                      min={0.4}
                      max={1.8}
                      step={0.1}
                      value={settings.animation.intensity ?? 1}
                      onChange={(e) =>
                        onUpdateSettings({
                          animation: {
                            ...settings.animation,
                            intensity: Number(e.target.value),
                          },
                        })
                      }
                      className="mt-2.5 w-full accent-[var(--nx-accent)]"
                    />
                  </label>
                </div>

                <div className="space-y-3 border-t border-[var(--nx-border)] pt-3">
                  <label className="flex min-h-[44px] items-center justify-between gap-3 cursor-pointer">
                    <div>
                      <div className="text-sm font-medium text-[var(--nx-text)]">
                        Staggered card &amp; note entrances
                      </div>
                      <div className="text-xs text-[var(--nx-text-muted)]">
                        Cascades home cards and grid tiles smoothly in sequence.
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={settings.animation.staggerCards !== false}
                      onChange={(e) =>
                        onUpdateSettings({
                          animation: { ...settings.animation, staggerCards: e.target.checked },
                        })
                      }
                      className="h-5 w-5 accent-[var(--nx-accent)] cursor-pointer"
                    />
                  </label>

                  <label className="flex min-h-[44px] items-center justify-between gap-3 cursor-pointer">
                    <div>
                      <div className="text-sm font-medium text-[var(--nx-text)]">
                        Tactile press &amp; hover motion
                      </div>
                      <div className="text-xs text-[var(--nx-text-muted)]">
                        Subtle press feedback on buttons and lift on cards across the app.
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={settings.animation.interactiveMotion !== false}
                      onChange={(e) =>
                        onUpdateSettings({
                          animation: { ...settings.animation, interactiveMotion: e.target.checked },
                        })
                      }
                      className="h-5 w-5 accent-[var(--nx-accent)] cursor-pointer"
                    />
                  </label>

                  <label className="flex min-h-[44px] items-center justify-between gap-3 cursor-pointer">
                    <div>
                      <div className="text-sm font-medium text-[var(--nx-text)]">
                        Respect system reduced-motion preference
                      </div>
                      <div className="text-xs text-[var(--nx-text-muted)]">
                        Disables motion automatically when your device prefers reduced motion.
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={settings.animation.respectReducedMotion}
                      onChange={(e) =>
                        onUpdateSettings({
                          animation: {
                            ...settings.animation,
                            respectReducedMotion: e.target.checked,
                          },
                        })
                      }
                      className="h-5 w-5 accent-[var(--nx-accent)] cursor-pointer"
                    />
                  </label>
                </div>
              </div>

              {/* Tactile Haptics Engine */}
              <div className={`${cardBg} space-y-4`}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-[var(--nx-text)]">Tactile Haptics</h3>
                    <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
                      Calibrated physical pulses on Android and supported devices for taps, grid snaps, and confirmations.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      configureHaptics(
                        settings.hapticsEnabled ?? true,
                        settings.hapticStrength ?? 'medium',
                      );
                      triggerHaptic('snap');
                    }}
                    className="nx-press inline-flex min-h-[38px] items-center gap-1.5 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-xs font-medium text-[var(--nx-text)] hover:border-[var(--nx-accent)] cursor-pointer"
                  >
                    <Zap className="h-3.5 w-3.5 text-[var(--nx-accent)]" aria-hidden="true" />
                    <span>Test haptic</span>
                  </button>
                </div>

                <label className="flex min-h-[44px] items-center justify-between gap-3 cursor-pointer">
                  <div>
                    <div className="text-sm font-medium text-[var(--nx-text)]">Enable tactile haptics</div>
                    <div className="text-xs text-[var(--nx-text-muted)]">
                      Automatically falls back safely when unsupported.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.hapticsEnabled ?? true}
                    onChange={(e) => {
                      const nextEnabled = e.target.checked;
                      configureHaptics(nextEnabled, settings.hapticStrength ?? 'medium');
                      if (nextEnabled) triggerHaptic('tap');
                      void onUpdateSettings({ hapticsEnabled: nextEnabled });
                    }}
                    className="h-5 w-5 accent-[var(--nx-accent)] cursor-pointer"
                  />
                </label>

                <div>
                  <span className="text-xs font-medium text-[var(--nx-text-muted)]">Pulse strength</span>
                  <div className="mt-1.5 grid grid-cols-3 gap-2">
                    {(['light', 'medium', 'crisp'] as HapticStrength[]).map((strength) => {
                      const active = (settings.hapticStrength ?? 'medium') === strength;
                      return (
                        <button
                          key={strength}
                          type="button"
                          aria-pressed={active}
                          disabled={settings.hapticsEnabled === false}
                          onClick={() => {
                            configureHaptics(settings.hapticsEnabled ?? true, strength);
                            triggerHaptic('snap');
                            void onUpdateSettings({ hapticStrength: strength });
                          }}
                          className={`nx-press min-h-[42px] rounded-[var(--nx-radius)] border text-xs font-medium capitalize disabled:opacity-45 cursor-pointer ${
                            active
                              ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                              : 'border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)]'
                          }`}
                        >
                          {strength}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Live Whole-App Animation Preview */}
              <div className={`${cardBg} space-y-3`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--nx-text)]">
                    Live motion preview
                  </span>
                  <button
                    type="button"
                    onClick={() => setAnimPreviewKey((k) => k + 1)}
                    className="nx-press inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-xs font-medium text-[var(--nx-text)] hover:border-[var(--nx-accent)] cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    Replay preview
                  </button>
                </div>
                <div key={animPreviewKey} className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {[0, 1, 2].map((idx) => (
                    <div
                      key={idx}
                      className="nx-item-enter nx-press rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] p-3"
                      style={{ animationDelay: `${idx * 45}ms` }}
                    >
                      <div className="text-xs font-semibold text-[var(--nx-text)]">
                        Card {idx + 1}
                      </div>
                      <div className="mt-0.5 text-[11px] text-[var(--nx-text-muted)] tabular-nums">
                        {settings.animation.style ?? 'blur-in'} ·{' '}
                        {settings.animation.customDurationMs ??
                          ANIMATION_DURATION_MS[settings.animation.speed]}
                        ms
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          )}

          {section === 'fonts' && (
            <section key="fonts" className="nx-tab-enter space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-[var(--nx-text)]">Custom fonts</h2>
                  <p className="text-xs text-[var(--nx-text-muted)]">
                    Import <code className="font-mono">.ttf</code> or <code className="font-mono">.woff2</code> files stored locally in IndexedDB and loaded via the FontFace API.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => fontInputRef.current?.click()}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--nx-radius)] bg-[var(--nx-accent)] px-4 py-2 text-sm font-medium text-[var(--nx-accent-contrast)] cursor-pointer"
                >
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  Import font
                </button>
                <input ref={fontInputRef} type="file" accept=".ttf,.woff2" className="hidden" onChange={handleFontUpload} />
              </div>

              {fontError && <p className="text-xs text-red-600" role="alert">{fontError}</p>}
              {fontMessage && <p className="text-xs text-[var(--nx-accent)]">{fontMessage}</p>}

              {customFonts.length === 0 ? (
                <div className="rounded-[var(--nx-radius)] border border-dashed border-[var(--nx-border)] p-8 text-center text-sm text-[var(--nx-text-muted)]">
                  No custom fonts imported yet. Local system fonts are active by default with zero network calls.
                </div>
              ) : (
                <ul className="divide-y divide-[var(--nx-border)] rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)]">
                  {customFonts.map((f) => (
                    <li key={f.id} className="flex items-center justify-between gap-3 p-4">
                      <div>
                        <div className="text-base text-[var(--nx-text)]" style={{ fontFamily: `"${f.id}"` }}>
                          {f.name}
                        </div>
                        <div className="text-xs text-[var(--nx-text-muted)]">
                          {f.format.toUpperCase()} · {Math.round(f.blob.size / 1024)} KB
                          {f.addonId ? ' · Addon' : ''}
                        </div>
                      </div>
                      {!f.addonId && (
                        <button
                          type="button"
                          onClick={() => handleDeleteFont(f.id)}
                          aria-label={`Delete ${f.name}`}
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-md text-[var(--nx-text-muted)] hover:bg-red-50 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {section === 'music' && (
            <section key="music" className="nx-tab-enter space-y-4">
              <div>
                <h2 className="text-base font-semibold text-[var(--nx-text)]">Music &amp; Lyrics</h2>
                <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
                  Built-in offline audio player with folder import, embedded lyrics, customizable buttons, presets, progress bar styles, swipe gestures, and optional external Android media bridge.
                </p>
              </div>
              {musicCacheMsg && (
                <div className="rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] px-3 py-2 text-xs text-[var(--nx-accent)]">
                  {musicCacheMsg}
                </div>
              )}
              <div
                className="rounded-[var(--nx-radius)] border p-4"
                style={{
                  backgroundColor: musicPalette.bg,
                  borderColor: musicPalette.border,
                  color: musicPalette.text,
                }}
              >
                <MusicSettingsPanel
                  standalone
                  settings={musicSettings}
                  palette={musicPalette}
                  onUpdate={handleUpdateMusicSettings}
                  onReset={handleResetMusicSettings}
                  onClearCachedAudio={handleClearMusicCache}
                />
              </div>
            </section>
          )}

          {section === 'extensions' && (
            <section key="extensions" className="nx-tab-enter space-y-4">
              <h2 className="text-base font-semibold text-[var(--nx-text)]">Extensions</h2>
              <div className={cardBg}>
                <AddonsPanel
                  addons={addons}
                  activeTheme={activeTheme}
                  onToggleAddon={onToggleAddon}
                  onAddonsChanged={onDataChanged}
                />
              </div>
            </section>
          )}

          {section === 'data' && (
            <section key="data" className="nx-tab-enter space-y-6">
              <h2 className="text-base font-semibold text-[var(--nx-text)]">Security, install &amp; backups</h2>

              {/* Private PIN Vault */}
              <div className={`${cardBg} space-y-4`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--nx-radius)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]">
                      {settings.pinHash && settings.pinSalt ? (
                        <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                      ) : (
                        <Lock className="h-5 w-5" aria-hidden="true" />
                      )}
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-[var(--nx-text)]">Private PIN Vault</h3>
                      <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
                        {settings.pinHash && settings.pinSalt
                          ? 'PIN protection is active locally using salted SHA-256 hashing.'
                          : 'Set an offline PIN to lock individual notes and mask their previews on Home.'}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {onOpenPinSetup && (
                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic('tap');
                          onOpenPinSetup();
                        }}
                        className="nx-press min-h-[42px] rounded-[var(--nx-radius)] bg-[var(--nx-accent)] px-4 text-xs font-semibold text-[var(--nx-accent-contrast)] cursor-pointer"
                      >
                        {settings.pinHash ? 'Change PIN' : 'Set PIN'}
                      </button>
                    )}
                    {settings.pinHash && settings.pinSalt && isVaultUnlocked && onLockVaultNow && (
                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic('snap');
                          onLockVaultNow();
                        }}
                        className="nx-press inline-flex min-h-[42px] items-center gap-1.5 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-xs font-medium text-[var(--nx-text)] cursor-pointer"
                      >
                        <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Lock now</span>
                      </button>
                    )}
                    {settings.pinHash && settings.pinSalt && onOpenPinRemove && (
                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic('warning');
                          onOpenPinRemove();
                        }}
                        className="nx-press inline-flex min-h-[42px] items-center gap-1.5 rounded-[var(--nx-radius)] border border-[var(--nx-border)] px-3 text-xs font-medium text-red-600 hover:border-red-400 cursor-pointer"
                      >
                        <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Remove PIN</span>
                      </button>
                    )}
                  </div>
                </div>

                {settings.pinHash && settings.pinSalt && (
                  <label className="block max-w-xs border-t border-[var(--nx-border)] pt-3">
                    <span className="text-xs font-medium text-[var(--nx-text-muted)]">
                      Auto-lock vault timeout
                    </span>
                    <select
                      value={String(settings.autoLockMinutes ?? 5)}
                      onChange={(e) =>
                        onUpdateSettings({ autoLockMinutes: Number(e.target.value) })
                      }
                      className="mt-1 w-full min-h-[44px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-sm text-[var(--nx-text)]"
                    >
                      <option value="0">Immediately when backgrounded</option>
                      <option value="5">After 5 minutes</option>
                      <option value="15">After 15 minutes</option>
                      <option value="-1">Manual lock only</option>
                    </select>
                  </label>
                )}
              </div>

              <div className={cardBg}>
                <PWAInstallCard />
              </div>
              <div className={cardBg}>
                <BackupPanel onRestored={onDataChanged} />
              </div>
            </section>
          )}
        </main>
      )}
    </div>
  );
};

export default SettingsView;
