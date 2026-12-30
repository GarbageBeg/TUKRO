# NOTESxFAST

A fast, fully offline, local-first notes Progressive Web App built with React, TypeScript, Vite, Dexie (IndexedDB), and JSZip. It makes zero network requests at runtime and ships with zero external fonts, CDNs, analytics, or cloud services.

## Run & Build

```bash
npm install
npm run dev      # Start local dev server
npm run build    # Produce production build + offline service worker in dist/
npm run preview  # Preview the production build locally
```

## Where Data Is Stored

All user data lives strictly in the browser's **IndexedDB** database named `notesxfast-db` (via Dexie). No note content is stored in `localStorage`.

Tables:
- `notes` — JSON block documents (`text` with styled spans, `box`, `image`, `poster`) plus optional `wallpaper`, `dailyDate`, and `isDailyLog`.
- `settings` — Appearance, home screen layout, toolbar orders, daily mode, quotes, animations, and editor preferences.
- `themes` — Built-in, custom, and addon themes (including named syntax colors).
- `quotes` — User and addon quotes chosen deterministically by date or per app open.
- `posterTemplates` — 3 built-in poster designs plus addon-imported templates.
- `addons` & `toolbarLayouts` — Schema-validated data-only addon packages with enable/disable state.
- `mediaBlobs` — Compressed image blobs (note images, poster images, wallpapers).
- `fontBlobs` — Imported `.ttf` / `.woff2` font files loaded via the `FontFace` API.

To archive or transfer data, open **Settings → Data → Export backup ZIP** (exports `notes.json`, `settings.json`, `themes.json`, `quotes.json`, `images/`, and `fonts/`).

## Dependencies & Rationale

- `react` / `react-dom` — UI rendering with `React.lazy` module splitting (editor, poster, and settings load on demand).
- `dexie` — Structured, transactional wrapper around IndexedDB with large blob support.
- `jszip` — Pure-browser `.zip` creation and extraction for backups and data-only addon packages.
- `lucide-react` — Locally bundled SVG UI icons (zero external icon CDNs).
- `vite-plugin-pwa` (build tool) — Generates the Web App Manifest and local-only Workbox precaching service worker (no external runtime caching).

## Capacitor (Android) & Tauri (Fedora Linux) Readiness

Everything uses standard browser APIs (`IndexedDB`, `FontFace`, `HTMLCanvasElement`, `Blob`/`File`, `crypto.randomUUID`, `prefers-reduced-motion`, and `env(safe-area-inset-*)`) with no Node-only APIs in `src/`.

- **Capacitor (Android)**: Point `webDir` to `dist`. `viewport-fit=cover` and `env(safe-area-inset-*)` padding are already wired for edge-to-edge / hidden status bar mode. Note that the overlay `<textarea>` span editor avoids flaky Android WebView `contentEditable` selection bugs. For native file sharing later, swap `triggerBlobDownload` in `src/core/backup.ts` for `@capacitor/filesystem` + `@capacitor/share` if desired.
- **Tauri (Fedora Linux)**: Point `frontendDist` to `../dist` and `devUrl` to `http://localhost:3000`. All IndexedDB persistence, `JSZip` export/import, and `FontFace` loading run natively inside WebKitGTK. Optionally add a thin Tauri save-dialog wrapper around `triggerBlobDownload` for native file picker UX.
