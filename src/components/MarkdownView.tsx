import React, { useEffect, useRef } from 'react';
import katex from 'katex';
import type { TextSpan } from '../types/document';
import { convertAllColorSyntaxInSpans } from '../core/colorSyntax';

interface MarkdownViewProps {
  spans: TextSpan[];
  fontFamily: string;
  fontSize: number;
  lineHeight?: number;
  letterSpacing?: number;
  pageWidth?: 'narrow' | 'balanced' | 'wide';
  colorMap?: Record<string, string>;
  onToggleTaskLine?: (lineIndex: number, nextChecked: boolean) => void;
}

/** Renders LaTeX strictly offline via bundled KaTeX DOM API with trust disabled. */
const KatexFormula: React.FC<{ latex: string; displayMode?: boolean }> = ({
  latex,
  displayMode = false,
}) => {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    try {
      katex.render(latex, el, {
        displayMode,
        throwOnError: false,
        trust: false,
        strict: 'ignore',
      });
    } catch {
      el.textContent = latex;
    }
  }, [displayMode, latex]);

  if (displayMode) {
    return (
      <div className="my-3 overflow-x-auto rounded-[calc(var(--nx-radius)-2px)] border border-[var(--nx-border)] bg-[var(--nx-surface-alt)]/55 px-4 py-3 text-center">
        <span ref={ref} className="inline-block max-w-full text-[var(--nx-text)]" />
      </div>
    );
  }
  return <span ref={ref} className="align-baseline text-[var(--nx-text)]" />;
};

function isSafeUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (trimmed.startsWith('#')) return /^#[a-zA-Z0-9_-]+$/.test(trimmed);
  try {
    const parsed = new URL(trimmed);
    return (
      parsed.protocol === 'http:' ||
      parsed.protocol === 'https:' ||
      parsed.protocol === 'mailto:'
    );
  } catch {
    return false;
  }
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 64) || 'section';
}

interface InlineContext {
  abbrs: Map<string, string>;
  footnotes: Map<string, string>;
}

function applyAbbrs(text: string, abbrs: Map<string, string>, keyPrefix: string): React.ReactNode {
  if (abbrs.size === 0 || !text) return text;
  const escaped = Array.from(abbrs.keys())
    .sort((a, b) => b.length - a.length)
    .map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const re = new RegExp(`\\b(${escaped.join('|')})\\b`, 'g');
  const out: React.ReactNode[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  let idx = 0;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const word = m[1];
    const title = abbrs.get(word);
    out.push(
      <abbr
        key={`${keyPrefix}-ab-${idx++}`}
        title={title}
        className="cursor-help decoration-dotted underline underline-offset-2"
      >
        {word}
      </abbr>,
    );
    last = m.index + word.length;
  }
  if (out.length === 0) return text;
  if (last < text.length) out.push(text.slice(last));
  return out;
}

/**
 * Pure-React Joplin-compatible inline parser:
 * `code`, $inline math$, **bold**, *italic*, ~~strike~~, ==highlight==,
 * ++insert++, ^sup^, ~sub~, [^footnote], [links](url), and *[ABBR] expansions.
 */
