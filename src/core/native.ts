import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { StatusBar, Style } from '@capacitor/status-bar';

/** Returns true strictly when running inside a native Capacitor shell (Android/iOS). */
export function isNativePlatform(): boolean {
  return Capacitor.isNativePlatform();
}

/**
 * Configures native status bar visibility and WebView overlay for immersive mode.
 * No-op in standard browsers.
 */
export async function applyImmersiveMode(enabled: boolean, isDark: boolean): Promise<void> {
  if (!isNativePlatform()) return;
  try {
    await StatusBar.setStyle({ style: isDark ? Style.Dark : Style.Light });
    await StatusBar.setBackgroundColor({ color: isDark ? '#131417' : '#f7f5f0' });
    if (enabled) {
      await StatusBar.setOverlaysWebView({ overlay: true });
      await StatusBar.hide();
    } else {
      await StatusBar.setOverlaysWebView({ overlay: false });
      await StatusBar.show();
    }
  } catch {
    // Ignore on platforms/devices that disallow dynamic status bar toggles
  }
}

/** Registers the Android hardware back button listener on native platforms only. */
export async function registerHardwareBackButton(onBack: () => void): Promise<() => void> {
  if (!isNativePlatform()) return () => {};
  try {
    const handle = await CapApp.addListener('backButton', () => {
      onBack();
    });
    return () => {
      handle.remove().catch(() => {});
    };
  } catch {
    return () => {};
  }
}

/** Exits the native app when the user presses Back on the home screen. */
export async function exitNativeApp(): Promise<void> {
  if (!isNativePlatform()) return;
  try {
    await CapApp.exitApp();
  } catch {
    // Ignore if unsupported
  }
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result;
      if (typeof result !== 'string') {
        reject(new Error('Failed to encode backup file.'));
        return;
      }
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read backup file.'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Exports a .zip backup:
 * - On native Android: writes to cache via Filesystem, then opens Android Share sheet via Share.
 * - On browser/PWA: triggers a standard blob download.
 */
export async function exportZipWithNativeFallback(
  blob: Blob,
  filename: string,
): Promise<'shared' | 'cancelled' | 'downloaded'> {
  if (isNativePlatform()) {
    const base64 = await blobToBase64(blob);
    await Filesystem.writeFile({
      path: filename,
      data: base64,
      directory: Directory.Cache,
      recursive: true,
    });
    const { uri } = await Filesystem.getUri({
      path: filename,
      directory: Directory.Cache,
    });
    try {
      await Share.share({
        title: filename,
        url: uri,
        dialogTitle: 'Export Notes Backup',
      });
      return 'shared';
    } catch (err) {
      const msg = err instanceof Error ? err.message.toLowerCase() : '';
      if (msg.includes('cancel') || msg.includes('dismiss')) {
        return 'cancelled';
      }
      throw err;
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return 'downloaded';
}
