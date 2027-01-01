import React, { useMemo, useRef, useState } from 'react';
import { Check, Download, FileJson, SlidersHorizontal, Upload, X } from 'lucide-react';
import { triggerHaptic, useBackHandler } from './utils';
import { USER_PROFILE_META } from './userProfiles';
import {
  applySelectedConfigChanges,
  buildSettingsConfigPayload,
  computeSettingsConfigDiff,
  exportSettingsConfigFile,
  parseSettingsConfigFile,
  SETTINGS_CONFIG_SECTIONS,
  type ConfigChangeItem,
  type ConfigDiffGroupId,
  type ParsedSettingsConfig,
} from '../storage/configIO';
import type { AppSettings, SettingsConfigSectionId, UserProfileMode } from '../types/settings';

interface SettingsConfigModalProps {
  mode: 'export' | 'import';
  settings: AppSettings;
  onApplied: (
    patch: Partial<AppSettings>,
    meta: { themesAdded: number; presetsAdded: number; profileChangedTo: UserProfileMode | null },
  ) => void;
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
  const [diffItems, setDiffItems] = useState<ConfigChangeItem[]>([]);
  const [selectedChangeIds, setSelectedChangeIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useBackHandler(true, onClose);

  const activeProfile: UserProfileMode = settings.userProfile ?? 'normal';
  const activeProfileLabel = USER_PROFILE_META[activeProfile].label;

  const groupedChanges = useMemo(() => {
    const groups: { id: ConfigDiffGroupId; label: string; items: ConfigChangeItem[] }[] = [];
    const map = new Map<ConfigDiffGroupId, { id: ConfigDiffGroupId; label: string; items: ConfigChangeItem[] }>();
    for (const item of diffItems) {
      let grp = map.get(item.group);
      if (!grp) {
        grp = { id: item.group, label: item.groupLabel, items: [] };
        map.set(item.group, grp);
        groups.push(grp);
      }
      grp.items.push(item);
    }
    return groups;
  }, [diffItems]);

  const toggleExport = (id: SettingsConfigSectionId) => {
    triggerHaptic('tick');
    setSelectedExport((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const toggleChangeItem = (id: string) => {
    triggerHaptic('tick');
    setSelectedChangeIds((prev) =>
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
    setDiffItems([]);
    setSelectedChangeIds([]);
    try {
      const result = await parseSettingsConfigFile(file);
      const diffs = await computeSettingsConfigDiff(result.payload, settings);
      setParsed(result);
      setDiffItems(diffs);
      setSelectedChangeIds(diffs.map((d) => d.id));
      triggerHaptic('snap');
    } catch (err) {
      triggerHaptic('warning');
      setError(err instanceof Error ? err.message : 'Invalid settings config file.');
    } finally {
      setBusy(false);
    }
  };

  const handleApplyImport = async () => {
    if (!parsed || selectedChangeIds.length === 0) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const selectedSet = new Set(selectedChangeIds);
      const chosenItems = diffItems.filter((d) => selectedSet.has(d.id));
      const result = await applySelectedConfigChanges(chosenItems, settings);

      onApplied(result.settingsPatch, {
        themesAdded: result.themesAdded,
        presetsAdded: result.presetsAdded,
        profileChangedTo: result.profileChangedTo,
      });

      triggerHaptic('success');
      const details: string[] = [
        `Applied ${chosenItems.length} change${chosenItems.length === 1 ? '' : 's'}`,
      ];
      if (result.profileChangedTo) {
        details.push(`switched profile to ${USER_PROFILE_META[result.profileChangedTo].label}`);
      }
      if (result.themesAdded > 0) {
        details.push(`${result.themesAdded} theme${result.themesAdded === 1 ? '' : 's'}`);
      }
      if (result.presetsAdded > 0) {
        details.push(`${result.presetsAdded} preset${result.presetsAdded === 1 ? '' : 's'}`);
      }

      const nextSettings: AppSettings = { ...settings, ...result.settingsPatch, id: 'app-settings' };
      const remainingDiffs = await computeSettingsConfigDiff(parsed.payload, nextSettings);
      setDiffItems(remainingDiffs);
      setSelectedChangeIds([]);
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
                  : 'Review each changed setting and choose what to apply.'}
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
            className="flex h-11 w-11 items-center justify-center rounded-full text-[var(--nx-text-muted)] hover:bg-[var(--nx-surface-alt)] hover:text-[var(--nx-text)] nx-press cursor-pointer"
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
              <div className="mb-3 flex items-center justify-between gap-2 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3.5 py-2.5 text-xs">
                <div className="flex items-center gap-2 text-[var(--nx-text-muted)]">
                  <SlidersHorizontal size={14} className="shrink-0 text-[var(--nx-accent)]" />
                  <span>
                    Active profile (<strong className="font-semibold text-[var(--nx-text)]">{activeProfileLabel}</strong>) is included so importers are asked before switching.
                  </span>
                </div>
              </div>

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
                    className="font-medium text-[var(--nx-accent)] hover:underline cursor-pointer"
                  >
                    Select all
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('tick');
                      setSelectedExport([]);
                    }}
                    className="font-medium text-[var(--nx-text-muted)] hover:text-[var(--nx-text)] cursor-pointer"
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
                      className="flex min-h-[54px] w-full items-start gap-3 px-3.5 py-3 text-left transition-colors hover:bg-[var(--nx-surface-alt)] cursor-pointer"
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
                className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-[var(--nx-radius)] border border-dashed border-[var(--nx-border)] bg-[var(--nx-surface-alt)] px-4 py-3 text-sm font-medium text-[var(--nx-text)] transition-colors hover:border-[var(--nx-accent)] nx-press cursor-pointer"
              >
                <Upload size={16} />
                {parsed ? 'Choose a different .json file' : 'Select TUKRO config (.json)'}
              </button>

              {parsed && (
                <div className="mt-4 space-y-4">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[var(--nx-text-muted)] tabular-nums">
                      {diffItems.length === 0
                        ? 'No differences found'
                        : `${selectedChangeIds.length} of ${diffItems.length} changed setting${diffItems.length === 1 ? '' : 's'} selected`}
                    </span>
                    {diffItems.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic('tick');
                          setSelectedChangeIds(
                            selectedChangeIds.length === diffItems.length
                              ? []
                              : diffItems.map((d) => d.id),
                          );
                        }}
                        className="font-medium text-[var(--nx-accent)] hover:underline cursor-pointer"
                      >
                        {selectedChangeIds.length === diffItems.length
                          ? 'Clear all'
                          : 'Select all'}
                      </button>
                    )}
                  </div>

                  {diffItems.length === 0 ? (
                    <div className="rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] px-4 py-5 text-center text-xs text-[var(--nx-text-muted)]">
                      Everything in this config already matches your current settings.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {groupedChanges.map((group) => (
                        <div
                          key={group.id}
                          className="overflow-hidden rounded-[var(--nx-radius)] border border-[var(--nx-border)]"
                        >
                          <div className="flex items-center justify-between border-b border-[var(--nx-border)] bg-[var(--nx-surface-alt)]/60 px-3.5 py-2">
                            <span className="text-xs font-semibold text-[var(--nx-text)]">
                              {group.label}
                            </span>
                            <span className="text-[11px] text-[var(--nx-text-muted)] tabular-nums">
                              {group.items.filter((i) => selectedChangeIds.includes(i.id)).length}/{group.items.length}
                            </span>
                          </div>
                          <div className="divide-y divide-[var(--nx-border)]">
                            {group.items.map((item) => {
                              const checked = selectedChangeIds.includes(item.id);
                              const isProfileRow = item.kind === 'profile';
                              return (
                                <button
                                  key={item.id}
                                  type="button"
                                  onClick={() => toggleChangeItem(item.id)}
                                  className={`flex min-h-[54px] w-full items-start gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-[var(--nx-surface-alt)] cursor-pointer ${
                                    isProfileRow ? 'bg-[var(--nx-accent)]/5' : ''
                                  }`}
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
                                    <p className="text-sm font-medium text-[var(--nx-text)]">
                                      {item.label}
                                    </p>
                                    <p className="mt-0.5 truncate text-xs text-[var(--nx-text-muted)] tabular-nums">
                                      <span>{item.currentValue}</span>
                                      <span aria-hidden="true" className="mx-1.5 text-[var(--nx-accent)]">
                                        →
                                      </span>
                                      <span className="font-medium text-[var(--nx-text)]">
                                        {item.incomingValue}
                                      </span>
                                    </p>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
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
            className="min-h-[44px] rounded-[var(--nx-radius)] border border-[var(--nx-border)] px-4 py-2 text-sm font-medium text-[var(--nx-text)] hover:bg-[var(--nx-surface-alt)] nx-press cursor-pointer"
          >
            Close
          </button>
          {mode === 'export' ? (
            <button
              type="button"
              disabled={busy || selectedExport.length === 0}
              onClick={handleExport}
              className="flex min-h-[44px] items-center gap-2 rounded-[var(--nx-radius)] bg-[var(--nx-accent)] px-5 py-2 text-sm font-semibold text-[var(--nx-accent-contrast)] disabled:opacity-45 nx-press cursor-pointer"
            >
              <Download size={16} />
              {busy ? 'Exporting…' : 'Export .json'}
            </button>
          ) : (
            <button
              type="button"
              disabled={busy || !parsed || selectedChangeIds.length === 0}
              onClick={handleApplyImport}
              className="flex min-h-[44px] items-center gap-2 rounded-[var(--nx-radius)] bg-[var(--nx-accent)] px-5 py-2 text-sm font-semibold text-[var(--nx-accent-contrast)] disabled:opacity-45 nx-press cursor-pointer"
            >
              <Check size={16} />
              {busy ? 'Applying…' : `Apply Selected (${selectedChangeIds.length})`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