function renderInlineText(
  text: string,
  keyPrefix: string,
  ctx: InlineContext,
): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const pattern =
    /(`[^`]+`|\$(?!\s)[^$\n]+?(?<!\s)\$|\*\*[^*]+\*\*|__[^_]+__|~~[^~]+~~|==[^=\n]+==|\+\+[^+\n]+\+\+|\^[^^\s]+\^|~[^~\s]+~|\[\^[^\]]+\]|\*[^*\n]+\*|_[^_\n]+_|\[[^\]]+\]\([^)]+\))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(applyAbbrs(text.slice(lastIndex, match.index), ctx.abbrs, `${keyPrefix}-t${idx}`));
    }
    const token = match[0];
    const key = `${keyPrefix}-${idx++}`;

    if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={key}
          className="rounded px-1.5 py-0.5 text-[0.9em] bg-[var(--nx-surface-alt)] text-[var(--nx-text)]"
          style={{ fontFamily: 'var(--nx-font-mono)' }}
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith('$') && token.endsWith('$') && token.length > 2) {
      nodes.push(<KatexFormula key={key} latex={token.slice(1, -1)} displayMode={false} />);
    } else if (
      (token.startsWith('**') && token.endsWith('**')) ||
      (token.startsWith('__') && token.endsWith('__'))
    ) {
      nodes.push(
        <strong key={key} className="font-semibold">
          {renderInlineText(token.slice(2, -2), key, ctx)}
        </strong>,
      );
    } else if (token.startsWith('~~') && token.endsWith('~~')) {
      nodes.push(
        <del key={key} className="opacity-70">
          {renderInlineText(token.slice(2, -2), key, ctx)}
        </del>,
      );
    } else if (token.startsWith('==') && token.endsWith('==')) {
      nodes.push(
        <mark
          key={key}
          className="rounded-sm px-1 py-0.5 text-[var(--nx-text)]"
          style={{ backgroundColor: 'color-mix(in srgb, #facc15 40%, transparent)' }}
        >
          {renderInlineText(token.slice(2, -2), key, ctx)}
        </mark>,
      );
    } else if (token.startsWith('++') && token.endsWith('++')) {
      nodes.push(
        <ins key={key} className="underline decoration-2 underline-offset-2">
          {renderInlineText(token.slice(2, -2), key, ctx)}
        </ins>,
      );
    } else if (token.startsWith('^') && token.endsWith('^') && token.length > 2) {
      nodes.push(<sup key={key}>{token.slice(1, -1)}</sup>);
    } else if (token.startsWith('~') && token.endsWith('~') && token.length > 2) {
      nodes.push(<sub key={key}>{token.slice(1, -1)}</sub>);
    } else if (token.startsWith('[^') && token.endsWith(']')) {
      const fnId = token.slice(2, -1);
      nodes.push(
        <sup key={key} id={`fnref-${fnId}`} className="ml-0.5">
          <a
            href={`#fn-${fnId}`}
            className="text-xs font-semibold text-[var(--nx-accent)] no-underline hover:underline"
          >
            [{fnId}]
          </a>
        </sup>,
      );
    } else if (
      (token.startsWith('*') && token.endsWith('*')) ||
      (token.startsWith('_') && token.endsWith('_'))
    ) {
      nodes.push(
        <em key={key} className="italic">
          {renderInlineText(token.slice(1, -1), key, ctx)}
        </em>,
      );
    } else if (token.startsWith('[')) {
      const m = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      if (m && isSafeUrl(m[2])) {
        const href = m[2].trim();
        const isAnchor = href.startsWith('#');
        nodes.push(
          <a
            key={key}
            href={href}
            target={isAnchor ? undefined : '_blank'}
            rel={isAnchor ? undefined : 'noopener noreferrer'}
            className="underline decoration-[var(--nx-accent)] underline-offset-2 text-[var(--nx-accent)]"
          >
            {m[1]}
          </a>,
        );
      } else {
        nodes.push(token);
      }
    } else {
      nodes.push(token);
    }

    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    nodes.push(applyAbbrs(text.slice(lastIndex), ctx.abbrs, `${keyPrefix}-end`));
  }
  return nodes;
}

interface LineSegment {
  text: string;
  color?: string;
}

function splitSpansIntoLines(spans: TextSpan[]): LineSegment[][] {
  const lines: LineSegment[][] = [[]];
  for (const span of spans) {
    const parts = span.text.split('\n');
    for (let i = 0; i < parts.length; i++) {
      if (i > 0) lines.push([]);
      if (parts[i].length > 0) {
        lines[lines.length - 1].push({ text: parts[i], color: span.color });
      }
    }
  }
  return lines;
}

function plainOf(segments: LineSegment[]): string {
  return segments.map((s) => s.text).join('');
}

function renderColoredLine(
  segments: LineSegment[],
  keyPrefix: string,
  ctx: InlineContext,
  stripPrefixRegex?: RegExp,
): React.ReactNode[] {
  let stripped = false;
  return segments.map((seg, i) => {
    let txt = seg.text;
    if (stripPrefixRegex && !stripped) {
      const next = txt.replace(stripPrefixRegex, '');
      if (next !== txt) {
        txt = next;
        stripped = true;
      }
    }
    const content = renderInlineText(txt, `${keyPrefix}-${i}`, ctx);
    return seg.color ? (
      <span key={`${keyPrefix}-s${i}`} style={{ color: seg.color }}>
        {content}
      </span>
    ) : (
      <React.Fragment key={`${keyPrefix}-s${i}`}>{content}</React.Fragment>
    );
  });
}

