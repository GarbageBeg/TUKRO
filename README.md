# NOTESxFAST

A fast, offline-first notes Progressive Web App built with **React 19**, **TypeScript**, **Vite**, **Tailwind CSS v4**, **Dexie (IndexedDB)**, **KaTeX**, and **JSZip**. All notes, media, fonts, themes, and extensions live locally on your device with zero mandatory cloud services, external CDNs, or telemetry.

---

## What It Can Do

### Writing, Layout & Organization
- **Rich Local-First Notes**: Dual **Reading mode** and **Edit mode** with text blocks, inline colored syntax (`colorname(text)`), styled boxes, poster cards, images, Markdown formatting, and offline **KaTeX** math rendering.
- **Gap-Free Masonry & Views**: Switch Home between **Cards** (fixed masonry grid layout), **List**, and **Gallery**, with unified filtering via a floating **Filters** panel, folders, tags, pinning, and **Note Snapshots** (local version checkpoints).
- **Daily Notes & Quick Capture**: Choose between note-per-day or a single continuous **Daily Log** box, plus a **Quick Scratchpad** modal, custom **Note Templates**, and a 30-day **Trash Bin**.
- **Private PIN Vault & ZIP Backups**: Lock individual notes locally using salted SHA-256 PIN hashing and auto-lock timers, or export/restore full portable backups (`notes.json`, `settings.json`, `themes.json`, `quotes.json`, `images/`, and `fonts/`).

### Appearance, Animations & Ergonomics
- **Theme & Surface Studio**: Ships in **Midnight Ink** dark mode alongside curated light/dark presets, a custom theme editor with named syntax colors, **16 Surface Styles**, and custom blur, saturation, brightness, contrast, vignette, grain, and tint controls.
- **Ambient Wallpaper & Motion Engine**: Layered GPU-friendly ambient wallpaper effects (*Bokeh, Rain, Snow, Grid, Aurora, Fireflies, Starfield, Waves, Petals, Nebula, Sunbeams*), configurable page transitions (*Blur Dissolve*, etc.), whole-app scroll reveal animations, adaptive performance guard, `prefers-reduced-motion` support, and tactile haptics.
- **Toolbar & Reading Studio**: Customize Home and Editor toolbars (multi-row/column dock, button order, labels, icons, sizes, and collapsible quick row) plus dedicated **Reading mode** typography, hairline scroll progress, and swipe/pinch gestures.

### Built-In Music & Lyrics Player
Configured natively under **Settings → Music**:
- **Non-Overlapping Smart Docking**: Automatically stacks above the Home bottom tray and soft keyboard (`Auto`, `Above keys`, or `Bottom`), or scopes visibility to notes only.
- **Broad Audio & Folder Sub-Playlists**: Plays **MP3, M4A, FLAC, WAV, OGG, OPUS, AAC, WEBM, AIFF** and more (with normalized MIME handling and stable offline IndexedDB audio caching). On native Android builds, **NotesAudio** routes playback through **AndroidX Media3 ExoPlayer** for hardware/OS codec decoding including **Dolby Atmos (`E-AC-3` / `AC-3` / `AC-4`)**, **ALAC**, and high-res lossless **M4A/FLAC**. Import single files, drag-and-drop folders, or pick entire folders to create selectable folder sub-playlists with matching `.lrc` pairing.
- **Embedded & Live Inline Lyrics**: Reads offline embedded lyrics and cover artwork from **MP3 (ID3v2 `USLT`/`SYLT`/`APIC`)**, **M4A/MP4 (`©lyr`/`covr`)**, and **FLAC/OGG Vorbis (`LYRICS`/`SYNCEDLYRICS`/`METADATA_BLOCK_PICTURE`)**, attaches `.lrc`/`.txt` files, optionally queries an **LRCLIB**-compatible endpoint when toggled on, and shows live lyrics directly beside album art (*Replace artist*, *Title + lyric*, *2-line lyrics*, *1 line only*, or *Off*).
- **Customizable Layout, Presets & Gestures**: Reorder, hide, or align bar buttons, switch **6 edge-to-edge progress bar styles** (including **Full-bar scrub** and **Minimal Pill**), save/apply custom presets, and remap swipe **Left / Right / Up / Down** gestures with selectable touch zones.
- **Media Session & Native External Bridge**: Integrates with OS lock-screen/notification controls via the Web Media Session API, plus a built-in native Android **ExternalMedia** plugin (`MediaSessionManager` + `NotificationListenerService`) to read and control Spotify, YouTube, and other media apps in Android builds.

---

## How Extensions Work

NOTESxFAST includes a permission-gated **Extension Host (v2)** managed in **Settings → Extensions**. Extensions run 100% offline with strict validation and sandboxing—no remote scripts or arbitrary host execution are allowed.

### Extension Types
1. **`data` packs**: Zero-script JSON/ZIP bundles that add custom **themes**, **quotes**, **poster templates**, **Markdown templates**, **toolbar layouts**, or **`.ttf`/`.woff2` fonts**.
2. **`widget` extensions**: Self-contained interactive HTML/CSS/JS widgets displayed inside notes (or previewed in Settings).
3. **`hybrid` packs**: Combine data assets and a widget in one manifest.

### Prebuilt Extensions
- **Quick Math Pad**, **Word & Reading Stats**, **Focus Timer**, **Quick Scratchpad**, **Markdown Template Pack**
- **Color Text Studio**, **Quick Habit & Checklist Tracker**, **Date & Timestamp Formatter**, **Kanban Mini Task Board**, **Snippet & Boilerplate Library**, **Unit & Currency Offline Converter**

