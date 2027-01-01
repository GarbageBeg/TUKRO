# TUKRO — Compact Architecture Map

Offline-first React 19 + Vite + TypeScript + Dexie (IndexedDB) + Tailwind CSS v4 notes workspace (music removed; sandboxed extension support preserved).

## Entry & App Shell
- `src/main.tsx` — Boots React, registers offline PWA service worker (browser only), loads KaTeX + `@fontsource` fonts + `index.css`.
- `src/App.tsx` — Root state (`notes`, `folders`, `settings`, `themes`, `quotes`, `posterTemplates`, `addons`, `customFonts`), instant launch-cache splash while Dexie hydrates, CSS var/theme/motion syncing, atomic theme/settings writes, hardware back/ESC handling, PIN vault lock timer, routing (`home` | `editor` | `settings`), global modals.

## Types (`src/types/`)
- `document.ts` — `NoteDocument`, `NoteBlock` (`text`|`box`|`image`|`poster`), `TextSpan`, `FolderRecord`, `NoteSnapshotRecord`, `BoxStylePreset`, `NoteTemplateRecord`, `FixedGridConfig`.
- `settings.ts` — `AppSettings`, `ThemeDefinition`, `ToolbarConfig`, `HomeCustomizationConfig`, `AnimationConfig`, `MorphingConfig`, `OpeningAnimationConfig`, `ScrollAnimationConfig`, `WallpaperEffectsConfig`, `AddonRecord`, `UserProfileMode`.

## Storage (`src/storage/`)
- `db.ts` — `NotesxFastDB` Dexie schema + `ensureDbReady` (safe built-in backfill), serialized `saveSettings` write queue, `saveNoteSnapshot`, `purgeExpiredTrash`, custom font loader, text/tag/preview extractors.
- `defaults.ts` — 10 curated light/pastel/dark/OLED/high-contrast themes, 6 quick note templates, 9 starter quotes, box/poster presets, morph/scroll/opening defaults.
- `daily.ts` — `ensureDailyEntry`, `reorderDailyLogBoxes` for daily box/note journaling.
- `backup.ts` — Full `.zip` workspace backup/restore (`JSZip`), image compression, `useMediaBlobUrl`.
- `configIO.ts` — Settings/theme/quote/toolbar JSON config export & import.
- `vault.ts` — PBKDF2/SHA-256 PIN vault hashing & recovery key verification.

## Editor & Reader (`src/editor/`)
- `NoteEditor.tsx` — Main read/edit coordinator, autosave, undo/redo, slash/color/math syntax, export, snapshots, lightbox, box/poster/text/grid blocks; delegates UI to `NoteEditorToolbar.tsx` & `NoteEditorPanels.tsx`.
- `NoteEditorToolbar.tsx` — `FocusModeDock` & `FloatingEditorToolbar` (quick tools, overflow, keyboard offset).
- `NoteEditorPanels.tsx` — `NoteEditorHeader`, `NoteMetaBar`, `NoteActionDrawer`, `NoteFindBar`, `NoteAttachmentsStrip`.
- `TextBlockEditor.tsx` — Rich inline-span text block with color syntax & math auto-eval.
- `MarkdownView.tsx` — Markdown + KaTeX + custom color-span renderer.
- `FixedGridView.tsx` — Drag/resize snap-grid board layout for fixed-grid notes.
- `ResizableBox.tsx` — Collapsible/draggable callout & log box block.
- `BoxPopup.tsx` — Box styling, tags, presets & full editor popup.
- `PosterBlock.tsx` & `PosterStudioModal.tsx` — Visual poster card block + studio modal (image crop/fit, textures, typography, templates).
- `NoteSnapshotModal.tsx` — Version history diff/restore modal.
- `ReadingLightbox.tsx` — Pinch/zoom/swipe media lightbox for reading mode.
- `syntax.ts` — `SYSTEM_FONTS`, `resolveFontStack`, `EDITOR_TOOLBAR_META`, `READING_GESTURE_ACTION_META`, color token parser, math evaluator, undo/redo `HistoryState`.
- `gridAndExport.ts` — Grid collision/placement helpers + `.md`/`.txt`/`.html`/`.zip` note exporters.

