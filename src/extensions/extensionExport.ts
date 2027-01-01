import JSZip from 'jszip';
import type { AddonPackageManifest, AddonRecord } from '../types/settings';
import { triggerBlobDownload } from '../storage/backup';
import { db } from '../storage/db';

export const STARTER_EXTENSION_EXAMPLE_JSON = JSON.stringify(
  {
    format: 'notesxfast-addon',
    version: 1,
    id: 'my-hello-widget',
    name: 'My Greeting Widget',
    description: 'Counts note characters and inserts a timestamped line.',
    author: 'You',
    kind: 'widget',
    permissions: ['note:read', 'note:insert', 'storage:widget'],
    widget: {
      title: 'Greeting Helper',
      height: 150,
      html: '<!doctype html><html><body style="font-family:system-ui;padding:12px;margin:0;color:inherit"><div id="info" style="margin-bottom:8px;font-size:13px">Ready!</div><button id="btn" style="padding:6px 12px;border-radius:8px;border:1px solid currentColor;background:transparent;color:inherit;cursor:pointer">Insert timestamp</button><script>window.addEventListener("message",(e)=>{if(e.data&&e.data.type==="nx:note")document.getElementById("info").textContent="Length: "+(e.data.text||"").length+" chars";if(e.data&&e.data.type==="nx:theme")document.body.style.color=e.data.textColor||"inherit";});document.getElementById("btn").onclick=()=>parent.postMessage({type:"nx:insertText",text:"**Updated:** "+new Date().toLocaleString()},"*");parent.postMessage({type:"nx:requestNote"},"*");</script></body></html>',
    },
  },
  null,
  2,
);

function safeFileName(id: string): string {
  return id.replace(/[^a-zA-Z0-9._-]+/g, '-').toLowerCase() || 'extension';
}

export async function buildManifestFromAddon(addon: AddonRecord): Promise<AddonPackageManifest> {
  const [themes, posterTemplates, quotes, toolbarLayouts] = await Promise.all([
    db.themes.where('addonId').equals(addon.id).toArray(),
    db.posterTemplates.where('addonId').equals(addon.id).toArray(),
    db.quotes.where('addonId').equals(addon.id).toArray(),
    db.toolbarLayouts.where('addonId').equals(addon.id).toArray(),
  ]);

  const exportId = addon.builtIn ? `${addon.id}-copy` : addon.id;
  const manifest: AddonPackageManifest = {
    format: 'notesxfast-addon',
    version: addon.version || 1,
    id: exportId,
    name: addon.builtIn ? `${addon.name} (Copy)` : addon.name,
    description: addon.description || '',
    author: addon.author || 'You',
    kind: addon.kind ?? (addon.widgetHtml ? 'widget' : 'data'),
    permissions: addon.requestedPermissions ?? [],
  };

  if (addon.widgetHtml) {
    manifest.widget = {
      title: addon.widgetTitle || addon.name,
      height: addon.widgetHeight ?? 180,
      html: addon.widgetHtml,
    };
  }
  if (addon.markdownTemplates?.length) {
    manifest.markdownTemplates = addon.markdownTemplates;
  }
  if (themes.length) {
    manifest.themes = themes.map(({ builtIn: _b, addonId: _a, ...rest }) => rest);
  }
  if (posterTemplates.length) {
    manifest.posterTemplates = posterTemplates.map(({ builtIn: _b, addonId: _a, ...rest }) => rest);
  }
  if (quotes.length) {
    manifest.quotes = quotes.map((q) => ({ id: q.id, text: q.text, author: q.author }));
  }
  if (toolbarLayouts.length) {
    manifest.toolbarLayouts = toolbarLayouts.map((t) => ({
      id: t.id,
      name: t.name,
      target: t.target,
      order: t.order,
      hidden: t.hidden,
    }));
  }

  return manifest;
}

export async function exportAddonAsJson(addon: AddonRecord): Promise<void> {
  const manifest = await buildManifestFromAddon(addon);
  const blob = new Blob([JSON.stringify(manifest, null, 2)], { type: 'application/json' });
  triggerBlobDownload(blob, `${safeFileName(addon.id)}.json`);
}

