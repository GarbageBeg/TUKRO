import type { TextSpan } from '../types/document';
import type { EditorToolbarItemId, ReadingGestureActionId } from '../types/settings';

export const SYSTEM_FONTS: { id: string; label: string; stack: string }[] = [
  {
    id: 'system-sans',
    label: 'Humanist Sans (System)',
    stack: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
  },
  {
    id: 'editorial-serif',
    label: 'Editorial Serif (System)',
    stack: 'Georgia, "Iowan Old Style", "Palatino Linotype", "Book Antiqua", serif',
  },
  {
    id: 'system-mono',
    label: 'Monospace (System)',
    stack: 'ui-monospace, "Cascadia Code", "Liberation Mono", Menlo, Consolas, monospace',
  },
  {
    id: 'plus-jakarta-sans',
    label: 'Plus Jakarta Sans',
    stack: '"Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif',
  },
  {
    id: 'dm-sans',
    label: 'DM Sans',
    stack: '"DM Sans", ui-sans-serif, system-ui, sans-serif',
  },
  {
    id: 'outfit',
    label: 'Outfit',
    stack: '"Outfit", ui-sans-serif, system-ui, sans-serif',
  },
  {
    id: 'fraunces',
    label: 'Fraunces',
    stack: '"Fraunces", Georgia, serif',
  },
  {
    id: 'playfair-display',
    label: 'Playfair Display',
    stack: '"Playfair Display", Georgia, serif',
  },
  {
    id: 'lora',
    label: 'Lora',
    stack: '"Lora", Georgia, serif',
  },
  {
    id: 'caveat',
    label: 'Caveat (Handwritten)',
    stack: '"Caveat", "Comic Sans MS", cursive',
  },
  {
    id: 'jetbrains-mono',
    label: 'JetBrains Mono',
    stack: '"JetBrains Mono", ui-monospace, Menlo, Consolas, monospace',
  },
];

export const BUILTIN_COLOR_NAMES: Record<string, string> = {
  red: '#c0392b',
  crimson: '#b91c1c',
  orange: '#d97706',
  amber: '#b45309',
  yellow: '#a16207',
  gold: '#9a6b16',
  green: '#15803d',
  emerald: '#047857',
  forest: '#2c4a3e',
  teal: '#0f766e',
  cyan: '#0e7490',
  blue: '#1d4ed8',
  navy: '#1e3a8a',
  indigo: '#4338ca',
  purple: '#6d28d9',
  violet: '#7e22ce',
  pink: '#be185d',
  rose: '#be123c',
  brown: '#7c4a2d',
  gray: '#57534e',
  grey: '#57534e',
  slate: '#475569',
  black: '#111827',
  white: '#ffffff',
};

export const EDITOR_TOOLBAR_META: Record<EditorToolbarItemId, { label: string }> = {
  undo: { label: 'Undo' },
  redo: { label: 'Redo' },
  addText: { label: 'Text' },
  addBox: { label: 'Box' },
  addImage: { label: 'Image' },
  addPoster: { label: 'Poster' },
  wallpaper: { label: 'Wallpaper' },
  colorHint: { label: 'Colors' },
  heading: { label: 'Heading' },
  bold: { label: 'Bold' },
  italic: { label: 'Italic' },
  bulletList: { label: 'List' },
  taskList: { label: 'Tasks' },
  quote: { label: 'Quote' },
  code: { label: 'Code' },
  link: { label: 'Link' },
  inlineMath: { label: 'Math $' },
  mathBlock: { label: 'Block $$' },
  highlight: { label: 'Highlight' },
  callout: { label: 'Callout' },
  templates: { label: 'Templates' },
  addWidget: { label: 'Widget' },
};

export const READING_GESTURE_ACTION_META: Record<
  ReadingGestureActionId,
  { label: string; shortLabel: string }