### Packaging & Security Model
- **Formats**: Import a single `.json` manifest or a `.zip` bundle containing `manifest.json` (or `addon.json`) at the archive root alongside referenced relative font/image assets.
- **Import Validation**: Rejects unsafe ZIP paths (`..` or leading `/`), rejects top-level `scripts`/`code`/`main`/`js` manifest fields, and blocks standalone script/executable files (`.js`, `.ts`, `.exe`, `.sh`, etc.) inside ZIPs.
- **Sandboxed Execution**: Widget HTML runs inside an origin-less `<iframe sandbox="allow-scripts">` injected with a strict offline CSP:
  ```text
  default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:;
  ```
- **Explicit Permissions**: Extensions start disabled after import and prompt you to review requested capabilities when enabled. You can also override widgets **Default / On / Off** per note and export/remix any extension as `.json` or `.zip`.

### Manifest Format & `postMessage` Widget API

Minimal widget manifest example (`my-greeting-widget.json`):

```json
{
  "format": "notesxfast-addon",
  "version": 1,
  "id": "my-hello-widget",
  "name": "My Greeting Widget",
  "description": "Counts note characters and inserts a timestamped line.",
  "author": "You",
  "kind": "widget",
  "permissions": ["note:read", "note:insert", "storage:widget"],
  "widget": {
    "title": "Greeting Helper",
    "height": 150,
    "html": "<!doctype html><html><body style=\"font-family:system-ui;padding:12px;margin:0;color:inherit\"><div id=\"info\">Ready!</div><button id=\"btn\">Insert timestamp</button><script>window.addEventListener('message',(e)=>{if(e.data?.type==='nx:note')document.getElementById('info').textContent='Length: '+(e.data.text||'').length;if(e.data?.type==='nx:theme')document.body.style.color=e.data.textColor||'inherit';});document.getElementById('btn').onclick=()=>parent.postMessage({type:'nx:insertText',text:'**Updated:** '+new Date().toLocaleString()},'*');parent.postMessage({type:'nx:requestNote'},'*');</script></body></html>"
  }
}
```

Supported permissions & `window.parent.postMessage` messages:

| Permission | Outbound (`widget -> app`) | Inbound (`app -> widget`) | Purpose |
| :--- | :--- | :--- | :--- |
| *(automatic)* | — | `nx:theme` (`textColor`, `accent`, `isDark`) | Sync widget colors with active app theme |
| `note:read` | `nx:requestNote` | `nx:note` (`title`, `text`) | Read the active note content |
| `note:insert` | `nx:insertText` (`text`) | — | Insert Markdown/text into the open note |
| `storage:widget` | `nx:storageGet` (`key`), `nx:storageSet` (`key`, `value`) | `nx:storageValue` (`key`, `value`) | Persist private offline state in IndexedDB |
| `audio:playback` | — | — | Declared capability for audio-related extensions |
| `storage:local` | — | — | Declared capability for local storage extensions |

> You can also download starter `.json`, data-pack `.json`, and `.zip` bundles directly inside **Settings → Extensions → How to build one**.

---

## How to Build It

### Prerequisites
- **Node.js 24+** and **npm** (used for web development and CI builds)
- Optional for Android APK: **Java 21** (Temurin) and **Android SDK** (`ANDROID_HOME`)

### 1. Web & PWA Build

```bash
npm install
npm run dev      # Start Vite dev server at http://localhost:3000
npm run lint     # Type-check with tsc --noEmit
npm run build    # Build production bundle + offline Workbox service worker in dist/
npm run preview  # Preview the production dist/ build locally
```

### 2. Android APK Build (Native Capacitor + Media3)

The `android/` native project (`com.notesxfast.app`) is committed with pre-wired **NotesAudio** (AndroidX Media3 `ExoPlayer`) and **ExternalMedia** (`MediaSessionManager` + `NotificationListenerService`) Java plugins:

```bash
npm install
npm run build
npx cap sync android    # Syncs dist/ web bundle & plugins into android/
cd android && ./gradlew assembleDebug
```

The debug APK outputs to `android/app/build/outputs/apk/debug/app-debug.apk`.

#### Automated GitHub Actions APK Workflow
This repository includes `.github/workflows/build-android-apk.yml`, which automatically sets up Node.js 24 and Java 21 on `push` to `main`/`master` (or manual **Run workflow** dispatch), builds `dist/`, syncs Capacitor Android, runs `./gradlew assembleDebug`, and uploads **`NOTESxFAST-debug-apk`** as a workflow artifact.

### 3. Desktop Shell Readiness (Tauri)
Everything in `src/` relies exclusively on standard Web APIs (`IndexedDB`, `FontFace`, `HTMLCanvasElement`, `Blob`/`File`, Web Media Session, `prefers-reduced-motion`, and `env(safe-area-inset-*)`):
- Point Tauri's `frontendDist` to `../dist` and `devUrl` to `http://localhost:3000`.
- All IndexedDB persistence, JSZip backup/extension bundles, and custom fonts work natively inside WebKitGTK.

---

## Data Storage & Core Stack

- **IndexedDB (`notesxfast-db` via Dexie)**: `notes`, `folders`, `snapshots`, `boxPresets`, `noteTemplates`, `settings`, `themes`, `quotes`, `posterTemplates`, `addons`, `toolbarLayouts`, `mediaBlobs` (note images, wallpapers, cached audio/album art), `fontBlobs`, and `widgetStorage`.
- **`localStorage`**: Music bar visual presets, playlist metadata, playback position, and active folder sub-playlist filter (`notesxfast.music.*`).
- **Key Packages**: `react`, `react-dom`, `dexie`, `jszip`, `katex`, `lucide-react`, `@capacitor/*`, `tailwindcss`, `vite`, and `vite-plugin-pwa`.
