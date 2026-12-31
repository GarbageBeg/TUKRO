import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Delete, KeyRound, Lock, ShieldCheck, X } from 'lucide-react';
import { useBackHandler } from '../core/backStack';
import { triggerHaptic } from '../core/haptics';
import {
  generatePinSalt,
  hashPin,
  hashRecoveryPhrase,
  verifyPin,
  verifyRecoveryPhrase,
} from '../core/pinVault';

export type PinVaultModalMode = 'setup' | 'unlock' | 'verify-remove';

interface PinVaultModalProps {
  mode: PinVaultModalMode;
  title?: string;
  subtitle?: string;
  pinSalt?: string;
  pinHash?: string;
  recoveryHash?: string;
  onCancel: () => void;
  onSetupComplete?: (payload: {
    pinHash: string;
    pinSalt: string;
    recoveryHash?: string;
  }) => Promise<void> | void;
  onVerified?: () => Promise<void> | void;
}

const KEYPAD_DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'] as const;

export const PinVaultModal: React.FC<PinVaultModalProps> = ({
  mode,
  title,
  subtitle,
  pinSalt,
  pinHash,
  recoveryHash,
  onCancel,
  onSetupComplete,
  onVerified,
}) => {
  const [step, setStep] = useState<'enter' | 'confirm' | 'recover'>('enter');
  const [pin, setPin] = useState('');
  const [firstPin, setFirstPin] = useState('');
  const [recoveryPhrase, setRecoveryPhrase] = useState('');
  const [recoveryAttempt, setRecoveryAttempt] = useState('');
  const [error, setError] = useState('');
  const [shaking, setShaking] = useState(false);
  const [busy, setBusy] = useState(false);

  useBackHandler(true, onCancel);

  const triggerShake = (msg: string) => {
    setError(msg);
    setShaking(false);
    triggerHaptic('warning');
    window.requestAnimationFrame(() => setShaking(true));
  };

  useEffect(() => {
    if (!shaking) return;
    const t = window.setTimeout(() => setShaking(false), 380);
    return () => window.clearTimeout(t);
  }, [shaking]);

  const handleDigit = (digit: string) => {
    if (busy || step === 'recover') return;
    if (pin.length >= 8) {
      triggerHaptic('warning');
      return;
    }
    triggerHaptic('tap');
    setError('');
    setPin((cur) => cur + digit);
  };

  const handleBackspace = () => {
    if (busy || step === 'recover' || pin.length === 0) return;
    triggerHaptic('tick');
    setError('');
    setPin((cur) => cur.slice(0, -1));
  };

  const handleSubmitPin = async () => {
    if (busy) return;
    if (step === 'recover') {
      if (!recoveryAttempt.trim() || !pinSalt || !recoveryHash) {
        triggerShake('Enter your local recovery phrase.');
        return;
      }
      setBusy(true);
      try {
        const ok = await verifyRecoveryPhrase(recoveryAttempt, pinSalt, recoveryHash);
        if (!ok) {
          triggerShake('Recovery phrase does not match.');
          return;
        }
        triggerHaptic('success');
        await onVerified?.();
      } finally {
        setBusy(false);
      }
      return;
    }

    if (pin.length < 4) {
      triggerShake('Enter at least 4 digits.');
      return;
    }

    if (mode === 'setup') {
      if (step === 'enter') {
        triggerHaptic('snap');
        setFirstPin(pin);
        setPin('');
        setError('');
        setStep('confirm');
        return;
      }

      if (pin !== firstPin) {
        setPin('');
        triggerShake('PINs do not match. Try again.');
        return;
      }

      setBusy(true);
      try {
        const salt = generatePinSalt();
        const nextHash = await hashPin(pin, salt);
        const nextRecovery = recoveryPhrase.trim()
          ? await hashRecoveryPhrase(recoveryPhrase, salt)
          : undefined;
        triggerHaptic('success');
        await onSetupComplete?.({
          pinHash: nextHash,
          pinSalt: salt,
          recoveryHash: nextRecovery,
        });
      } finally {
        setBusy(false);
      }
      return;
    }

    if (!pinSalt || !pinHash) {
      triggerShake('PIN vault is not configured.');
      return;
    }

    setBusy(true);
    try {
      const ok = await verifyPin(pin, pinSalt, pinHash);
      if (!ok) {
        setPin('');
        triggerShake('Incorrect PIN.');
        return;
      }
      triggerHaptic('success');
      await onVerified?.();
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (step === 'recover') return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        handleDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        void handleSubmitPin();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const heading =
    title ??
    (mode === 'setup'
      ? step === 'confirm'
        ? 'Confirm your PIN'
        : 'Create a Vault PIN'
      : mode === 'verify-remove'
        ? 'Confirm PIN to disable lock'
        : step === 'recover'
          ? 'Recover Vault Access'
          : 'Unlock Private Vault');

  const sub =
    subtitle ??
    (mode === 'setup'
      ? step === 'confirm'
        ? 'Re-enter the same 4–8 digit PIN and optionally set a local recovery phrase.'
        : 'Choose a 4–8 digit PIN stored locally using salted SHA-256.'
      : step === 'recover'
        ? 'Enter the recovery phrase you saved when setting up your PIN.'
        : 'Enter your 4–8 digit PIN to access locked notes.');

  const modalNode = (
    <div
      className="nx-backdrop-enter fixed inset-0 z-[85] flex items-end justify-center bg-black/55 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={heading}
      onClick={onCancel}
    >
      <div
        className={`nx-sheet-enter nx-surface-card w-full max-w-sm rounded-t-[calc(var(--nx-radius)+10px)] p-5 shadow-2xl sm:rounded-[calc(var(--nx-radius)+6px)] ${
          shaking ? 'nx-shake' : ''
        }`}
        style={{ paddingBottom: 'max(var(--safe-bottom), 20px)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[var(--nx-border)] sm:hidden" aria-hidden="true" />

        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--nx-radius)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]">
              {mode === 'setup' ? (
                <ShieldCheck className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Lock className="h-5 w-5" aria-hidden="true" />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-sm font-semibold text-[var(--nx-text)]">{heading}</h2>
              <p className="mt-0.5 text-xs leading-snug text-[var(--nx-text-muted)]">{sub}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancel PIN dialog"
            className="min-h-[44px] min-w-[44px] flex shrink-0 items-center justify-center rounded-md text-[var(--nx-text-muted)] hover:bg-[var(--nx-surface-alt)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {step === 'recover' ? (
          <div className="mt-5 space-y-3">
            <label className="block">
              <span className="text-xs font-medium text-[var(--nx-text-muted)]">Recovery phrase</span>
              <input
                type="text"
                value={recoveryAttempt}
                onChange={(e) => {
                  setError('');
                  setRecoveryAttempt(e.target.value);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleSubmitPin();
                  }
                }}
                placeholder="Enter your saved phrase…"
                autoFocus
                className="mt-1 w-full min-h-[44px] rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-sm text-[var(--nx-text)] outline-none focus:border-[var(--nx-accent)]"
              />
            </label>
            {error && (
              <p className="text-xs font-medium text-red-600" role="alert">
                {error}
              </p>
            )}
            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setStep('enter');
                  setError('');
                }}
                className="min-h-[44px] px-2 text-xs font-medium text-[var(--nx-text-muted)] hover:text-[var(--nx-text)] cursor-pointer"
              >
                Use PIN instead
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSubmitPin()}
                className="nx-press min-h-[44px] rounded-[var(--nx-radius)] bg-[var(--nx-accent)] px-5 text-xs font-semibold text-[var(--nx-accent-contrast)] disabled:opacity-50 cursor-pointer"
              >
                Unlock
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* PIN Dots */}
            <div className="mt-5 flex items-center justify-center gap-2.5 py-2" aria-label={`Entered ${pin.length} digits`}>
              {Array.from({ length: Math.max(4, Math.min(8, Math.max(pin.length, 4))) }).map((_, idx) => {
                const filled = idx < pin.length;
                return (
                  <span
                    key={idx}
                    className={`h-3.5 w-3.5 rounded-full border transition-all duration-150 ${
                      filled
                        ? 'scale-110 border-[var(--nx-accent)] bg-[var(--nx-accent)]'
                        : 'border-[var(--nx-border)] bg-[var(--nx-bg)]'
                    }`}
                  />
                );
              })}
            </div>

            {error ? (
              <p className="min-h-[20px] text-center text-xs font-medium text-red-600" role="alert">
                {error}
              </p>
            ) : (
              <p className="min-h-[20px] text-center text-[11px] text-[var(--nx-text-muted)] tabular-nums">
                {pin.length}/8 digits (min 4)
              </p>
            )}

            {mode === 'setup' && step === 'confirm' && (
              <label className="mt-2 block">
                <span className="text-[11px] font-medium text-[var(--nx-text-muted)]">
                  Optional offline recovery phrase
                </span>
                <input
                  type="text"
                  value={recoveryPhrase}
                  onChange={(e) => setRecoveryPhrase(e.target.value)}
                  placeholder="e.g. cedar river notebook"
                  className="mt-1 w-full min-h-[40px] rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-xs text-[var(--nx-text)] outline-none focus:border-[var(--nx-accent)]"
                />
              </label>
            )}

            {/* Touch Numeric Keypad */}
            <div className="mt-4 grid grid-cols-3 gap-2">
              {KEYPAD_DIGITS.map((key, index) => {
                if (key === '') {
                  return mode === 'setup' && step === 'confirm' ? (
                    <button
                      key={`back-${index}`}
                      type="button"
                      onClick={() => {
                        setStep('enter');
                        setPin('');
                        setFirstPin('');
                        setError('');
                      }}
                      className="nx-press min-h-[50px] rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] text-xs font-medium text-[var(--nx-text-muted)] cursor-pointer"
                    >
                      Reset
                    </button>
                  ) : (
                    <div key={`spacer-${index}`} aria-hidden="true" />
                  );
                }
                if (key === 'del') {
                  return (
                    <button
                      key="del"
                      type="button"
                      onClick={handleBackspace}
                      aria-label="Delete digit"
                      className="nx-press flex min-h-[50px] items-center justify-center rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)] hover:bg-[var(--nx-surface-alt)] cursor-pointer"
                    >
                      <Delete className="h-5 w-5" aria-hidden="true" />
                    </button>
                  );
                }
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleDigit(key)}
                    className="nx-press min-h-[50px] rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] text-lg font-semibold text-[var(--nx-text)] hover:bg-[var(--nx-surface-alt)] tabular-nums cursor-pointer"
                  >
                    {key}
                  </button>
                );
              })}
            </div>

            <div className="mt-4 flex items-center justify-between gap-2">
              {mode === 'unlock' && recoveryHash ? (
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setStep('recover');
                  }}
                  className="inline-flex min-h-[44px] items-center gap-1.5 px-1 text-xs font-medium text-[var(--nx-text-muted)] hover:text-[var(--nx-text)] cursor-pointer"
                >
                  <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Use recovery phrase</span>
                </button>
              ) : (
                <span />
              )}
              <button
                type="button"
                disabled={busy || pin.length < 4}
                onClick={() => void handleSubmitPin()}
                className="nx-press min-h-[44px] rounded-[var(--nx-radius)] bg-[var(--nx-accent)] px-5 text-xs font-semibold text-[var(--nx-accent-contrast)] disabled:opacity-45 cursor-pointer"
              >
                {mode === 'setup' ? (step === 'enter' ? 'Next' : 'Save PIN') : 'Confirm'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode;
};
