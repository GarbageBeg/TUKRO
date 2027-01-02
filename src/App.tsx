import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { Lock } from 'lucide-react';
import type { FolderRecord, NoteDocument, NoteTemplateRecord } from './types/document';
import type {
  AddonRecord,
  AppSettings,
  CustomFontRecord,
  ExtensionPermission,
  MarkdownTemplateDef,
  OpeningAnimationConfig,
  PosterTemplate,
  QuoteItem,
  ThemeDefinition,
  ToolbarLayoutAddon,
  UserProfileMode,
} from './types/settings';
import {
  ANIMATION_DURATION_MS,
  ANIMATION_EASING_CSS,
  signalMotionPause,
} from './animations/motion';
import {
  MOTION_CATEGORIES,
  getResolvedCategoryCurve,
  resolveCurveCss,
} from './animations/motionCurves';
import { OpeningAnimationOverlay } from './animations/OpeningAnimationOverlay';
import { WallpaperBackdrop } from './animations/WallpaperBackdrop';
import { resolveFontStack } from './editor/syntax';
import { normalizeInstalledAddons } from './extensions/extensionHost';
import { useMediaBlobUrl } from './storage/backup';
import { ensureDailyEntry, reorderDailyLogBoxes } from './storage/daily';
import { collectNoteAllTags, db, ensureDbReady, loadAllCustomFonts, saveSettings } from './storage/db';
import {
  DEFAULT_MORPHING_CONFIG,
  DEFAULT_OPENING_ANIMATION,
  DEFAULT_POSTER_TEMPLATES,
  DEFAULT_SETTINGS,
  DEFAULT_THEMES,
  resolveFirstOpenThemeId,
} from './storage/defaults';
import { HomeScreen } from './ui/HomeScreen';
import { NoteTemplateModal } from './ui/NoteTemplateModal';
import { PinVaultModal } from './ui/PinVaultModal';
import { ProfilePickerModal } from './ui/ProfilePickerModal';
import { QuickScratchpadModal } from './ui/QuickScratchpadModal';
import { blurOptionsFromPreset, computeBlurFilter } from './ui/surfaces';
import { TrashBinModal } from './ui/TrashBinModal';
import { buildProfileSwitchPatch, extractProfileSnapshot } from './ui/userProfiles';
import {
  applyImmersiveMode,
  configureHaptics,
  createId,
  exitNativeApp,
  pickQuote,
  popBackHandler,
  registerHardwareBackButton,
  triggerHaptic,
  useBackHandler,
} from './ui/utils';

// Lazy-load secondary modules so the home screen boots instantaneously.
const LazyNoteEditor = React.lazy(() => import('./editor/NoteEditor'));
const LazySettingsView = React.lazy(() => import('./ui/SettingsView'));

type RouteView =
  | { name: 'home'; openSearch?: boolean }
  | { name: 'editor'; noteId: string; initialMode?: 'read' | 'edit'; isNewNote?: boolean }
  | { name: 'settings' };

const LAUNCH_CACHE_KEY = 'tukro.launch.v1';
const OPENING_SESSION_KEY = 'tukro.opening.played.v1';

interface LaunchCache {
  activeThemeId: string;
  openingAnimation: OpeningAnimationConfig;
  performanceMode: boolean;
  theme?: ThemeDefinition;
}

function readLaunchCache(): LaunchCache | null {
  try {
    const raw = localStorage.getItem(LAUNCH_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LaunchCache>;
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      activeThemeId:
        typeof parsed.activeThemeId === 'string'
          ? parsed.activeThemeId
          : DEFAULT_SETTINGS.activeThemeId,
      openingAnimation: parsed.openingAnimation ?? DEFAULT_OPENING_ANIMATION,
      performanceMode: Boolean(parsed.performanceMode),
      theme: parsed.theme,
    };
  } catch {
    return null;
  }
}