const CALLOUT_STYLES: Record<string, { label: string; border: string; bg: string }> = {
  note: {
    label: 'Note',
    border: '#3b82f6',
    bg: 'color-mix(in srgb, #3b82f6 10%, transparent)',
  },
  info: {
    label: 'Info',
    border: '#0ea5e9',
    bg: 'color-mix(in srgb, #0ea5e9 10%, transparent)',
  },
  tip: {
    label: 'Tip',
    border: '#10b981',
    bg: 'color-mix(in srgb, #10b981 10%, transparent)',
  },
  warning: {
    label: 'Warning',
    border: '#f59e0b',
    bg: 'color-mix(in srgb, #f59e0b 11%, transparent)',
  },
  important: {
    label: 'Important',
    border: '#8b5cf6',
    bg: 'color-mix(in srgb, #8b5cf6 10%, transparent)',
  },
};

export const MarkdownView: React.FC<MarkdownViewProps> = ({
  spans,
  fontFamily,
  fontSize,
  lineHeight,
  letterSpacing,
  pageWidth,
  colorMap,
  onToggleTaskLine,
}) => {
  const effectiveSpans = colorMap ? convertAllColorSyntaxInSpans(spans, colorMap).spans : spans;
  const lines = splitSpansIntoLines(effectiveSpans);

  // Pre-pass: collect headings (for [TOC]), footnotes, and abbreviations
  const headings: { level: number; text: string; id: string }[] = [];
  const footnotes = new Map<string, string>();
  const abbrs = new Map<string, string>();
  const footnoteDefLines = new Set<number>();
  const abbrDefLines = new Set<number>();
  const usedSlugs = new Map<string, number>();

  for (let idx = 0; idx < lines.length; idx++) {
    const raw = plainOf(lines[idx]);
    const hMatch = /^(#{1,6})\s+(.+)$/.exec(raw);
    if (hMatch) {
      const baseSlug = slugify(hMatch[2]);
      const count = usedSlugs.get(baseSlug) ?? 0;
      usedSlugs.set(baseSlug, count + 1);
      const id = count === 0 ? baseSlug : `${baseSlug}-${count}`;
      headings.push({ level: hMatch[1].length, text: hMatch[2].trim(), id });
      continue;
    }
    const fnMatch = /^\[\^([^\]]+)\]:\s*(.+)$/.exec(raw.trim());
    if (fnMatch) {
      footnotes.set(fnMatch[1], fnMatch[2].trim());
      footnoteDefLines.add(idx);
      continue;
    }
    const abMatch = /^\*\[([^\]]+)\]:\s*(.+)$/.exec(raw.trim());
    if (abMatch) {
      abbrs.set(abMatch[1].trim(), abMatch[2].trim());
      abbrDefLines.add(idx);
    }
  }

  const ctx: InlineContext = { abbrs, footnotes };
  const elements: React.ReactNode[] = [];
  let headingCursor = 0;
  let i = 0;

  while (i < lines.length) {
    if (footnoteDefLines.has(i) || abbrDefLines.has(i)) {
      i++;
      continue;
    }

    const raw = plainOf(lines[i]);
    const trimmed = raw.trim();

    // [TOC] Table of Contents
    if (trimmed.toUpperCase() === '[TOC]') {
      elements.push(
        <nav
          key={`toc-${i}`}
          aria-label="Table of contents"
          className="my-4 rounded-[calc(var(--nx-radius)-2px)] border border-[var(--nx-border)] bg-[var(--nx-surface-alt)]/55 p-3.5"
        >
          <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--nx-text-muted)]">
            Contents
          </div>
          {headings.length === 0 ? (
            <p className="text-xs text-[var(--nx-text-muted)]">No headings yet.</p>
          ) : (
            <ul className="space-y-1 text-sm">
              {headings.map((h) => (
                <li
                  key={h.id}
                  style={{ paddingLeft: Math.max(0, (h.level - 1) * 14) }}
                >
                  <a
                    href={`#${h.id}`}
                    className="text-[var(--nx-accent)] no-underline hover:underline"
                  >
                    {h.text}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </nav>,
      );
      i++;
      continue;
    }

    // Display Math Block ($$ ... $$) single-line or multi-line
    if (trimmed.startsWith('$$')) {
      const start = i;
      if (trimmed.endsWith('$$') && trimmed.length > 4) {
        const latex = trimmed.slice(2, -2).trim();
        elements.push(<KatexFormula key={`math-${start}`} latex={latex} displayMode />);
        i++;
        continue;
      }
      const mathLines: string[] = [];
      const firstRest = trimmed.slice(2).trim();
      if (firstRest) mathLines.push(firstRest);
      i++;
      while (i < lines.length) {
        const t = plainOf(lines[i]).trim();
        if (t.endsWith('$$')) {
          const before = t.slice(0, -2).trim();
          if (before) mathLines.push(before);
          i++;
          break;
        }
        mathLines.push(plainOf(lines[i]));
        i++;
      }
      elements.push(
        <KatexFormula key={`math-${start}`} latex={mathLines.join('\n')} displayMode />,
      );
      continue;
    }

    // Joplin Callout / Admonition (:::note ... :::)
    const calloutMatch = /^:::(note|info|tip|warning|important)(?:\s+(.*))?$/i.exec(trimmed);
    if (calloutMatch) {
      const kind = calloutMatch[1].toLowerCase();
      const style = CALLOUT_STYLES[kind] ?? CALLOUT_STYLES.note;
      const customTitle = calloutMatch[2]?.trim() || style.label;
      const start = i;
      const bodyLines: LineSegment[][] = [];
      i++;
      while (i < lines.length && plainOf(lines[i]).trim() !== ':::') {
        bodyLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      elements.push(
        <aside
          key={`call-${start}`}
          className="my-3 rounded-[calc(var(--nx-radius)-2px)] border border-[var(--nx-border)] px-4 py-3"
          style={{
            borderLeftWidth: 4,
            borderLeftColor: style.border,
            backgroundColor: style.bg,
          }}
        >
          <div className="mb-1 text-xs font-semibold uppercase tracking-wide" style={{ color: style.border }}>
            {customTitle}
          </div>
          <div className="space-y-1 text-sm leading-relaxed">
            {bodyLines.map((seg, bi) => (
              <div key={bi}>{renderColoredLine(seg, `cb-${start}-${bi}`, ctx)}</div>
            ))}
          </div>
        </aside>,
      );
      continue;
    }

    // GitHub/Obsidian-style Callout (> [!NOTE] ...)
    const ghCallout = /^>\s*\[!(NOTE|INFO|TIP|WARNING|IMPORTANT)\]\s*(.*)$/i.exec(trimmed);
    if (ghCallout) {
      const kind = ghCallout[1].toLowerCase();
      const style = CALLOUT_STYLES[kind] ?? CALLOUT_STYLES.note;
      const title = ghCallout[2]?.trim() || style.label;
      const start = i;
      const bodyLines: LineSegment[][] = [];
      i++;
      while (i < lines.length && /^>\s?/.test(plainOf(lines[i]))) {
        bodyLines.push(lines[i]);
        i++;
      }
      elements.push(
        <aside
          key={`ghcall-${start}`}
          className="my-3 rounded-[calc(var(--nx-radius)-2px)] border border-[var(--nx-border)] px-4 py-3"
          style={{
            borderLeftWidth: 4,
            borderLeftColor: style.border,
            backgroundColor: style.bg,
          }}
        >
          <div className="mb-1 text-xs font-semibold uppercase tracking-wide" style={{ color: style.border }}>
            {title}
          </div>
          <div className="space-y-1 text-sm leading-relaxed">
            {bodyLines.map((seg, bi) => (
              <div key={bi}>{renderColoredLine(seg, `gcb-${start}-${bi}`, ctx, /^>\s?/)}</div>
            ))}
          </div>
        </aside>,
      );
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !plainOf(lines[i]).trim().startsWith('```')) {
        codeLines.push(plainOf(lines[i]));
        i++;
      }
      if (i < lines.length) i++;
      elements.push(
        <div
          key={`code-${i}`}
          className="my-3 overflow-x-auto rounded-[calc(var(--nx-radius)-2px)] border border-[var(--nx-border)] bg-[var(--nx-surface-alt)] p-3.5"
        >
          {lang && (
            <div className="mb-1.5 text-[11px] font-medium text-[var(--nx-text-muted)]">
              {lang}
            </div>
          )}
          <pre
            className="m-0 text-xs leading-relaxed text-[var(--nx-text)] sm:text-[13px]"
            style={{ fontFamily: 'var(--nx-font-mono)' }}
          >
            {codeLines.join('\n')}
          </pre>
        </div>,
      );
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      elements.push(<hr key={`hr-${i}`} className="my-5 border-t border-[var(--nx-border)]" />);
      i++;
      continue;
    }

    // Headings
    const hMatch = /^(#{1,6})\s+/.exec(raw);
    if (hMatch) {
      const level = hMatch[1].length;
      const headingMeta = headings[headingCursor++];
      const cls =
        level === 1
          ? 'mt-5 mb-2 text-2xl font-semibold tracking-tight scroll-mt-20'
          : level === 2
            ? 'mt-4 mb-2 text-xl font-semibold tracking-tight scroll-mt-20'
            : level === 3
              ? 'mt-4 mb-1.5 text-lg font-semibold scroll-mt-20'
              : 'mt-3 mb-1 text-base font-semibold scroll-mt-20';
      elements.push(
        <div
          key={`h-${i}`}
          id={headingMeta?.id}
          role="heading"
          aria-level={level}
          className={cls}
          style={level <= 2 ? { fontFamily: 'var(--nx-font-display)' } : undefined}
        >
          {renderColoredLine(lines[i], `h-${i}`, ctx, /^(#{1,6})\s+/)}
        </div>,
      );
      i++;
      continue;
    }

    // Blockquote
    if (/^>\s?/.test(raw)) {
      const quoteNodes: React.ReactNode[] = [];
      const start = i;
      while (i < lines.length && /^>\s?/.test(plainOf(lines[i]))) {
        quoteNodes.push(
          <div key={`qline-${i}`}>
            {renderColoredLine(lines[i], `q-${i}`, ctx, /^>\s?/)}
          </div>,
        );
        i++;
      }
      elements.push(
        <blockquote
          key={`bq-${start}`}
          className="my-3 rounded-[calc(var(--nx-radius)-2px)] border border-[var(--nx-border)] bg-[var(--nx-surface-alt)]/65 px-4 py-3 text-[var(--nx-text-muted)] italic leading-relaxed"
        >
          {quoteNodes}
        </blockquote>,
      );
      continue;
    }

    // Markdown Table with column alignment (:---, :---:, ---:)
    if (
      raw.includes('|') &&
      i + 1 < lines.length &&
      /^\|?[\s:-]+\|[\s|:-]+\|?$/.test(plainOf(lines[i + 1]).trim())
    ) {
      const parseCells = (line: string) =>
        line
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((c) => c.trim());
      const headers = parseCells(raw);
      const alignments = parseCells(plainOf(lines[i + 1])).map((cell) => {
        if (cell.startsWith(':') && cell.endsWith(':')) return 'center' as const;
        if (cell.endsWith(':')) return 'right' as const;
        return 'left' as const;
      });
      const start = i;
      i += 2;
      const bodyRows: string[][] = [];
      while (
        i < lines.length &&
        plainOf(lines[i]).includes('|') &&
        plainOf(lines[i]).trim().length > 0
      ) {
        bodyRows.push(parseCells(plainOf(lines[i])));
        i++;
      }
      elements.push(
        <div
          key={`tbl-${start}`}
          className="my-3 overflow-x-auto rounded-[calc(var(--nx-radius)-2px)] border border-[var(--nx-border)]"
        >
          <table className="w-full border-collapse text-sm">
            <thead className="bg-[var(--nx-surface-alt)]">
              <tr>
                {headers.map((h, ci) => (
                  <th
                    key={ci}
                    className="border-b border-[var(--nx-border)] px-3 py-2 font-semibold"
                    style={{ textAlign: alignments[ci] ?? 'left' }}
                  >
                    {renderInlineText(h, `th-${start}-${ci}`, ctx)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {bodyRows.map((row, ri) => (
                <tr key={ri} className="border-b border-[var(--nx-border)] last:border-b-0">
                  {headers.map((_, ci) => (
                    <td
                      key={ci}
                      className="px-3 py-2"
                      style={{ textAlign: alignments[ci] ?? 'left' }}
                    >
                      {renderInlineText(row[ci] ?? '', `td-${start}-${ri}-${ci}`, ctx)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    // Definition list (Term followed by ": Definition")
    if (
      trimmed.length > 0 &&
      i + 1 < lines.length &&
      /^:\s+/.test(plainOf(lines[i + 1]))
    ) {
      const start = i;
      const pairs: { term: LineSegment[]; defs: LineSegment[][] }[] = [];
      while (
        i + 1 < lines.length &&
        plainOf(lines[i]).trim().length > 0 &&
        /^:\s+/.test(plainOf(lines[i + 1]))
      ) {
        const term = lines[i];
        i++;
        const defs: LineSegment[][] = [];
        while (i < lines.length && /^:\s+/.test(plainOf(lines[i]))) {
          defs.push(lines[i]);
          i++;
        }
        pairs.push({ term, defs });
      }
      elements.push(
        <dl key={`dl-${start}`} className="my-3 space-y-2">
          {pairs.map((p, pi) => (
            <div key={pi}>
              <dt className="font-semibold text-[var(--nx-text)]">
                {renderColoredLine(p.term, `dt-${start}-${pi}`, ctx)}
              </dt>
              {p.defs.map((d, di) => (
                <dd key={di} className="ml-5 mt-0.5 text-[var(--nx-text-muted)]">
                  {renderColoredLine(d, `dd-${start}-${pi}-${di}`, ctx, /^:\s+/)}
                </dd>
              ))}
            </div>
          ))}
        </dl>,
      );
      continue;
    }

    // Task checklist items (- [ ] / - [x]) with indent support
    if (/^\s*[-*]\s\[([ xX])\]\s/.test(raw)) {
      const items: React.ReactNode[] = [];
      const start = i;
      while (i < lines.length) {
        const linePlain = plainOf(lines[i]);
        const tMatch = /^(\s*)[-*]\s\[([ xX])\]\s/.exec(linePlain);
        if (!tMatch) break;
        const indentPx = Math.min(4, Math.floor(tMatch[1].length / 2)) * 18;
        const checked = tMatch[2].toLowerCase() === 'x';
        const lineIdx = i;
        items.push(
          <li
            key={`task-${lineIdx}`}
            className="min-w-0 list-none"
            style={{ paddingLeft: indentPx }}
          >
            <label className="relative z-10 flex min-h-[44px] w-full min-w-0 items-start gap-3 rounded-md px-2 py-2 cursor-pointer active:bg-[var(--nx-surface-alt)]/60">
              <input
                type="checkbox"
                checked={checked}
                onChange={() => onToggleTaskLine?.(lineIdx, !checked)}
                className="relative z-10 mt-0.5 h-5 w-5 shrink-0 accent-[var(--nx-accent)] cursor-pointer"
              />
              <span
                className={`relative z-10 min-w-0 flex-1 whitespace-normal break-words leading-relaxed ${
                  checked ? 'line-through opacity-60' : ''
                }`}
              >
                {renderColoredLine(lines[lineIdx], `tk-${lineIdx}`, ctx, /^\s*[-*]\s\[([ xX])\]\s/)}
              </span>
            </label>
          </li>,
        );
        i++;
      }
      elements.push(
        <ul key={`tasks-${start}`} className="relative z-10 my-2 min-w-0 space-y-0.5 pl-0">
          {items}
        </ul>,
      );
      continue;
    }

    // Unordered list (with indent support)
    if (/^\s*[-*]\s+/.test(raw)) {
      const items: React.ReactNode[] = [];
      const start = i;
      while (
        i < lines.length &&
        /^\s*[-*]\s+/.test(plainOf(lines[i])) &&
        !/^\s*[-*]\s\[[ xX]\]\s/.test(plainOf(lines[i]))
      ) {
        const indent = /^(\s*)/.exec(plainOf(lines[i]))?.[1].length ?? 0;
        const padPx = Math.min(4, Math.floor(indent / 2)) * 18;
        items.push(
          <li key={`ul-${i}`} className="leading-relaxed" style={{ marginLeft: padPx }}>
            {renderColoredLine(lines[i], `uli-${i}`, ctx, /^\s*[-*]\s+/)}
          </li>,
        );
        i++;
      }
      elements.push(
        <ul key={`uls-${start}`} className="my-2 list-disc space-y-1 pl-6">
          {items}
        </ul>,
      );
      continue;
    }

    // Ordered list
    if (/^\s*\d+\.\s+/.test(raw)) {
      const items: React.ReactNode[] = [];
      const start = i;
      while (i < lines.length && /^\s*\d+\.\s+/.test(plainOf(lines[i]))) {
        const indent = /^(\s*)/.exec(plainOf(lines[i]))?.[1].length ?? 0;
        const padPx = Math.min(4, Math.floor(indent / 2)) * 18;
        items.push(
          <li key={`ol-${i}`} className="leading-relaxed" style={{ marginLeft: padPx }}>
            {renderColoredLine(lines[i], `oli-${i}`, ctx, /^\s*\d+\.\s+/)}
          </li>,
        );
        i++;
      }
      elements.push(
        <ol key={`ols-${start}`} className="my-2 list-decimal space-y-1 pl-6">
          {items}
        </ol>,
      );
      continue;
    }

    // Empty line
    if (trimmed.length === 0) {
      elements.push(<div key={`sp-${i}`} className="h-2.5" aria-hidden="true" />);
      i++;
      continue;
    }

    // Paragraph
    elements.push(
      <p key={`p-${i}`} className="my-1.5 leading-relaxed break-words">
        {renderColoredLine(lines[i], `p-${i}`, ctx)}
      </p>,
    );
    i++;
  }

  // Footnotes section at bottom
  if (footnotes.size > 0) {
    elements.push(
      <section
        key="footnotes-section"
        aria-label="Footnotes"
        className="mt-6 border-t border-[var(--nx-border)] pt-3 text-xs text-[var(--nx-text-muted)]"
      >
        <ol className="space-y-1.5 pl-4">
          {Array.from(footnotes.entries()).map(([fnId, text]) => (
            <li key={fnId} id={`fn-${fnId}`} className="leading-relaxed">
              <span className="font-semibold text-[var(--nx-text)] mr-1">[{fnId}]</span>
              {renderInlineText(text, `fnb-${fnId}`, ctx)}{' '}
              <a
                href={`#fnref-${fnId}`}
                aria-label={`Back to reference ${fnId}`}
                className="text-[var(--nx-accent)] no-underline hover:underline"
              >
                ↩
              </a>
            </li>
          ))}
        </ol>
      </section>,
    );
  }

  return (
    <div
      className="text-[var(--nx-text)]"
      style={{
        fontFamily,
        fontSize,
        lineHeight: lineHeight ?? 1.65,
        letterSpacing: letterSpacing !== undefined ? `${letterSpacing}em` : undefined,
        maxWidth:
          pageWidth === 'narrow'
            ? '56ch'
            : pageWidth === 'wide'
              ? '100%'
              : '68ch',
      }}
    >
      {elements}
    </div>
  );
};

/** Flips a Markdown task checkbox on a given 0-based line index inside TextSpan[]. */
export function toggleTaskCheckboxInSpans(
  spans: TextSpan[],
  targetLineIndex: number,
  checked: boolean,
): TextSpan[] {
  let currentLine = 0;
  let updated = false;
  return spans.map((span) => {
    if (updated) return span;
    const parts = span.text.split('\n');
    const nextParts = parts.map((part) => {
      const isTarget = currentLine === targetLineIndex;
      currentLine++;
      if (!isTarget || updated) return part;
      const replaced = part.replace(
        /^(\s*[-*]\s\[)[ xX](\]\s)/,
        `$1${checked ? 'x' : ' '}$2`,
      );
      if (replaced !== part) {
        updated = true;
        return replaced;
      }
      return part;
    });
    currentLine--;
    return nextParts.join('\n') === span.text
      ? span
      : { ...span, text: nextParts.join('\n') };
  });
}