## Animations & Motion (`src/animations/`)
- `motion.ts` — `ANIMATION_DURATION_MS`, `ANIMATION_EASING_CSS`, `SCROLL_ANIMATION_META`, `useScrollMotion`, `useReadingGestures`, `useKeyboardOffset`, `signalMotionPause`/`subscribeMotionGuard`.
- `wallpapers.ts` — Ambient effect metadata, filters & CSS animation presets.
- `WallpaperBackdrop.tsx` — Canvas particle/ambient effects + wallpaper image scrim.
- `OpeningAnimationOverlay.tsx` — Splash launch animations (`morph-icon`, `letter-bloom`, `glass-ripple`, `zoom-wipe`).
- `ScrollProgressBar.tsx` — GPU `scaleX` reading/scroll hairline indicator.
- `AnimationStudio.tsx` — Live motion preview & settings studio (opening, transitions, morphing, scroll, wallpapers).

## Extensions (`src/extensions/`)
- `extensionHost.ts` — Manifest validator, `normalizeInstalledAddons`, `.zip`/JSON addon installer & permission sandbox (`note:read`, `note:insert`, `storage:widget`).
- `extensionExport.ts` — Export installed addon packs as `.zip`.
- `AddonsPanel.tsx` — Extension manager UI + permission approval.
- `SandboxedWidgetFrame.tsx` — Isolated `iframe` widget runner (`postMessage` bridge).

## UI & Home (`src/ui/`)
- `HomeScreen.tsx` — Home coordinator (greeting, quote, search, folders, continue/favorites, cards/list/gallery/horizontal views, top/bottom/side toolbar); delegates to `HomeNoteItems.tsx` & `HomeOverlays.tsx`.
- `HomeNoteItems.tsx` — `NoteCardOrRow` & `NoteGalleryTile` (swipe, long-press, multi-select, thumbnails, PIN masking).
- `HomeOverlays.tsx` — View/filter popups, undo-delete toast, quick-action sheet, batch bar/modals, folder/tag modals.
- `SettingsView.tsx` — Hub/List/Tabs settings shell, search, profile switcher, security/vault, data; delegates to `SettingsViewSections.tsx` (power panels) & `AdaptiveSettingsPanels.tsx` (normal/advanced presets).
- `ThemeEditor.tsx`, `ToolbarCustomizer.tsx`, `QuoteManager.tsx`, `BackupPanel.tsx`, `SettingsConfigModal.tsx`, `ProfilePickerModal.tsx`.
- `FolderTagModals.tsx`, `NoteTemplateModal.tsx`, `QuickScratchpadModal.tsx`, `TrashBinModal.tsx`, `PinVaultModal.tsx`, `OfflineIndicator.tsx`, `PWAInstallButton.tsx`, `SwipeableNoteItem.tsx`, `VirtualList.tsx`, `TukroLogo.tsx`.
- `utils.ts` — Dates, IDs, LIFO back stack (`useBackHandler`), calibrated haptics (`triggerHaptic`), `useLongPress`, Capacitor native/export helpers, `pickQuote`.
- `surfaces.ts`, `toolbarIcons.tsx`, `userProfiles.ts` — Surface/blur presets, custom toolbar icons, Normal/Advanced/Power profile presets.

## Styles (`src/styles/` & `src/index.css`)
- `index.css` — Tailwind v4 entry importing `base.css`, `surfaces.css`, `animations.css`.

## Data Flow
`App.tsx` loads IndexedDB via `storage/db.ts` -> passes state & callbacks to `ui/HomeScreen.tsx`, `editor/NoteEditor.tsx`, `ui/SettingsView.tsx` -> mutations write to Dexie and update React state; CSS vars on `<html>` drive `styles/*.css` and `animations/*`.
