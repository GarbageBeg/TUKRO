import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Blocks,
  BookOpen,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  Database,
  Download,
  FilePenLine,
  Home,
  Lock,
  Palette,
  Quote,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Type,
  Unlock,
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import type {
  AddonRecord,
  AppSettings,
  CustomFontRecord,
  ExtensionPermission,
  QuoteItem,
  SettingsLayoutMode,
  ThemeDefinition,
  ToolbarLayoutAddon,
  UserProfileMode,
} from '../types/settings';
import { SYSTEM_FONTS } from '../editor/syntax';
import { AnimationStudio } from '../animations/AnimationStudio';
import { AddonsPanel } from '../extensions/AddonsPanel';
import { AdvancedSectionPanel, NormalSectionPanel } from './AdaptiveSettingsPanels';
import { BackupPanel } from './BackupPanel';
import { FontsAndTextStudio } from './FontsAndTextStudio';
import { ProfilePickerModal } from './ProfilePickerModal';
import { QuoteManager } from './QuoteManager';
import { SettingsConfigModal } from './SettingsConfigModal';
import {
  PowerAppearanceSection,
  PowerHomeSection,
  PowerReadingSection,
} from './SettingsViewSections';
import { ToolbarCustomizer } from './ToolbarCustomizer';
import { WidgetsManagerPanel } from './WidgetsSystem';
import { getAllowedSettingsSections, USER_PROFILE_META } from './userProfiles';
import { triggerHaptic, useBackHandler } from './utils';

type SettingsSection =
  | 'appearance'
  | 'home'
  | 'editor'
  | 'reading'
  | 'daily'
  | 'toolbar'
  | 'quotes'
  | 'animations'
  | 'fonts'
  | 'extensions'
  | 'data';

interface SettingsSectionMeta {
  id: SettingsSection;
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}

const SECTIONS: SettingsSectionMeta[] = [
  { id: 'appearance', label: 'Appearance', desc: 'Themes, wallpapers, surface styles & blur', icon: Palette },
  { id: 'fonts', label: 'Fonts', desc: 'Import local .ttf & .woff2 offline fonts', icon: Type },
  { id: 'quotes', label: 'Quotes', desc: 'Daily inspiration & custom quote deck', icon: Quote },
  { id: 'home', label: 'Home screen', desc: 'Cards, list, gallery, title bar & swipes', icon: Home },
  { id: 'editor', label: 'Editor', desc: 'Writing font, size & keyboard behavior', icon: FilePenLine },
  { id: 'reading', label: 'Reading mode', desc: 'Gestures, typography & reading progress', icon: BookOpen },
  { id: 'daily', label: 'Daily notes', desc: 'Daily log boxes vs note-per-day mode', icon: CalendarDays },
  { id: 'toolbar', label: 'Toolbar', desc: 'Rows, columns, button sizes & icons', icon: Wrench },
  { id: 'animations', label: 'Animation curves', desc: 'Interactive spring & bezier curve editor', icon: Sparkles },
  { id: 'extensions', label: 'Extensions', desc: 'Sandboxed widgets & offline add-on packs', icon: Blocks },
  { id: 'data', label: 'Privacy & data', desc: 'PIN vault, privacy policy & local backups', icon: Database },
];

const POWER_GROUPS: { title: string; subtitle: string; items: SettingsSection[] }[] = [
  {
    title: 'Design & Writing',
    subtitle: 'Themes, wallpaper FX, fonts & reading',
    items: ['appearance', 'home', 'reading'],
  },
  {
    title: 'Motion & System',
    subtitle: 'Animation curves, extensions & local backups',
    items: ['animations', 'extensions', 'data'],
  },
];

const ADVANCED_GROUPS: { title: string; subtitle: string; items: SettingsSection[] }[] = [
  {
    title: 'Workspace',
    subtitle: 'Theme Studio, Home layout, Writing & Reading',
    items: ['appearance', 'home', 'reading'],
  },
  {
    title: 'Motion & Data',
    subtitle: 'Motion presets, PIN vault & backups',
    items: ['animations', 'data'],
  },
];

const NORMAL_GROUPS: { title: string; subtitle: string; items: SettingsSection[] }[] = [
  {
    title: 'Everyday Settings',
    subtitle: 'Just the essentials — switch to Advanced or Power anytime',
    items: ['appearance', 'home', 'data'],
  },
];

const SECTION_OVERRIDES_BY_PROFILE: Record<
  UserProfileMode,
  Partial<Record<SettingsSection, { label: string; desc: string }>>
> = {
  normal: {
    appearance: {
      label: 'Look',
      desc: 'Themes, font, text size & feel',
    },
    home: {
      label: 'Home',
      desc: 'Layout preset & optional Home features',
    },
    data: {
      label: 'Data',
      desc: 'PIN lock, privacy & backups',
    },
  },
  advanced: {
    appearance: {
      label: 'Look & Themes',
      desc: 'Theme Studio & border colors',
    },
    home: {
      label: 'Home',
      desc: 'Layouts, optional features, Daily & swipes',
    },
    reading: {
      label: 'Writing & Reading',
      desc: 'Reading presets, gestures, font & size',
    },
    animations: {
      label: 'Motion',
      desc: 'Motion presets, opening style & haptics',
    },
    data: {
      label: 'Data',
      desc: 'PIN vault, privacy & backups',
    },
  },
  power: {
    appearance: {
      label: 'Look & Studio',
      desc: 'Themes, wallpaper FX, surfaces, blur & fonts',
    },
    home: {
      label: 'Home & Toolbar',
      desc: 'Layouts, optional features, Toolbar, Daily & Quotes',
    },
    reading: {
      label: 'Editor & Reading',
      desc: 'Writing font, keyboard, gestures & typography',
    },
    animations: {
      label: 'Animation curves',
      desc: 'Spring & bezier curves for every transition',
    },
    extensions: {
      label: 'Extensions',
      desc: 'Sandboxed widgets & offline add-on packs',
    },
    data: {
      label: 'Data',
      desc: 'PIN vault, privacy policy & backups',
    },
  },
};

