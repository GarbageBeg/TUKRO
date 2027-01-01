# TUKRO

A fast, offline-first personal notes Progressive Web App built with **React 19**, **TypeScript**, **Vite**, **Tailwind CSS v4**, **Dexie (IndexedDB)**, **KaTeX**, and **JSZip**. All notes, media, custom fonts, themes, and extensions are stored privately on your device with zero mandatory cloud services, external CDNs, or telemetry.

---

## What It Can Do

### Writing, Layout & Organization
- **Dual Reading & Edit Modes**: Smoothly switch between distraction-free **Reading mode** (with typography controls, hairline scroll progress, swipe/pinch gestures, and a pinch-zoom media lightbox) and **Edit mode** with customizable floating/docked toolbars.
- **Rich Blocks & Inline Syntax**: Combine rich text blocks with inline color syntax (`colorname(text)`), collapsible/styled **Boxes**, visual **Poster Cards** (with Poster Studio crop, textures, and templates), images, Markdown formatting, and offline **KaTeX** math evaluation & rendering.
- **Flexible Home & Board Layouts**: View notes on the Home screen as **Cards**, **List** (virtualized), **Gallery**, or horizontal shelves, plus **Fixed-Grid Boards** inside notes for drag-and-resize layouts.
- **Daily Notes, Quick Capture & Organization**: Choose between **Daily Note** mode (grouped by month) or a running **Daily Log** box, jot ideas quickly in **Quick Scratchpad**, start from **Note Templates**, organize with **Folders**, **Tags**, and **Favorites/Pinning**, restore checkpoints via **Note Snapshots**, and recover deleted notes from the 30-day **Trash Bin**.
- **Private PIN Vault & Portable ZIP Backups**: Lock individual notes locally using salted PBKDF2/SHA-256 PIN hashing with auto-lock timers, and export/restore full portable `.zip` backups (`notes.json`, `settings.json`, `themes.json`, `quotes.json`, `images/`, and `fonts/`) or JSON config snapshots.

### Appearance, Profiles & Motion Studio
- **Adaptive Experience Profiles**: Switch anytime between **Normal** (clean essentials), **Advanced** (curated look/motion/layout presets), and **Power** (full granular control over every setting).
- **Theme, Surface & Font Studio**: Ships with curated dark/light themes (defaulting to **Midnight Ink**), a custom theme & named syntax color editor, **16 Surface Styles**, custom blur/saturation/brightness/contrast filters, and local `.ttf`/`.woff2` font importing.
- **Animation Studio & Ambient Wallpapers**: Customize launch **Opening Animations** (*Morph Icon, Letter Bloom, Glass Ripple, Zoom Wipe*), page transitions, card/toolbar morphing, **14 Scroll Reveal Animations**, tactile haptics, `prefers-reduced-motion` support, and GPU-friendly canvas wallpaper effects (*Bokeh, Rain, Snow, Grid, Aurora, Fireflies, Starfield, Waves, Petals, Nebula, Sunbeams*).

### Sandboxed Extension Support
TUKRO preserves full **Extension Host (v2)** support under **Settings → Extensions** so you can install your own offline add-ons without bundling bloat:
- **`data` packs**: Zero-script JSON/ZIP bundles adding custom **themes**, **quotes**, **poster templates**, **Markdown templates**, **toolbar layouts**, or **`.ttf`/`.woff2` fonts**.
- **`widget` & `hybrid` extensions**: Self-contained interactive HTML/CSS/JS widgets rendered inside notes via an origin-less `<iframe sandbox="allow-scripts">` with strict offline CSP.
- **Permission-Gated**: Extensions start disabled on import and ask explicit permission approval (`note:read`, `note:insert`, `storage:widget`) before accessing note data or isolated `IndexedDB` widget storage.

---

## How It Works

### Architecture (`src/`)
TUKRO is organized into focused, single-purpose modules:

- **`src/App.tsx` & `src/main.tsx`**: Hydrates IndexedDB state, syncs active theme/surface/blur/animation CSS variables onto `<html>`, manages the PIN vault auto-lock timer, hardware/Escape back stack, and lazy-loads secondary routes.
- **`src/storage/`**: Local persistence layer powered by Dexie (`notesxfast-db` IndexedDB) — `db.ts` (tables & query helpers), `defaults.ts` (starter notes, themes, templates), `daily.ts` (daily journal sync), `backup.ts` (`JSZip` full backup/restore & media blob URLs), `configIO.ts` (JSON settings export/import), and `vault.ts` (PIN hashing/verification).
- **`src/editor/`**: Writing and reading engine — `NoteEditor.tsx`, `NoteEditorToolbar.tsx`, `NoteEditorPanels.tsx`, `TextBlockEditor.tsx`, `MarkdownView.tsx` (Markdown + KaTeX + color tokens), `FixedGridView.tsx`, `ResizableBox.tsx`, `BoxPopup.tsx`, `PosterBlock.tsx`, `PosterStudioModal.tsx`, `NoteSnapshotModal.tsx`, `ReadingLightbox.tsx`, `syntax.ts`, and `gridAndExport.ts`.
- **`src/animations/`**: Motion & visual atmosphere — `motion.ts` (IntersectionObserver scroll reveals, touch reading gestures, VisualViewport keyboard offset, ambient pause guard), `WallpaperBackdrop.tsx`, `wallpapers.ts`, `OpeningAnimationOverlay.tsx`, `ScrollProgressBar.tsx`, and `AnimationStudio.tsx`.
- **`src/extensions/`**: Offline add-on runtime — `extensionHost.ts` (manifest validator & `.zip`/JSON installer), `extensionExport.ts`, `AddonsPanel.tsx`, and `SandboxedWidgetFrame.tsx` (`postMessage` bridge).
- **`src/ui/`**: Home screen (`HomeScreen.tsx`, `HomeNoteItems.tsx`, `HomeOverlays.tsx`), settings (`SettingsView.tsx`, `SettingsViewSections.tsx`, `AdaptiveSettingsPanels.tsx`, `ThemeEditor.tsx`, `ToolbarCustomizer.tsx`, `BackupPanel.tsx`, `QuoteManager.tsx`), modals, adaptive profiles (`userProfiles.ts`), and shared utilities (`utils.ts`, `surfaces.ts`, `toolbarIcons.tsx`).
- **`src/styles/` & `src/types/`**: Tailwind CSS v4 tokens, surface textures, keyframe animations, and TypeScript interfaces for documents and settings.

### Data & Security Flow
1. **100% Local Persistence**: Every edit writes directly to IndexedDB via Dexie; media attachments and custom fonts are stored as binary blobs in `mediaBlobs` and `fontBlobs` with automatic object-URL lifecycle management.
2. **CSS Variable Driven Styling**: Changing themes, surfaces, blur intensity, or animation timing updates root CSS custom properties and `data-*` attributes so the UI and motion engine react instantaneously without page reloads.
3. **Strict Widget Isolation**: User-installed extensions are validated on import (blocking unsafe ZIP paths and standalone executable scripts) and executed inside sandboxed iframes communicating strictly over typed `postMessage` events.

---

## Development & Build

### Prerequisites
- **Node.js 22+** and **npm**

### Commands
```bash
npm install
npm run dev      # Start Vite dev server at http://localhost:3000
npm run lint     # Type-check with tsc --noEmit
npm run build    # Build production bundle + offline Workbox service worker into dist/
npm run preview  # Preview the production dist/ build locally
```
