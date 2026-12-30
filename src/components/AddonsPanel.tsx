import React, { useRef, useState } from 'react';
import { PackagePlus, Trash2 } from 'lucide-react';
import type { AddonRecord } from '../types/settings';
import { installAddonFile, removeAddon } from '../core/extensionHost';

interface AddonsPanelProps {
  addons: AddonRecord[];
  onToggleAddon: (addonId: string, enabled: boolean) => Promise<void>;
  onAddonsChanged: () => Promise<void>;
}

export const AddonsPanel: React.FC<AddonsPanelProps> = ({
  addons,
  onToggleAddon,
  onAddonsChanged,
}) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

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
      setMessage(`Installed addon “${record.name}” (v${record.version}).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Addon import failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (addon: AddonRecord) => {
    await removeAddon(addon.id);
    await onAddonsChanged();
    setMessage(`Removed addon “${addon.name}”.`);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-[var(--nx-text)]">Data addons (v1)</h3>
          <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
            Import <code className="font-mono">.json</code> or <code className="font-mono">.zip</code> packages containing themes, poster templates, fonts, quote packs, or toolbar layouts. Code execution is blocked.
          </p>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => fileRef.current?.click()}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] px-4 py-2 text-sm font-medium text-[var(--nx-text)] hover:border-[var(--nx-accent)] cursor-pointer disabled:opacity-50"
        >
          <PackagePlus className="h-4 w-4" aria-hidden="true" />
          {busy ? 'Validating…' : 'Import addon'}
        </button>
        <input ref={fileRef} type="file" accept=".json,.zip,application/json,application/zip,application/x-zip-compressed" className="hidden" onChange={handleImport} />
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

      {addons.length === 0 ? (
        <div className="rounded-[var(--nx-radius)] border border-dashed border-[var(--nx-border)] p-6 text-center text-xs text-[var(--nx-text-muted)]">
          No addons installed yet.
        </div>
      ) : (
        <ul className="divide-y divide-[var(--nx-border)] rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)]">
          {addons.map((addon) => {
            const summaryParts = [
              addon.counts.themes ? `${addon.counts.themes} theme${addon.counts.themes > 1 ? 's' : ''}` : null,
              addon.counts.posterTemplates ? `${addon.counts.posterTemplates} poster${addon.counts.posterTemplates > 1 ? 's' : ''}` : null,
              addon.counts.quotes ? `${addon.counts.quotes} quote${addon.counts.quotes > 1 ? 's' : ''}` : null,
              addon.counts.fonts ? `${addon.counts.fonts} font${addon.counts.fonts > 1 ? 's' : ''}` : null,
              addon.counts.toolbarLayouts ? `${addon.counts.toolbarLayouts} layout${addon.counts.toolbarLayouts > 1 ? 's' : ''}` : null,
            ].filter(Boolean);
            return (
              <li key={addon.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold text-[var(--nx-text)]">
                    {addon.name} <span className="font-normal text-xs text-[var(--nx-text-muted)]">v{addon.version}</span>
                  </div>
                  {addon.description && (
                    <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">{addon.description}</p>
                  )}
                  <p className="mt-1 text-xs text-[var(--nx-text-muted)]">
                    {summaryParts.length > 0 ? summaryParts.join(' · ') : 'Empty package'}
                  </p>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <label className="inline-flex items-center gap-2 text-xs text-[var(--nx-text)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={addon.enabled}
                      onChange={(e) => onToggleAddon(addon.id, e.target.checked)}
                      className="h-4 w-4 accent-[var(--nx-accent)] cursor-pointer"
                    />
                    {addon.enabled ? 'Enabled' : 'Disabled'}
                  </label>
                  <button
                    type="button"
                    onClick={() => handleDelete(addon)}
                    aria-label={`Remove ${addon.name}`}
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-md text-[var(--nx-text-muted)] hover:bg-red-50 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};
