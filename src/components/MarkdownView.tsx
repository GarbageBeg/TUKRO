import React from 'react';
import type { TextSpan } from '../types/document';

interface MarkdownViewProps {
  spans: TextSpan[];
  fontFamily: string;
  fontSize: number;
  onToggleTaskLine?: (lineIndex: number, nextChecked: boolean) => void;
}

function isSafeUrl(raw: string): boolean {
  const trimmed = raw.trim();
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' || parsed.protocol === 'mailto:';
  } catch {
    return false;
  }
}

/**
 * Renders inline Markdown (**bold**, *italic*, ~~strike~~, `code`, [links](url))
 * to pure React elements with zero raw HTML injection.
 */
function renderInlineText(text: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const pattern = /(`[^`]+`|\*\*[^*]+\*\*|__[^_]+__|~~[^~]+~~|\*[^*\n]+\*|_[^_\n]+_|\[[^\]]+\]\([^)]+\))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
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
    } else if (
      (token.startsWith('**') && token.endsWith('**')) ||
      (token.startsWith('__') && token.endsWith('__'))
    ) {
      nodes.push(
        <strong key={key} className="font-semibold">
          {renderInlineText(token.slice(2, -2), key)}
        </strong>,
      );
    } else if (token.startsWith('~~') && token.endsWith('~~')) {
      nodes.push(
        <del key={key} className="opacity-70">
          {renderInlineText(token.slice(2, -2), key)}
        </del>,
      );
    } else if (
      (token.startsWith('*') && token.endsWith('*')) ||
      (token.startsWith('_') && token.endsWith('_'))
    ) {
      nodes.push(
        <em key={key} className="italic">
          {renderInlineText(token.slice(1, -1), key)}
        </em>,
      );
    } else if (token.startsWith('[')) {
      const m = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      if (m && isSafeUrl(m[2])) {
        nodes.push(
          <a
            key={key}
            href={m[2].trim()}
            target="_blank"
            rel="noopener noreferrer"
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
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

interface LineSegment {
  text: string;
  color?: string;
}

/** Splits JSON TextSpan[] into per-line arrays preserving custom inline colors. */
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

function renderColoredLine(segments: LineSegment[], keyPrefix: string, stripPrefixRegex?: RegExp): React.ReactNode[] {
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
    const content = renderInlineText(txt, `${keyPrefix}-${i}`);
    return seg.color ? (
      <span key={`${keyPrefix}-s${i}`} style={{ color: seg.color }}>
        {content}
      </span>
    ) : (
      <React.Fragment key={`${keyPrefix}-s${i}`}>{content}</React.Fragment>
    );
  });
}

function plainOf(segments: LineSegment[]): string {
  return segments.map((s) => s.text).join('');
}

export const MarkdownView: React.FC<MarkdownViewProps> = ({
  spans,
  fontFamily,
  fontSize,
  onToggleTaskLine,
}) => {
  const lines = splitSpansIntoLines(spans);
  const elements: React.ReactNode[] = [];

  let i = 0;
  while (i < lines.length) {
    const raw = plainOf(lines[i]);
    const trimmed = raw.trim();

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
      const cls =
        level === 1
          ? 'mt-5 mb-2 text-2xl font-semibold tracking-tight'
          : level === 2
            ? 'mt-4 mb-2 text-xl font-semibold tracking-tight'
            : level === 3
              ? 'mt-4 mb-1.5 text-lg font-semibold'
              : 'mt-3 mb-1 text-base font-semibold';
      elements.push(
        <div
          key={`h-${i}`}
          role="heading"
          aria-level={level}
          className={cls}
          style={level <= 2 ? { fontFamily: 'var(--nx-font-display)' } : undefined}
        >
          {renderColoredLine(lines[i], `h-${i}`, /^(#{1,6})\s+/)}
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
            {renderColoredLine(lines[i], `q-${i}`, /^>\s?/)}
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

    // Markdown Table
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
      const start = i;
      i += 2;
      const bodyRows: string[][] = [];
      while (i < lines.length && plainOf(lines[i]).includes('|') && plainOf(lines[i]).trim().length > 0) {
        bodyRows.push(parseCells(plainOf(lines[i])));
        i++;
      }
      elements.push(
        <div key={`tbl-${start}`} className="my-3 overflow-x-auto rounded-[calc(var(--nx-radius)-2px)] border border-[var(--nx-border)]">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="bg-[var(--nx-surface-alt)]">
              <tr>
                {headers.map((h, ci) => (
                  <th key={ci} className="border-b border-[var(--nx-border)] px-3 py-2 font-semibold">
                    {renderInlineText(h, `th-${start}-${ci}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {bodyRows.map((row, ri) => (
                <tr key={ri} className="border-b border-[var(--nx-border)] last:border-b-0">
                  {headers.map((_, ci) => (
                    <td key={ci} className="px-3 py-2">
                      {renderInlineText(row[ci] ?? '', `td-${start}-${ri}-${ci}`)}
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

    // Task checklist items (- [ ] / - [x])
    if (/^\s*[-*]\s\[([ xX])\]\s/.test(raw)) {
      const items: React.ReactNode[] = [];
      const start = i;
      while (i < lines.length) {
        const linePlain = plainOf(lines[i]);
        const tMatch = /^\s*[-*]\s\[([ xX])\]\s/.exec(linePlain);
        if (!tMatch) break;
        const checked = tMatch[1].toLowerCase() === 'x';
        const lineIdx = i;
        items.push(
          <li key={`task-${lineIdx}`} className="list-none">
            <label className="flex min-h-[44px] items-center gap-3 rounded-md px-2 py-1 cursor-pointer active:bg-[var(--nx-surface-alt)]/60">
              <input
                type="checkbox"
                checked={checked}
                onChange={() => onToggleTaskLine?.(lineIdx, !checked)}
                className="h-5 w-5 shrink-0 accent-[var(--nx-accent)] cursor-pointer"
              />
              <span className={checked ? 'line-through opacity-60' : ''}>
                {renderColoredLine(lines[lineIdx], `tk-${lineIdx}`, /^\s*[-*]\s\[([ xX])\]\s/)}
              </span>
            </label>
          </li>,
        );
        i++;
      }
      elements.push(
        <ul key={`tasks-${start}`} className="my-2 space-y-0.5 pl-0">
          {items}
        </ul>,
      );
      continue;
    }

    // Unordered list
    if (/^\s*[-*]\s+/.test(raw)) {
      const items: React.ReactNode[] = [];
      const start = i;
      while (i < lines.length && /^\s*[-*]\s+/.test(plainOf(lines[i])) && !/^\s*[-*]\s\[[ xX]\]\s/.test(plainOf(lines[i]))) {
        items.push(
          <li key={`ul-${i}`} className="leading-relaxed">
            {renderColoredLine(lines[i], `uli-${i}`, /^\s*[-*]\s+/)}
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
        items.push(
          <li key={`ol-${i}`} className="leading-relaxed">
            {renderColoredLine(lines[i], `oli-${i}`, /^\s*\d+\.\s+/)}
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
        {renderColoredLine(lines[i], `p-${i}`)}
      </p>,
    );
    i++;
  }

  return (
    <div
      className="max-w-[72ch] text-[var(--nx-text)]"
      style={{ fontFamily, fontSize }}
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