function resolveSectionForProfile(
  profile: UserProfileMode,
  rawSection: SettingsSection,
  itemId?: string,
): { targetSection: SettingsSection; subTab?: string } | null {
  if (itemId === 'widgets-manager') {
    return { targetSection: 'home', subTab: 'widgets' };
  }
  if (itemId === 'custom-fonts' || itemId === 'ui-text-labels') {
    return { targetSection: 'appearance', subTab: 'fonts' };
  }
  if (profile === 'normal') {
    if (rawSection === 'appearance' || rawSection === 'fonts') {
      return { targetSection: 'appearance', subTab: rawSection === 'fonts' ? 'fonts' : undefined };
    }
    if (rawSection === 'home' || rawSection === 'daily') {
      return { targetSection: 'home' };
    }
    if (rawSection === 'data') return { targetSection: 'data' };
    return null;
  }
  if (profile === 'advanced') {
    if (rawSection === 'appearance' || rawSection === 'fonts') {
      return { targetSection: 'appearance', subTab: rawSection === 'fonts' ? 'fonts' : undefined };
    }
    if (rawSection === 'home' || rawSection === 'daily' || rawSection === 'toolbar') {
      return { targetSection: 'home' };
    }
    if (rawSection === 'reading' || rawSection === 'editor') {
      return { targetSection: 'reading' };
    }
    if (rawSection === 'animations') return { targetSection: 'animations' };
    if (rawSection === 'data') return { targetSection: 'data' };
    return null;
  }
  // Power profile
  if (rawSection === 'fonts') return { targetSection: 'appearance', subTab: 'fonts' };
  if (rawSection === 'toolbar') return { targetSection: 'home', subTab: 'toolbar' };
  if (rawSection === 'daily') return { targetSection: 'home', subTab: 'daily' };
  if (rawSection === 'quotes') return { targetSection: 'home', subTab: 'quotes' };
  if (rawSection === 'editor') return { targetSection: 'reading', subTab: 'editor' };
  return { targetSection: rawSection };
}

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
    title: 'Toolbar dock position, rows & labels',
    summary: 'Dock Home toolbar top, bottom, left or right and customize rows, sizes & icons.',
    keywords: 'toolbar dock top bottom left right rows columns size icon emoji image color button label reorder hide compress expand',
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
    title: 'Animation curves (Spring & Bezier editor)',
    summary: 'Customize length, bounce, and cubic-bezier curves for Sheets, Pages, Cards, Bars, Tabs, Taps, Fades, Scroll, Opening, and New Note.',
    keywords: 'animation curves spring bezier bounce length presets mochy smooth snappy bouncy gentle ease sharp overshoot sheets pages cards bars tabs taps fades scroll opening new note entrance',
  },
  {
    id: 'custom-fonts',
    section: 'fonts',
    title: 'Fonts & typography roles',
    summary: 'Choose pre-saved or imported fonts separately for headings, note titles, body text, and title bar.',
    keywords: 'font typeface headings titles body writing size ttf woff2 upload custom offline',
  },
  {
    id: 'ui-text-labels',
    section: 'fonts',
    title: 'Customizable app text & title bar',
    summary: 'Edit Home title bar text, greeting, search placeholder, empty state, and New note button label.',
    keywords: 'text label greeting search placeholder empty state button title bar rename customize',
  },
  {
    id: 'widgets-manager',
    section: 'home',
    title: 'Customizable widgets (Home & notes)',
    summary: 'Enable Clock, Quote, Quick Tasks, Stats, Scratchpad, Pinned, or build custom Text & HTML widgets.',
    keywords: 'widget clock tasks scratchpad stats quote html custom card home note block',
  },
  {
    id: 'extensions',
    section: 'extensions',
    title: 'Extensions, widgets & developer guide',
    summary: 'Install ZIP/JSON extension packs, manage permissions, and export starter widget.',
    keywords: 'extension addon widget plugin zip json guide pack studio',
  },
  {
    id: 'pin-vault',
    section: 'data',
    title: 'Private PIN Vault & auto-lock',
    summary: 'Protect individual notes offline with a salted SHA-256 PIN, recovery phrase, and auto-lock timer.',
    keywords: 'pin lock vault security privacy password recovery unlock auto-lock',
  },
  {
    id: 'backup-privacy',
    section: 'data',
    title: 'Full ZIP backup & privacy policy',
    summary: 'Export or restore complete workspace ZIP backups and review offline privacy guarantees.',
    keywords: 'backup export import restore zip data privacy policy offline local',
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
  onBack: () => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onSelectTheme: (themeId: string, extraPatch?: Partial<AppSettings>) => Promise<void>;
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
  onSwitchProfile?: (target: UserProfileMode, forceClosestPreset: boolean) => Promise<void> | void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  activeTheme,
  themes,
  quotes,
  customFonts,
  addons,
  toolbarLayouts,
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
  onSwitchProfile,
}) => {
  const layoutMode: SettingsLayoutMode = settings.settingsLayout ?? 'hub';
  const activeProfile: UserProfileMode = settings.userProfile ?? 'normal';
  const allowedSections = useMemo(
    () => getAllowedSettingsSections(activeProfile),
    [activeProfile],
  );
  const visibleSections = useMemo(() => {
    const overrides = SECTION_OVERRIDES_BY_PROFILE[activeProfile];
    return SECTIONS.filter((s) => allowedSections.has(s.id)).map((s) =>
      overrides[s.id] ? { ...s, ...overrides[s.id] } : s,
    );
  }, [activeProfile, allowedSections]);
  const visibleGroups = useMemo(() => {
    const source =
      activeProfile === 'normal'
        ? NORMAL_GROUPS
        : activeProfile === 'advanced'
          ? ADVANCED_GROUPS
          : POWER_GROUPS;
    return source
      .map((g) => ({
        ...g,
        items: g.items.filter((id) => allowedSections.has(id)),
      }))
      .filter((g) => g.items.length > 0);
  }, [activeProfile, allowedSections]);
  const sectionStatusMap = useMemo<Record<SettingsSection, string>>(() => {
    const fontLabel =
      SYSTEM_FONTS.find((f) => f.id === settings.editorFont)?.label ??
      customFonts.find((f) => f.id === settings.editorFont)?.name ??
      'Default';
    const enabledAddons = addons.filter((a) => a.enabled).length;
    const dockSide = (settings.homeToolbarPosition ?? 'top').replace(/^./, (c) => c.toUpperCase());
    const homeLabel =
      activeProfile === 'normal'
        ? settings.homeCustomization?.minimalFocus
          ? 'Minimal Focus'
          : settings.homeView === 'cards'
            ? 'Simple Cards'
            : 'Clean List'
        : settings.homeView === 'list'
          ? 'List'
          : settings.homeView === 'gallery'
            ? 'Gallery'
            : 'Cards';
    const dailyLabel =
      settings.dailyMode === 'box'
        ? 'Log Box'
        : settings.dailyMode === 'note'
          ? 'Daily Note'
          : 'Off';
    return {
      appearance: activeTheme.name,
      fonts: `${fontLabel.split(' (')[0]} · ${settings.editorFontSize}px`,
      quotes: settings.quotes?.enabled ? `${quotes.length} active` : 'Off',
      home: homeLabel,
      editor: `${settings.editorFontSize}px`,
      reading: `${settings.readerTypography?.pageWidth ?? 'balanced'}`,
      daily: dailyLabel,
      toolbar: `${dockSide} dock`,
      animations: settings.performanceMode ? 'Reduced' : settings.openingAnimation?.style ?? 'morph',
      extensions: `${enabledAddons} enabled`,
      data: settings.pinHash ? 'PIN active' : 'Local storage',
    };
  }, [activeProfile, activeTheme.name, addons, customFonts, quotes.length, settings]);
  const activeProfileMeta = USER_PROFILE_META[activeProfile];
  const [section, setSection] = useState<SettingsSection>('appearance');
  const [subTabHint, setSubTabHint] = useState<string | undefined>(undefined);
  const [powerLookTab, setPowerLookTab] = useState<'studio' | 'fonts'>('studio');
  const [powerHomeTab, setPowerHomeTab] = useState<'layout' | 'widgets' | 'toolbar' | 'daily' | 'quotes'>('layout');
  const [powerReadTab, setPowerReadTab] = useState<'reading' | 'editor'>('reading');
  const [detailOpen, setDetailOpen] = useState<boolean>(false);
  const [profileSwitcherOpen, setProfileSwitcherOpen] = useState(false);
  const [configModalMode, setConfigModalMode] = useState<'export' | 'import' | null>(null);
  const [privacyPolicyOpen, setPrivacyPolicyOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [stickyHeaderHeight, setStickyHeaderHeight] = useState(112);
  const stickyHeaderRef = useRef<HTMLDivElement>(null);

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
    if (!allowedSections.has(section)) {
      setSection('appearance');
    }
  }, [allowedSections, section]);

  const searchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const tokens = q.split(/\s+/).filter(Boolean);
    return SEARCHABLE_SETTINGS.map((item) => {
      const resolved = resolveSectionForProfile(activeProfile, item.section, item.id);
      if (!resolved || !allowedSections.has(resolved.targetSection)) return null;
      return { ...item, resolvedSection: resolved.targetSection, resolvedSubTab: resolved.subTab };
    })
      .filter((item): item is NonNullable<typeof item> => item !== null)
      .filter((item) => {
        const hay = `${item.title} ${item.summary} ${item.keywords} ${item.section}`.toLowerCase();
        return tokens.every((t) => hay.includes(t));
      });
  }, [activeProfile, searchQuery, allowedSections]);

  const cardBg = 'nx-surface-card rounded-[var(--nx-radius)] p-4';

  const isSearching = searchQuery.trim().length > 0;
  const showingOverview = !isSearching && layoutMode !== 'tabs' && !detailOpen;
  const activeSectionMeta = visibleSections.find((s) => s.id === section) ?? SECTIONS.find((s) => s.id === section);

  const scrollMemoryRef = useRef<{ overview: number; sections: Record<string, number> }>((() => {
    try {
      const raw = sessionStorage.getItem('tukro.settings.scroll.v1');
      if (raw) {
        const parsed = JSON.parse(raw) as { overview?: number; sections?: Record<string, number> };
        return {
          overview: typeof parsed.overview === 'number' ? parsed.overview : 0,
          sections: parsed.sections && typeof parsed.sections === 'object' ? parsed.sections : {},
        };
      }
    } catch {
      // Ignore storage errors
    }
    return { overview: 0, sections: {} };
  })());

  const persistScrollMemory = () => {
    try {
      sessionStorage.setItem('tukro.settings.scroll.v1', JSON.stringify(scrollMemoryRef.current));
    } catch {
      // Ignore quota/storage errors
    }
  };

  const restoreScrollY = (top: number) => {
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        window.scrollTo({ top: Math.max(0, top), behavior: 'auto' });
      });
    });
  };

  const closeDetailToOverview = () => {
    scrollMemoryRef.current.sections[section] = window.scrollY;
    persistScrollMemory();
    setDetailOpen(false);
    restoreScrollY(scrollMemoryRef.current.overview);
  };

  const handleHeaderBack = () => {
    if (isSearching) {
      setSearchQuery('');
      return;
    }
    if (layoutMode !== 'tabs' && detailOpen) {
      closeDetailToOverview();
      return;
    }
    onBack();
  };

  useBackHandler(
    layoutMode !== 'tabs' && detailOpen && !isSearching,
    closeDetailToOverview,
  );

  const openSection = (id: SettingsSection, subTab?: string) => {
    triggerHaptic('tap');
    if (showingOverview) {
      scrollMemoryRef.current.overview = window.scrollY;
    } else if (detailOpen) {
      scrollMemoryRef.current.sections[section] = window.scrollY;
    }
    persistScrollMemory();

    setSection(id);
    setSubTabHint(subTab);
    if (id === 'appearance' && (subTab === 'studio' || subTab === 'fonts')) {
      setPowerLookTab(subTab);
    }
    if (
      id === 'home' &&
      (subTab === 'layout' ||
        subTab === 'widgets' ||
        subTab === 'toolbar' ||
        subTab === 'daily' ||
        subTab === 'quotes')
    ) {
      setPowerHomeTab(subTab);
    }
    if (id === 'reading' && (subTab === 'reading' || subTab === 'editor')) {
      setPowerReadTab(subTab);
    }
    setDetailOpen(true);
    setSearchQuery('');
    const savedSectionY = scrollMemoryRef.current.sections[id] ?? 0;
    restoreScrollY(savedSectionY);
  };

  return (
    <div className="nx-view-enter mx-auto w-full max-w-6xl px-4 pb-24 pt-3 sm:px-6 lg:px-8">
      {/* Sticky Header + Layout Switcher + Integrated Search */}
      <div
        ref={stickyHeaderRef}
        className="nx-sticky-bar nx-blur-bar -mx-4 border-b border-[var(--nx-border)] px-4 py-2.5 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={handleHeaderBack}
              className="nx-press inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--nx-radius)] px-2.5 py-2 text-sm font-medium text-[var(--nx-text)] hover:bg-[var(--nx-surface-alt)] whitespace-nowrap cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>{layoutMode !== 'tabs' && detailOpen && !isSearching ? 'Settings' : 'Back'}</span>
            </button>
            <div className="min-w-0">
              <h1
                className="truncate text-lg font-semibold leading-tight text-[var(--nx-text)]"
                style={{ fontFamily: 'var(--nx-font-display)' }}
              >
                {layoutMode !== 'tabs' && detailOpen && !isSearching
                  ? activeSectionMeta?.label ?? 'Settings'
                  : 'Settings'}
              </h1>
              <p className="truncate text-[11px] text-[var(--nx-text-muted)]">
                {layoutMode !== 'tabs' && detailOpen && !isSearching
                  ? activeSectionMeta?.desc ?? 'Saved automatically offline'
                  : 'Changes save automatically offline'}
              </p>
            </div>
          </div>

          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <div
              role="group"
              aria-label="Settings layout"
              className="inline-flex items-center rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-0.5"
            >
              {(
                [
                  { id: 'hub', label: 'Hub' },
                  { id: 'list', label: 'List' },
                  { id: 'tabs', label: 'Tabs' },
                ] as { id: SettingsLayoutMode; label: string }[]
              ).map((opt) => {
                const active = layoutMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      triggerHaptic('tap');
                      void onUpdateSettings({ settingsLayout: opt.id });
                    }}
                    className={`nx-press min-h-[36px] rounded-[calc(var(--nx-radius)-3px)] px-3 text-xs font-medium whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)]'
                        : 'text-[var(--nx-text-muted)] hover:text-[var(--nx-text)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <div className="relative flex-1 min-w-[180px] sm:w-64 md:w-72">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--nx-text-muted)]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search settings…"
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
        </div>

        {/* Horizontal Tabbed Bar */}
        {layoutMode === 'tabs' && (
          <nav
            aria-label="Settings sections"
            className="nx-scroll-x -mx-4 mt-2.5 flex items-center gap-1 border-t border-[var(--nx-border)]/70 px-4 pt-1.5 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8"
          >
            {visibleSections.map(({ id, label, icon: Icon }) => {
              const active = !isSearching && section === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => openSection(id)}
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
        )}
      </div>

      {/* Search Results / Overview / Section Body */}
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
                const sectionMeta =
                  visibleSections.find((s) => s.id === item.resolvedSection) ??
                  SECTIONS.find((s) => s.id === item.resolvedSection);
                const SectionIcon = sectionMeta?.icon ?? Palette;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => openSection(item.resolvedSection, item.resolvedSubTab)}
                    className="nx-press nx-morph-card nx-surface-card flex flex-col justify-between rounded-[var(--nx-radius)] p-4 text-left cursor-pointer hover:border-[var(--nx-accent)]"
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
      ) : showingOverview ? (
        <main className="mt-6 space-y-8" aria-label="Settings categories">
          {layoutMode === 'hub' ? (
            <section className="nx-surface-card flex flex-wrap items-center justify-between gap-4 rounded-[var(--nx-radius)] p-4">
              <div className="flex min-w-0 items-center gap-3.5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[calc(var(--nx-radius)-2px)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]">
                  <SlidersHorizontal className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-medium text-[var(--nx-text-muted)]">User profile</div>
                  <div className="truncate text-sm font-semibold text-[var(--nx-text)]">
                    {activeProfileMeta.label} mode — {activeProfileMeta.tagline}
                  </div>
                  <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
                    {activeProfileMeta.summary}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('tap');
                    setConfigModalMode('export');
                  }}
                  className="nx-press inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3.5 text-xs font-medium text-[var(--nx-text)] hover:border-[var(--nx-accent)] cursor-pointer whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5 text-[var(--nx-accent)]" aria-hidden="true" />
                  <span>Export config</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('tap');
                    setConfigModalMode('import');
                  }}
                  className="nx-press inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3.5 text-xs font-medium text-[var(--nx-text)] hover:border-[var(--nx-accent)] cursor-pointer whitespace-nowrap"
                >
                  <Upload className="h-3.5 w-3.5 text-[var(--nx-accent)]" aria-hidden="true" />
                  <span>Import config</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('tap');
                    setProfileSwitcherOpen(true);
                  }}
                  className="nx-press min-h-[44px] rounded-[var(--nx-radius)] bg-[var(--nx-accent)] px-4 text-xs font-semibold text-[var(--nx-accent-contrast)] cursor-pointer whitespace-nowrap"
                >
                  Switch profile
                </button>
              </div>
            </section>
          ) : (
            <section className="space-y-1.5" aria-label="User profile and config">
              <div className="flex items-baseline justify-between px-1">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--nx-text-muted)]">
                  Profile &amp; Config
                </h2>
              </div>
              <div className="nx-surface-card overflow-hidden rounded-[var(--nx-radius)] divide-y divide-[var(--nx-border)]">
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('tap');
                    setProfileSwitcherOpen(true);
                  }}
                  className="nx-press flex min-h-[56px] w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors hover:bg-[var(--nx-surface-alt)]/60 cursor-pointer"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]">
                      <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-[var(--nx-text)]">
                        User profile
                      </div>
                      <div className="truncate text-xs text-[var(--nx-text-muted)]">
                        {activeProfileMeta.tagline}
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="text-xs font-medium text-[var(--nx-accent)]">
                      {activeProfileMeta.label}
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-[var(--nx-text-muted)]" aria-hidden="true" />
                  </div>
                </button>

                <div className="flex min-h-[56px] flex-wrap items-center justify-between gap-2 px-4 py-2.5">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]">
                      <Download className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span className="text-sm font-medium text-[var(--nx-text)]">
                      Settings config (.json)
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic('tap');
                        setConfigModalMode('export');
                      }}
                      className="nx-press inline-flex min-h-[36px] items-center gap-1.5 rounded-[calc(var(--nx-radius)-3px)] border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs font-medium text-[var(--nx-text)] hover:border-[var(--nx-accent)] cursor-pointer whitespace-nowrap"
                    >
                      <Download className="h-3.5 w-3.5 text-[var(--nx-accent)]" aria-hidden="true" />
                      <span>Export</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic('tap');
                        setConfigModalMode('import');
                      }}
                      className="nx-press inline-flex min-h-[36px] items-center gap-1.5 rounded-[calc(var(--nx-radius)-3px)] border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs font-medium text-[var(--nx-text)] hover:border-[var(--nx-accent)] cursor-pointer whitespace-nowrap"
                    >
                      <Upload className="h-3.5 w-3.5 text-[var(--nx-accent)]" aria-hidden="true" />
                      <span>Import</span>
                    </button>
                  </div>
                </div>
              </div>
            </section>
          )}

          {layoutMode === 'hub' ? (
            visibleGroups.map((group) => (
              <section key={group.title} className="space-y-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2
                    className="text-base font-semibold text-[var(--nx-text)]"
                    style={{ fontFamily: 'var(--nx-font-display)' }}
                  >
                    {group.title}
                  </h2>
                  <span className="text-xs text-[var(--nx-text-muted)]">{group.subtitle}</span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {group.items.map((itemId, idx) => {
                    const meta = visibleSections.find((s) => s.id === itemId);
                    if (!meta) return null;
                    const Icon = meta.icon;
                    const spanFull =
                      group.items.length === 1 || (idx === 0 && group.items.length % 2 === 1);
                    const statusText = sectionStatusMap[meta.id];

                    if (spanFull) {
                      return (
                        <button
                          key={meta.id}
                          type="button"
                          onClick={() => openSection(meta.id)}
                          className="col-span-2 nx-surface-card nx-morph-card nx-press group flex min-h-[92px] w-full items-center justify-between gap-4 rounded-[var(--nx-radius)] p-4 sm:p-5 text-left hover:border-[var(--nx-accent)] cursor-pointer"
                        >
                          <div className="flex min-w-0 items-center gap-3.5 sm:gap-4">
                            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[calc(var(--nx-radius)-2px)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]">
                              <Icon className="h-5 w-5" aria-hidden="true" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-base font-semibold text-[var(--nx-text)] truncate">
                                {meta.label}
                              </div>
                              <div className="mt-0.5 text-xs text-[var(--nx-text-muted)] line-clamp-2">
                                {meta.desc}
                              </div>
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-3">
                            {meta.id === 'appearance' ? (
                              <div className="hidden sm:flex items-center gap-1.5" aria-hidden="true">
                                <span
                                  className="h-4 w-4 rounded-full border border-black/15"
                                  style={{ backgroundColor: activeTheme.colors.background }}
                                />
                                <span
                                  className="h-4 w-4 rounded-full border border-black/15"
                                  style={{ backgroundColor: activeTheme.colors.surfaceAlt }}
                                />
                                <span
                                  className="h-4 w-4 rounded-full border border-black/15"
                                  style={{ backgroundColor: activeTheme.colors.accent }}
                                />
                              </div>
                            ) : null}
                            <span className="hidden sm:inline text-xs font-medium text-[var(--nx-text-muted)] tabular-nums">
                              {statusText}
                            </span>
                            <ChevronRight
                              className="h-4 w-4 shrink-0 text-[var(--nx-text-muted)] transition-transform group-hover:translate-x-0.5"
                              aria-hidden="true"
                            />
                          </div>
                        </button>
                      );
                    }

                    return (
                      <button
                        key={meta.id}
                        type="button"
                        onClick={() => openSection(meta.id)}
                        className="nx-surface-card nx-morph-card nx-press group flex min-h-[126px] w-full flex-col justify-between gap-3 rounded-[var(--nx-radius)] p-4 text-left hover:border-[var(--nx-accent)] cursor-pointer"
                      >
                        <div className="flex w-full items-start justify-between gap-2">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[calc(var(--nx-radius)-2px)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]">
                            <Icon className="h-5 w-5" aria-hidden="true" />
                          </div>
                          <ChevronRight
                            className="mt-1 h-4 w-4 shrink-0 text-[var(--nx-text-muted)] transition-transform group-hover:translate-x-0.5"
                            aria-hidden="true"
                          />
                        </div>
                        <div className="min-w-0 w-full">
                          <div className="text-sm font-semibold text-[var(--nx-text)] truncate">
                            {meta.label}
                          </div>
                          <div className="mt-0.5 text-xs text-[var(--nx-text-muted)] line-clamp-2">
                            {meta.desc}
                          </div>
                          <div className="mt-2 truncate text-[11px] font-medium text-[var(--nx-accent)] tabular-nums">
                            {statusText}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            ))
          ) : (
            visibleGroups.map((group) => (
              <section key={group.title} className="space-y-1.5">
                <div className="flex items-baseline justify-between px-1">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--nx-text-muted)]">
                    {group.title}
                  </h2>
                </div>
                <div className="nx-surface-card overflow-hidden rounded-[var(--nx-radius)] divide-y divide-[var(--nx-border)]">
                  {group.items.map((itemId) => {
                    const meta = visibleSections.find((s) => s.id === itemId);
                    if (!meta) return null;
                    const Icon = meta.icon;
                    return (
                      <button
                        key={meta.id}
                        type="button"
                        onClick={() => openSection(meta.id)}
                        className="nx-press flex min-h-[60px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[var(--nx-surface-alt)]/60 cursor-pointer"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]">
                            <Icon className="h-4 w-4" aria-hidden="true" />
                          </span>
                          <div className="min-w-0">
                            <div className="truncate text-sm font-medium text-[var(--nx-text)]">
                              {meta.label}
                            </div>
                            <div className="truncate text-xs text-[var(--nx-text-muted)]">
                              {meta.desc}
                            </div>
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-2 max-w-[38%]">
                          <span className="hidden sm:inline truncate text-xs font-medium text-[var(--nx-text-muted)] tabular-nums">
                            {sectionStatusMap[meta.id]}
                          </span>
                          <ChevronRight className="h-4 w-4 shrink-0 text-[var(--nx-text-muted)]" aria-hidden="true" />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            ))
          )}
        </main>
      ) : (
        <main className="mt-6 min-w-0 space-y-6">
          {layoutMode === 'tabs' && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--nx-border)] pb-3">
              <div className="flex items-center gap-2 text-xs text-[var(--nx-text-muted)]">
                <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--nx-accent)]" aria-hidden="true" />
                <span>
                  <strong className="font-semibold text-[var(--nx-text)]">{activeProfileMeta.label}</strong>
                  {' · '}
                  {activeProfileMeta.tagline}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('tap');
                    setConfigModalMode('export');
                  }}
                  className="nx-press inline-flex min-h-[34px] items-center gap-1 rounded-md px-2 text-xs font-medium text-[var(--nx-text-muted)] hover:bg-[var(--nx-surface-alt)] hover:text-[var(--nx-text)] cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5 text-[var(--nx-accent)]" aria-hidden="true" />
                  <span>Export</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('tap');
                    setConfigModalMode('import');
                  }}
                  className="nx-press inline-flex min-h-[34px] items-center gap-1 rounded-md px-2 text-xs font-medium text-[var(--nx-text-muted)] hover:bg-[var(--nx-surface-alt)] hover:text-[var(--nx-text)] cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5 text-[var(--nx-accent)]" aria-hidden="true" />
                  <span>Import</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('tap');
                    setProfileSwitcherOpen(true);
                  }}
                  className="nx-press min-h-[34px] rounded-md px-2.5 text-xs font-semibold text-[var(--nx-accent)] hover:bg-[var(--nx-surface-alt)] cursor-pointer"
                >
                  Switch profile
                </button>
              </div>
            </div>
          )}

          {activeProfile === 'normal' && section !== 'data' && (
            <NormalSectionPanel
              section={section}
              initialSubTab={subTabHint}
              settings={settings}
              themes={themes}
              customFonts={customFonts}
              onUpdateSettings={onUpdateSettings}
              onSelectTheme={onSelectTheme}
            />
          )}

          {activeProfile === 'advanced' && section !== 'data' && (
            <AdvancedSectionPanel
              section={section}
              initialSubTab={subTabHint}
              settings={settings}
              themes={themes}
              customFonts={customFonts}
              onUpdateSettings={onUpdateSettings}
              onSelectTheme={onSelectTheme}
              onSaveTheme={onSaveTheme}
              onDeleteTheme={onDeleteTheme}
              onDailyOrderChange={onDailyOrderChange}
            />
          )}

          {activeProfile === 'power' && section === 'appearance' && (
            <div className="space-y-4">
              <div
                role="tablist"
                aria-label="Look and Studio sections"
                className="inline-flex w-full sm:w-auto items-center gap-1 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-1"
              >
                {(
                  [
                    { id: 'studio', label: 'Appearance Studio' },
                    { id: 'fonts', label: 'Fonts & Text' },
                  ] as const
                ).map((tab) => {
                  const active = powerLookTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => {
                        triggerHaptic('tick');
                        setPowerLookTab(tab.id);
                      }}
                      className={`nx-press flex-1 sm:flex-initial min-h-[38px] rounded-[calc(var(--nx-radius)-3px)] px-3.5 text-xs font-semibold whitespace-nowrap cursor-pointer ${
                        active
                          ? 'bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)]'
                          : 'text-[var(--nx-text-muted)] hover:text-[var(--nx-text)]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              {powerLookTab === 'studio' ? (
                <PowerAppearanceSection
                  settings={settings}
                  activeTheme={activeTheme}
                  themes={themes}
                  customFonts={customFonts}
                  stickyHeaderHeight={stickyHeaderHeight}
                  onUpdateSettings={onUpdateSettings}
                  onSelectTheme={onSelectTheme}
                  onSaveTheme={onSaveTheme}
                  onDeleteTheme={onDeleteTheme}
                />
              ) : (
                <section key="fonts" className="nx-tab-enter">
                  <FontsAndTextStudio
                    settings={settings}
                    customFonts={customFonts}
                    showCustomFontImport={true}
                    onUpdateSettings={onUpdateSettings}
                    onDataChanged={onDataChanged}
                  />
                </section>
              )}
            </div>
          )}

          {activeProfile === 'power' && section === 'home' && (
            <div className="space-y-4">
              <div
                role="tablist"
                aria-label="Home and toolbar sections"
                className="nx-scroll-x inline-flex w-full sm:w-auto items-center gap-1 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-1"
              >
                {(
                  [
                    { id: 'layout', label: 'Layout & Features' },
                    { id: 'widgets', label: 'Widgets' },
                    { id: 'toolbar', label: 'Toolbar' },
                    { id: 'daily', label: 'Daily Notes' },
                    { id: 'quotes', label: 'Quotes' },
                  ] as const
                ).map((tab) => {
                  const active = powerHomeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => {
                        triggerHaptic('tick');
                        setPowerHomeTab(tab.id);
                      }}
                      className={`nx-press shrink-0 min-h-[38px] rounded-[calc(var(--nx-radius)-3px)] px-3.5 text-xs font-semibold whitespace-nowrap cursor-pointer ${
                        active
                          ? 'bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)]'
                          : 'text-[var(--nx-text-muted)] hover:text-[var(--nx-text)]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              {powerHomeTab === 'layout' && (
                <PowerHomeSection
                  settings={settings}
                  customFonts={customFonts}
                  onUpdateSettings={onUpdateSettings}
                />
              )}

              {powerHomeTab === 'widgets' && (
                <section key="power-widgets" className="nx-tab-enter">
                  <WidgetsManagerPanel
                    settings={settings}
                    activeTheme={activeTheme}
                    onUpdateSettings={onUpdateSettings}
                  />
                </section>
              )}

              {powerHomeTab === 'toolbar' && (
                <section key="toolbar" className="nx-tab-enter space-y-4">
                  <div>
                    <h2 className="text-base font-semibold text-[var(--nx-text)]">Toolbar customization</h2>
                    <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
                      Customize toolbar buttons, icons, rows, and dock placement. Enable Classic docked toolbar in Layout &amp; Features to use it on Home.
                    </p>
                  </div>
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

              {powerHomeTab === 'daily' && (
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
                            void onDailyOrderChange(order);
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

              {powerHomeTab === 'quotes' && (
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
            </div>
          )}

          {activeProfile === 'power' && section === 'reading' && (
            <div className="space-y-4">
              <div
                role="tablist"
                aria-label="Editor and reading sections"
                className="inline-flex w-full sm:w-auto items-center gap-1 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-1"
              >
                {(
                  [
                    { id: 'reading', label: 'Reading & Gestures' },
                    { id: 'editor', label: 'Editor & Font' },
                  ] as const
                ).map((tab) => {
                  const active = powerReadTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => {
                        triggerHaptic('tick');
                        setPowerReadTab(tab.id);
                      }}
                      className={`nx-press flex-1 sm:flex-initial min-h-[38px] rounded-[calc(var(--nx-radius)-3px)] px-3.5 text-xs font-semibold whitespace-nowrap cursor-pointer ${
                        active
                          ? 'bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)]'
                          : 'text-[var(--nx-text-muted)] hover:text-[var(--nx-text)]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              {powerReadTab === 'reading' ? (
                <PowerReadingSection
                  settings={settings}
                  onUpdateSettings={onUpdateSettings}
                />
              ) : (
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
            </div>
          )}

          {activeProfile === 'power' && section === 'animations' && (
            <section key="animations" className="nx-tab-enter">
              <AnimationStudio settings={settings} onUpdateSettings={onUpdateSettings} />
            </section>
          )}

          {activeProfile === 'power' && section === 'extensions' && (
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
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-base font-semibold text-[var(--nx-text)]">Privacy, vault &amp; backups</h2>
                <button
                  type="button"
                  aria-expanded={privacyPolicyOpen}
                  onClick={() => {
                    triggerHaptic('tap');
                    setPrivacyPolicyOpen((v) => !v);
                  }}
                  className={`nx-press inline-flex min-h-[38px] items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    privacyPolicyOpen
                      ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                      : 'border-[var(--nx-border)] bg-[var(--nx-surface)] text-[var(--nx-text)] hover:border-[var(--nx-accent)]'
                  }`}
                >
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[var(--nx-accent)]" aria-hidden="true" />
                  <span>Privacy Policy</span>
                  <ChevronDown
                    className={`nx-transition h-3.5 w-3.5 shrink-0 ${privacyPolicyOpen ? 'rotate-180' : ''}`}
                    aria-hidden="true"
                  />
                </button>
              </div>

              <div className="nx-accordion" data-open={privacyPolicyOpen ? 'true' : 'false'}>
                <div className="nx-accordion-inner">
                  <div className={`${cardBg} space-y-3`}>
                    <div className="flex items-center justify-between gap-2 border-b border-[var(--nx-border)] pb-2.5">
                      <h3 className="text-sm font-semibold text-[var(--nx-text)]">
                        TUKRO Offline Privacy Policy
                      </h3>
                      <span className="text-[11px] text-[var(--nx-text-muted)]">
                        100% On-Device
                      </span>
                    </div>
                    <div className="space-y-2.5 text-xs leading-relaxed text-[var(--nx-text-muted)]">
                      <p>
                        <strong className="font-semibold text-[var(--nx-text)]">Local-Only Storage:</strong>{' '}
                        All notes, folders, daily logs, custom fonts, themes, and media attachments are stored privately on your device inside local IndexedDB storage. TUKRO operates completely offline with no cloud accounts or remote databases.
                      </p>
                      <p>
                        <strong className="font-semibold text-[var(--nx-text)]">Zero Tracking or Telemetry:</strong>{' '}
                        TUKRO collects no analytics, usage metrics, crash telemetry, advertising identifiers, or personal data. Nothing is transmitted over the network in the background.
                      </p>
                      <p>
                        <strong className="font-semibold text-[var(--nx-text)]">PIN Vault Security:</strong>{' '}
                        When you enable the Private PIN Vault, your PIN and recovery phrase are processed strictly on-device using salted SHA-256 hashing and never leave your device.
                      </p>
                      <p>
                        <strong className="font-semibold text-[var(--nx-text)]">Your Exports &amp; Backups:</strong>{' '}
                        Full `.zip` backups, note exports, and settings `.json` configs are generated locally and shared only when you explicitly initiate an export. Settings configs always exclude PIN hashes, notes, and media files.
                      </p>
                      <p>
                        <strong className="font-semibold text-[var(--nx-text)]">Sandboxed Extensions:</strong>{' '}
                        Optional widget add-ons run in isolated sandboxes and only receive permissions you approve.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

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
                <BackupPanel onRestored={onDataChanged} />
              </div>
            </section>
          )}
        </main>
      )}

      {profileSwitcherOpen && (
        <ProfilePickerModal
          mode="switch"
          currentProfile={activeProfile}
          savedSnapshots={settings.profileSnapshots}
          onSelect={(target, forceClosestPreset) => {
            setProfileSwitcherOpen(false);
            if (target !== activeProfile || forceClosestPreset) {
              void onSwitchProfile?.(target, forceClosestPreset);
            }
          }}
          onClose={() => setProfileSwitcherOpen(false)}
        />
      )}

      {configModalMode && (
        <SettingsConfigModal
          mode={configModalMode}
          settings={settings}
          onApplied={(patch, meta) => {
            if (Object.keys(patch).length > 0) {
              void onUpdateSettings(patch);
            }
            if (meta.themesAdded > 0 || meta.presetsAdded > 0) {
              void onDataChanged();
            }
          }}
          onClose={() => setConfigModalMode(null)}
        />
      )}
    </div>
  );
};

export default SettingsView;
