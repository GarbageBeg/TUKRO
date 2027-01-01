import React, { useRef, useState } from 'react';
import { Check, Download, FileJson, Upload, X } from 'lucide-react';
import { useBackHandler } from '../core/backStack';
import { triggerHaptic } from '../core/haptics';
import {
  applySettingsConfigImport,
  buildSettingsConfigPayload,
  exportSettingsConfigFile,
  parseSettingsConfigFile,
  SETTINGS_CONFIG_SECTIONS,
  type ParsedSettingsConfig,
} from '../core/settingsConfigIO';
import type { AppSettings, SettingsConfigSectionId } from '../types/settings';

interface SettingsConfigModalProps {
  mode: 'export' | 'import';
  settings: AppSettings;
  onApplied: (patch: Partial<AppSettings>, meta: { musicUpdated: boolean; themesAdded: number; presetsAdded: number }) => void;
  onClose: () => void;
}

export const SettingsConfigModal: React.FC<SettingsConfigModalProps> = ({
  mode,
  settings,
  onApplied,
  onClose,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [selectedExport, setSelectedExport] = useState<SettingsConfigSectionId[]>(
    SETTINGS_CONFIG_SECTIONS.map((s) => s.id),
  );
  const [parsed, setParsed] = useState<ParsedSettingsConfig | null>(null);
  const [selectedImport, setSelectedImport] = useState<SettingsConfigSectionId[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useBackHandler(true, onClose);

  const toggleExport = (id: SettingsConfigSectionId) => {
    triggerHaptic('tick');
    setSelectedExport((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const toggleImport = (id: SettingsConfigSectionId) => {
    triggerHaptic('tick');
    setSelectedImport((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleExport = async () => {
    if (selectedExport.length === 0) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const payload = await buildSettingsConfigPayload(selectedExport, settings);
      const outcome = await exportSettingsConfigFile(payload);
      triggerHaptic('success');
      if (outcome === 'shared') {
        setNotice('Config exported via share sheet.');
      } else if (outcome === 'cancelled') {
        setNotice('Export cancelled.');
      } else {
        setNotice('Settings config file downloaded.');
      }
    } catch (err) {
      triggerHaptic('warning');
      setError(err instanceof Error ? err.message : 'Failed to export settings config.');
    } finally {
      setBusy(false);
    }
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    setParsed(null);
    setSelectedImport([]);
    try {
      const result = await parseSettingsConfigFile(file);
      setParsed(result);
      setSelectedImport(result.availableSections);
      triggerHaptic('snap');
    } catch (err) {
      triggerHaptic('warning');
      setError(err instanceof Error ? err.message : 'Invalid settings config file.');
    } finally {
      setBusy(false);
    }
  };

  const handleApplyImport = async () => {
    if (!parsed || selectedImport.length === 0) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const result = await applySettingsConfigImport(
        parsed.payload,
        selectedImport,
        settings,
      );
      onApplied(result.settingsPatch, {
        musicUpdated: result.musicUpdated,
        themesAdded: result.themesAdded,
        presetsAdded: result.presetsAdded,
      });
      triggerHaptic('success');
      const details: string[] = [`Applied ${selectedImport.length} section${selectedImport.length === 1 ? '' : 's'}`];
      if (result.themesAdded > 0) details.push(`${result.themesAdded} theme${result.themesAdded === 1 ? '' : 's'}`);
      if (result.presetsAdded > 0) details.push(`${result.presetsAdded} preset${result.presetsAdded === 1 ? '' : 's'}`);
      if (result.musicUpdated) details.push('music preferences');
      setNotice(`${details.join(', ')}. PIN lock and notes were untouched.`);
    } catch (err) {
      triggerHaptic('warning');
      setError(err instanceof Error ? err.message : 'Could not apply config import.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[110] flex items-end justify-center bg-black/45 p-0 sm:items-center sm:p-5 nx-backdrop-enter"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="tukro-config-modal-title"
    >
      <div
        className="flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-t-[20px] border border-[var(--nx-border)] bg-[var(--nx-surface)] text-[var(--nx-text)] sm:rounded-[var(--nx-radius)] nx-popover-enter"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--nx-border)] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-[calc(var(--nx-radius)-2px)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]">
              <FileJson size={18} />
            </div>
            <div>
              <h2 id="tukro-config-modal-title" className="text-base font-semibold leading-tight">
                {mode === 'export' ? 'Export Settings Config' : 'Import Settings Config'}
              </h2>
              <p className="text-xs text-[var(--nx-text-muted)]">
                {mode === 'export'
                  ? 'Select sections to save. PIN lock, notes & media are excluded.'
                  : 'Choose a .json config file and pick which sections to apply.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              triggerHaptic('tap');
              onClose();
            }}
            aria-label="Close config dialog"
            className="flex h-11 w-11 items-center justify-center rounded-full text-[var(--nx-text-muted)] hover:bg-[var(--nx-surface-alt)] hover:text-[var(--nx-text)] nx-press"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {error && (
            <div className="mb-4 rounded-[var(--nx-radius)] border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}
          {notice && (
            <div className="mb-4 rounded-[var(--nx-radius)] border border-[var(--nx-accent)]/40 bg-[var(--nx-accent)]/10 px-3.5 py-2.5 text-xs text-[var(--nx-text)]">
              {notice}
            </div>
          )}

          {mode === 'export' ? (
            <>
              <div className="mb-3 flex items-center justify-between text-xs">
                <span className="text-[var(--nx-text-muted)] tabular-nums">
                  {selectedExport.length} of {SETTINGS_CONFIG_SECTIONS.length} selected
                </span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('tick');
                      setSelectedExport(SETTINGS_CONFIG_SECTIONS.map((s) => s.id));
                    }}
                    className="font-medium text-[var(--nx-accent)] hover:underline"
                  >
                    Select all
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('tick');
                      setSelectedExport([]);
                    }}
                    className="font-medium text-[var(--nx-text-muted)] hover:text-[var(--nx-text)]"
                  >
                    Clear
                  </button>
                </div>
              </div>

              <div className="divide-y divide-[var(--nx-border)] rounded-[var(--nx-radius)] border border-[var(--nx-border)]">
                {SETTINGS_CONFIG_SECTIONS.map((sec) => {
                  const checked = selectedExport.includes(sec.id);
                  return (
                    <button
                      key={sec.id}
                      type="button"
                      onClick={() => toggleExport(sec.id)}
                      className="flex min-h-[54px] w-full items-start gap-3 px-3.5 py-3 text-left transition-colors hover:bg-[var(--nx-surface-alt)]"
                    >
                      <span
                        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border ${
                          checked
                            ? 'border-[var(--nx-accent)] bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)]'
                            : 'border-[var(--nx-border)] bg-transparent'
                        }`}
                        aria-hidden="true"
                      >
                        {checked && <Check size={13} strokeWidth={2.6} />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-[var(--nx-text)]">{sec.label}</p>
                        <p className="text-xs text-[var(--nx-text-muted)]">{sec.description}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('tap');
                  fileInputRef.current?.click();
                }}
                disabled={busy}
                className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-[var(--nx-radius)] border border-dashed border-[var(--nx-border)] bg-[var(--nx-surface-alt)] px-4 py-3 text-sm font-medium text-[var(--nx-text)] transition-colors hover:border-[var(--nx-accent)] nx-press"
              >
                <Upload size={16} />
                {parsed ? 'Choose a different .json file' : 'Select TUKRO config (.json)'}
              </button>

              {parsed && (
                <div className="mt-4">
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="text-[var(--nx-text-muted)]">
                      Found {parsed.availableSections.length} section{parsed.availableSections.length === 1 ? '' : 's'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic('tick');
                        setSelectedImport(
                          selectedImport.length === parsed.availableSections.length
                            ? []
                            : parsed.availableSections,
                        );
                      }}
                      className="font-medium text-[var(--nx-accent)] hover:underline"
                    >
                      {selectedImport.length === parsed.availableSections.length
                        ? 'Clear all'
                        : 'Select all'}
                    </button>
                  </div>

                  <div className="divide-y divide-[var(--nx-border)] rounded-[var(--nx-radius)] border border-[var(--nx-border)]">
                    {parsed.availableSections.map((secId) => {
                      const meta = SETTINGS_CONFIG_SECTIONS.find((s) => s.id === secId);
                      const checked = selectedImport.includes(secId);
                      return (
                        <button
                          key={secId}
                          type="button"
                          onClick={() => toggleImport(secId)}
                          className="flex min-h-[52px] w-full items-center gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-[var(--nx-surface-alt)]"
                        >
                          <span
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border ${
                              checked
                                ? 'border-[var(--nx-accent)] bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)]'
                                : 'border-[var(--nx-border)] bg-transparent'
                            }`}
                            aria-hidden="true"
                          >
                            {checked && <Check size={13} strokeWidth={2.6} />}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium text-[var(--nx-text)]">
                              {meta?.label ?? secId}
                            </p>
                            {parsed.summary[secId] && (
                              <p className="text-xs text-[var(--nx-text-muted)]">
                                {parsed.summary[secId]}
                              </p>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 border-t border-[var(--nx-border)] bg-[var(--nx-surface)] px-5 py-3.5 pb-safe-4">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-[var(--nx-radius)] border border-[var(--nx-border)] px-4 py-2 text-sm font-medium text-[var(--nx-text)] hover:bg-[var(--nx-surface-alt)] nx-press"
          >
            Close
          </button>
          {mode === 'export' ? (
            <button
              type="button"
              disabled={busy || selectedExport.length === 0}
              onClick={handleExport}
              className="flex min-h-[44px] items-center gap-2 rounded-[var(--nx-radius)] bg-[var(--nx-accent)] px-5 py-2 text-sm font-semibold text-[var(--nx-accent-contrast)] disabled:opacity-45 nx-press"
            >
              <Download size={16} />
              {busy ? 'Exporting…' : 'Export .json'}
            </button>
          ) : (
            <button
              type="button"
              disabled={busy || !parsed || selectedImport.length === 0}
              onClick={handleApplyImport}
              className="flex min-h-[44px] items-center gap-2 rounded-[var(--nx-radius)] bg-[var(--nx-accent)] px-5 py-2 text-sm font-semibold text-[var(--nx-accent-contrast)] disabled:opacity-45 nx-press"
            >
              <Check size={16} />
              {busy ? 'Applying…' : 'Apply Selected'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
