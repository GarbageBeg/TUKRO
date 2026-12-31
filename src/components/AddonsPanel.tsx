import React, { useRef, useState } from 'react';
import {
  Blocks,
  BookOpen,
  Check,
  ChevronDown,
  Copy,
  Download,
  Eye,
  EyeOff,
  PackagePlus,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import type { AddonRecord, ExtensionPermission, ThemeDefinition } from '../types/settings';
import { useBackHandler } from '../core/backStack';
import { triggerBlobDownload } from '../core/backup';
import { db } from '../core/db';
import { installAddonFile, removeAddon } from '../core/extensionHost';
import {
  downloadSampleZipBundle,
  exportAddonAsJson,
  exportAddonAsZip,
  SAMPLE_DATA_PACK_JSON,
} from '../core/extensionExport';
import { STARTER_EXTENSION_EXAMPLE_JSON } from '../core/prebuiltExtensions';
import { EXTENSION_PERMISSION_META } from '../core/surfaces';
import { MUSIC_ADDON_ID } from '../types/music';
import { MusicPlayerBar } from './music/MusicPlayerBar';
import { ResizableBox } from './ResizableBox';
import { SandboxedWidgetFrame } from './SandboxedWidgetFrame';

interface AddonsPanelProps {
  addons: AddonRecord[];
  activeTheme: ThemeDefinition;
  onToggleAddon: (addon: AddonRecord, enabled: boolean, approvedPermissions?: ExtensionPermission[]) => Promise<void>;
  onAddonsChanged: () => Promise<void>;
}

export const AddonsPanel: React.FC<AddonsPanelProps> = ({
  addons,
  activeTheme,
  onToggleAddon,
  onAddonsChanged,
}) => {
  const [tab, setTab] = useState<'list' | 'guide'>('list');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [copied, setCopied] = useState(false);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [permissionModalAddon, setPermissionModalAddon] = useState<AddonRecord | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useBackHandler(Boolean(permissionModalAddon), () => setPermissionModalAddon(null));

  const builtInAddons = addons.filter((a) => a.builtIn);
  const customAddons = addons.filter((a) => !a.builtIn);

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const record = await installAddonFile(file);
      await onAddonsChanged();
      if ((record.requestedPermissions?.length ?? 0) > 0 || record.widgetHtml) {
        setMessage(
          `Installed “${record.name}” (v${record.version}). Toggle it on to review and approve permissions.`,
        );
      } else {
        setMessage(`Installed “${record.name}” (v${record.version}).`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Extension import failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleRequest = async (addon: AddonRecord, nextEnabled: boolean) => {
    if (!nextEnabled) {
      if (previewId === addon.id) setPreviewId(null);
      await onToggleAddon(addon, false, addon.approvedPermissions ?? []);
      return;
    }
    const req = addon.requestedPermissions ?? [];
    const approved = new Set(addon.approvedPermissions ?? []);
    const needsApproval = req.some((p) => !approved.has(p));
    if (needsApproval) {
      setPermissionModalAddon(addon);
      return;
    }
    await onToggleAddon(addon, true, req);
  };

  const handleApproveAndEnable = async () => {
    if (!permissionModalAddon) return;
    const req = permissionModalAddon.requestedPermissions ?? [];
    await onToggleAddon(permissionModalAddon, true, req);
    setMessage(`Enabled “${permissionModalAddon.name}” with approved permissions.`);
    setPermissionModalAddon(null);
  };

  const handleDelete = async (addon: AddonRecord) => {
    if (previewId === addon.id) setPreviewId(null);
    await removeAddon(addon.id);
    await onAddonsChanged();
    setMessage(`Removed extension “${addon.name}”.`);
  };

  const handleCopyExample = async () => {
    try {
      await navigator.clipboard.writeText(STARTER_EXTENSION_EXAMPLE_JSON);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Could not copy automatically. Select the code block and copy manually.');
    }
  };

  const handleDownloadExample = () => {
    const blob = new Blob([STARTER_EXTENSION_EXAMPLE_JSON], { type: 'application/json' });
    triggerBlobDownload(blob, 'my-greeting-widget.json');
  };

  const handleDownloadDataPack = () => {
    const blob = new Blob([SAMPLE_DATA_PACK_JSON], { type: 'application/json' });
    triggerBlobDownload(blob, 'sample-studio-data-pack.json');
  };

  const handleDownloadZipSample = async () => {
    setError('');
    try {
      await downloadSampleZipBundle();
      setMessage('Downloaded sample-widget-bundle.zip. You can inspect, edit, and re-import it.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not build sample ZIP.');
    }
  };

  const handleExportAddon = async (addon: AddonRecord, format: 'json' | 'zip') => {
    setError('');
    setMessage('');
    try {
      if (format === 'json') {
        await exportAddonAsJson(addon);
        setMessage(`Exported “${addon.name}” as .json.`);
      } else {
        await exportAddonAsZip(addon);
        setMessage(`Exported “${addon.name}” as .zip bundle.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed.');
    }
  };

  const renderAddonRow = (addon: AddonRecord) => {
    const summaryParts = [
      addon.counts.widgets ? `${addon.counts.widgets} widget` : null,
      addon.counts.markdownTemplates
        ? `${addon.counts.markdownTemplates} template${addon.counts.markdownTemplates > 1 ? 's' : ''}`
        : null,
      addon.counts.themes ? `${addon.counts.themes} theme${addon.counts.themes > 1 ? 's' : ''}` : null,
      addon.counts.posterTemplates
        ? `${addon.counts.posterTemplates} poster${addon.counts.posterTemplates > 1 ? 's' : ''}`
        : null,
      addon.counts.quotes ? `${addon.counts.quotes} quote${addon.counts.quotes > 1 ? 's' : ''}` : null,
      addon.counts.fonts ? `${addon.counts.fonts} font${addon.counts.fonts > 1 ? 's' : ''}` : null,
      addon.counts.toolbarLayouts
        ? `${addon.counts.toolbarLayouts} layout${addon.counts.toolbarLayouts > 1 ? 's' : ''}`
        : null,
    ].filter(Boolean);

    const perms = addon.requestedPermissions ?? [];
    const isPreviewOpen = previewId === addon.id;
    const isDetailsOpen = expandedId === addon.id;
    const descIsLong = (addon.description?.length ?? 0) > 85 || perms.length > 0;
    const permSummary =
      perms.length === 0
        ? 'No permissions'
        : `${perms.length} permission${perms.length === 1 ? '' : 's'}`;

    return (
      <li key={addon.id} className="w-full min-w-0 p-4 space-y-3">
        {/* Title & version row */}
        <div className="flex w-full min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span className="max-w-full truncate text-sm font-semibold text-[var(--nx-text)]">
            {addon.name}
          </span>
          <span className="shrink-0 text-xs text-[var(--nx-text-muted)] tabular-nums">
            v{addon.version}
            {addon.builtIn ? ' · Built-in' : ' · Custom'}
          </span>
        </div>

        {/* Full-width description & expandable permissions */}
        <div className="w-full min-w-0 space-y-2">
          {addon.description && (
            <p
              className={`w-full min-w-0 text-xs leading-relaxed text-[var(--nx-text-muted)] [overflow-wrap:anywhere] ${
                isDetailsOpen ? '' : 'line-clamp-2'
              }`}
            >
              {addon.description}
            </p>
          )}

          <div className="flex w-full min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-[var(--nx-text-muted)]">
            <span className="min-w-0 [overflow-wrap:anywhere]">
              {summaryParts.length > 0 ? summaryParts.join(' · ') : 'Extension package'} · {permSummary}
            </span>
            {descIsLong && (
              <button
                type="button"
                aria-expanded={isDetailsOpen}
                onClick={() => setExpandedId(isDetailsOpen ? null : addon.id)}
                className="inline-flex shrink-0 items-center gap-0.5 font-medium text-[var(--nx-accent)] hover:underline cursor-pointer"
              >
                <span>{isDetailsOpen ? 'Less' : 'Details'}</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform duration-150 ${isDetailsOpen ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
              </button>
            )}
          </div>

          {isDetailsOpen && perms.length > 0 && (
            <ul
              aria-label="Requested permissions"
              className="flex w-full min-w-0 flex-wrap gap-1.5 pt-0.5"
            >
              {perms.map((perm) => {
                const meta = EXTENSION_PERMISSION_META[perm];
                return (
                  <li
                    key={perm}
                    className="max-w-full min-w-0 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 py-1.5 text-[11px] leading-snug text-[var(--nx-text-muted)] [overflow-wrap:anywhere]"
                  >
                    <span className="font-medium text-[var(--nx-text)]">
                      {meta?.label ?? perm}
                    </span>
                    {meta?.detail ? ` — ${meta.detail}` : ''}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Dedicated full-width action row */}
        <div className="flex w-full min-w-0 flex-wrap items-center gap-1.5 border-t border-[var(--nx-border)] pt-3">
          {((addon.enabled && addon.widgetHtml) || addon.id === MUSIC_ADDON_ID) && (
            <button
              type="button"
              onClick={() => setPreviewId(isPreviewOpen ? null : addon.id)}
              className="nx-press inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs font-medium text-[var(--nx-text)] cursor-pointer"
            >
              {isPreviewOpen ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              {isPreviewOpen ? 'Hide' : 'Preview'}
            </button>
          )}

          <button
            type="button"
            onClick={() => handleExportAddon(addon, 'json')}
            title={`Export ${addon.name} as .json`}
            aria-label={`Export ${addon.name} as JSON`}
            className="nx-press inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs font-medium text-[var(--nx-text-muted)] hover:text-[var(--nx-text)] cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            .json
          </button>

          <button
            type="button"
            onClick={() => handleExportAddon(addon, 'zip')}
            title={`Export ${addon.name} as .zip bundle`}
            aria-label={`Export ${addon.name} as ZIP`}
            className="nx-press inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs font-medium text-[var(--nx-text-muted)] hover:text-[var(--nx-text)] cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            .zip
          </button>

          {!addon.builtIn && (
            <button
              type="button"
              onClick={() => handleDelete(addon)}
              aria-label={`Remove ${addon.name}`}
              className="flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-md text-[var(--nx-text-muted)] hover:bg-red-500/10 hover:text-red-500 cursor-pointer"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}

          <label className="ml-auto inline-flex min-h-[40px] shrink-0 items-center gap-2 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-xs font-medium text-[var(--nx-text)] cursor-pointer">
            <input
              type="checkbox"
              checked={addon.enabled}
              onChange={(e) => handleToggleRequest(addon, e.target.checked)}
              className="h-4 w-4 accent-[var(--nx-accent)] cursor-pointer"
            />
            {addon.enabled ? 'On' : 'Off'}
          </label>
        </div>

        {isPreviewOpen && addon.id === MUSIC_ADDON_ID && (
          <div className="w-full min-w-0 pt-1">
            <MusicPlayerBar preview />
          </div>
        )}

        {isPreviewOpen && addon.id !== MUSIC_ADDON_ID && addon.enabled && addon.widgetHtml && (
          <ResizableBox
            height={addon.widgetHeight ?? 180}
            widthPct={100}
            minHeight={110}
            maxHeight={640}
            minWidthPct={48}
            maxWidthPct={100}
            onResizeCommit={async ({ height }) => {
              await db.addons.put({
                ...addon,
                widgetHeight: height,
                installedAt: addon.installedAt || Date.now(),
              });
              await onAddonsChanged();
            }}
          >
            {({ height }) => (
              <div className="overflow-hidden rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)]">
                <div className="flex items-center justify-between border-b border-[var(--nx-border)] px-3 py-1.5 text-[11px] text-[var(--nx-text-muted)]">
                  <span>Sandboxed preview</span>
                  <span>Offline CSP active</span>
                </div>
                <SandboxedWidgetFrame
                  addon={addon}
                  theme={activeTheme}
                  heightOverride={height}
                  noteTitle="Sample note"
                  noteText={'## Sample Preview\n\nThis is a sample note for previewing widgets.\n- [x] Offline first\n- [ ] Try inserting text'}
                  onInsertText={(txt) =>
                    setMessage(`Widget requested inserting ${txt.length} chars (active inside notes).`)
                  }
                />
              </div>
            )}
          </ResizableBox>
        )}
      </li>
    );
  };

  return (
    <div className="space-y-5">
      {/* Header + Import */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold text-[var(--nx-text)]">Extensions & Sandboxed Widgets</h3>
          <p className="mt-0.5 text-xs leading-relaxed text-[var(--nx-text-muted)]">
            Enable built-in tools or import custom <code className="font-mono">.json</code> / <code className="font-mono">.zip</code> packages. Widgets run in an isolated offline sandbox and only get permissions you approve.
          </p>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => fileRef.current?.click()}
          className="nx-press inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-[var(--nx-radius)] bg-[var(--nx-accent)] px-4 py-2 text-sm font-medium text-[var(--nx-accent-contrast)] cursor-pointer disabled:opacity-50"
        >
          <PackagePlus className="h-4 w-4" aria-hidden="true" />
          {busy ? 'Validating…' : 'Import extension'}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".json,.zip,application/json,application/zip,application/x-zip-compressed"
          className="hidden"
          onChange={handleImport}
        />
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-[var(--nx-border)] pb-2">
        <button
          type="button"
          onClick={() => setTab('list')}
          className={`nx-press inline-flex min-h-[44px] items-center gap-2 rounded-[var(--nx-radius)] px-3.5 text-sm font-medium cursor-pointer ${
            tab === 'list'
              ? 'bg-[var(--nx-surface-alt)] text-[var(--nx-accent)] border border-[var(--nx-border)]'
              : 'text-[var(--nx-text-muted)] border border-transparent'
          }`}
        >
          <Blocks className="h-4 w-4" aria-hidden="true" />
          Installed ({addons.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('guide')}
          className={`nx-press inline-flex min-h-[44px] items-center gap-2 rounded-[var(--nx-radius)] px-3.5 text-sm font-medium cursor-pointer ${
            tab === 'guide'
              ? 'bg-[var(--nx-surface-alt)] text-[var(--nx-accent)] border border-[var(--nx-border)]'
              : 'text-[var(--nx-text-muted)] border border-transparent'
          }`}
        >
          <BookOpen className="h-4 w-4" aria-hidden="true" />
          How to build one
        </button>
      </div>

      {error && (
        <div role="alert" className="rounded-md border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
          {error}
        </div>
      )}
      {message && (
        <div className="rounded-md border border-[var(--nx-border)] bg-[var(--nx-surface-alt)] px-3.5 py-2.5 text-xs text-[var(--nx-text)]">
          {message}
        </div>
      )}

      {tab === 'list' && (
        <div className="space-y-5">
          <div>
            <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--nx-text-muted)]">
              Prebuilt extensions
            </h4>
            <ul className="w-full min-w-0 divide-y divide-[var(--nx-border)] rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)]">
              {builtInAddons.map(renderAddonRow)}
            </ul>
          </div>

          <div>
            <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--nx-text-muted)]">
              Your custom extensions
            </h4>
            {customAddons.length === 0 ? (
              <div className="rounded-[var(--nx-radius)] border border-dashed border-[var(--nx-border)] p-6 text-center text-xs text-[var(--nx-text-muted)]">
                No custom extensions imported yet. Try downloading the starter example in the “How to build one” tab and importing it back!
              </div>
            ) : (
              <ul className="w-full min-w-0 divide-y divide-[var(--nx-border)] rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)]">
                {customAddons.map(renderAddonRow)}
              </ul>
            )}
          </div>
        </div>
      )}

      {tab === 'guide' && (
        <div className="space-y-4 text-xs leading-relaxed text-[var(--nx-text)]">
          {/* Downloadable Sample Packs */}
          <div className="rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-4 space-y-2.5">
            <h4 className="text-sm font-semibold">Walkthrough: Making, Importing &amp; Exporting</h4>
            <p className="text-[var(--nx-text-muted)]">
              Download any starter pack below, open it in a text editor to remix it, and import it right back using <strong className="font-medium text-[var(--nx-text)]">Import extension</strong> above.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={handleDownloadExample}
                className="nx-press inline-flex min-h-[44px] items-center gap-2 rounded-[var(--nx-radius)] bg-[var(--nx-accent)] px-3.5 text-xs font-medium text-[var(--nx-accent-contrast)] cursor-pointer"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                Starter Widget (.json)
              </button>
              <button
                type="button"
                onClick={handleDownloadDataPack}
                className="nx-press inline-flex min-h-[44px] items-center gap-2 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3.5 text-xs font-medium text-[var(--nx-text)] cursor-pointer"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                Data Pack (.json)
              </button>
              <button
                type="button"
                onClick={handleDownloadZipSample}
                className="nx-press inline-flex min-h-[44px] items-center gap-2 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3.5 text-xs font-medium text-[var(--nx-text)] cursor-pointer"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                Full Bundle (.zip)
              </button>
              <button
                type="button"
                onClick={handleCopyExample}
                className="nx-press inline-flex min-h-[44px] items-center gap-2 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3.5 text-xs font-medium text-[var(--nx-text)] cursor-pointer"
              >
                {copied ? <Check className="h-4 w-4 text-[var(--nx-accent)]" /> : <Copy className="h-4 w-4" />}
                {copied ? 'Copied!' : 'Copy starter JSON'}
              </button>
            </div>
          </div>

          {/* 1. Making an Extension */}
          <details className="group rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-4">
            <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-semibold text-[var(--nx-text)]">
              <span>1. Making an extension</span>
              <ChevronDown className="h-4 w-4 text-[var(--nx-text-muted)] transition-transform duration-150 group-open:rotate-180" aria-hidden="true" />
            </summary>
            <div className="mt-3 space-y-2.5">
              <ol className="list-decimal space-y-1.5 pl-4 text-[var(--nx-text-muted)]">
                <li>
                  Create a JSON file with required fields:{' '}
                  <code className="font-mono text-[var(--nx-text)]">format: "notesxfast-addon"</code>,{' '}
                  <code className="font-mono text-[var(--nx-text)]">version: 1</code>, a unique slug{' '}
                  <code className="font-mono text-[var(--nx-text)]">id</code>, and a display{' '}
                  <code className="font-mono text-[var(--nx-text)]">name</code>.
                </li>
                <li>
                  Choose <code className="font-mono text-[var(--nx-text)]">kind: "widget"</code> (add{' '}
                  <code className="font-mono text-[var(--nx-text)]">widget: &#123; title, height, html &#125;</code>) or{' '}
                  <code className="font-mono text-[var(--nx-text)]">kind: "data"</code> to ship themes, quotes, poster templates, Markdown templates, or toolbar layouts with no scripts.
                </li>
                <li>
                  Keep widget HTML self-contained: use plain DOM helpers (<code className="font-mono">createElement</code> + <code className="font-mono">textContent</code>) and avoid external URLs, CDNs, or <code className="font-mono">eval()</code> — strict offline CSP blocks all network calls.
                </li>
                <li>
                  Declare only the permissions you need in <code className="font-mono text-[var(--nx-text)]">permissions: []</code>. Test immediately using the <strong className="font-medium text-[var(--nx-text)]">Preview</strong> button on the extension row.
                </li>
              </ol>

              <div className="overflow-x-auto pt-1">
                <table className="w-full border-collapse text-left text-[11px]">
                  <thead>
                    <tr className="border-b border-[var(--nx-border)] text-[var(--nx-text-muted)]">
                      <th className="py-1.5 pr-3 font-semibold">Message / Permission</th>
                      <th className="py-1.5 font-semibold">What it does</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--nx-border)]/70 text-[var(--nx-text-muted)]">
                    <tr>
                      <td className="py-1.5 pr-3 font-mono text-[var(--nx-text)]">note:read</td>
                      <td className="py-1.5">Post <code className="font-mono">nx:requestNote</code> to receive <code className="font-mono">&#123; type: 'nx:note', title, text &#125;</code>.</td>
                    </tr>
                    <tr>
                      <td className="py-1.5 pr-3 font-mono text-[var(--nx-text)]">note:insert</td>
                      <td className="py-1.5">Post <code className="font-mono">&#123; type: 'nx:insertText', text &#125;</code> to insert Markdown or colored text into the active note.</td>
                    </tr>
                    <tr>
                      <td className="py-1.5 pr-3 font-mono text-[var(--nx-text)]">storage:widget</td>
                      <td className="py-1.5">Save private offline state via <code className="font-mono">nx:storageGet</code> and <code className="font-mono">nx:storageSet</code> (reply arrives as <code className="font-mono">nx:storageValue</code>).</td>
                    </tr>
                    <tr>
                      <td className="py-1.5 pr-3 font-mono text-[var(--nx-text)]">nx:theme (automatic)</td>
                      <td className="py-1.5">No permission needed. Sends <code className="font-mono">textColor</code>, <code className="font-mono">accent</code>, and <code className="font-mono">isDark</code> whenever theme changes.</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </details>

          {/* 2. Importing an Extension */}
          <details className="group rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-4">
            <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-semibold text-[var(--nx-text)]">
              <span>2. Importing an extension</span>
              <ChevronDown className="h-4 w-4 text-[var(--nx-text-muted)] transition-transform duration-150 group-open:rotate-180" aria-hidden="true" />
            </summary>
            <ol className="mt-3 list-decimal space-y-1.5 pl-4 text-[var(--nx-text-muted)]">
              <li>
                Tap <strong className="font-medium text-[var(--nx-text)]">Import extension</strong> at the top and select a <code className="font-mono">.json</code> manifest or a <code className="font-mono">.zip</code> archive containing <code className="font-mono">manifest.json</code> (plus optional local fonts/assets).
              </li>
              <li>
                NOTESxFAST automatically validates the manifest schema, rejects path-traversal entries, and blocks standalone host executables or scripts (<code className="font-mono">.js</code>, <code className="font-mono">.exe</code>, <code className="font-mono">.sh</code>) inside ZIP files.
              </li>
              <li>
                Extensions start <strong className="font-medium text-[var(--nx-text)]">Off</strong> until you enable them. Toggling one on displays its exact requested permissions so you can approve or cancel.
              </li>
              <li>
                You can toggle any widget globally here in Settings, or override it <strong className="font-medium text-[var(--nx-text)]">Default / On / Off</strong> per note from the Extensions button inside the note header.
              </li>
            </ol>
          </details>

          {/* 3. Exporting & Sharing */}
          <details className="group rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-4">
            <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-semibold text-[var(--nx-text)]">
              <span>3. Exporting &amp; sharing</span>
              <ChevronDown className="h-4 w-4 text-[var(--nx-text-muted)] transition-transform duration-150 group-open:rotate-180" aria-hidden="true" />
            </summary>
            <ol className="mt-3 list-decimal space-y-1.5 pl-4 text-[var(--nx-text-muted)]">
              <li>
                On any extension row (built-in or custom) in the <strong className="font-medium text-[var(--nx-text)]">Installed</strong> tab, click <strong className="font-medium text-[var(--nx-text)]">.json</strong> for a single portable manifest or <strong className="font-medium text-[var(--nx-text)]">.zip</strong> for a bundle with a <code className="font-mono">README.txt</code>.
              </li>
              <li>
                Exported copies of built-in extensions automatically receive a <code className="font-mono">-copy</code> suffix on their <code className="font-mono">id</code>. If remixing multiple variants, give each one a unique <code className="font-mono">id</code> before re-importing so both stay installed side by side.
              </li>
              <li>
                Combine <code className="font-mono">themes</code>, <code className="font-mono">quotes</code>, <code className="font-mono">posterTemplates</code>, <code className="font-mono">markdownTemplates</code>, and <code className="font-mono">widget</code> inside one manifest to share a full offline pack.
              </li>
            </ol>
          </details>

          <details className="group overflow-hidden rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)]">
            <summary className="flex cursor-pointer list-none items-center justify-between px-3.5 py-2.5 text-[11px] font-medium text-[var(--nx-text-muted)]">
              <span>Starter widget example (my-greeting-widget.json)</span>
              <ChevronDown className="h-3.5 w-3.5 transition-transform duration-150 group-open:rotate-180" aria-hidden="true" />
            </summary>
            <pre className="max-h-96 overflow-auto border-t border-[var(--nx-border)] p-3.5 text-[11px] leading-relaxed text-[var(--nx-text)]" style={{ fontFamily: 'var(--nx-font-mono)' }}>
              {STARTER_EXTENSION_EXAMPLE_JSON}
            </pre>
          </details>
        </div>
      )}

      {/* Explicit Permission Approval Modal */}
      {permissionModalAddon && (
        <div
          className="nx-backdrop-enter fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Approve extension permissions"
          onClick={() => setPermissionModalAddon(null)}
        >
          <div
            className="nx-popover-enter nx-surface-card w-full max-w-md rounded-[var(--nx-radius)] p-5 shadow-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="h-5 w-5 shrink-0 text-[var(--nx-accent)]" aria-hidden="true" />
                <div>
                  <h2 className="text-base font-semibold text-[var(--nx-text)]">
                    Approve permissions
                  </h2>
                  <p className="text-xs text-[var(--nx-text-muted)]">
                    {permissionModalAddon.name} v{permissionModalAddon.version}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPermissionModalAddon(null)}
                aria-label="Close"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-md text-[var(--nx-text-muted)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="text-xs leading-relaxed text-[var(--nx-text-muted)]">
              This extension runs inside an isolated offline sandbox with no network access. It is requesting the following capabilities:
            </p>

            <ul className="space-y-2">
              {(permissionModalAddon.requestedPermissions ?? []).map((perm) => {
                const meta = EXTENSION_PERMISSION_META[perm];
                return (
                  <li
                    key={perm}
                    className="rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] p-3"
                  >
                    <div className="text-xs font-semibold text-[var(--nx-text)]">
                      {meta.label}{' '}
                      <span className="font-mono font-normal text-[11px] text-[var(--nx-text-muted)]">
                        ({perm})
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">{meta.detail}</p>
                  </li>
                );
              })}
            </ul>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPermissionModalAddon(null)}
                className="min-h-[44px] rounded-[var(--nx-radius)] border border-[var(--nx-border)] px-4 text-sm text-[var(--nx-text)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleApproveAndEnable}
                className="nx-press min-h-[44px] rounded-[var(--nx-radius)] bg-[var(--nx-accent)] px-4 text-sm font-medium text-[var(--nx-accent-contrast)] cursor-pointer"
              >
                Approve &amp; enable
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
