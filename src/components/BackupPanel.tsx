import React, { useRef, useState } from 'react';
import { Archive, Upload } from 'lucide-react';
import {
  applyBackupPreview,
  exportBackupZip,
  previewBackupZip,
  type BackupPreview,
} from '../core/backup';
import { useBackHandler } from '../core/backStack';
import { getLocalDateKey } from '../core/dates';
import { exportZipWithNativeFallback } from '../core/native';

interface BackupPanelProps {
  onRestored: () => Promise<void>;
}

export const BackupPanel: React.FC<BackupPanelProps> = ({ onRestored }) => {
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<BackupPreview | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  useBackHandler(Boolean(preview), () => setPreview(null));

  const handleExport = async () => {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const zipBlob = await exportBackupZip();
      const filename = `notesxfast-backup-${getLocalDateKey()}.zip`;
      const outcome = await exportZipWithNativeFallback(zipBlob, filename);
      if (outcome === 'shared') {
        setMessage(`Backup ready and opened share sheet (${filename}).`);
      } else if (outcome === 'cancelled') {
        setMessage('Export cancelled.');
      } else {
        setMessage(`Backup ZIP downloaded (${filename}).`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setBusy(false);
    }
  };

  const handlePickImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const p = await previewBackupZip(file);
      setPreview(p);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read backup file.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmImport = async () => {
    if (!preview) return;
    setBusy(true);
    setError('');
    try {
      await applyBackupPreview(preview);
      setPreview(null);
      await onRestored();
      setMessage('Backup restored successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Restore failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-sm font-semibold text-[var(--nx-text)]">Full local backup</h3>
        <p className="mt-0.5 text-xs leading-relaxed text-[var(--nx-text-muted)]">
          Exports a single <code className="font-mono">.zip</code> containing{' '}
          <code className="font-mono">notes.json</code>,{' '}
          <code className="font-mono">settings.json</code>,{' '}
          <code className="font-mono">themes.json</code>,{' '}
          <code className="font-mono">quotes.json</code>, plus{' '}
          <code className="font-mono">images/</code> and{' '}
          <code className="font-mono">fonts/</code>.
        </p>
      </div>

      <div className="flex flex-wrap gap-2.5">
        <button
          type="button"
          disabled={busy}
          onClick={handleExport}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--nx-radius)] bg-[var(--nx-accent)] px-4 py-2 text-sm font-medium text-[var(--nx-accent-contrast)] whitespace-nowrap cursor-pointer disabled:opacity-50"
        >
          <Archive className="h-4 w-4 shrink-0" aria-hidden="true" />
          {busy ? 'Working…' : 'Export backup ZIP'}
        </button>

        <button
          type="button"
          disabled={busy}
          onClick={() => fileRef.current?.click()}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] px-4 py-2 text-sm font-medium text-[var(--nx-text)] hover:border-[var(--nx-accent)] whitespace-nowrap cursor-pointer disabled:opacity-50"
        >
          <Upload className="h-4 w-4 shrink-0" aria-hidden="true" />
          Import backup
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".zip,.json,application/zip,application/x-zip-compressed,application/json"
          className="hidden"
          onChange={handlePickImport}
        />
      </div>

      {error && (
        <div role="alert" className="rounded-md border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
          {error}
        </div>
      )}
      {message && (
        <div role="status" className="rounded-md border border-[var(--nx-border)] bg-[var(--nx-surface-alt)] px-3.5 py-2.5 text-xs text-[var(--nx-text)]">
          {message}
        </div>
      )}

      {preview && (
        <div className="nx-popover-enter space-y-3 rounded-[var(--nx-radius)] border border-[var(--nx-accent)] bg-[var(--nx-surface)] p-4">
          <h4 className="text-sm font-semibold text-[var(--nx-text)]">Backup import preview</h4>
          <ul className="space-y-1 text-xs text-[var(--nx-text-muted)] tabular-nums">
            <li>Notes: {preview.notesToAdd} to add · {preview.notesToReplace} to replace</li>
            <li>Themes: {preview.themesToAdd} to add · {preview.themesToReplace} to replace</li>
            <li>Quotes: {preview.quotesToAdd} to add · {preview.quotesToReplace} to replace</li>
            <li>Media files: {preview.imagesCount} image{preview.imagesCount === 1 ? '' : 's'} · {preview.fontsCount} font{preview.fontsCount === 1 ? '' : 's'}</li>
            <li>Settings: {preview.replaceSettings ? 'Will update existing settings' : 'Unchanged'}</li>
          </ul>
          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setPreview(null)}
              className="min-h-[44px] rounded-[var(--nx-radius)] border border-[var(--nx-border)] px-4 text-xs font-medium text-[var(--nx-text)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleConfirmImport}
              className="min-h-[44px] rounded-[var(--nx-radius)] bg-[var(--nx-accent)] px-4 text-xs font-medium text-[var(--nx-accent-contrast)] cursor-pointer disabled:opacity-50"
            >
              Confirm import
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
