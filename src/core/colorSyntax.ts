import type { TextSpan } from '../types/document';
import { BUILTIN_COLOR_NAMES } from './constants';

export function buildColorMap(themeNamedColors: Record<string, string> = {}): Record<string, string> {
  const merged: Record<string, string> = { ...BUILTIN_COLOR_NAMES };
  for (const [key, val] of Object.entries(themeNamedColors)) {
    const k = key.trim().toLowerCase();
    if (k && isValidCssColorValue(val)) {
      merged[k] = val.trim();
    }
  }
  return merged;
}

export function isValidCssColorValue(val: string): boolean {
  const v = val.trim();
  return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(v) ||
    /^rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\)$/.test(v) ||
    /^rgba\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*(0|1|0?\.\d+)\s*\)$/.test(v);
}

/** Resolves a colorname or #rgb / #rrggbb token. Returns null when unrecognized. */
export function resolveColorToken(
  token: string,
  colorMap: Record<string, string>,
): string | null {
  const clean = token.trim().toLowerCase();
  if (!clean) return null;
  if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/.test(clean)) {
    if (clean.length === 4) {
      return `#${clean[1]}${clean[1]}${clean[2]}${clean[2]}${clean[3]}${clean[3]}`;
    }
    return clean;
  }
  if (Object.prototype.hasOwnProperty.call(colorMap, clean)) {
    return colorMap[clean];
  }
  return null;
}

export function mergeAdjacentSpans(spans: TextSpan[]): TextSpan[] {
  const out: TextSpan[] = [];
  for (const span of spans) {
    if (!span.text) continue;
    const prev = out[out.length - 1];
    if (prev && (prev.color || '') === (span.color || '')) {
      prev.text += span.text;
    } else {
      out.push(span.color ? { text: span.text, color: span.color } : { text: span.text });
    }
  }
  return out.length > 0 ? out : [{ text: '' }];
}

export function spansToPlainText(spans: TextSpan[]): string {
  return spans.map((s) => s.text).join('');
}

/**
 * Checks whether a single uncolored or colored span ends a `colorname(text)` or `#hex(text)`
 * expression right before `caretOffset` in the flat plain text.
 * If matched, replaces that exact token range with a styled span so the syntax disappears.
 */