> = {
  none: { label: 'Do nothing', shortLabel: 'Off' },
  nextNote: { label: 'Next note', shortLabel: 'Next note' },
  prevNote: { label: 'Previous note', shortLabel: 'Previous note' },
  enterEdit: { label: 'Switch to Edit mode', shortLabel: 'Edit mode' },
  goHome: { label: 'Back to Home', shortLabel: 'Home' },
  openAppearance: { label: 'Open Reader style', shortLabel: 'Reader style' },
  toggleImmersive: { label: 'Toggle focus chrome', shortLabel: 'Focus mode' },
  openSearch: { label: 'Open quick search', shortLabel: 'Search' },
};

export function resolveFontStack(
  fontValue: string,
  customFonts: { id: string; name: string }[] = [],
): string {
  const sys = SYSTEM_FONTS.find((f) => f.id === fontValue || f.stack === fontValue);
  if (sys) return sys.stack;
  const custom = customFonts.find((f) => f.id === fontValue || f.name === fontValue);
  if (custom) {
    return `"${custom.id}", ${SYSTEM_FONTS[0].stack}`;
  }
  return fontValue || SYSTEM_FONTS[0].stack;
}

// Inline Color Syntax Parser & Span Manipulation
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

  return {
    spans: mergeAdjacentSpans(nextSpans),
    caretOffset: start + innerText.length,
    converted: true,
  };
}

const GLOBAL_COLOR_TOKEN_RE =
  /(#[0-9a-fA-F]{3}(?:[0-9a-fA-F]{3})?|[a-zA-Z][a-zA-Z0-9_-]*)\(([^()]+)\)/g;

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

export function applyPlainTextDiffToSpans(
  oldSpans: TextSpan[],
  newPlainText: string,
): TextSpan[] {
  const oldPlain = spansToPlainText(oldSpans);
  if (oldPlain === newPlainText) return oldSpans;

  let prefix = 0;
  const minLen = Math.min(oldPlain.length, newPlainText.length);
  while (prefix < minLen && oldPlain[prefix] === newPlainText[prefix]) {
    prefix++;
  }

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

// Pure Recursive-Descent Arithmetic Evaluator (auto = math)
type Token = { t: 'num'; v: number } | { t: 'id'; v: string } | { t: 'op'; v: string };

const MATH_FNS: Record<string, (x: number) => number> = {
  sqrt: Math.sqrt,
  abs: Math.abs,
  round: Math.round,
  floor: Math.floor,
  ceil: Math.ceil,
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  log: Math.log10,
  ln: Math.log,
};

function tokenizeMath(raw: string): Token[] {
  const s = String(raw || '')
    .replace(/[×✕·]/g, '*')
    .replace(/÷/g, '/')
    .replace(/[−–—]/g, '-')
    .replace(/π/g, 'pi')
    .replace(/,/g, '');

  const tokens: Token[] = [];
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let num = '';
      let dots = 0;
      while (i < s.length && /[0-9.]/.test(s[i])) {
        if (s[i] === '.') {
          dots++;
          if (dots > 1) throw new Error('Invalid number');
        }
        num += s[i++];
      }
      if (num === '.') throw new Error('Invalid number');
      tokens.push({ t: 'num', v: parseFloat(num) });
      continue;
    }
    if (/[a-zA-Z]/.test(ch)) {
      let id = '';
      while (i < s.length && /[a-zA-Z]/.test(s[i])) id += s[i++].toLowerCase();
      tokens.push({ t: 'id', v: id });
      continue;
    }
    if ('+-*/^()%'.includes(ch)) {
      tokens.push({ t: 'op', v: ch });
      i++;
      continue;
    }
    throw new Error(`Unsupported symbol: ${ch}`);
  }
  return tokens;
}

