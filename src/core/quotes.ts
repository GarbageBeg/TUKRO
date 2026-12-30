import type { QuoteItem, QuoteSettings } from '../types/settings';
import { getLocalDateKey } from './dates';

/** Simple deterministic hash (FNV-1a 32-bit) for stable daily quote selection. */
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
