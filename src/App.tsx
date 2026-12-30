import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import type { NoteDocument } from './types/document';
import type {
  AddonRecord,
  AppSettings,
  CustomFontRecord,
  PosterTemplate,
  QuoteItem,
  ThemeDefinition,
  ToolbarLayoutAddon,
} from './types/settings';
import {
  ANIMATION_DURATION_MS,
  ANIMATION_EASING_CSS,
  resolveFontStack,
} from './core/constants';
import { popBackHandler, useBackHandler } from './core/backStack';
import { createId } from './core/dates';
import { ensureDailyEntry, reorderDailyLogBoxes } from './core/dailyNotes';
import { db, ensureDbReady, loadAllCustomFonts, saveSettings } from './core/db';
import { DEFAULT_POSTER_TEMPLATES, DEFAULT_SETTINGS, DEFAULT_THEMES } from './core/defaults';
import {
  applyImmersiveMode,
  exitNativeApp,
  registerHardwareBackButton,
} from './core/native';
import { pickQuote } from './core/quotes';
import { HomeScreen } from './components/HomeScreen';
import { OfflineIndicator } from './components/OfflineIndicator';

// Lazy-load secondary modules so the home screen boots instantaneously.
const LazyNoteEditor = React.lazy(() => import('./components/NoteEditor'));
const LazySettingsView = React.lazy(() => import('./components/SettingsView'));

type RouteView =
  | { name: 'home' }
  | { name: 'editor'; noteId: string }
  | { name: 'settings' };

