export function getLocalDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getMonthKey(dateKey: string): string {
  return dateKey.slice(0, 7);
}

export function formatMonthHeading(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return monthKey;
  const dt = new Date(y, m - 1, 1);
  return dt.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}

export function formatDayHeading(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return dateKey;
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatShortDate(timestamp: number): string {
  const dt = new Date(timestamp);
  return dt.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatRelativeTime(timestamp: number): string {
  const diffMs = Date.now() - timestamp;
  if (diffMs < 60_000) return 'Just now';
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days}d ago`;
  return formatShortDate(timestamp);
}

export function createId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

import { useCallback, useEffect, useRef, useState } from 'react';
import type React from 'react';
import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { StatusBar, Style } from '@capacitor/status-bar';
import type { HapticStrength, HomeToolbarItemId, QuoteItem, QuoteSettings } from '../types/settings';

export const HOME_TOOLBAR_META: Record<HomeToolbarItemId, { label: string; shortLabel: string }> = {
  newNote: { label: 'New note', shortLabel: 'New' },
  daily: { label: 'Daily', shortLabel: 'Daily' },
  viewToggle: { label: 'View mode', shortLabel: 'View' },
  search: { label: 'Search', shortLabel: 'Search' },
  filters: { label: 'Filters', shortLabel: 'Filter' },
  quickCapture: { label: 'Quick note', shortLabel: 'Quick' },
  templates: { label: 'Templates', shortLabel: 'Tpls' },
  trash: { label: 'Trash bin', shortLabel: 'Trash' },
  lockVault: { label: 'Lock vault', shortLabel: 'Lock' },
  settings: { label: 'Settings', shortLabel: 'Prefs' },
};

// LIFO Back / Escape stack
type CloseHandler = () => void;
const stack: { id: symbol; close: CloseHandler }[] = [];

export function pushBackHandler(close: CloseHandler): () => void {
  const id = Symbol('back-handler');
  stack.push({ id, close });
  return () => {
    const idx = stack.findIndex((entry) => entry.id === id);
    if (idx !== -1) stack.splice(idx, 1);
  };
}

export function popBackHandler(): boolean {
  const top = stack[stack.length - 1];
  if (!top) return false;
  stack.splice(stack.length - 1, 1);
  top.close();
  return true;
}

export function useBackHandler(active: boolean, onClose: CloseHandler): void {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!active) return;
    return pushBackHandler(() => closeRef.current());
  }, [active]);
}

// Calibrated offline haptics
export type HapticPatternKind = 'tap' | 'tick' | 'snap' | 'success' | 'warning' | 'heavy';

let hapticsEnabled = true;
let hapticStrength: HapticStrength = 'medium';

export function configureHaptics(enabled: boolean, strength: HapticStrength = 'medium'): void {
  hapticsEnabled = enabled;
  hapticStrength = strength;
}

const BASE_PATTERNS: Record<HapticPatternKind, number | number[]> = {
  tap: 8,
  tick: 12,
  snap: 18,
  success: [12, 36, 18],
  warning: [22, 42, 22],
  heavy: 28,
};

function scalePattern(pattern: number | number[], strength: HapticStrength): number | number[] {
  const factor = strength === 'light' ? 0.65 : strength === 'crisp' ? 1.45 : 1;
  if (typeof pattern === 'number') {
    return Math.max(4, Math.round(pattern * factor));
  }
  return pattern.map((ms, idx) =>
    idx % 2 === 0 ? Math.max(4, Math.round(ms * factor)) : ms,
  );
}

export function triggerHaptic(kind: HapticPatternKind = 'tap'): void {
  if (!hapticsEnabled) return;
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  try {
    navigator.vibrate(scalePattern(BASE_PATTERNS[kind], hapticStrength));
  } catch {
    // Ignore on unsupported platforms
  }
}

// Long-press pointer helper
interface LongPressOptions {
  enabled: boolean;
  delayMs?: number;
  onLongPress: () => void;
}

export function useLongPress({ enabled, delayMs = 440, onLongPress }: LongPressOptions) {
  const [pressing, setPressing] = useState(false);
  const timerRef = useRef<number | null>(null);
  const startRef = useRef<{ x: number; y: number } | null>(null);
  const firedRef = useRef(false);

  const clear = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    startRef.current = null;
    setPressing(false);
  }, []);

  useEffect(() => () => clear(), [clear]);

  const onPointerDown = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      if (!enabled) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;

      const target = e.target as HTMLElement | null;
      if (target?.closest('button, a, select, input[type="range"], input[type="color"]')) {
        return;
      }

      clear();
      firedRef.current = false;
      startRef.current = { x: e.clientX, y: e.clientY };
      setPressing(true);

      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        startRef.current = null;
        firedRef.current = true;
        setPressing(false);
        if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
          document.activeElement.blur();
        }
        onLongPress();
        window.setTimeout(() => {
          firedRef.current = false;
        }, 300);
      }, delayMs);
    },
    [clear, delayMs, enabled, onLongPress],
  );

  const onPointerMove = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      const start = startRef.current;
      if (!start) return;
      if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 8) {
        clear();
      }
    },
    [clear],
  );

  const onPointerUp = useCallback(() => {
    clear();
  }, [clear]);

  const onPointerCancel = useCallback(() => {
    clear();
  }, [clear]);

  const onClickCapture = useCallback((e: React.MouseEvent<HTMLElement>) => {
    if (firedRef.current) {
      firedRef.current = false;
      e.preventDefault();
      e.stopPropagation();
    }
  }, []);

  return {
    pressing,
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel,
      onClickCapture,
    },
  };
}

// Native Capacitor shell helpers
export function isNativePlatform(): boolean {
  return Capacitor.isNativePlatform();
}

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

function hashString(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function pickQuote(
  quotes: QuoteItem[],
  settings: QuoteSettings,
  appOpenCount: number,
  dateKey = getLocalDateKey(),
): QuoteItem | null {
  if (!settings.enabled || quotes.length === 0) return null;
  if (settings.frequency === 'perOpen') {
    const idx = Math.abs(appOpenCount) % quotes.length;
    return quotes[idx];
  }
  const idx = hashString(dateKey) % quotes.length;
  return quotes[idx];
}

