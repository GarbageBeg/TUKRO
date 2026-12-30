import type { TextSpan } from '../types/document';
import { mergeAdjacentSpans, replaceRangeWithSpan, spansToPlainText } from './colorSyntax';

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

/**
 * Pure recursive-descent arithmetic evaluator (zero eval / zero Function constructor).
 * Returns null for empty input, or throws on invalid syntax / non-finite results.
 */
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

/**
 * Extracts a trailing arithmetic expression before `=` on the current line.
 * Guards against misfiring on prose ("score =") or single bare numbers ("5 =").
 */
export function extractTrailingExpression(beforeEquals: string): string | null {
  const trimmedRight = beforeEquals.replace(/\s+$/, '');
  if (!trimmedRight) return null;

  // Walk backward from the end across valid math characters to isolate the expression
  // cleanly even after prose like "Total: 107 × 89".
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

  // Try full candidate first, then progressively drop leading prose words.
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
      // Keep scanning rightwards in case leading words were prose
    }
  }
  return null;
}

/**
 * Detects a newly typed `=` character in a TextBlockEditor span array and
 * immediately inserts ` <formattedAnswer>` right after `=`, preserving colors.
 */
export function tryAutoEvalMathAtCaret(
  spans: TextSpan[],
  prevPlain: string,
  caretOffset: number,
): { spans: TextSpan[]; caretOffset: number; inserted: boolean; expression?: string; answer?: string } {
  const plain = spansToPlainText(spans);
  // Trigger ONLY when the user just inserted a single '=' character (not backspace or multi-char paste).
  if (plain.length !== prevPlain.length + 1) {
    return { spans, caretOffset, inserted: false };
  }
  if (caretOffset <= 0 || caretOffset > plain.length) {
    return { spans, caretOffset, inserted: false };
  }
  if (plain[caretOffset - 1] !== '=') {
    return { spans, caretOffset, inserted: false };
  }
  // Do not fire when an answer already sits immediately after the caret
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
