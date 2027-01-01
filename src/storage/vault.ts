import type { BoxBlock, NoteDocument } from '../types/document';
import type { AppSettings, QuoteItem, QuoteSettings, ThemeDefinition } from '../types/settings';
import { createId, formatDayHeading, getLocalDateKey } from '../ui/utils';
import { db } from './db';

// Pure offline salted SHA-256 hashing for the Private PIN Vault
const K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

function rotr(value: number, bits: number): number {
  return (value >>> bits) | (value << (32 - bits));
}

function sha256FallbackHex(input: string): string {
  const bytes = new TextEncoder().encode(input);
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const buf = new Uint8Array(paddedLen);
  buf.set(bytes);
  buf[bytes.length] = 0x80;
  const view = new DataView(buf.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);
  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i += 1) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((x) => x.toString(16).padStart(8, '0'))
    .join('');
}

async function sha256Hex(input: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    try {
      const encoded = new TextEncoder().encode(input);
      const buf = await crypto.subtle.digest('SHA-256', encoded);
      return Array.from(new Uint8Array(buf))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    } catch {
      return sha256FallbackHex(input);
    }
  }
  return sha256FallbackHex(input);
}

export function generatePinSalt(): string {
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function hashPin(pin: string, salt: string): Promise<string> {
  return sha256Hex(`notesxfast::pin::${salt}::${pin.trim()}`);
}

export async function verifyPin(pin: string, salt: string, expectedHash: string): Promise<boolean> {
  const candidate = await hashPin(pin, salt);
  return candidate === expectedHash;
}

export async function hashRecoveryPhrase(phrase: string, salt: string): Promise<string> {
  const normalized = phrase.trim().toLowerCase().replace(/\s+/g, ' ');
  return sha256Hex(`notesxfast::recovery::${salt}::${normalized}`);
}

export async function verifyRecoveryPhrase(
  phrase: string,
  salt: string,
  expectedHash: string,
): Promise<boolean> {
  const candidate = await hashRecoveryPhrase(phrase, salt);
  return candidate === expectedHash;
}

// Daily Log & Daily Notes helpers
export async function ensureDailyEntry(
  settings: AppSettings,
  theme?: ThemeDefinition,
  forceCreate = false,
): Promise<NoteDocument | null> {
  if (!settings.dailyMode) return null;
  if (!forceCreate && !settings.dailyAutoCreate) return null;

  const todayKey = getLocalDateKey();
  const now = Date.now();

  if (settings.dailyMode === 'box') {
    const existingLog = await db.notes.filter((n) => Boolean(n.isDailyLog)).first();
    const boxBg = theme?.colors.surfaceAlt ?? '#efece4';
    const boxBorder = theme?.colors.border ?? '#dcd7cc';
    const boxRadius = theme?.cornerRadius ?? 10;

    if (!existingLog) {
      const todayBox: BoxBlock = {
        id: createId('box'),
        type: 'box',
        date: todayKey,
        title: formatDayHeading(todayKey),
        backgroundColor: boxBg,
        borderColor: boxBorder,
        borderRadius: boxRadius,
        text: '',
      };
      const logNote: NoteDocument = {
        id: 'daily-log',
        title: 'Daily Log',
        createdAt: now,
        updatedAt: now,
        isDailyLog: true,
        blocks: [todayBox],
      };
      await db.notes.put(logNote);
      return logNote;
    }

    const hasTodayBox = existingLog.blocks.some(
      (b) => b.type === 'box' && b.date === todayKey,
    );
    if (!hasTodayBox) {
      const todayBox: BoxBlock = {
        id: createId('box'),
        type: 'box',
        date: todayKey,
        title: formatDayHeading(todayKey),
        backgroundColor: boxBg,
        borderColor: boxBorder,
        borderRadius: boxRadius,
        text: '',
      };
      const blocks =
        settings.dailyBoxOrder === 'newest'
          ? [todayBox, ...existingLog.blocks]
          : [...existingLog.blocks, todayBox];
      const updated: NoteDocument = { ...existingLog, blocks, updatedAt: now };
      await db.notes.put(updated);
      return updated;
    }

    return existingLog;
  }

  const existingNote = await db.notes.where('dailyDate').equals(todayKey).first();
  if (existingNote) return existingNote;

  const newDaily: NoteDocument = {
    id: `daily-${todayKey}`,
    title: formatDayHeading(todayKey),
    dailyDate: todayKey,
    createdAt: now,
    updatedAt: now,
    blocks: [{ id: createId('txt'), type: 'text', spans: [{ text: '' }] }],
  };
  await db.notes.put(newDaily);
  return newDaily;
}

export async function reorderDailyLogBoxes(order: 'newest' | 'oldest'): Promise<void> {
  const existingLog = await db.notes.filter((n) => Boolean(n.isDailyLog)).first();
  if (!existingLog) return;
  const datedBoxes = existingLog.blocks.filter((b): b is BoxBlock => b.type === 'box' && Boolean(b.date));
  const others = existingLog.blocks.filter((b) => !(b.type === 'box' && b.date));
  const sorted = [...datedBoxes].sort((a, b) =>
    order === 'newest'
      ? (b.date || '').localeCompare(a.date || '')
      : (a.date || '').localeCompare(b.date || ''),
  );
  const updated: NoteDocument = {
    ...existingLog,
    blocks: order === 'newest' ? [...sorted, ...others] : [...others, ...sorted],
    updatedAt: Date.now(),
  };
  await db.notes.put(updated);
}

// Quote selection helper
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
