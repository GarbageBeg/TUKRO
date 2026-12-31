import type { HapticStrength } from '../types/settings';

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

/** Triggers calibrated offline tactile vibration feedback when enabled and supported. */
export function triggerHaptic(kind: HapticPatternKind = 'tap'): void {
  if (!hapticsEnabled) return;
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  try {
    navigator.vibrate(scalePattern(BASE_PATTERNS[kind], hapticStrength));
  } catch {
    // Ignore on platforms that block vibration before gesture or disallow the API
  }
}
