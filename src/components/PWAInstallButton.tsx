import { Check, Download, Smartphone } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useBackHandler } from '../core/backStack';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isAndroid, setIsAndroid] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));
    setIsAndroid(/android/.test(ua));

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    isAndroid,
    install,
  };
}

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  useBackHandler(showIOSGuide, () => setShowIOSGuide(false));

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="nx-transition inline-flex min-h-[44px] items-center gap-2 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] px-3.5 py-2 text-sm font-medium text-[var(--nx-text)] hover:border-[var(--nx-accent)] hover:text-[var(--nx-accent)] whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="h-4 w-4" aria-hidden="true" />
        Install app
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="nx-transition inline-flex min-h-[44px] items-center gap-2 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] px-3.5 py-2 text-sm font-medium text-[var(--nx-text)] hover:border-[var(--nx-accent)] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          Install
        </button>
        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Install NOTESxFAST"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="nx-popover-enter w-full max-w-sm rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-6 text-[var(--nx-text)] shadow-lg"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="text-base font-semibold">Install on iPhone or iPad</h3>
              <p className="mt-2 text-sm leading-relaxed text-[var(--nx-text-muted)]">
                1. Tap the <strong>Share</strong> button in Safari.
                <br />
                2. Scroll down and choose <strong>Add to Home Screen</strong>.
                <br />
                3. Tap <strong>Add</strong> to launch NOTESxFAST offline.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full min-h-[44px] rounded-[var(--nx-radius)] bg-[var(--nx-accent)] px-4 py-2 text-sm font-medium text-[var(--nx-accent-contrast)] cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}

/** Always-available phone & desktop install guide card for Settings → Data. */
export function PWAInstallCard() {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-semibold text-[var(--nx-text)]">
            <Smartphone className="h-4 w-4 text-[var(--nx-text-muted)]" aria-hidden="true" />
            Install NOTESxFAST on your phone
          </h3>
          <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
            Run NOTESxFAST fullscreen from your home screen with full offline access.
          </p>
        </div>

        {isInstalled ? (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--nx-accent)] whitespace-nowrap">
            <Check className="h-4 w-4" aria-hidden="true" />
            Installed
          </span>
        ) : isInstallable ? (
          <button
            type="button"
            onClick={install}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--nx-radius)] bg-[var(--nx-accent)] px-4 py-2 text-sm font-medium text-[var(--nx-accent-contrast)] whitespace-nowrap cursor-pointer"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Install app
          </button>
        ) : null}
      </div>

      {!isInstalled && !isInstallable && (
        <div className="space-y-2 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] p-3.5 text-xs leading-relaxed text-[var(--nx-text-muted)]">
          {isIOS ? (
            <p>
              <strong className="text-[var(--nx-text)]">iPhone / iPad (Safari):</strong> Tap the{' '}
              <strong>Share</strong> button, scroll down, and tap{' '}
              <strong>Add to Home Screen</strong>, then tap <strong>Add</strong>.
            </p>
          ) : isAndroid ? (
            <p>
              <strong className="text-[var(--nx-text)]">Android:</strong> Open the browser menu
              (three dots <strong>⋮</strong>) and tap <strong>Install app</strong> or{' '}
              <strong>Add to Home screen</strong>.
            </p>
          ) : (
            <>
              <p>
                <strong className="text-[var(--nx-text)]">Android (Chrome / Edge / Firefox):</strong>{' '}
                Open the published HTTPS link on your phone, tap the browser menu (<strong>⋮</strong>),
                and choose <strong>Install app</strong> or <strong>Add to Home screen</strong>.
              </p>
              <p>
                <strong className="text-[var(--nx-text)]">iPhone / iPad (Safari):</strong> Open the
                published HTTPS link in Safari, tap <strong>Share</strong>, and choose{' '}
                <strong>Add to Home Screen</strong>.
              </p>
            </>
          )}
        </div>
      )}
    </div>
  );
}
