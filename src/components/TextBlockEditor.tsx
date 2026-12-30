import React, { useLayoutEffect, useRef } from 'react';
import type { TextSpan } from '../types/document';
import {
  applyPlainTextDiffToSpans,
  convertAllColorSyntaxInSpans,
  spansToPlainText,
  tryConvertColorSyntaxAtCaret,
} from '../core/colorSyntax';
import { tryAutoEvalMathAtCaret } from '../core/mathEval';

interface TextBlockEditorProps {
  spans: TextSpan[];
  colorMap: Record<string, string>;
  fontFamily: string;
  fontSize: number;
  placeholder?: string;
  autoFocus?: boolean;
  onChange: (nextSpans: TextSpan[], coalesce: boolean) => void;
  onSelectionSnapshot?: (selection: { start: number; end: number; text: string }) => void;
}

/**
 * Overlay text editor backed strictly by JSON TextSpan[] — never stores or parses raw HTML.
 * Typing or pasting colorname(text) or #hex(text) converts the text inside into a styled span.
 * Typing an arithmetic expression ending in '=' (e.g. 107 × 89 =) auto-inserts the answer.
 */
export const TextBlockEditor: React.FC<TextBlockEditorProps> = ({
  spans,
  colorMap,
  fontFamily,
  fontSize,
  placeholder = 'Write something… Try red(highlight) or 107 × 89 =',
  autoFocus = false,
  onChange,
  onSelectionSnapshot,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const pendingCaretRef = useRef<number | null>(null);
  const plain = spansToPlainText(spans);

  useLayoutEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(el.scrollHeight, 44)}px`;

    if (pendingCaretRef.current !== null) {
      const pos = Math.min(pendingCaretRef.current, el.value.length);
      try {
        el.setSelectionRange(pos, pos);
      } catch {
        // Ignore on unsupported input types
      }
      pendingCaretRef.current = null;
    }
  }, [plain, fontSize, fontFamily]);

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const nextRaw = e.target.value;
    const caret = e.target.selectionStart ?? nextRaw.length;
    const updatedSpans = applyPlainTextDiffToSpans(spans, nextRaw);

    const converted = tryConvertColorSyntaxAtCaret(updatedSpans, caret, colorMap);
    if (converted.converted) {
      pendingCaretRef.current = converted.caretOffset;
      onChange(converted.spans, false);
      return;
    }

    // Handle pasted color syntax tokens (multi-char insertions)
    if (Math.abs(nextRaw.length - plain.length) > 1) {
      const bulk = convertAllColorSyntaxInSpans(updatedSpans, colorMap);
      if (bulk.converted) {
        onChange(bulk.spans, false);
        return;
      }
    }

    const mathResult = tryAutoEvalMathAtCaret(updatedSpans, plain, caret);
    if (mathResult.inserted) {
      pendingCaretRef.current = mathResult.caretOffset;
      onChange(mathResult.spans, false);
      return;
    }

    onChange(updatedSpans, true);
  };

  const reportSelection = () => {
    if (!onSelectionSnapshot || !textareaRef.current) return;
    const el = textareaRef.current;
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? start;
    if (end > start) {
      onSelectionSnapshot({ start, end, text: el.value.slice(start, end) });
    } else {
      onSelectionSnapshot({ start, end: start, text: '' });
    }
  };

  const sharedTypography: React.CSSProperties = {
    fontFamily,
    fontSize,
    lineHeight: 1.65,
    letterSpacing: '0',
    wordBreak: 'break-word',
    whiteSpace: 'pre-wrap',
    padding: '10px 12px',
  };

  return (
    <div className="relative w-full min-h-[44px] rounded-[calc(var(--nx-radius)-2px)] border border-transparent hover:border-[var(--nx-border)] focus-within:border-[var(--nx-accent)] bg-transparent nx-transition">
      {/* Rendered styled spans underneath */}
      <div
        aria-hidden="true"
        className="pointer-events-none w-full select-none"
        style={{
          ...sharedTypography,
          color: 'var(--nx-text)',
          minHeight: 44,
        }}
      >
        {plain.length === 0 ? (
          <span style={{ color: 'var(--nx-text-muted)', opacity: 0.72 }}>{placeholder}</span>
        ) : (
          spans.map((span, idx) => (
            <span key={idx} style={span.color ? { color: span.color } : undefined}>
              {span.text}
            </span>
          ))
        )}
        {/* Trailing newline preserves caret height */}
        {plain.endsWith('\n') ? '\u200b' : null}
      </div>

      {/* Transparent native textarea for reliable keyboard, IME, and touch selection */}
      <textarea
        ref={textareaRef}
        value={plain}
        onChange={handleChange}
        onSelect={reportSelection}
        onKeyUp={reportSelection}
        onMouseUp={reportSelection}
        autoFocus={autoFocus}
        rows={1}
        aria-label="Text block"
        spellCheck
        className="pointer-events-auto absolute inset-0 h-full min-h-[44px] w-full resize-none overflow-hidden border-0 bg-transparent outline-none focus:outline-none"
        style={{
          ...sharedTypography,
          color: 'transparent',
          caretColor: 'var(--nx-text)',
          WebkitTextFillColor: 'transparent',
          touchAction: 'manipulation',
        }}
      />
    </div>
  );
};