export async function exportAddonAsZip(addon: AddonRecord): Promise<void> {
  const manifest = await buildManifestFromAddon(addon);
  const zip = new JSZip();
  zip.file('manifest.json', JSON.stringify(manifest, null, 2));
  zip.file(
    'README.txt',
    [
      `${manifest.name} (v${manifest.version})`,
      `Format: notesxfast-addon`,
      ``,
      `To remix or share:`,
      `1. Edit manifest.json (keep "format": "notesxfast-addon").`,
      `2. Change "id" to a unique slug if keeping both copies installed.`,
      `3. Zip manifest.json together with any optional fonts/images.`,
      `4. Import in TUKRO via Settings -> Extensions -> Import extension.`,
    ].join('\n'),
  );
  const blob = await zip.generateAsync({ type: 'blob' });
  triggerBlobDownload(blob, `${safeFileName(addon.id)}.zip`);
}

export const SAMPLE_DATA_PACK_JSON = JSON.stringify(
  {
    format: 'notesxfast-addon',
    version: 1,
    id: 'sample-studio-data-pack',
    name: 'Studio Data Starter Pack',
    description: 'Sample theme, quotes, Markdown template, and poster preset — zero widget scripts.',
    author: 'TUKRO',
    kind: 'data',
    permissions: [],
    themes: [
      {
        id: 'forest-card',
        name: 'Forest Card',
        isDark: false,
        colors: {
          background: '#f2f5f2',
          surface: '#ffffff',
          surfaceAlt: '#e4ebe4',
          text: '#1c241d',
          textMuted: '#58665a',
          accent: '#2c5e3b',
          accentContrast: '#ffffff',
          border: '#cfd8cf',
        },
        namedColors: { moss: '#2c5e3b', pine: '#1f4531', sand: '#9a7b4f' },
        fontBody: 'system-sans',
        fontDisplay: 'editorial-serif',
        spacingScale: 1,
        cornerRadius: 12,
        animationSpeed: 'normal',
        animationEasing: 'ease-out',
      },
    ],
    quotes: [
      { id: 'q1', text: 'Write lightly, organize calmly.', author: 'TUKRO Sample' },
    ],
    markdownTemplates: [
      {
        id: 'tpl-research',
        name: 'Research Card',
        description: 'Question, key notes, and open follow-ups',
        content: '## Research Topic\n\n### Question\n\n\n### Key Notes\n- \n\n### Follow-ups\n- [ ] ',
      },
    ],
    posterTemplates: [
      {
        id: 'poster-moss',
        name: 'Moss Field Note',
        panelSide: 'left',
        panelWidth: 40,
        backgroundColor: '#e4ebe4',
        panelBackgroundColor: '#1f3324',
        borderColor: '#b9c9bc',
        textColor: '#f3f7f4',
        font: 'editorial-serif',
        textSize: 16,
        sampleText: 'A quiet green editorial spread ready for photos.',
      },
    ],
  },
  null,
  2,
);

export async function downloadSampleZipBundle(): Promise<void> {
  const zip = new JSZip();
  zip.file('manifest.json', STARTER_EXTENSION_EXAMPLE_JSON);
  zip.file(
    'README.txt',
    [
      'TUKRO Sample Extension Bundle (.zip)',
      '=======================================',
      '',
      'Contents:',
      '- manifest.json  (complete widget manifest ready to edit)',
      '- README.txt     (this guide)',
      '',
      'Rules for safe offline extensions:',
      '- No external network calls (blocked by strict offline CSP).',
      '- No standalone .js/.exe/.sh files inside the ZIP (put widget JS inside manifest.json widget.html).',
      '- Only request the permissions your widget actually needs: note:read, note:insert, storage:widget.',
    ].join('\n'),
  );
  const blob = await zip.generateAsync({ type: 'blob' });
  triggerBlobDownload(blob, 'sample-widget-bundle.zip');
}
