import React, { useState } from 'react';
import { Check, Layers, SlidersHorizontal, Sparkles, X } from 'lucide-react';
import { useBackHandler } from '../core/backStack';
import { triggerHaptic } from '../core/haptics';
import {
  USER_PROFILE_META,
  USER_PROFILE_ORDER,
} from '../core/userProfiles';
import type { UserProfileMode, UserProfileSnapshot } from '../types/settings';
import { TukroLogo } from './TukroLogo';

interface ProfilePickerModalProps {
  mode: 'onboarding' | 'switch';
  currentProfile: UserProfileMode;
  savedSnapshots?: Partial<Record<UserProfileMode, UserProfileSnapshot>>;
  onSelect: (target: UserProfileMode, forceClosestPreset: boolean) => void;
  onClose?: () => void;
}

const PROFILE_ICON: Record<UserProfileMode, React.FC<{ size?: number }>> = {
  normal: Sparkles,
  advanced: Layers,
  power: SlidersHorizontal,
};

export const ProfilePickerModal: React.FC<ProfilePickerModalProps> = ({
  mode,
  currentProfile,
  savedSnapshots,
  onSelect,
  onClose,
}) => {
  const [selected, setSelected] = useState<UserProfileMode>(currentProfile);
  const [forceClosest, setForceClosest] = useState(false);

  useBackHandler(mode === 'switch' && Boolean(onClose), () => {
    onClose?.();
  });

  const isSwitchingToDifferent = mode === 'switch' && selected !== currentProfile;
  const targetHasSnapshot = Boolean(savedSnapshots?.[selected]);
  const selectedMeta = USER_PROFILE_META[selected];

  const handleConfirm = () => {
    triggerHaptic('success');
    onSelect(selected, isSwitchingToDifferent ? forceClosest : false);
  };

  return (
    <div
      className="fixed inset-0 z-[120] flex flex-col justify-between bg-[var(--nx-bg)] text-[var(--nx-text)] nx-backdrop-enter"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tukro-profile-picker-title"
    >
      {/* Top header */}
      <div className="flex items-center justify-between px-5 pt-safe-4 pb-3 border-b border-[var(--nx-border)] bg-[var(--nx-bg)]">
        <div className="flex items-center gap-3">
          <TukroLogo size={32} />
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--nx-text-muted)]">
              {mode === 'onboarding' ? 'First-Time Setup' : 'Workspace Profile'}
            </p>
            <h1
              id="tukro-profile-picker-title"
              className="text-lg font-semibold leading-tight tracking-tight"
            >
              {mode === 'onboarding' ? 'Choose how you use TUKRO' : 'Switch user profile'}
            </h1>
          </div>
        </div>
        {mode === 'switch' && onClose && (
          <button
            type="button"
            onClick={() => {
              triggerHaptic('tap');
              onClose();
            }}
            aria-label="Close profile switcher"
            className="flex h-11 w-11 items-center justify-center rounded-full border border-[var(--nx-border)] bg-[var(--nx-surface)] text-[var(--nx-text-muted)] transition-colors hover:text-[var(--nx-text)] nx-press"
          >
            <X size={18} />
          </button>
        )}
      </div>

      {/* Scrollable center area */}
      <div className="flex-1 overflow-y-auto px-5 py-6">
        <div className="mx-auto max-w-4xl">
          <p className="mb-6 max-w-2xl text-sm leading-relaxed text-[var(--nx-text-muted)]">
            {mode === 'onboarding'
              ? 'Pick the experience that feels right today. Each profile saves its own changes separately, and you can switch anytime in Settings.'
              : 'Your current profile is saved automatically before switching. Downgrading snaps to the closest matching configuration if you have not visited that tier yet.'}
          </p>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {USER_PROFILE_ORDER.map((id) => {
              const meta = USER_PROFILE_META[id];
              const Icon = PROFILE_ICON[id];
              const isSelected = selected === id;
              const isCurrent = mode === 'switch' && currentProfile === id;
              const hasSaved = Boolean(savedSnapshots?.[id]);

              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    triggerHaptic('tick');
                    setSelected(id);
                    setForceClosest(false);
                  }}
                  aria-pressed={isSelected}
                  className={`flex min-h-[180px] flex-col justify-between rounded-[var(--nx-radius)] border p-5 text-left transition-all nx-press ${
                    isSelected
                      ? 'border-[var(--nx-accent)] bg-[var(--nx-surface)] ring-1 ring-[var(--nx-accent)]'
                      : 'border-[var(--nx-border)] bg-[var(--nx-surface)] hover:border-[var(--nx-text-muted)]'
                  }`}
                >
                  <div>
                    <div className="mb-3 flex items-start justify-between gap-2">
                      <div
                        className={`flex h-10 w-10 items-center justify-center rounded-[calc(var(--nx-radius)-2px)] ${
                          isSelected
                            ? 'bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)]'
                            : 'bg-[var(--nx-surface-alt)] text-[var(--nx-text)]'
                        }`}
                      >
                        <Icon size={20} />
                      </div>
                      <span
                        className={`flex h-6 w-6 items-center justify-center rounded-full border ${
                          isSelected
                            ? 'border-[var(--nx-accent)] bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)]'
                            : 'border-[var(--nx-border)] bg-transparent'
                        }`}
                        aria-hidden="true"
                      >
                        {isSelected && <Check size={14} strokeWidth={2.6} />}
                      </span>
                    </div>

                    <div className="mb-1 flex items-baseline justify-between gap-2">
                      <h2 className="text-base font-semibold text-[var(--nx-text)]">
                        {meta.label}
                      </h2>
                      {mode === 'switch' && (
                        <span className="text-[11px] font-medium text-[var(--nx-text-muted)]">
                          {isCurrent
                            ? 'Current'
                            : hasSaved
                              ? 'Saved setup'
                              : 'Closest preset'}
                        </span>
                      )}
                    </div>
                    <p className="mb-3 text-xs font-medium text-[var(--nx-accent)]">
                      {meta.tagline}
                    </p>
                    <p className="mb-4 text-xs leading-relaxed text-[var(--nx-text-muted)]">
                      {meta.summary}
                    </p>
                  </div>

                  <ul className="space-y-1.5 border-t border-[var(--nx-border)] pt-3 text-xs text-[var(--nx-text)]">
                    {meta.highlights.map((item) => (
                      <li key={item} className="flex items-start gap-2">
                        <Check
                          size={13}
                          className="mt-0.5 shrink-0 text-[var(--nx-accent)]"
                        />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </button>
              );
            })}
          </div>

          {isSwitchingToDifferent && targetHasSnapshot && (
            <label className="mt-5 flex min-h-[48px] cursor-pointer items-center justify-between gap-3 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] px-4 py-3 text-sm">
              <div>
                <p className="font-medium text-[var(--nx-text)]">
                  Snap {selectedMeta.label} to closest preset instead
                </p>
                <p className="text-xs text-[var(--nx-text-muted)]">
                  Replaces your saved {selectedMeta.label} snapshot with the closest match to your current setup.
                </p>
              </div>
              <input
                type="checkbox"
                checked={forceClosest}
                onChange={(e) => {
                  triggerHaptic('tick');
                  setForceClosest(e.target.checked);
                }}
                className="h-5 w-5 shrink-0 accent-[var(--nx-accent)]"
              />
            </label>
          )}
        </div>
      </div>

      {/* Bottom sticky thumb-zone confirmation bar */}
      <div className="border-t border-[var(--nx-border)] bg-[var(--nx-surface)] px-5 py-4 pb-safe-4">
        <div className="mx-auto flex max-w-4xl flex-col items-stretch justify-between gap-3 sm:flex-row sm:items-center">
          <p className="text-xs text-[var(--nx-text-muted)]">
            {selected === 'normal' && 'Clean essentials and familiar presets. Zero clutter.'}
            {selected === 'advanced' && 'Built-in curated presets across look, layout, and motion.'}
            {selected === 'power' && 'Full customization studios and selective config export/import.'}
          </p>
          <button
            type="button"
            onClick={handleConfirm}
            className="min-h-[48px] rounded-[var(--nx-radius)] bg-[var(--nx-accent)] px-6 py-3 text-sm font-semibold text-[var(--nx-accent-contrast)] transition-opacity hover:opacity-95 nx-press"
          >
            {mode === 'onboarding'
              ? `Continue with ${selectedMeta.label}`
              : selected === currentProfile
                ? `Stay in ${selectedMeta.label}`
                : `Switch to ${selectedMeta.label}`}
          </button>
        </div>
      </div>
    </div>
  );
};