export default function App() {
  const [ready, setReady] = useState(false);
  const [route, setRoute] = useState<RouteView>({ name: 'home' });
  const [notes, setNotes] = useState<NoteDocument[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [themes, setThemes] = useState<ThemeDefinition[]>(DEFAULT_THEMES);
  const [quotes, setQuotes] = useState<QuoteItem[]>([]);
  const [posterTemplates, setPosterTemplates] = useState<PosterTemplate[]>(
    DEFAULT_POSTER_TEMPLATES,
  );
  const [addons, setAddons] = useState<AddonRecord[]>([]);
  const [toolbarLayouts, setToolbarLayouts] = useState<ToolbarLayoutAddon[]>([]);
  const [customFonts, setCustomFonts] = useState<CustomFontRecord[]>([]);
  const [dailyModalOpen, setDailyModalOpen] = useState(false);

  const reloadAll = useCallback(async (overrideSettings?: AppSettings) => {
    const [
      loadedSettings,
      allNotes,
      allThemes,
      allQuotes,
      allPosters,
      allAddons,
      allLayouts,
    ] = await Promise.all([
      overrideSettings ? Promise.resolve(overrideSettings) : db.settings.get('app-settings'),
      db.notes.toArray(),
      db.themes.toArray(),
      db.quotes.toArray(),
      db.posterTemplates.toArray(),
      db.addons.toArray(),
      db.toolbarLayouts.toArray(),
    ]);

    const effectiveSettings = loadedSettings ?? DEFAULT_SETTINGS;
    const enabledAddonIds = new Set(allAddons.filter((a) => a.enabled).map((a) => a.id));

    const visibleFonts = await loadAllCustomFonts(enabledAddonIds);

    setSettings(effectiveSettings);
    setNotes(allNotes);
    setAddons(allAddons);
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
      const s = await ensureDbReady();
      const loaded = await reloadAll(s);
      if (!active) return;

      const theme =
        loaded.allThemes.find((t) => t.id === s.activeThemeId) ?? DEFAULT_THEMES[0];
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

  // Sync theme, font, radius, spacing, and animation tokens into CSS variables + <html> dark class
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', activeTheme.isDark);
    root.style.setProperty('--nx-bg', activeTheme.colors.background);
    root.style.setProperty('--nx-surface', activeTheme.colors.surface);
    root.style.setProperty('--nx-surface-alt', activeTheme.colors.surfaceAlt);
    root.style.setProperty('--nx-text', activeTheme.colors.text);
    root.style.setProperty('--nx-text-muted', activeTheme.colors.textMuted);
    root.style.setProperty('--nx-accent', activeTheme.colors.accent);
    root.style.setProperty('--nx-accent-contrast', activeTheme.colors.accentContrast);
    root.style.setProperty('--nx-border', activeTheme.colors.border);
    root.style.setProperty(
      '--nx-font-body',
      resolveFontStack(activeTheme.fontBody, customFonts),
    );
    root.style.setProperty(
      '--nx-font-display',
      resolveFontStack(activeTheme.fontDisplay, customFonts),
    );
    root.style.setProperty('--nx-radius', `${activeTheme.cornerRadius}px`);
    root.style.setProperty('--nx-spacing', String(activeTheme.spacingScale));
    root.style.setProperty(
      '--nx-anim-duration',
      `${ANIMATION_DURATION_MS[settings.animation.speed]}ms`,
    );
    root.style.setProperty(
      '--nx-anim-easing',
      ANIMATION_EASING_CSS[settings.animation.easing],
    );
    root.setAttribute(
      'data-reduce-motion',
      settings.animation.speed === 'off' ? 'true' : 'false',
    );
    root.setAttribute(
      'data-respect-reduced',
      settings.animation.respectReducedMotion ? 'true' : 'false',
    );
    root.setAttribute(
      'data-immersive',
      settings.immersiveMode ? 'true' : 'false',
    );

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', activeTheme.colors.background);

    void applyImmersiveMode(settings.immersiveMode, activeTheme.isDark);
  }, [activeTheme, customFonts, settings.animation, settings.immersiveMode]);

  // Register daily mode chooser modal on back/Escape stack
  useBackHandler(dailyModalOpen, () => setDailyModalOpen(false));

  // Hardware back button (Android) and Escape key (browser):
  // 1) Close open popup/modal/menu/color picker
  // 2) Return from note or settings to home screen
  // 3) Exit app on home screen (native only)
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

  const handleUpdateSettings = useCallback(async (patch: Partial<AppSettings>) => {
    const next = await saveSettings(patch);
    setSettings(next);
  }, []);

  const handleCreateNote = useCallback(async () => {
    const now = Date.now();
    const note: NoteDocument = {
      id: createId('note'),
      title: '',
      createdAt: now,
      updatedAt: now,
      blocks: [{ id: createId('txt'), type: 'text', spans: [{ text: '' }] }],
    };
    await db.notes.put(note);
    setNotes((prev) => [note, ...prev]);
    setRoute({ name: 'editor', noteId: note.id });
  }, []);

  const handleDeleteNote = useCallback(async (noteId: string) => {
    await db.notes.delete(noteId);
    setNotes((prev) => prev.filter((n) => n.id !== noteId));
  }, []);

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
      setRoute({ name: 'editor', noteId: entry.id });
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
    async (themeId: string) => {
      const target = themes.find((t) => t.id === themeId);
      const patch: Partial<AppSettings> = { activeThemeId: themeId };
      if (target) {
        patch.animation = {
          ...settings.animation,
          speed: target.animationSpeed,
          easing: target.animationEasing,
        };
      }
      await handleUpdateSettings(patch);
    },
    [handleUpdateSettings, settings.animation, themes],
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
        await saveSettings({ activeThemeId: 'editorial-paper' });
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
    async (addonId: string, enabled: boolean) => {
      await db.addons.update(addonId, { enabled });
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

  if (!ready) {
    return (
      <div className="nx-app-shell flex items-center justify-center">
        <span className="text-sm text-[var(--nx-text-muted)]">Opening NOTESxFAST…</span>
      </div>
    );
  }

  return (
    <div className="nx-app-shell">
      {route.name === 'home' && (
        <HomeScreen
          notes={notes}
          settings={settings}
          activeTheme={activeTheme}
          customFonts={customFonts}
          dailyQuote={dailyQuote}
          onCreateNote={handleCreateNote}
          onOpenNote={(noteId) => setRoute({ name: 'editor', noteId })}
          onDeleteNote={handleDeleteNote}
          onOpenDaily={handleOpenDaily}
          onChooseDailyMode={handleChooseDailyMode}
          onToggleView={(homeView) => handleUpdateSettings({ homeView })}
          onOpenSettings={() => setRoute({ name: 'settings' })}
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
            <LazyNoteEditor
              initialNote={activeNote}
              settings={settings}
              activeTheme={activeTheme}
              posterTemplates={posterTemplates}
              customFonts={customFonts}
              onBack={() => setRoute({ name: 'home' })}
              onNoteSaved={handleNoteSaved}
            />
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
          />
        </Suspense>
      )}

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
            className="nx-popover-enter w-full max-w-md rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-6 shadow-xl"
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
                    setRoute({ name: 'editor', noteId: entry.id });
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
                    setRoute({ name: 'editor', noteId: entry.id });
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

      <OfflineIndicator />
    </div>
  );
}
