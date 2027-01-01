import type { BoxBlock, NoteDocument } from '../types/document';
import type { AppSettings, ThemeDefinition } from '../types/settings';
import { createId, formatDayHeading, getLocalDateKey } from '../ui/utils';
import { db } from './db';

/**
 * Ensures today's daily entry exists when `settings.dailyMode` is configured:
 * - `'box'`: ensures the single "Daily Log" note exists and has a dated box for today
 * - `'note'`: ensures a separate note for today exists when auto-creating or opening
 */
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

  // Daily note mode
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

/** Reorders dated boxes inside Daily Log when the user switches newest/oldest order. */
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
