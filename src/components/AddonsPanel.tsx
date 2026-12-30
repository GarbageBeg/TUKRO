import React, { useRef, useState } from 'react';
import {
  Blocks,
  BookOpen,
  Check,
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
import { STARTER_EXTENSION_EXAMPLE_JSON } from '../core/prebuiltExtensions';
import { EXTENSION_PERMISSION_META } from '../core/surfaces';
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

    return (
      <li key={addon.id} className="p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="text-sm font-semibold text-[var(--nx-text)]">{addon.name}</span>
              <span className="text-xs text-[var(--nx-text-muted)] tabular-nums">
                v{addon.version}
                {addon.builtIn ? ' · Built-in' : ' · Custom'}
              </span>
            </div>
            {addon.description && (
              <p className="mt-0.5 text-xs leading-relaxed text-[var(--nx-text-muted)]">
                {addon.description}
              </p>
            )}
            <p className="mt-1 text-xs text-[var(--nx-text-muted)]">
              {summaryParts.length > 0 ? summaryParts.join(' · ') : 'Extension package'}
              {perms.length > 0
                ? ` · Permissions: ${perms.join(', ')}`
                : ' · No permissions required'}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {addon.enabled && addon.widgetHtml && (
              <button
                type="button"
                onClick={() => setPreviewId(isPreviewOpen ? null : addon.id)}
                className="nx-press inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-xs font-medium text-[var(--nx-text)] cursor-pointer"
              >
                {isPreviewOpen ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                {isPreviewOpen ? 'Hide' : 'Preview'}
              </button>
            )}

            <label className="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-xs font-medium text-[var(--nx-text)] cursor-pointer">
              <input
                type="checkbox"
                checked={addon.enabled}
                onChange={(e) => handleToggleRequest(addon, e.target.checked)}
                className="h-4 w-4 accent-[var(--nx-accent)] cursor-pointer"
              />
              {addon.enabled ? 'On' : 'Off'}
            </label>

            {!addon.builtIn && (
              <button
                type="button"
                onClick={() => handleDelete(addon)}
                aria-label={`Remove ${addon.name}`}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-md text-[var(--nx-text-muted)] hover:bg-red-50 hover:text-red-600 cursor-pointer"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {isPreviewOpen && addon.enabled && addon.widgetHtml && (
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
            <ul className="divide-y divide-[var(--nx-border)] rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)]">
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
              <ul className="divide-y divide-[var(--nx-border)] rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)]">
                {customAddons.map(renderAddonRow)}
              </ul>
            )}
          </div>
        </div>
      )}

      {tab === 'guide' && (
        <div className="space-y-4 text-xs leading-relaxed text-[var(--nx-text)]">
          <div className="rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-4 space-y-2.5">
            <h4 className="text-sm font-semibold">Build your own offline extension</h4>
            <p className="text-[var(--nx-text-muted)]">
              Every NOTESxFAST extension is a single <code className="font-mono">.json</code> file (or <code className="font-mono">.zip</code> containing <code className="font-mono">manifest.json</code> for fonts/images). Widgets execute inside an origin-less iframe sandbox with no internet access.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={handleDownloadExample}
                className="nx-press inline-flex min-h-[44px] items-center gap-2 rounded-[var(--nx-radius)] bg-[var(--nx-accent)] px-4 text-xs font-medium text-[var(--nx-accent-contrast)] cursor-pointer"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                Download starter .json
              </button>
              <button
                type="button"
                onClick={handleCopyExample}
                className="nx-press inline-flex min-h-[44px] items-center gap-2 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] px-4 text-xs font-medium text-[var(--nx-text)] cursor-pointer"
              >
                {copied ? <Check className="h-4 w-4 text-[var(--nx-accent)]" /> : <Copy className="h-4 w-4" />}
                {copied ? 'Copied!' : 'Copy example JSON'}
              </button>
            </div>
          </div>

          <div className="rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-4 space-y-2">
            <h4 className="text-sm font-semibold">Permissions &amp; Message API</h4>
            <ul className="space-y-1.5 text-[var(--nx-text-muted)]">
              <li>
                <code className="font-mono text-[var(--nx-text)]">note:read</code> — Receive{' '}
                <code className="font-mono">{`{ type: 'nx:note', title, text }`}</code> when requesting{' '}
                <code className="font-mono">{`parent.postMessage({ type: 'nx:requestNote' }, '*')`}</code>.
              </li>
              <li>
                <code className="font-mono text-[var(--nx-text)]">note:insert</code> — Insert Markdown text into the active note via{' '}
                <code className="font-mono">{`parent.postMessage({ type: 'nx:insertText', text }, '*')`}</code>.
              </li>
              <li>
                <code className="font-mono text-[var(--nx-text)]">storage:widget</code> — Read/write private extension storage using{' '}
                <code className="font-mono">nx:storageGet</code> / <code className="font-mono">nx:storageSet</code>.
              </li>
              <li>
                <code className="font-mono text-[var(--nx-text)]">nx:theme</code> — Sent automatically (no permission needed) with{' '}
                <code className="font-mono">textColor</code>, <code className="font-mono">accent</code>, and <code className="font-mono">isDark</code>.
              </li>
            </ul>
            <p className="pt-1 text-[var(--nx-text-muted)]">
              You can also bundle <code className="font-mono">markdownTemplates</code>, <code className="font-mono">themes</code>, <code className="font-mono">quotes</code>, <code className="font-mono">posterTemplates</code>, and <code className="font-mono">toolbarLayouts</code> inside the same manifest.
            </p>
          </div>

          <div className="overflow-hidden rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)]">
            <div className="border-b border-[var(--nx-border)] px-3.5 py-2 text-[11px] font-medium text-[var(--nx-text-muted)]">
              Starter widget example (my-greeting-widget.json)
            </div>
            <pre className="max-h-96 overflow-auto p-3.5 text-[11px] leading-relaxed text-[var(--nx-text)]" style={{ fontFamily: 'var(--nx-font-mono)' }}>
              {STARTER_EXTENSION_EXAMPLE_JSON}
            </pre>
          </div>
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