const TRIGGER_RE = /(?:^|[\s([{"'“‘.,;!?])(#[0-9a-fA-F]{3}(?:[0-9a-fA-F]{3})?|[a-zA-Z][a-zA-Z0-9_-]*)\(([^()]+)\)$/;

export function tryConvertColorSyntaxAtCaret(
  spans: TextSpan[],
  caretOffset: number,
  colorMap: Record<string, string>,
): { spans: TextSpan[]; caretOffset: number; converted: boolean } {
  const plain = spansToPlainText(spans);
  if (caretOffset <= 0 || caretOffset > plain.length) {
    return { spans, caretOffset, converted: false };
  }
  if (plain[caretOffset - 1] !== ')') {
    return { spans, caretOffset, converted: false };
  }

  const beforeCaret = plain.slice(0, caretOffset);
  const match = beforeCaret.match(TRIGGER_RE);
  if (!match) {
    return { spans, caretOffset, converted: false };
  }

  const colorToken = match[1];
  const innerText = match[2];
  const resolved = resolveColorToken(colorToken, colorMap);
  if (!resolved) {
    return { spans, caretOffset, converted: false };
  }

  const rawExpr = `${colorToken}(${innerText})`;
  const start = caretOffset - rawExpr.length;
  const end = caretOffset;

  const nextSpans = replaceRangeWithSpan(spans, start, end, {
    text: innerText,
    color: resolved,
  });

  // Place caret right after the converted styled span
  return {
    spans: mergeAdjacentSpans(nextSpans),
    caretOffset: start + innerText.length,
    converted: true,
  };
}

const GLOBAL_COLOR_TOKEN_RE =
  /(#[0-9a-fA-F]{3}(?:[0-9a-fA-F]{3})?|[a-zA-Z][a-zA-Z0-9_-]*)\(([^()]+)\)/g;

/**
 * Converts all valid `colorname(text)` and `#hex(text)` tokens inside a plain string
 * into styled TextSpan[] entries (safe fallback for paste, widget insert, and Reading mode).
 */
export function convertAllColorSyntaxInText(
  text: string,
  colorMap: Record<string, string>,
  fallbackColor?: string,
): { spans: TextSpan[]; converted: boolean } {
  const result: TextSpan[] = [];
  let lastIndex = 0;
  let converted = false;
  let match: RegExpExecArray | null;
  GLOBAL_COLOR_TOKEN_RE.lastIndex = 0;

  while ((match = GLOBAL_COLOR_TOKEN_RE.exec(text)) !== null) {
    const start = match.index;
    const prevChar = start > 0 ? text[start - 1] : '';
    // Require a natural token boundary so identifiers like "myred(x)" are not misread.
    if (prevChar && /[a-zA-Z0-9_]/.test(prevChar)) {
      continue;
    }
    const token = match[1];
    const inner = match[2];
    const resolved = resolveColorToken(token, colorMap);
    if (!resolved) continue;

    if (start > lastIndex) {
      const chunk = text.slice(lastIndex, start);
      result.push(fallbackColor ? { text: chunk, color: fallbackColor } : { text: chunk });
    }
    result.push({ text: inner, color: resolved });
    lastIndex = start + match[0].length;
    converted = true;
  }

  if (!converted) {
    return {
      spans: [fallbackColor ? { text, color: fallbackColor } : { text }],
      converted: false,
    };
  }

  if (lastIndex < text.length) {
    const tail = text.slice(lastIndex);
    result.push(fallbackColor ? { text: tail, color: fallbackColor } : { text: tail });
  }
  return { spans: mergeAdjacentSpans(result), converted: true };
}

/** Converts all valid `colorname(text)` / `#hex(text)` tokens inside an existing TextSpan[] array. */
export function convertAllColorSyntaxInSpans(
  spans: TextSpan[],
  colorMap: Record<string, string>,
): { spans: TextSpan[]; converted: boolean } {
  const out: TextSpan[] = [];
  let anyConverted = false;
  for (const span of spans) {
    const res = convertAllColorSyntaxInText(span.text, colorMap, span.color);
    if (res.converted) anyConverted = true;
    out.push(...res.spans);
  }
  if (!anyConverted) return { spans, converted: false };
  return { spans: mergeAdjacentSpans(out), converted: true };
}

/** Applies a plain-text edit (diff-based) while preserving existing span colors outside the edit. */
export function applyPlainTextDiffToSpans(
  oldSpans: TextSpan[],
  newPlainText: string,
): TextSpan[] {
  const oldPlain = spansToPlainText(oldSpans);
  if (oldPlain === newPlainText) return oldSpans;

  // Common prefix
  let prefix = 0;
  const minLen = Math.min(oldPlain.length, newPlainText.length);
  while (prefix < minLen && oldPlain[prefix] === newPlainText[prefix]) {
    prefix++;
  }

  // Common suffix
  let oldSuffix = oldPlain.length;
  let newSuffix = newPlainText.length;
  while (
    oldSuffix > prefix &&
    newSuffix > prefix &&
    oldPlain[oldSuffix - 1] === newPlainText[newSuffix - 1]
  ) {
    oldSuffix--;
    newSuffix--;
  }

  const inserted = newPlainText.slice(prefix, newSuffix);

  // Inherit color only if typing inside a colored span and not starting fresh after a trailing space
  let inheritColor: string | undefined;
  if (inserted && prefix > 0 && prefix < oldPlain.length) {
    inheritColor = getColorAtOffset(oldSpans, prefix - 1);
  } else if (inserted && prefix === oldSuffix && prefix > 0) {
    const prevChar = oldPlain[prefix - 1];
    if (prevChar && !/\s/.test(prevChar)) {
      inheritColor = getColorAtOffset(oldSpans, prefix - 1);
    }
  }

  const replaced = replaceRangeWithSpan(
    oldSpans,
    prefix,
    oldSuffix,
    inserted ? (inheritColor ? { text: inserted, color: inheritColor } : { text: inserted }) : null,
  );
  return mergeAdjacentSpans(replaced);
}

function getColorAtOffset(spans: TextSpan[], offset: number): string | undefined {
  let pos = 0;
  for (const s of spans) {
    const nextPos = pos + s.text.length;
    if (offset >= pos && offset < nextPos) return s.color;
    pos = nextPos;
  }
  return undefined;
}

export function replaceRangeWithSpan(
  spans: TextSpan[],
  start: number,
  end: number,
  replacement: TextSpan | null,
): TextSpan[] {
  const result: TextSpan[] = [];
  let pos = 0;
  let inserted = false;

  for (const span of spans) {
    const spanEnd = pos + span.text.length;
    if (spanEnd <= start) {
      result.push({ ...span });
    } else if (pos >= end) {
      if (!inserted) {
        if (replacement) result.push(replacement);
        inserted = true;
      }
      result.push({ ...span });
    } else {
      // Overlaps
      const before = span.text.slice(0, Math.max(0, start - pos));
      if (before) result.push(span.color ? { text: before, color: span.color } : { text: before });
      if (!inserted) {
        if (replacement) result.push(replacement);
        inserted = true;
      }
      const after = span.text.slice(Math.max(0, end - pos));
      if (after) result.push(span.color ? { text: after, color: span.color } : { text: after });
    }
    pos = spanEnd;
  }

  if (!inserted && replacement) {
    result.push(replacement);
  }
  return result.length > 0 ? result : [{ text: '' }];
}