function writeLaunchCache(settings: AppSettings, activeTheme: ThemeDefinition): void {
  try {
    const payload: LaunchCache = {
      activeThemeId: settings.activeThemeId,
      openingAnimation: settings.openingAnimation ?? DEFAULT_OPENING_ANIMATION,
      performanceMode: Boolean(settings.performanceMode),
      theme: activeTheme,
    };
    localStorage.setItem(LAUNCH_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage quota errors
  }
}

function shouldShowOpeningOnBoot(
  openCfg: OpeningAnimationConfig,
  performanceMode: boolean,
): boolean {
  if (openCfg.style === 'none' || performanceMode) return false;
  try {
    const playedThisSession = sessionStorage.getItem(OPENING_SESSION_KEY) === '1';
    if (openCfg.frequency === 'every-open' || !playedThisSession) {
      sessionStorage.setItem(OPENING_SESSION_KEY, '1');
      return true;
    }
    return false;
  } catch {
    return true;
  }
}

export default function App() {
  const [initialBoot] = useState<{
    settings: AppSettings;
    themes: ThemeDefinition[];
    showOpening: boolean;
  }>(() => {
    const cached = readLaunchCache();
    const bootSettings: AppSettings = cached
      ? {
          ...DEFAULT_SETTINGS,
          activeThemeId: cached.activeThemeId,
          openingAnimation: cached.openingAnimation,
          performanceMode: cached.performanceMode,
        }
      : {
          ...DEFAULT_SETTINGS,
          activeThemeId: resolveFirstOpenThemeId(),
        };
    const bootThemes =
      cached?.theme && !DEFAULT_THEMES.some((t) => t.id === cached.theme?.id)
        ? [cached.theme, ...DEFAULT_THEMES]
        : cached?.theme
          ? DEFAULT_THEMES.map((t) => (t.id === cached.theme?.id ? cached.theme : t))
          : DEFAULT_THEMES;
    const openCfg = bootSettings.openingAnimation ?? DEFAULT_OPENING_ANIMATION;
    const showOpening = shouldShowOpeningOnBoot(openCfg, Boolean(bootSettings.performanceMode));
    return { settings: bootSettings, themes: bootThemes, showOpening };
  });

  const [ready, setReady] = useState(false);
  const [showOpening, setShowOpening] = useState(initialBoot.showOpening);
  const [route, setRoute] = useState<RouteView>({ name: 'home' });
  const [notes, setNotes] = useState<NoteDocument[]>([]);
  const [folders, setFolders] = useState<FolderRecord[]>([]);
  const [settings, setSettings] = useState<AppSettings>(initialBoot.settings);
  const [themes, setThemes] = useState<ThemeDefinition[]>(initialBoot.themes);
  const [quotes, setQuotes] = useState<QuoteItem[]>([]);
  const [posterTemplates, setPosterTemplates] = useState<PosterTemplate[]>(
    DEFAULT_POSTER_TEMPLATES,
  );
  const [addons, setAddons] = useState<AddonRecord[]>([]);
  const [toolbarLayouts, setToolbarLayouts] = useState<ToolbarLayoutAddon[]>([]);
  const [customFonts, setCustomFonts] = useState<CustomFontRecord[]>([]);
  const [dailyModalOpen, setDailyModalOpen] = useState(false);
  const [trashOpen, setTrashOpen] = useState(false);
  const [scratchpadOpen, setScratchpadOpen] = useState(false);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [vaultUnlockedAt, setVaultUnlockedAt] = useState<number | null>(null);
  const [pinModal, setPinModal] = useState<{
    mode: 'setup' | 'unlock' | 'verify-remove';
    openNoteIdAfter?: string;
    openNoteMode?: 'read' | 'edit';
    lockNoteIdAfter?: string;
    toggleLockNoteIdAfter?: string;
  } | null>(null);

  const reloadAll = useCallback(async (overrideSettings?: AppSettings) => {
    const [
      loadedSettings,
      allNotes,
      allFolders,
      allThemes,
      allQuotes,
      allPosters,
      installedAddons,
      allLayouts,
    ] = await Promise.all([
      overrideSettings ? Promise.resolve(overrideSettings) : db.settings.get('app-settings'),
      db.notes.toArray(),
      db.folders.orderBy('createdAt').toArray(),
      db.themes.toArray(),
      db.quotes.toArray(),
      db.posterTemplates.toArray(),
      db.addons.toArray(),
      db.toolbarLayouts.toArray(),
    ]);

    const effectiveSettings = loadedSettings ?? DEFAULT_SETTINGS;
    const mergedAddons = normalizeInstalledAddons(installedAddons);
    const enabledAddonIds = new Set(mergedAddons.filter((a) => a.enabled).map((a) => a.id));

    const visibleFonts = await loadAllCustomFonts(enabledAddonIds);

    setSettings(effectiveSettings);
    setNotes(allNotes);
    setFolders(allFolders);
    setAddons(mergedAddons);
    setThemes(allThemes.filter((t) => !t.addonId || enabledAddonIds.has(t.addonId)));
    setQuotes(allQuotes.filter((q) => !q.addonId || enabledAddonIds.has(q.addonId)));
    setPosterTemplates(
      allPosters.filter((p) => !p.addonId || enabledAddonIds.has(p.addonId)),
    );
    setToolbarLayouts(allLayouts.filter((l) => enabledAddonIds.has(l.addonId)));
    setCustomFonts(visibleFonts);
    return { effectiveSettings, allThemes };
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      let s = await ensureDbReady();
      // Gently migrate default title bar text from legacy brand name while preserving custom titles
      if (s.titleBar.text === 'NOTESxFAST') {
        s = { ...s, titleBar: { ...s.titleBar, text: 'TUKRO' } };
        await saveSettings(s);
      }
      const loaded = await reloadAll(s);
      if (!active) return;

      const openCfg = s.openingAnimation ?? DEFAULT_OPENING_ANIMATION;
      if (openCfg.style === 'none' || s.performanceMode) {
        setShowOpening(false);
      }

      const theme =
        loaded.allThemes.find((t) => t.id === s.activeThemeId) ?? DEFAULT_THEMES[0];
      writeLaunchCache(s, theme);

      if (s.dailyMode && s.dailyAutoCreate) {
        const createdOrExisting = await ensureDailyEntry(s, theme, false);
        if (createdOrExisting && active) {
          setNotes(await db.notes.toArray());
        }
      }
      if (active) setReady(true);
    })();
    return () => {
      active = false;
    };
  }, [reloadAll]);

  const activeTheme = useMemo(
    () => themes.find((t) => t.id === settings.activeThemeId) ?? themes[0] ?? DEFAULT_THEMES[0],
    [settings.activeThemeId, themes],
  );

  // Sync calibrated haptics settings
  useEffect(() => {
    configureHaptics(settings.hapticsEnabled ?? true, settings.hapticStrength ?? 'medium');
  }, [settings.hapticsEnabled, settings.hapticStrength]);

  const hasPinVault = Boolean(settings.pinHash && settings.pinSalt);
  const isVaultUnlocked = useMemo(() => {
    if (!hasPinVault) return true;
    if (vaultUnlockedAt === null) return false;
    const mins = settings.autoLockMinutes ?? 5;
    if (mins < 0) return true;
    if (mins === 0) return true;
    return Date.now() - vaultUnlockedAt < mins * 60_000;
  }, [hasPinVault, settings.autoLockMinutes, vaultUnlockedAt]);

  useEffect(() => {
    if (!hasPinVault || vaultUnlockedAt === null) return;
    const mins = settings.autoLockMinutes ?? 5;
    const onVisibility = () => {
      if (document.visibilityState === 'hidden' && mins === 0) {
        setVaultUnlockedAt(null);
      } else if (document.visibilityState === 'visible' && mins > 0) {
        if (Date.now() - vaultUnlockedAt >= mins * 60_000) {
          setVaultUnlockedAt(null);
        }
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    let timer: number | undefined;
    if (mins > 0) {
      const remaining = Math.max(1000, mins * 60_000 - (Date.now() - vaultUnlockedAt));
      timer = window.setTimeout(() => setVaultUnlockedAt(null), remaining);
    }
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      if (timer) window.clearTimeout(timer);
    };
  }, [hasPinVault, settings.autoLockMinutes, vaultUnlockedAt]);

  const homeWallpaperUrl = useMediaBlobUrl(settings.homeWallpaper);

  // Sync theme, surfaces, blur, font, radius, spacing, and animation tokens into CSS variables + <html> attributes
  useEffect(() => {
    const root = document.documentElement;
    const blurOpts = settings.blurOptions ?? blurOptionsFromPreset(settings.blurStyle);
    const { filter: blurFilter, active: hasBlur } = computeBlurFilter(blurOpts);
    const cardBlurOpts = { ...blurOpts, radius: Math.min(10, blurOpts.radius) };
    const { filter: cardBlurFilter } = computeBlurFilter(cardBlurOpts);

    const anim = settings.animation;
    const animStyle = anim.style ?? 'blur-in';
    const isAnimOff = anim.speed === 'off' || animStyle === 'none';
    const baseDurationMs = anim.customDurationMs ?? ANIMATION_DURATION_MS[anim.speed];
    const speedMult = Math.max(0.5, Math.min(2.5, anim.speedMultiplier ?? 1));
    const durationMs = isAnimOff ? 0 : Math.max(50, Math.round(baseDurationMs / speedMult));
    const intensity = Math.max(0.4, Math.min(1.8, anim.intensity ?? 1));
    const distancePx = Math.round(10 * intensity);
    const scaleStart = (1 - 0.03 * intensity).toFixed(3);
    const morphCfg = settings.morphing ?? DEFAULT_MORPHING_CONFIG;

    root.classList.toggle('dark', activeTheme.isDark);
    root.style.setProperty('--nx-bg', activeTheme.colors.background);
    root.style.setProperty('--nx-surface', activeTheme.colors.surface);
    root.style.setProperty('--nx-surface-alt', activeTheme.colors.surfaceAlt);
    root.style.setProperty('--nx-text', activeTheme.colors.text);
    root.style.setProperty('--nx-text-muted', activeTheme.colors.textMuted);
    root.style.setProperty('--nx-accent', activeTheme.colors.accent);
    root.style.setProperty('--nx-accent-contrast', activeTheme.colors.accentContrast);
    root.style.setProperty('--nx-border', activeTheme.colors.border);
    const effectiveBodyFont = settings.fontBody || activeTheme.fontBody;
    const effectiveDisplayFont = settings.fontDisplay || activeTheme.fontDisplay;
    const effectiveNoteTitleFont = settings.fontNoteTitle || effectiveDisplayFont;
    root.style.setProperty(
      '--nx-font-body',
      resolveFontStack(effectiveBodyFont, customFonts),
    );
    root.style.setProperty(
      '--nx-font-display',
      resolveFontStack(effectiveDisplayFont, customFonts),
    );
    root.style.setProperty(
      '--nx-font-note-title',
      resolveFontStack(effectiveNoteTitleFont, customFonts),
    );
    root.style.setProperty('--nx-radius', `${activeTheme.cornerRadius}px`);
    root.style.setProperty('--nx-spacing', String(activeTheme.spacingScale));
    root.style.setProperty('--nx-anim-duration', `${durationMs}ms`);
    root.style.setProperty('--nx-anim-easing', ANIMATION_EASING_CSS[anim.easing]);
    root.style.setProperty('--nx-anim-distance', `${distancePx}px`);
    root.style.setProperty('--nx-anim-scale', scaleStart);
    root.style.setProperty('--nx-blur-filter', blurFilter);
    root.style.setProperty('--nx-blur-card-filter', cardBlurFilter);

    root.setAttribute('data-app-surface', settings.appSurface || 'solid-paper');
    root.setAttribute('data-note-surface', settings.noteSurface || 'solid-paper');
    root.setAttribute('data-has-blur', hasBlur ? 'true' : 'false');
    root.setAttribute(
      'data-performance-mode',
      settings.performanceMode ? 'true' : 'false',
    );
    root.setAttribute('data-anim-style', animStyle);
    root.setAttribute(
      'data-anim-interactive',
      anim.interactiveMotion === false ? 'false' : 'true',
    );
    root.setAttribute(
      'data-anim-stagger',
      anim.staggerCards === false ? 'false' : 'true',
    );
    root.setAttribute('data-reduce-motion', isAnimOff ? 'true' : 'false');
    root.setAttribute(
      'data-respect-reduced',
      anim.respectReducedMotion ? 'true' : 'false',
    );
    root.setAttribute(
      'data-immersive',
      settings.immersiveMode ? 'true' : 'false',
    );
    root.setAttribute('data-card-morph', settings.performanceMode ? 'off' : morphCfg.cardMorph);
    root.setAttribute('data-toolbar-morph', settings.performanceMode ? 'off' : morphCfg.toolbarMorph);
    root.setAttribute('data-corner-morph', morphCfg.cornerMorph ? 'true' : 'false');

    const scrollCfg = settings.scrollAnimation ?? {
      style: 'fade-rise' as const,
      intensity: 1,
      repeat: false,
      smoothScroll: true,
      progressBar: true,
    };
    const scrollIntensity = Math.max(0.4, Math.min(1.6, scrollCfg.intensity ?? 1));
    root.setAttribute('data-scroll-style', settings.performanceMode ? 'none' : scrollCfg.style);
    root.setAttribute('data-smooth-scroll', scrollCfg.smoothScroll && !settings.performanceMode ? 'true' : 'false');
    root.style.setProperty('--nx-scroll-dist', `${Math.round(20 * scrollIntensity)}px`);
    root.style.setProperty('--nx-scroll-scale', (1 - 0.055 * scrollIntensity).toFixed(3));
    root.style.setProperty('--nx-scroll-scale-delta', (0.028 * scrollIntensity).toFixed(3));
    root.style.setProperty('--nx-scroll-tilt', `${(6.5 * scrollIntensity).toFixed(1)}deg`);
    root.style.setProperty('--nx-scroll-dim', Math.min(0.55, 0.32 * scrollIntensity).toFixed(3));
    root.style.setProperty(
      '--nx-scroll-duration',
      `${isAnimOff ? 0 : Math.max(180, Math.round(durationMs * 1.45))}ms`,
    );

    // Per-category motion curve variables (Curve Studio)
    const supportsLinearEasing =
      typeof CSS !== 'undefined' &&
      typeof CSS.supports === 'function' &&
      CSS.supports('animation-timing-function', 'linear(0, 1)');
    const motionDisabled = isAnimOff || Boolean(settings.performanceMode);
    for (const cat of MOTION_CATEGORIES) {
      const curve = getResolvedCategoryCurve(cat.id, settings.motionCurves);
      const resolved = resolveCurveCss(curve);
      const effectiveDuration = motionDisabled ? '0.01ms' : resolved.durationCss;
      const effectiveEasing = motionDisabled
        ? 'linear'
        : supportsLinearEasing
          ? resolved.easingCss
          : resolved.fallbackBezier;
      root.style.setProperty(`--nx-motion-${cat.id}-duration`, effectiveDuration);
      root.style.setProperty(`--nx-motion-${cat.id}-ease`, effectiveEasing);
    }

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', activeTheme.colors.background);

    if (ready) {
      writeLaunchCache(settings, activeTheme);
    }

    void applyImmersiveMode(settings.immersiveMode, activeTheme.isDark);
  }, [
    activeTheme,
    customFonts,
    ready,
    settings,
    settings.animation,
    settings.appSurface,
    settings.blurOptions,
    settings.blurStyle,
    settings.immersiveMode,
    settings.morphing,
    settings.motionCurves,
    settings.noteSurface,
    settings.performanceMode,
    settings.scrollAnimation,
  ]);

  // Briefly pause ambient wallpaper canvas during route/view transitions for crisp frame pacing
  useEffect(() => {
    signalMotionPause(460);
  }, [route.name]);

  // Hide scrollbars strictly on Opening splash and Home screen
  useEffect(() => {
    const hide = showOpening || route.name === 'home';
    document.documentElement.setAttribute('data-hide-scrollbar', hide ? 'true' : 'false');
    return () => {
      document.documentElement.setAttribute('data-hide-scrollbar', 'false');
    };
  }, [route.name, showOpening]);

  // Register daily mode chooser modal on back/Escape stack
  useBackHandler(dailyModalOpen, () => setDailyModalOpen(false));

  const routeRef = React.useRef(route);
  routeRef.current = route;

  const handleGlobalBack = useCallback(() => {
    if (popBackHandler()) return;
    if (routeRef.current.name !== 'home') {
      setRoute({ name: 'home' });
      return;
    }
    void exitNativeApp();
  }, []);

  useEffect(() => {
    let cleanup = () => {};
    let cancelled = false;
    registerHardwareBackButton(handleGlobalBack).then((fn) => {
      if (cancelled) fn();
      else cleanup = fn;
    });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (popBackHandler()) {
          e.preventDefault();
          return;
        }
        if (routeRef.current.name !== 'home') {
          e.preventDefault();
          setRoute({ name: 'home' });
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      cancelled = true;
      cleanup();
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [handleGlobalBack]);

  const dailyQuote = useMemo(
    () => pickQuote(quotes, settings.quotes, settings.appOpenCount),
    [quotes, settings.appOpenCount, settings.quotes],
  );

  const activeNotes = useMemo(() => notes.filter((n) => !n.trashedAt), [notes]);
  const trashedNotes = useMemo(() => notes.filter((n) => Boolean(n.trashedAt)), [notes]);

  const allTags = useMemo(() => {
    const tagSet = new Set<string>();
    for (const n of activeNotes) {
      for (const t of collectNoteAllTags(n)) {
        tagSet.add(t);
      }
    }
    return Array.from(tagSet).sort((a, b) => a.localeCompare(b));
  }, [activeNotes]);

  const markdownTemplates = useMemo<MarkdownTemplateDef[]>(() => {
    const list: MarkdownTemplateDef[] = [];
    for (const addon of addons) {
      if (!addon.enabled || !addon.markdownTemplates?.length) continue;
      list.push(...addon.markdownTemplates);
    }
    return list;
  }, [addons]);

  const widgetAddons = useMemo(
    () => addons.filter((a) => Boolean(a.widgetHtml)),
    [addons],
  );

  const handleUpdateSettings = useCallback(async (patch: Partial<AppSettings>) => {
    const persisted = await saveSettings((current) => {
      const merged: AppSettings = { ...current, ...patch, id: 'app-settings' };
      if (merged.userProfileSelected && !patch.profileSnapshots) {
        const tier: UserProfileMode = merged.userProfile ?? 'normal';
        return {
          ...patch,
          profileSnapshots: {
            ...(merged.profileSnapshots ?? {}),
            [tier]: extractProfileSnapshot(merged),
          },
        };
      }
      return patch;
    });
    setSettings(persisted);
  }, []);

  const handleSelectProfile = useCallback(
    async (target: UserProfileMode, forceClosestPreset = false) => {
      const latest = (await db.settings.get('app-settings')) ?? settings;
      let patch: Partial<AppSettings>;
      if (!latest.userProfileSelected) {
        const currentSnapshot = extractProfileSnapshot(latest);
        const seedSnapshots: Partial<Record<UserProfileMode, typeof currentSnapshot>> = {
          ...(latest.profileSnapshots ?? {}),
          power: latest.profileSnapshots?.power ?? currentSnapshot,
        };
        const baseForOnboarding: AppSettings = {
          ...latest,
          userProfile: 'power',
          profileSnapshots: seedSnapshots,
        };
        patch = buildProfileSwitchPatch(
          baseForOnboarding,
          target,
          themes,
          target !== 'power',
        );
      } else {
        patch = buildProfileSwitchPatch(latest, target, themes, forceClosestPreset);
      }
      const next = await saveSettings(patch);
      setSettings(next);
    },
    [settings, themes],
  );

  const handleCreateNote = useCallback(async (folderId?: string) => {
    const now = Date.now();
    const note: NoteDocument = {
      id: createId('note'),
      title: '',
      createdAt: now,
      updatedAt: now,
      folderId,
      blocks: [{ id: createId('txt'), type: 'text', spans: [{ text: '' }] }],
    };
    await db.notes.put(note);
    setNotes((prev) => [note, ...prev]);
    setRoute({ name: 'editor', noteId: note.id, initialMode: 'edit', isNewNote: true });
  }, []);

  const handleTrashNote = useCallback(async (noteId: string) => {
    const target = notes.find((n) => n.id === noteId);
    if (!target) return;
    const trashed: NoteDocument = {
      ...target,
      trashedAt: Date.now(),
      pinned: false,
    };
    await db.notes.put(trashed);
    setNotes((prev) => prev.map((n) => (n.id === noteId ? trashed : n)));
    if (routeRef.current.name === 'editor' && routeRef.current.noteId === noteId) {
      setRoute({ name: 'home' });
    }
  }, [notes]);

  const handleRestoreNote = useCallback(async (noteOrId: NoteDocument | string) => {
    const target =
      typeof noteOrId === 'string'
        ? notes.find((n) => n.id === noteOrId)
        : noteOrId;
    if (!target) return;
    const restored: NoteDocument = { ...target, trashedAt: undefined };
    await db.notes.put(restored);
    setNotes((prev) => [restored, ...prev.filter((n) => n.id !== restored.id)]);
  }, [notes]);

  const handlePermanentDeleteNote = useCallback(async (noteId: string) => {
    await db.transaction('rw', [db.notes, db.snapshots], async () => {
      await db.notes.delete(noteId);
      await db.snapshots.where('noteId').equals(noteId).delete();
    });
    setNotes((prev) => prev.filter((n) => n.id !== noteId));
  }, []);

  const handleEmptyTrash = useCallback(async () => {
    const ids = trashedNotes.map((n) => n.id);
    if (ids.length === 0) return;
    await db.transaction('rw', [db.notes, db.snapshots], async () => {
      await db.notes.bulkDelete(ids);
      await db.snapshots.where('noteId').anyOf(ids).delete();
    });
    setNotes((prev) => prev.filter((n) => !n.trashedAt));
  }, [trashedNotes]);

  const handleToggleLockNote = useCallback(
    async (noteId: string) => {
      const target = notes.find((n) => n.id === noteId);
      if (!target) return;
      if (!hasPinVault) {
        setPinModal({ mode: 'setup', lockNoteIdAfter: noteId });
        return;
      }
      if (!isVaultUnlocked) {
        setPinModal({ mode: 'unlock', toggleLockNoteIdAfter: noteId });
        return;
      }
      const updated: NoteDocument = { ...target, locked: !target.locked, updatedAt: Date.now() };
      await db.notes.put(updated);
      setNotes((prev) => prev.map((n) => (n.id === noteId ? updated : n)));
    },
    [hasPinVault, isVaultUnlocked, notes],
  );

  const handleOpenNoteRequest = useCallback(
    (noteId: string, initialMode?: 'read' | 'edit') => {
      const target = notes.find((n) => n.id === noteId);
      if (target?.locked && hasPinVault && !isVaultUnlocked) {
        setPinModal({ mode: 'unlock', openNoteIdAfter: noteId, openNoteMode: initialMode });
        return;
      }
      setRoute({ name: 'editor', noteId, initialMode });
    },
    [hasPinVault, isVaultUnlocked, notes],
  );

  const handleCreateNoteFromTemplate = useCallback(async (tpl: NoteTemplateRecord) => {
    const now = Date.now();
    const clonedBlocks = (JSON.parse(JSON.stringify(tpl.blocks)) as NoteDocument['blocks']).map((b) => ({
      ...b,
      id: createId(b.type === 'poster' ? 'poster' : b.type === 'box' ? 'box' : b.type === 'image' ? 'imgb' : 'txt'),
      createdAt: now,
      updatedAt: now,
    }));
    const note: NoteDocument = {
      id: createId('note'),
      title: tpl.name === 'Blank Fixed Grid Board' ? 'Untitled Grid Board' : tpl.name,
      createdAt: now,
      updatedAt: now,
      layoutMode: tpl.layoutMode ?? 'flow',
      fixedGrid: tpl.fixedGrid,
      tags: tpl.tags ? [...tpl.tags] : undefined,
      blocks: clonedBlocks,
    };
    await db.notes.put(note);
    setNotes((prev) => [note, ...prev]);
    setTemplatesOpen(false);
    setRoute({ name: 'editor', noteId: note.id, initialMode: 'edit', isNewNote: true });
  }, []);

  const handleScratchpadSaveNew = useCallback(
    async ({ title, text, tags }: { title: string; text: string; tags: string[] }) => {
      const now = Date.now();
      const note: NoteDocument = {
        id: createId('note'),
        title,
        createdAt: now,
        updatedAt: now,
        tags: tags.length > 0 ? tags : undefined,
        blocks: [{ id: createId('txt'), type: 'text', spans: [{ text }], createdAt: now, updatedAt: now }],
      };
      await db.notes.put(note);
      setNotes((prev) => [note, ...prev]);
      setScratchpadOpen(false);
    },
    [],
  );

  const handleScratchpadAppendDaily = useCallback(
    async ({ text, tags }: { text: string; tags: string[] }) => {
      const effectiveSettings = settings.dailyMode
        ? settings
        : { ...settings, dailyMode: 'note' as const };
      const entry = await ensureDailyEntry(effectiveSettings, activeTheme, true);
      if (!entry) return;
      const now = Date.now();
      let nextBlocks = [...entry.blocks];
      if (effectiveSettings.dailyMode === 'box' && nextBlocks[0]?.type === 'box') {
        const firstBox = nextBlocks[0];
        nextBlocks[0] = {
          ...firstBox,
          text: firstBox.text.trim() ? `${firstBox.text}\n${text}` : text,
          tags: tags.length > 0 ? Array.from(new Set([...(firstBox.tags ?? []), ...tags])) : firstBox.tags,
          updatedAt: now,
        };
      } else {
        const lastIdx = [...nextBlocks].map((b) => b.type).lastIndexOf('text');
        if (lastIdx !== -1 && nextBlocks[lastIdx].type === 'text') {
          const tb = nextBlocks[lastIdx];
          const existingText = tb.spans.map((s) => s.text).join('');
          const needsNewline = existingText.trim().length > 0 && !existingText.endsWith('\n');
          nextBlocks[lastIdx] = {
            ...tb,
            spans: [...tb.spans, { text: `${needsNewline ? '\n' : ''}${text}` }],
            updatedAt: now,
          };
        } else {
          nextBlocks.push({
            id: createId('txt'),
            type: 'text',
            spans: [{ text }],
            createdAt: now,
            updatedAt: now,
          });
        }
      }
      const updated: NoteDocument = {
        ...entry,
        tags: tags.length > 0 ? Array.from(new Set([...(entry.tags ?? []), ...tags])) : entry.tags,
        blocks: nextBlocks,
        updatedAt: now,
      };
      await db.notes.put(updated);
      setNotes(await db.notes.toArray());
      setScratchpadOpen(false);
    },
    [activeTheme, settings],
  );

  const handleCreateFolder = useCallback(async (name: string): Promise<FolderRecord | null> => {
    const clean = name.trim();
    if (!clean) return null;
    const folder: FolderRecord = {
      id: createId('fld'),
      name: clean,
      createdAt: Date.now(),
    };
    await db.folders.put(folder);
    setFolders((prev) => [...prev, folder]);
    return folder;
  }, []);

  const handleDeleteFolder = useCallback(async (folderId: string) => {
    await db.transaction('rw', [db.folders, db.notes], async () => {
      await db.folders.delete(folderId);
      const affected = await db.notes.where('folderId').equals(folderId).toArray();
      if (affected.length) {
        await db.notes.bulkPut(affected.map((n) => ({ ...n, folderId: undefined })));
      }
    });
    setFolders((prev) => prev.filter((f) => f.id !== folderId));
    setNotes((prev) =>
      prev.map((n) => (n.folderId === folderId ? { ...n, folderId: undefined } : n)),
    );
  }, []);

  const handleAssignFolder = useCallback(
    async (noteId: string, folderId: string | undefined) => {
      const target = notes.find((n) => n.id === noteId);
      if (!target) return;
      const updated: NoteDocument = { ...target, folderId, updatedAt: Date.now() };
      await db.notes.put(updated);
      setNotes((prev) => prev.map((n) => (n.id === noteId ? updated : n)));
    },
    [notes],
  );

  const handleSaveTags = useCallback(
    async (noteId: string, tags: string[]) => {
      const target = notes.find((n) => n.id === noteId);
      if (!target) return;
      const cleanTags = Array.from(new Set(tags.map((t) => t.trim()).filter(Boolean)));
      const updated: NoteDocument = { ...target, tags: cleanTags, updatedAt: Date.now() };
      await db.notes.put(updated);
      setNotes((prev) => prev.map((n) => (n.id === noteId ? updated : n)));
    },
    [notes],
  );

  const handleTogglePin = useCallback(
    async (noteId: string) => {
      const target = notes.find((n) => n.id === noteId);
      if (!target) return;
      const updated: NoteDocument = { ...target, pinned: !target.pinned };
      await db.notes.put(updated);
      setNotes((prev) => prev.map((n) => (n.id === noteId ? updated : n)));
    },
    [notes],
  );

  const handleChooseDailyMode = useCallback(
    async (mode: 'box' | 'note') => {
      const next = await saveSettings({ dailyMode: mode });
      setSettings(next);
      setDailyModalOpen(false);
      const entry = await ensureDailyEntry(next, activeTheme, true);
      if (entry) {
        setNotes(await db.notes.toArray());
      }
    },
    [activeTheme],
  );

  const handleOpenDaily = useCallback(async () => {
    if (!settings.dailyMode) {
      setDailyModalOpen(true);
      return;
    }
    const entry = await ensureDailyEntry(settings, activeTheme, true);
    if (entry) {
      setNotes(await db.notes.toArray());
      setRoute({ name: 'editor', noteId: entry.id, initialMode: 'edit' });
    }
  }, [activeTheme, settings]);

  const handleNoteSaved = useCallback((saved: NoteDocument) => {
    setNotes((prev) => {
      const idx = prev.findIndex((n) => n.id === saved.id);
      if (idx === -1) return [saved, ...prev];
      const next = [...prev];
      next[idx] = saved;
      return next;
    });
  }, []);

  const handleSelectTheme = useCallback(
    async (themeId: string, extraPatch?: Partial<AppSettings>) => {
      const target = themes.find((t) => t.id === themeId);
      const persisted = await saveSettings((current) => {
        const patch: Partial<AppSettings> = {
          ...(extraPatch ?? {}),
          activeThemeId: themeId,
        };
        if (target && !extraPatch?.animation) {
          patch.animation = {
            ...current.animation,
            speed: target.animationSpeed,
            easing: target.animationEasing,
          };
        }
        const merged: AppSettings = { ...current, ...patch, id: 'app-settings' };
        if (merged.userProfileSelected) {
          const tier: UserProfileMode = merged.userProfile ?? 'normal';
          patch.profileSnapshots = {
            ...(merged.profileSnapshots ?? {}),
            [tier]: extractProfileSnapshot(merged),
          };
        }
        return patch;
      });
      setSettings(persisted);
    },
    [themes],
  );

  const handleSaveTheme = useCallback(
    async (theme: ThemeDefinition) => {
      await db.themes.put(theme);
      await reloadAll();
    },
    [reloadAll],
  );

  const handleDeleteTheme = useCallback(
    async (themeId: string) => {
      await db.themes.delete(themeId);
      if (settings.activeThemeId === themeId) {
        await saveSettings({ activeThemeId: 'midnight-ink' });
      }
      await reloadAll();
    },
    [reloadAll, settings.activeThemeId],
  );

  const handleSaveQuote = useCallback(
    async (quote: QuoteItem) => {
      await db.quotes.put(quote);
      await reloadAll();
    },
    [reloadAll],
  );

  const handleDeleteQuote = useCallback(
    async (id: string) => {
      await db.quotes.delete(id);
      await reloadAll();
    },
    [reloadAll],
  );

  const handleToggleAddon = useCallback(
    async (
      addon: AddonRecord,
      enabled: boolean,
      approvedPermissions?: ExtensionPermission[],
    ) => {
      const nextRecord: AddonRecord = {
        ...addon,
        enabled,
        approvedPermissions: approvedPermissions ?? addon.approvedPermissions ?? [],
        installedAt: addon.installedAt || Date.now(),
      };
      await db.addons.put(nextRecord);
      await reloadAll();
    },
    [reloadAll],
  );

  const handleSavePosterTemplate = useCallback(
    async (
      template: PosterTemplate,
      includeImage: boolean,
      sourceImageBlobId?: string,
    ) => {
      let defaultImageBlobId: string | undefined;
      if (includeImage && sourceImageBlobId) {
        const src = await db.mediaBlobs.get(sourceImageBlobId);
        if (src) {
          const cloneId = createId('tplimg');
          await db.mediaBlobs.put({
            id: cloneId,
            mimeType: src.mimeType,
            blob: src.blob,
            width: src.width,
            height: src.height,
            createdAt: Date.now(),
          });
          defaultImageBlobId = cloneId;
        }
      }
      await db.posterTemplates.put({
        ...template,
        builtIn: false,
        defaultImageBlobId,
      });
      await reloadAll();
    },
    [reloadAll],
  );

  const handleDeletePosterTemplate = useCallback(
    async (templateId: string) => {
      const target = await db.posterTemplates.get(templateId);
      if (!target || target.builtIn) return;
      await db.posterTemplates.delete(templateId);
      if (target.defaultImageBlobId?.startsWith('tplimg-')) {
        await db.mediaBlobs.delete(target.defaultImageBlobId).catch(() => {});
      }
      await reloadAll();
    },
    [reloadAll],
  );

  const handleDailyOrderChange = useCallback(
    async (order: 'newest' | 'oldest') => {
      await handleUpdateSettings({ dailyBoxOrder: order });
      await reorderDailyLogBoxes(order);
      setNotes(await db.notes.toArray());
    },
    [handleUpdateSettings],
  );

  const activeNote =
    route.name === 'editor' ? notes.find((n) => n.id === route.noteId) : undefined;

  return (
    <div className="nx-app-shell relative">
      {showOpening && (
        <OpeningAnimationOverlay
          config={settings.openingAnimation ?? DEFAULT_OPENING_ANIMATION}
          performanceMode={Boolean(settings.performanceMode)}
          canExit={ready}
          onComplete={() => setShowOpening(false)}
        />
      )}
      {!ready ? (
        <div className="min-h-[100dvh]" aria-hidden="true" />
      ) : (
        <>
          {!showOpening && !settings.userProfileSelected && (
            <ProfilePickerModal
              mode="onboarding"
              currentProfile={settings.userProfile ?? 'normal'}
              savedSnapshots={settings.profileSnapshots}
              onSelect={(target, forceClosestPreset) => {
                void handleSelectProfile(target, forceClosestPreset);
              }}
            />
          )}
      {/* Custom Home Screen Wallpaper, Effects & Top-Layer Animation */}
      {route.name === 'home' && (
        <WallpaperBackdrop
          imageUrl={homeWallpaperUrl}
          fit={settings.homeWallpaperFit}
          scrimPct={settings.homeWallpaperScrim}
          isDark={activeTheme.isDark}
          accentColor={activeTheme.colors.accent}
          effects={settings.wallpaperEffects}
          respectReducedMotion={settings.animation.respectReducedMotion}
          performanceMode={Boolean(settings.performanceMode)}
        />
      )}

      <div className="relative z-10">
        {route.name === 'home' && (
          <HomeScreen
            notes={activeNotes}
            folders={folders}
            allTags={allTags}
            settings={settings}
            activeTheme={activeTheme}
            customFonts={customFonts}
            dailyQuote={dailyQuote}
            onCreateNote={handleCreateNote}
            onOpenNote={handleOpenNoteRequest}
            onDeleteNote={(id) => void handleTrashNote(id)}
            onRestoreNote={handleRestoreNote}
            onTogglePin={handleTogglePin}
            onCreateFolder={handleCreateFolder}
            onDeleteFolder={handleDeleteFolder}
            onAssignFolder={handleAssignFolder}
            onSaveTags={handleSaveTags}
            onOpenDaily={handleOpenDaily}
            onChooseDailyMode={handleChooseDailyMode}
            onToggleView={(homeView) => handleUpdateSettings({ homeView })}
            onUpdateSettings={handleUpdateSettings}
            onOpenSettings={() => setRoute({ name: 'settings' })}
            trashedCount={trashedNotes.length}
            hasPinVault={hasPinVault}
            isVaultUnlocked={isVaultUnlocked}
            onOpenScratchpad={() => setScratchpadOpen(true)}
            onOpenTemplates={() => setTemplatesOpen(true)}
            onOpenTrash={() => setTrashOpen(true)}
            onLockVault={() => setVaultUnlockedAt(null)}
            initialSearchOpen={Boolean(route.openSearch)}
          />
        )}

        {route.name === 'editor' && (
          <Suspense
            fallback={
              <div className="flex min-h-[60dvh] items-center justify-center text-sm text-[var(--nx-text-muted)]">
                Loading editor…
              </div>
            }
          >
            {activeNote ? (
              activeNote.locked && hasPinVault && !isVaultUnlocked ? (
                <div className="mx-auto flex min-h-[70dvh] max-w-md flex-col items-center justify-center px-6 text-center">
                  <div className="flex h-12 w-12 items-center justify-center rounded-[var(--nx-radius)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]">
                    <Lock className="h-6 w-6" aria-hidden="true" />
                  </div>
                  <h2 className="mt-3 text-base font-semibold text-[var(--nx-text)]">
                    {activeNote.title || 'Locked note'}
                  </h2>
                  <p className="mt-1 text-xs text-[var(--nx-text-muted)]">
                    Enter your PIN to unlock this protected note.
                  </p>
                  <div className="mt-4 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setRoute({ name: 'home' })}
                      className="nx-press min-h-[44px] rounded-[var(--nx-radius)] border border-[var(--nx-border)] px-4 text-xs font-medium text-[var(--nx-text)] cursor-pointer"
                    >
                      Back
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setPinModal({ mode: 'unlock', openNoteIdAfter: activeNote.id })
                      }
                      className="nx-press min-h-[44px] rounded-[var(--nx-radius)] bg-[var(--nx-accent)] px-5 text-xs font-semibold text-[var(--nx-accent-contrast)] cursor-pointer"
                    >
                      Unlock with PIN
                    </button>
                  </div>
                </div>
              ) : (() => {
                  const navigable = [...activeNotes]
                    .filter((n) => !(n.locked && hasPinVault && !isVaultUnlocked))
                    .sort((a, b) => {
                      const pa = a.pinned ? 1 : 0;
                      const pb = b.pinned ? 1 : 0;
                      if (pa !== pb) return pb - pa;
                      return (b.updatedAt || 0) - (a.updatedAt || 0);
                    });
                  const idx = navigable.findIndex((n) => n.id === activeNote.id);
                  const prevNoteId = idx > 0 ? navigable[idx - 1]?.id : undefined;
                  const nextNoteId = idx >= 0 && idx < navigable.length - 1 ? navigable[idx + 1]?.id : undefined;

                  return (
                    <LazyNoteEditor
                      key={activeNote.id}
                      initialNote={activeNote}
                      initialMode={route.initialMode}
                      isNewNote={Boolean(route.isNewNote)}
                      folders={folders}
                      allTags={allTags}
                      markdownTemplates={markdownTemplates}
                      widgetAddons={widgetAddons}
                      settings={settings}
                      activeTheme={activeTheme}
                      posterTemplates={posterTemplates}
                      customFonts={customFonts}
                      prevNoteId={prevNoteId}
                      nextNoteId={nextNoteId}
                      onNavigateNote={(noteId, mode = 'read') => {
                        setRoute({ name: 'editor', noteId, initialMode: mode });
                      }}
                      onOpenSearch={() => setRoute({ name: 'home', openSearch: true })}
                      onBack={() => setRoute({ name: 'home' })}
                      onNoteSaved={handleNoteSaved}
                      onCreateFolder={handleCreateFolder}
                      onAssignFolder={handleAssignFolder}
                      onSaveTags={handleSaveTags}
                      onTogglePin={handleTogglePin}
                      onToggleAddon={handleToggleAddon}
                      onSavePosterTemplate={handleSavePosterTemplate}
                      onDeletePosterTemplate={handleDeletePosterTemplate}
                      onUpdateSettings={handleUpdateSettings}
                      onTrashNote={handleTrashNote}
                      onToggleLock={handleToggleLockNote}
                    />
                  );
                })()
            ) : (
              <div className="mx-auto max-w-md px-6 py-20 text-center">
                <p className="text-sm text-[var(--nx-text-muted)]">Note not found.</p>
                <button
                  type="button"
                  onClick={() => setRoute({ name: 'home' })}
                  className="mt-4 min-h-[44px] rounded-[var(--nx-radius)] bg-[var(--nx-accent)] px-4 text-sm font-medium text-[var(--nx-accent-contrast)] cursor-pointer"
                >
                  Back to notes
                </button>
              </div>
            )}
          </Suspense>
        )}

        {route.name === 'settings' && (
          <Suspense
            fallback={
              <div className="flex min-h-[60dvh] items-center justify-center text-sm text-[var(--nx-text-muted)]">
                Loading settings…
              </div>
            }
          >
            <LazySettingsView
              settings={settings}
              activeTheme={activeTheme}
              themes={themes}
              quotes={quotes}
              customFonts={customFonts}
              addons={addons}
              toolbarLayouts={toolbarLayouts}
              onBack={() => setRoute({ name: 'home' })}
              onUpdateSettings={handleUpdateSettings}
              onSelectTheme={handleSelectTheme}
              onSaveTheme={handleSaveTheme}
              onDeleteTheme={handleDeleteTheme}
              onSaveQuote={handleSaveQuote}
              onDeleteQuote={handleDeleteQuote}
              onToggleAddon={handleToggleAddon}
              onDataChanged={() => reloadAll().then(() => undefined)}
              onDailyOrderChange={handleDailyOrderChange}
              isVaultUnlocked={isVaultUnlocked}
              onOpenPinSetup={() => setPinModal({ mode: 'setup' })}
              onOpenPinRemove={() => setPinModal({ mode: 'verify-remove' })}
              onLockVaultNow={() => setVaultUnlockedAt(null)}
              onSwitchProfile={handleSelectProfile}
            />
          </Suspense>
        )}
      </div>

      {/* Daily mode chooser modal when user taps Daily before picking a mode */}
      {dailyModalOpen && (
        <div
          className="nx-backdrop-enter fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Choose daily notes mode"
          onClick={() => setDailyModalOpen(false)}
        >
          <div
            className="nx-popover-enter nx-surface-card w-full max-w-md rounded-[var(--nx-radius)] p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-base font-semibold text-[var(--nx-text)]">
              Choose your daily notes mode
            </h2>
            <p className="mt-1.5 text-sm text-[var(--nx-text-muted)]">
              You can change this anytime under Settings → Daily notes.
            </p>
            <div className="mt-4 space-y-2.5">
              <button
                type="button"
                onClick={async () => {
                  await handleChooseDailyMode('box');
                  const entry = await ensureDailyEntry(
                    { ...settings, dailyMode: 'box' },
                    activeTheme,
                    true,
                  );
                  if (entry) {
                    setNotes(await db.notes.toArray());
                    setRoute({ name: 'editor', noteId: entry.id, initialMode: 'edit' });
                  }
                }}
                className="w-full rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] p-3.5 text-left hover:border-[var(--nx-accent)] cursor-pointer"
              >
                <div className="text-sm font-semibold text-[var(--nx-text)]">Daily box mode</div>
                <div className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
                  One running “Daily Log” note with a dated box each day.
                </div>
              </button>

              <button
                type="button"
                onClick={async () => {
                  await handleChooseDailyMode('note');
                  const entry = await ensureDailyEntry(
                    { ...settings, dailyMode: 'note' },
                    activeTheme,
                    true,
                  );
                  if (entry) {
                    setNotes(await db.notes.toArray());
                    setRoute({ name: 'editor', noteId: entry.id, initialMode: 'edit' });
                  }
                }}
                className="w-full rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] p-3.5 text-left hover:border-[var(--nx-accent)] cursor-pointer"
              >
                <div className="text-sm font-semibold text-[var(--nx-text)]">Daily note mode</div>
                <div className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
                  A separate note for each day, grouped by month on the home screen.
                </div>
              </button>
            </div>
          </div>
        </div>
      )}

      {trashOpen && (
        <TrashBinModal
          trashedNotes={trashedNotes}
          onClose={() => setTrashOpen(false)}
          onRestore={async (noteId) => {
            await handleRestoreNote(noteId);
          }}
          onDeleteForever={handlePermanentDeleteNote}
          onEmptyTrash={handleEmptyTrash}
        />
      )}

      {scratchpadOpen && (
        <QuickScratchpadModal
          onClose={() => setScratchpadOpen(false)}
          onSaveAsNote={handleScratchpadSaveNew}
          onAppendToDaily={handleScratchpadAppendDaily}
        />
      )}

      {templatesOpen && (
        <NoteTemplateModal
          onClose={() => setTemplatesOpen(false)}
          onUseTemplate={handleCreateNoteFromTemplate}
        />
      )}

      {pinModal && (
        <PinVaultModal
          mode={pinModal.mode}
          pinSalt={settings.pinSalt}
          pinHash={settings.pinHash}
          recoveryHash={settings.recoveryHash}
          onCancel={() => setPinModal(null)}
          onSetupComplete={async ({ pinHash, pinSalt, recoveryHash }) => {
            await handleUpdateSettings({ pinHash, pinSalt, recoveryHash });
            setVaultUnlockedAt(Date.now());
            const lockId = pinModal.lockNoteIdAfter;
            setPinModal(null);
            if (lockId) {
              const target = notes.find((n) => n.id === lockId);
              if (target) {
                const updated: NoteDocument = { ...target, locked: true, updatedAt: Date.now() };
                await db.notes.put(updated);
                setNotes((prev) => prev.map((n) => (n.id === lockId ? updated : n)));
              }
            }
          }}
          onVerified={async () => {
            const action = pinModal;
            setPinModal(null);
            if (action.mode === 'verify-remove') {
              await handleUpdateSettings({
                pinHash: undefined,
                pinSalt: undefined,
                recoveryHash: undefined,
              });
              setVaultUnlockedAt(null);
              const unlockedNotes = notes
                .filter((n) => n.locked)
                .map((n) => ({ ...n, locked: false }));
              if (unlockedNotes.length > 0) {
                await db.notes.bulkPut(unlockedNotes);
                setNotes((prev) => prev.map((n) => (n.locked ? { ...n, locked: false } : n)));
              }
              return;
            }
            setVaultUnlockedAt(Date.now());
            if (action.toggleLockNoteIdAfter) {
              const target = notes.find((n) => n.id === action.toggleLockNoteIdAfter);
              if (target) {
                const updated: NoteDocument = { ...target, locked: !target.locked, updatedAt: Date.now() };
                await db.notes.put(updated);
                setNotes((prev) => prev.map((n) => (n.id === target.id ? updated : n)));
              }
            } else if (action.openNoteIdAfter) {
              triggerHaptic('tap');
              setRoute({
                name: 'editor',
                noteId: action.openNoteIdAfter,
                initialMode: action.openNoteMode,
              });
            }
          }}
        />
      )}

        </>
      )}
    </div>
  );
}