export function evaluateMathExpression(raw: string): number | null {
  const tokens = tokenizeMath(raw);
  if (tokens.length === 0) return null;

  let pos = 0;
  const peek = (): Token | undefined => tokens[pos];
  const take = (): Token => tokens[pos++];

  function parseExpr(): number {
    let left = parseTerm();
    while (peek()?.t === 'op' && (peek()!.v === '+' || peek()!.v === '-')) {
      const op = take().v;
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseTerm(): number {
    let left = parsePower();
    while (peek()) {
      const p = peek()!;
      if (p.t === 'op' && (p.v === '*' || p.v === '/')) {
        const op = take().v;
        const right = parsePower();
        if (op === '/') {
          if (right === 0) throw new Error('Division by zero');
          left = left / right;
        } else {
          left = left * right;
        }
      } else if ((p.t === 'op' && p.v === '(') || p.t === 'id') {
        left = left * parsePower();
      } else {
        break;
      }
    }
    return left;
  }

  function parsePower(): number {
    const base = parseUnary();
    if (peek()?.t === 'op' && peek()!.v === '^') {
      take();
      const exp = parsePower();
      return Math.pow(base, exp);
    }
    return base;
  }

  function parseUnary(): number {
    const p = peek();
    if (p?.t === 'op' && p.v === '+') {
      take();
      return parseUnary();
    }
    if (p?.t === 'op' && p.v === '-') {
      take();
      return -parseUnary();
    }
    return parsePostfix();
  }

  function parsePostfix(): number {
    let val = parsePrimary();
    while (peek()?.t === 'op' && peek()!.v === '%') {
      take();
      val = val / 100;
    }
    return val;
  }

  function parsePrimary(): number {
    const tok = peek();
    if (!tok) throw new Error('Incomplete expression');
    if (tok.t === 'num') {
      take();
      return tok.v;
    }
    if (tok.t === 'id') {
      take();
      if (tok.v === 'pi') return Math.PI;
      if (tok.v === 'e') return Math.E;
      if (Object.prototype.hasOwnProperty.call(MATH_FNS, tok.v)) {
        if (peek()?.t !== 'op' || peek()!.v !== '(') {
          throw new Error(`Expected ( after ${tok.v}`);
        }
        take();
        const arg = parseExpr();
        if (peek()?.t !== 'op' || peek()!.v !== ')') {
          throw new Error('Missing )');
        }
        take();
        return MATH_FNS[tok.v](arg);
      }
      throw new Error(`Unknown name: ${tok.v}`);
    }
    if (tok.t === 'op' && tok.v === '(') {
      take();
      const val = parseExpr();
      if (peek()?.t !== 'op' || peek()!.v !== ')') {
        throw new Error('Missing )');
      }
      take();
      return val;
    }
    throw new Error('Unexpected token');
  }

  const res = parseExpr();
  if (pos < tokens.length) throw new Error('Invalid syntax');
  if (!Number.isFinite(res)) throw new Error('Result is not finite');
  return res;
}

export function formatMathResult(n: number): string {
  const clean = Number(n.toPrecision(12));
  return clean.toLocaleString('en-US', { maximumFractionDigits: 10 });
}

function hasInterestingMathOp(expr: string): boolean {
  try {
    const tokens = tokenizeMath(expr);
    if (tokens.length === 0) return false;
    return tokens.some(
      (tok) =>
        (tok.t === 'op' && '+-*/^%'.includes(tok.v)) ||
        (tok.t === 'id' && (tok.v === 'pi' || tok.v === 'e' || Object.prototype.hasOwnProperty.call(MATH_FNS, tok.v))),
    );
  } catch {
    return false;
  }
}

const TRAILING_MATH_RE =
  /((?:(?:sqrt|abs|round|floor|ceil|sin|cos|tan|log|ln)\s*\()|[-+(]|\d|\bpi\b|\be\b|π)[0-9a-zA-Z\s.,+\-*/×✕·÷−–—^()%π]*$/i;

export function extractTrailingExpression(beforeEquals: string): string | null {
  const trimmedRight = beforeEquals.replace(/\s+$/, '');
  if (!trimmedRight) return null;

  const lineStart = Math.max(
    trimmedRight.lastIndexOf('\n') + 1,
    trimmedRight.lastIndexOf(':') + 1,
    trimmedRight.lastIndexOf('=') + 1,
    trimmedRight.lastIndexOf(';') + 1,
    trimmedRight.lastIndexOf('?') + 1,
    trimmedRight.lastIndexOf('!') + 1,
  );
  const candidateLine = trimmedRight.slice(lineStart).trim();
  if (!candidateLine) return null;

  const parts = candidateLine.split(/\s+/);
  for (let i = 0; i < parts.length; i++) {
    const slice = parts.slice(i).join(' ').trim();
    if (!slice) continue;
    if (!TRAILING_MATH_RE.test(slice)) continue;
    if (!hasInterestingMathOp(slice)) continue;
    try {
      const val = evaluateMathExpression(slice);
      if (val !== null) return slice;
    } catch {
      // Continue rightwards
    }
  }
  return null;
}

export function tryAutoEvalMathAtCaret(
  spans: TextSpan[],
  prevPlain: string,
  caretOffset: number,
): { spans: TextSpan[]; caretOffset: number; inserted: boolean; expression?: string; answer?: string } {
  const plain = spansToPlainText(spans);
  if (plain.length !== prevPlain.length + 1) {
    return { spans, caretOffset, inserted: false };
  }
  if (caretOffset <= 0 || caretOffset > plain.length) {
    return { spans, caretOffset, inserted: false };
  }
  if (plain[caretOffset - 1] !== '=') {
    return { spans, caretOffset, inserted: false };
  }
  const afterCaret = plain.slice(caretOffset);
  if (/^\s*[-+]?\d/.test(afterCaret)) {
    return { spans, caretOffset, inserted: false };
  }

  const lineStart = plain.lastIndexOf('\n', caretOffset - 2) + 1;
  const beforeEq = plain.slice(lineStart, caretOffset - 1);
  const expr = extractTrailingExpression(beforeEq);
  if (!expr) {
    return { spans, caretOffset, inserted: false };
  }

  try {
    const value = evaluateMathExpression(expr);
    if (value === null) return { spans, caretOffset, inserted: false };
    const formatted = formatMathResult(value);
    const insertion = ` ${formatted}`;
    const nextSpans = mergeAdjacentSpans(
      replaceRangeWithSpan(spans, caretOffset, caretOffset, { text: insertion }),
    );
    return {
      spans: nextSpans,
      caretOffset: caretOffset + insertion.length,
      inserted: true,
      expression: expr,
      answer: formatted,
    };
  } catch {
    return { spans, caretOffset, inserted: false };
  }
}

// Undo / Redo Snapshot History
export interface HistoryState<T> {
  past: T[];
  present: T;
  future: T[];
}

const MAX_HISTORY = 120;

export function createHistory<T>(initial: T): HistoryState<T> {
  return { past: [], present: initial, future: [] };
}

export function pushHistory<T>(
  state: HistoryState<T>,
  next: T,
  coalesce = false,
): HistoryState<T> {
  if (Object.is(state.present, next)) return state;
  if (coalesce && state.past.length > 0) {
    return {
      past: state.past,
      present: next,
      future: [],
    };
  }
  const past = [...state.past, state.present];
  if (past.length > MAX_HISTORY) past.shift();
  return {
    past,
    present: next,
    future: [],
  };
}

export function undoHistory<T>(state: HistoryState<T>): HistoryState<T> {
  if (state.past.length === 0) return state;
  const previous = state.past[state.past.length - 1];
  return {
    past: state.past.slice(0, -1),
    present: previous,
    future: [state.present, ...state.future],
  };
}

export function redoHistory<T>(state: HistoryState<T>): HistoryState<T> {
  if (state.future.length === 0) return state;
  const next = state.future[0];
  return {
    past: [...state.past, state.present],
    present: next,
    future: state.future.slice(1),
  };
}
