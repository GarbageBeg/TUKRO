import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import type { FolderRecord, NoteDocument } from './types/document';
import type {
  AddonRecord,
  AppSettings,
  CustomFontRecord,
  ExtensionPermission,
  MarkdownTemplateDef,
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
import { collectNoteAllTags, db, ensureDbReady, loadAllCustomFonts, saveSettings } from './core/db';
import { DEFAULT_POSTER_TEMPLATES, DEFAULT_SETTINGS, DEFAULT_THEMES } from './core/defaults';
import { mergePrebuiltWithInstalled } from './core/extensionHost';
import { useMediaBlobUrl } from './core/imageUtils';
import {
  applyImmersiveMode,
  exitNativeApp,
  registerHardwareBackButton,
} from './core/native';
import { pickQuote } from './core/quotes';
import { blurOptionsFromPreset, computeBlurFilter } from './core/surfaces';
import { HomeScreen } from './components/HomeScreen';
import { OfflineIndicator } from './components/OfflineIndicator';

// Lazy-load secondary modules so the home screen boots instantaneously.
const LazyNoteEditor = React.lazy(() => import('./components/NoteEditor'));
const LazySettingsView = React.lazy(() => import('./components/SettingsView'));

type RouteView =
  | { name: 'home' }
  | { name: 'editor'; noteId: string; initialMode?: 'read' | 'edit' }
  | { name: 'settings' };

export default function App() {
  const [ready, setReady] = useState(false);
  const [route, setRoute] = useState<RouteView>({ name: 'home' });
  const [notes, setNotes] = useState<NoteDocument[]>([]);
  const [folders, setFolders] = useState<FolderRecord[]>([]);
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
    const mergedAddons = mergePrebuiltWithInstalled(installedAddons);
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

  const homeWallpaperUrl = useMediaBlobUrl(settings.homeWallpaper);

  // Sync theme, surfaces, blur, font, radius, spacing, and animation tokens into CSS variables + <html> attributes
  useEffect(() => {
    const root = document.documentElement;
    const blurOpts = settings.blurOptions ?? blurOptionsFromPreset(settings.blurStyle);
    const { filter: blurFilter, active: hasBlur } = computeBlurFilter(blurOpts);

    const anim = settings.animation;
    const animStyle = anim.style ?? 'fade-lift';
    const isAnimOff = anim.speed === 'off' || animStyle === 'none';
    const durationMs = isAnimOff
      ? 0
      : (anim.customDurationMs ?? ANIMATION_DURATION_MS[anim.speed]);
    const intensity = Math.max(0.4, Math.min(1.8, anim.intensity ?? 1));
    const distancePx = Math.round(10 * intensity);
    const scaleStart = (1 - 0.03 * intensity).toFixed(3);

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
    root.style.setProperty('--nx-anim-duration', `${durationMs}ms`);
    root.style.setProperty('--nx-anim-easing', ANIMATION_EASING_CSS[anim.easing]);
    root.style.setProperty('--nx-anim-distance', `${distancePx}px`);
    root.style.setProperty('--nx-anim-scale', scaleStart);
    root.style.setProperty('--nx-blur-filter', blurFilter);

    root.setAttribute('data-app-surface', settings.appSurface || 'solid-paper');
    root.setAttribute('data-note-surface', settings.noteSurface || 'solid-paper');
    root.setAttribute('data-has-blur', hasBlur ? 'true' : 'false');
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

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', activeTheme.colors.background);

    void applyImmersiveMode(settings.immersiveMode, activeTheme.isDark);
  }, [
    activeTheme,
    customFonts,
    settings.animation,
    settings.appSurface,
    settings.blurOptions,
    settings.blurStyle,
    settings.immersiveMode,
    settings.noteSurface,
  ]);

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

  const allTags = useMemo(() => {
    const tagSet = new Set<string>();
    for (const n of notes) {
      for (const t of collectNoteAllTags(n)) {
        tagSet.add(t);
      }
    }
    return Array.from(tagSet).sort((a, b) => a.localeCompare(b));
  }, [notes]);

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
    const next = await saveSettings(patch);
    setSettings(next);
  }, []);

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
    setRoute({ name: 'editor', noteId: note.id, initialMode: 'edit' });
  }, []);

  const handleDeleteNote = useCallback(async (noteId: string) => {
    await db.notes.delete(noteId);
    setNotes((prev) => prev.filter((n) => n.id !== noteId));
  }, []);

  const handleRestoreNote = useCallback(async (note: NoteDocument) => {
    await db.notes.put(note);
    setNotes((prev) => [note, ...prev.filter((n) => n.id !== note.id)]);
  }, []);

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

  if (!ready) {
    return (
      <div className="nx-app-shell flex items-center justify-center">
        <span className="text-sm text-[var(--nx-text-muted)]">Opening NOTESxFAST…</span>
      </div>
    );
  }

  return (
    <div className="nx-app-shell relative">
      {/* Custom Home Screen Wallpaper Layer */}
      {route.name === 'home' && homeWallpaperUrl && (
        <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
          <img
            src={homeWallpaperUrl}
            alt=""
            className={`h-full w-full ${
              settings.homeWallpaperFit === 'contain' ? 'object-contain' : 'object-cover'
            }`}
          />
          <div
            className="absolute inset-0"
            style={{
              backgroundColor: activeTheme.isDark
                ? `rgba(12, 13, 16, ${Math.max(0, Math.min(85, settings.homeWallpaperScrim)) / 100})`
                : `rgba(247, 245, 240, ${Math.max(0, Math.min(85, settings.homeWallpaperScrim)) / 100})`,
            }}
          />
        </div>
      )}

      <div className="relative z-10">
        {route.name === 'home' && (
          <HomeScreen
            notes={notes}
            folders={folders}
            allTags={allTags}
            settings={settings}
            activeTheme={activeTheme}
            customFonts={customFonts}
            dailyQuote={dailyQuote}
            onCreateNote={handleCreateNote}
            onOpenNote={(noteId, initialMode) =>
              setRoute({ name: 'editor', noteId, initialMode })
            }
            onDeleteNote={handleDeleteNote}
            onRestoreNote={handleRestoreNote}
            onTogglePin={handleTogglePin}
            onCreateFolder={handleCreateFolder}
            onDeleteFolder={handleDeleteFolder}
            onAssignFolder={handleAssignFolder}
            onSaveTags={handleSaveTags}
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
                initialMode={route.initialMode}
                folders={folders}
                allTags={allTags}
                markdownTemplates={markdownTemplates}
                widgetAddons={widgetAddons}
                settings={settings}
                activeTheme={activeTheme}
                posterTemplates={posterTemplates}
                customFonts={customFonts}
                onBack={() => setRoute({ name: 'home' })}
                onNoteSaved={handleNoteSaved}
                onCreateFolder={handleCreateFolder}
                onAssignFolder={handleAssignFolder}
                onSaveTags={handleSaveTags}
                onTogglePin={handleTogglePin}
                onToggleAddon={handleToggleAddon}
                onSavePosterTemplate={handleSavePosterTemplate}
                onDeletePosterTemplate={handleDeletePosterTemplate}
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

      <OfflineIndicator />
    </div>
  );
}
