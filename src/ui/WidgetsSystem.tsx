import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BarChart3,
  Check,
  CheckSquare,
  Clock,
  Code2,
  FileText,
  Pin,
  Plus,
  Quote as QuoteIcon,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react';
import type {
  BuiltInWidgetType,
  NoteDocument,
  WidgetBlock,
  WidgetBlockTaskItem,
} from '../types/document';
import type {
  AppSettings,
  CustomWidgetDef,
  HomeWidgetItem,
  QuoteItem,
  ThemeDefinition,
  WidgetWidthSpan,
} from '../types/settings';
import { DEFAULT_HOME_WIDGETS } from '../storage/defaults';
import { StudioSlider } from './StudioSlider';
import { createId, triggerHaptic } from './utils';

export const BUILTIN_WIDGET_CATALOG: {
  type: BuiltInWidgetType;
  label: string;
  desc: string;
  Icon: React.ComponentType<{ className?: string }>;
}[] = [
  { type: 'clock', label: 'Clock & Date', desc: 'Live time and today’s date', Icon: Clock },
  { type: 'quote', label: 'Daily Quote', desc: 'Calm rotating inspiration', Icon: QuoteIcon },
  { type: 'tasks', label: 'Quick Tasks', desc: 'Interactive mini checklist', Icon: CheckSquare },
  { type: 'stats', label: 'Workspace Stats', desc: 'Note, pin & folder counts', Icon: BarChart3 },
  { type: 'scratchpad', label: 'Scratchpad', desc: 'Instant sticky note box', Icon: StickyNote },
  { type: 'pinned', label: 'Pinned Notes', desc: 'Jump straight to favorites', Icon: Pin },
];

export function buildSandboxedHtmlDoc(
  html: string,
  theme?: ThemeDefinition,
): string {
  const bg = theme?.colors.surface ?? '#ffffff';
  const text = theme?.colors.text ?? '#1f1e1b';
  const muted = theme?.colors.textMuted ?? '#66635b';
  const accent = theme?.colors.accent ?? '#2c4a3e';
  const border = theme?.colors.border ?? '#e2ded5';
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<style>
  :root {
    --nx-bg: ${bg};
    --nx-text: ${text};
    --nx-muted: ${muted};
    --nx-accent: ${accent};
    --nx-border: ${border};
  }
  * { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    background: transparent;
    color: var(--nx-text);
    font-family: ui-sans-serif, system-ui, -apple-system, sans-serif;
    font-size: 13px;
    line-height: 1.45;
  }
  body { padding: 8px; }
  a { color: var(--nx-accent); }
  button {
    font: inherit;
    border: 1px solid var(--nx-border);
    background: var(--nx-accent);
    color: #fff;
    border-radius: 6px;
    padding: 5px 10px;
    cursor: pointer;
  }
</style>
</head>
<body>${html}</body>
</html>`;
}

interface WidgetCardBodyProps {
  kind: 'builtin' | 'text' | 'html';
  builtInType?: BuiltInWidgetType;
  title?: string;
  content?: string;
  tasks?: WidgetBlockTaskItem[];
  accentColor?: string;
  height?: number;
  notes?: NoteDocument[];
  folderCount?: number;
  tagCount?: number;
  dailyQuote?: QuoteItem | null;
  activeTheme?: ThemeDefinition;
  onOpenNote?: (noteId: string) => void;
  onChangeTasks?: (tasks: WidgetBlockTaskItem[]) => void;
  onChangeContent?: (content: string) => void;
}

export const WidgetCardContent: React.FC<WidgetCardBodyProps> = ({
  kind,
  builtInType,
  title,
  content = '',
  tasks = [],
  accentColor,
  height,
  notes = [],
  folderCount = 0,
  tagCount = 0,
  dailyQuote,
  activeTheme,
  onOpenNote,
  onChangeTasks,
  onChangeContent,
}) => {
  const [now, setNow] = useState(() => new Date());
  const [taskDraft, setTaskDraft] = useState('');

  useEffect(() => {
    if (kind !== 'builtin' || builtInType !== 'clock') return;
    const id = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(id);
  }, [kind, builtInType]);

  const headerStyle = accentColor ? { color: accentColor } : undefined;

  if (kind === 'html') {
    const srcDoc = buildSandboxedHtmlDoc(content, activeTheme);
    return (
      <div className="space-y-2">
        {title && (
          <div
            className="flex items-center gap-1.5 text-xs font-semibold text-[var(--nx-text-muted)]"
            style={headerStyle}
          >
            <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="truncate">{title}</span>
          </div>
        )}
        <iframe
          title={title || 'Custom HTML widget'}
          sandbox="allow-scripts"
          srcDoc={srcDoc}
          className="w-full rounded-[calc(var(--nx-radius)-3px)] border border-[var(--nx-border)] bg-[var(--nx-bg)]"
          style={{ height: Math.min(480, Math.max(100, height ?? 160)) }}
        />
      </div>
    );
  }

  if (kind === 'text') {
    return (
      <div className="space-y-1.5">
        {title && (
          <div
            className="flex items-center gap-1.5 text-xs font-semibold text-[var(--nx-text-muted)]"
            style={headerStyle}
          >
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="truncate">{title}</span>
          </div>
        )}
        <div
          className="whitespace-pre-wrap text-sm leading-relaxed text-[var(--nx-text)]"
          style={height ? { maxHeight: height, overflowY: 'auto' } : undefined}
        >
          {content.trim() || 'Empty custom text widget.'}
        </div>
      </div>
    );
  }

  if (builtInType === 'clock') {
    const timeStr = now.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
    const dateStr = now.toLocaleDateString(undefined, {
      weekday: 'long',
      month: 'short',
      day: 'numeric',
    });
    return (
      <div>
        <div className="text-xs font-semibold text-[var(--nx-text-muted)]" style={headerStyle}>
          {title || 'Today'}
        </div>
        <div
          className="mt-1 text-2xl font-semibold tracking-tight text-[var(--nx-text)] tabular-nums"
          style={{ fontFamily: 'var(--nx-font-display)' }}
        >
          {timeStr}
        </div>
        <div className="mt-0.5 text-xs text-[var(--nx-text-muted)]">{dateStr}</div>
      </div>
    );
  }

  if (builtInType === 'quote') {
    return (
      <div>
        <div
          className="flex items-center gap-1.5 text-xs font-semibold text-[var(--nx-text-muted)]"
          style={headerStyle}
        >
          <QuoteIcon className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{title || 'Daily Quote'}</span>
        </div>
        <blockquote
          className="mt-1.5 text-sm leading-relaxed text-[var(--nx-text)]"
          style={{ fontFamily: 'var(--nx-font-display)' }}
        >
          “{dailyQuote?.text || 'Clarity comes from writing things down until only the essential remains.'}”
        </blockquote>
        {dailyQuote?.author && (
          <div className="mt-1 text-xs text-[var(--nx-text-muted)]">— {dailyQuote.author}</div>
        )}
      </div>
    );
  }

  if (builtInType === 'stats') {
    const pinnedCount = notes.filter((n) => n.pinned).length;
    return (
      <div>
        <div className="text-xs font-semibold text-[var(--nx-text-muted)]" style={headerStyle}>
          {title || 'Workspace Stats'}
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <div className="rounded-[calc(var(--nx-radius)-3px)] bg-[var(--nx-surface-alt)] px-2.5 py-2">
            <div className="text-base font-semibold text-[var(--nx-text)] tabular-nums">
              {notes.length}
            </div>
            <div className="text-[11px] text-[var(--nx-text-muted)]">Notes</div>
          </div>
          <div className="rounded-[calc(var(--nx-radius)-3px)] bg-[var(--nx-surface-alt)] px-2.5 py-2">
            <div className="text-base font-semibold text-[var(--nx-text)] tabular-nums">
              {pinnedCount}
            </div>
            <div className="text-[11px] text-[var(--nx-text-muted)]">Pinned</div>
          </div>
          <div className="rounded-[calc(var(--nx-radius)-3px)] bg-[var(--nx-surface-alt)] px-2.5 py-2">
            <div className="text-base font-semibold text-[var(--nx-text)] tabular-nums">
              {folderCount}
            </div>
            <div className="text-[11px] text-[var(--nx-text-muted)]">Folders</div>
          </div>
          <div className="rounded-[calc(var(--nx-radius)-3px)] bg-[var(--nx-surface-alt)] px-2.5 py-2">
            <div className="text-base font-semibold text-[var(--nx-text)] tabular-nums">
              {tagCount}
            </div>
            <div className="text-[11px] text-[var(--nx-text-muted)]">Tags</div>
          </div>
        </div>
      </div>
    );
  }

  if (builtInType === 'pinned') {
    const pinned = notes
      .filter((n) => n.pinned)
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, 5);
    return (
      <div>
        <div
          className="flex items-center gap-1.5 text-xs font-semibold text-[var(--nx-text-muted)]"
          style={headerStyle}
        >
          <Pin className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{title || 'Pinned Notes'}</span>
        </div>
        {pinned.length === 0 ? (
          <p className="mt-2 text-xs text-[var(--nx-text-muted)]">
            Pin any note to keep a quick shortcut here.
          </p>
        ) : (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {pinned.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => onOpenNote?.(n.id)}
                className="nx-press min-h-[36px] max-w-full truncate rounded-[calc(var(--nx-radius)-3px)] border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-xs font-medium text-[var(--nx-text)] hover:border-[var(--nx-accent)] cursor-pointer"
              >
                {n.title.trim() || 'Untitled note'}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (builtInType === 'scratchpad') {
    return (
      <div className="space-y-1.5">
        <div
          className="flex items-center gap-1.5 text-xs font-semibold text-[var(--nx-text-muted)]"
          style={headerStyle}
        >
          <StickyNote className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{title || 'Scratchpad'}</span>
        </div>
        <textarea
          value={content}
          onChange={(e) => onChangeContent?.(e.target.value)}
          placeholder="Jot down a quick line…"
          rows={3}
          className="w-full resize-none rounded-[calc(var(--nx-radius)-3px)] border border-[var(--nx-border)] bg-[var(--nx-bg)] p-2.5 text-sm text-[var(--nx-text)] placeholder:text-[var(--nx-text-muted)] focus:border-[var(--nx-accent)] focus:outline-none"
          style={height ? { minHeight: Math.max(80, height - 40) } : undefined}
        />
      </div>
    );
  }

  // tasks
  const addTask = () => {
    const trimmed = taskDraft.trim();
    if (!trimmed || !onChangeTasks) return;
    triggerHaptic('tick');
    onChangeTasks([...tasks, { id: createId('task'), text: trimmed, done: false }]);
    setTaskDraft('');
  };

  return (
    <div className="space-y-2">
      <div
        className="flex items-center justify-between gap-2 text-xs font-semibold text-[var(--nx-text-muted)]"
        style={headerStyle}
      >
        <span className="inline-flex items-center gap-1.5">
          <CheckSquare className="h-3.5 w-3.5" aria-hidden="true" />
          {title || 'Quick Tasks'}
        </span>
        <span className="tabular-nums">
          {tasks.filter((t) => t.done).length}/{tasks.length}
        </span>
      </div>
      <div className="space-y-1">
        {tasks.map((task) => (
          <div key={task.id} className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                triggerHaptic('tick');
                onChangeTasks?.(
                  tasks.map((t) => (t.id === task.id ? { ...t, done: !t.done } : t)),
                );
              }}
              aria-label={task.done ? `Mark ${task.text} incomplete` : `Mark ${task.text} done`}
              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border cursor-pointer ${
                task.done
                  ? 'border-[var(--nx-accent)] bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)]'
                  : 'border-[var(--nx-border)] bg-[var(--nx-bg)]'
              }`}
            >
              {task.done && <Check className="h-3 w-3" aria-hidden="true" />}
            </button>
            <span
              className={`min-w-0 flex-1 truncate text-xs ${
                task.done ? 'line-through text-[var(--nx-text-muted)]' : 'text-[var(--nx-text)]'
              }`}
            >
              {task.text}
            </span>
            {onChangeTasks && (
              <button
                type="button"
                onClick={() => onChangeTasks(tasks.filter((t) => t.id !== task.id))}
                aria-label={`Remove ${task.text}`}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded text-[var(--nx-text-muted)] hover:text-red-500 cursor-pointer"
              >
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            )}
          </div>
        ))}
      </div>
      {onChangeTasks && (
        <div className="flex items-center gap-1.5 pt-1">
          <input
            type="text"
            value={taskDraft}
            onChange={(e) => setTaskDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addTask();
              }
            }}
            placeholder="Add a task…"
            className="min-h-[36px] flex-1 min-w-0 rounded-[calc(var(--nx-radius)-3px)] border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)] placeholder:text-[var(--nx-text-muted)] focus:border-[var(--nx-accent)] focus:outline-none"
          />
          <button
            type="button"
            onClick={addTask}
            aria-label="Add task"
            className="nx-press flex min-h-[36px] min-w-[36px] items-center justify-center rounded-[calc(var(--nx-radius)-3px)] bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)] cursor-pointer"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
};

interface HomeWidgetStripProps {
  settings: AppSettings;
  notes: NoteDocument[];
  folderCount: number;
  tagCount: number;
  dailyQuote?: QuoteItem | null;
  activeTheme?: ThemeDefinition;
  onOpenNote: (noteId: string) => void;
  onUpdateSettings?: (patch: Partial<AppSettings>) => Promise<void>;
}

export const HomeWidgetStrip: React.FC<HomeWidgetStripProps> = ({
  settings,
  notes,
  folderCount,
  tagCount,
  dailyQuote,
  activeTheme,
  onOpenNote,
  onUpdateSettings,
}) => {
  const homeWidgets = settings.homeWidgets ?? DEFAULT_HOME_WIDGETS;
  const customWidgets = settings.customWidgets ?? [];
  const activeWidgets = homeWidgets.filter((w) => w.enabled);

  if (activeWidgets.length === 0) return null;

  const patchWidget = (id: string, patch: Partial<HomeWidgetItem>) => {
    if (!onUpdateSettings) return;
    const next = homeWidgets.map((w) => (w.id === id ? { ...w, ...patch } : w));
    void onUpdateSettings({ homeWidgets: next });
  };

  return (
    <section aria-label="Home widgets" className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {activeWidgets.map((w) => {
        const spanCls =
          w.width === 'full'
            ? 'sm:col-span-2 lg:col-span-4'
            : w.width === 'half'
              ? 'sm:col-span-2 lg:col-span-2'
              : 'sm:col-span-1 lg:col-span-1';

        const customDef =
          w.kind === 'custom'
            ? customWidgets.find((cw) => cw.id === w.customWidgetId)
            : undefined;
        if (w.kind === 'custom' && !customDef) return null;

        return (
          <div
            key={w.id}
            className={`${spanCls} nx-surface-card rounded-[var(--nx-radius)] p-3.5`}
            style={
              w.accentColor || customDef?.accentColor
                ? { borderColor: w.accentColor || customDef?.accentColor }
                : undefined
            }
          >
            <WidgetCardContent
              kind={customDef ? customDef.kind : 'builtin'}
              builtInType={w.builtInType}
              title={w.title || customDef?.title}
              content={customDef ? customDef.content : (w.scratchpadText ?? '')}
              tasks={w.tasks ?? []}
              accentColor={w.accentColor || customDef?.accentColor}
              height={w.height || customDef?.height}
              notes={notes}
              folderCount={folderCount}
              tagCount={tagCount}
              dailyQuote={dailyQuote}
              activeTheme={activeTheme}
              onOpenNote={onOpenNote}
              onChangeTasks={(nextTasks) => patchWidget(w.id, { tasks: nextTasks })}
              onChangeContent={
                customDef
                  ? undefined
                  : (text) => patchWidget(w.id, { scratchpadText: text })
              }
            />
          </div>
        );
      })}
    </section>
  );
};

interface WidgetsManagerPanelProps {
  settings: AppSettings;
  activeTheme?: ThemeDefinition;
  onUpdateSettings: (patch: Partial<AppSettings>) => Promise<void>;
}

export const WidgetsManagerPanel: React.FC<WidgetsManagerPanelProps> = ({
  settings,
  activeTheme,
  onUpdateSettings,
}) => {
  const homeWidgets = settings.homeWidgets ?? DEFAULT_HOME_WIDGETS;
  const customWidgets = settings.customWidgets ?? [];
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftKind, setDraftKind] = useState<'text' | 'html'>('text');
  const [draftContent, setDraftContent] = useState('');
  const [draftHeight, setDraftHeight] = useState(160);
  const [draftAccent, setDraftAccent] = useState('');

  const startNew = () => {
    setEditingId(null);
    setDraftTitle('');
    setDraftKind('text');
    setDraftContent('');
    setDraftHeight(160);
    setDraftAccent('');
    setCreating(true);
  };

  const startEdit = (cw: CustomWidgetDef) => {
    setEditingId(cw.id);
    setDraftTitle(cw.title);
    setDraftKind(cw.kind);
    setDraftContent(cw.content);
    setDraftHeight(cw.height ?? 160);
    setDraftAccent(cw.accentColor ?? '');
    setCreating(true);
  };

  const saveCustomWidget = () => {
    const cleanTitle = draftTitle.trim() || 'Custom Widget';
    const now = Date.now();
    if (editingId) {
      const nextCustom = customWidgets.map((cw) =>
        cw.id === editingId
          ? {
              ...cw,
              title: cleanTitle,
              kind: draftKind,
              content: draftContent,
              height: draftHeight,
              accentColor: draftAccent || undefined,
              updatedAt: now,
            }
          : cw,
      );
      void onUpdateSettings({ customWidgets: nextCustom });
    } else {
      const newId = createId('cwidget');
      const newDef: CustomWidgetDef = {
        id: newId,
        title: cleanTitle,
        kind: draftKind,
        content: draftContent,
        height: draftHeight,
        accentColor: draftAccent || undefined,
        createdAt: now,
        updatedAt: now,
      };
      const newHomeItem: HomeWidgetItem = {
        id: createId('hw'),
        kind: 'custom',
        customWidgetId: newId,
        enabled: true,
        title: cleanTitle,
        width: 'half',
        height: draftHeight,
        accentColor: draftAccent || undefined,
      };
      void onUpdateSettings({
        customWidgets: [...customWidgets, newDef],
        homeWidgets: [...homeWidgets, newHomeItem],
      });
    }
    triggerHaptic('tap');
    setCreating(false);
    setEditingId(null);
  };

  const deleteCustomWidget = (id: string) => {
    void onUpdateSettings({
      customWidgets: customWidgets.filter((cw) => cw.id !== id),
      homeWidgets: homeWidgets.filter((hw) => hw.customWidgetId !== id),
    });
  };

  const updateHomeItem = (id: string, patch: Partial<HomeWidgetItem>) => {
    void onUpdateSettings({
      homeWidgets: homeWidgets.map((w) => (w.id === id ? { ...w, ...patch } : w)),
    });
  };

  const moveHomeItem = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= homeWidgets.length) return;
    const next = [...homeWidgets];
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item);
    triggerHaptic('tick');
    void onUpdateSettings({ homeWidgets: next });
  };

  return (
    <div className="space-y-4">
      <div className="nx-surface-card space-y-3 rounded-[var(--nx-radius)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-[var(--nx-text)]">Home screen widgets</h3>
            <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
              Toggle, reorder, and resize widgets. The same widgets can also be inserted inside notes.
            </p>
          </div>
          <button
            type="button"
            onClick={startNew}
            className="nx-press inline-flex min-h-[40px] items-center gap-1.5 rounded-[var(--nx-radius)] bg-[var(--nx-accent)] px-3.5 text-xs font-semibold text-[var(--nx-accent-contrast)] cursor-pointer whitespace-nowrap"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            New custom widget
          </button>
        </div>

        <div className="divide-y divide-[var(--nx-border)] border-t border-[var(--nx-border)]">
          {homeWidgets.map((hw, idx) => {
            const meta = BUILTIN_WIDGET_CATALOG.find((c) => c.type === hw.builtInType);
            const customDef = customWidgets.find((c) => c.id === hw.customWidgetId);
            const Icon = meta?.Icon ?? (customDef?.kind === 'html' ? Code2 : FileText);
            const label = hw.title || customDef?.title || meta?.label || 'Widget';
            return (
              <div key={hw.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <label className="flex min-w-0 flex-1 items-center gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hw.enabled}
                    onChange={(e) => {
                      triggerHaptic('tick');
                      updateHomeItem(hw.id, { enabled: e.target.checked });
                    }}
                    className="h-4 w-4 shrink-0 accent-[var(--nx-accent)] cursor-pointer"
                  />
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium text-[var(--nx-text)]">{label}</div>
                    <div className="truncate text-xs text-[var(--nx-text-muted)]">
                      {customDef
                        ? customDef.kind === 'html'
                          ? 'Custom HTML (sandboxed)'
                          : 'Custom Text'
                        : meta?.desc}
                    </div>
                  </div>
                </label>

                <div className="flex flex-wrap items-center gap-1.5">
                  <select
                    aria-label={`Width for ${label}`}
                    value={hw.width}
                    onChange={(e) =>
                      updateHomeItem(hw.id, { width: e.target.value as WidgetWidthSpan })
                    }
                    className="min-h-[36px] rounded-[calc(var(--nx-radius)-3px)] border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2 text-xs text-[var(--nx-text)]"
                  >
                    <option value="compact">Compact</option>
                    <option value="half">Half</option>
                    <option value="full">Full</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => moveHomeItem(idx, -1)}
                    disabled={idx === 0}
                    aria-label={`Move ${label} up`}
                    className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-[calc(var(--nx-radius)-3px)] border border-[var(--nx-border)] text-[var(--nx-text-muted)] hover:text-[var(--nx-text)] disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveHomeItem(idx, 1)}
                    disabled={idx === homeWidgets.length - 1}
                    aria-label={`Move ${label} down`}
                    className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-[calc(var(--nx-radius)-3px)] border border-[var(--nx-border)] text-[var(--nx-text-muted)] hover:text-[var(--nx-text)] disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {customWidgets.length > 0 && (
        <div className="nx-surface-card space-y-2 rounded-[var(--nx-radius)] p-4">
          <h3 className="text-sm font-semibold text-[var(--nx-text)]">Your custom widgets</h3>
          <div className="divide-y divide-[var(--nx-border)]">
            {customWidgets.map((cw) => (
              <div key={cw.id} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium text-[var(--nx-text)]">{cw.title}</div>
                  <div className="text-xs text-[var(--nx-text-muted)]">
                    {cw.kind === 'html' ? 'Sandboxed HTML' : 'Custom Text'} · {cw.height ?? 160}px
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => startEdit(cw)}
                    className="nx-press min-h-[36px] rounded-[calc(var(--nx-radius)-3px)] border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-xs font-medium text-[var(--nx-text)] hover:border-[var(--nx-accent)] cursor-pointer"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteCustomWidget(cw.id)}
                    aria-label={`Delete ${cw.title}`}
                    className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-[calc(var(--nx-radius)-3px)] text-[var(--nx-text-muted)] hover:bg-red-50 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {creating && (
        <div className="nx-surface-card space-y-4 rounded-[var(--nx-radius)] border border-[var(--nx-accent)] p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[var(--nx-text)]">
              {editingId ? 'Edit custom widget' : 'Create custom widget'}
            </h3>
            <button
              type="button"
              onClick={() => setCreating(false)}
              aria-label="Cancel widget editor"
              className="flex h-8 w-8 items-center justify-center rounded text-[var(--nx-text-muted)] hover:text-[var(--nx-text)] cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="block sm:col-span-2">
              <span className="text-xs font-medium text-[var(--nx-text-muted)]">Widget title</span>
              <input
                type="text"
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                placeholder="e.g. Daily Affirmation or Mini Timer"
                className="mt-1 min-h-[44px] w-full rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-sm text-[var(--nx-text)] focus:border-[var(--nx-accent)] focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-[var(--nx-text-muted)]">Type</span>
              <select
                value={draftKind}
                onChange={(e) => setDraftKind(e.target.value as 'text' | 'html')}
                className="mt-1 min-h-[44px] w-full rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-sm text-[var(--nx-text)]"
              >
                <option value="text">Text / Note card</option>
                <option value="html">Sandboxed HTML</option>
              </select>
            </label>
          </div>

          <label className="block">
            <span className="text-xs font-medium text-[var(--nx-text-muted)]">
              {draftKind === 'html'
                ? 'HTML / CSS / JS (runs in isolated sandbox)'
                : 'Widget content'}
            </span>
            <textarea
              value={draftContent}
              onChange={(e) => setDraftContent(e.target.value)}
              rows={5}
              placeholder={
                draftKind === 'html'
                  ? '<div style="text-align:center">\n  <strong>Focus Mode</strong>\n  <p style="color:var(--nx-muted)">Stay present today.</p>\n</div>'
                  : 'Write your pinned reminder, mantra, or quick reference…'
              }
              className="mt-1 w-full rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] p-3 font-mono text-xs text-[var(--nx-text)] focus:border-[var(--nx-accent)] focus:outline-none"
            />
          </label>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-medium text-[var(--nx-text-muted)]">Height</span>
                <span className="font-semibold text-[var(--nx-text)] tabular-nums">
                  {draftHeight}px
                </span>
              </div>
              <StudioSlider
                ariaLabel="Height"
                valueText={`${draftHeight}px`}
                min={100}
                max={420}
                step={10}
                value={draftHeight}
                onChange={setDraftHeight}
              />
            </div>
            <label className="block">
              <span className="text-xs font-medium text-[var(--nx-text-muted)]">Accent border (optional)</span>
              <div className="mt-1 flex items-center gap-2">
                <input
                  type="color"
                  value={draftAccent || activeTheme?.colors.accent || '#2c4a3e'}
                  onChange={(e) => setDraftAccent(e.target.value)}
                  className="h-10 w-12 rounded border border-[var(--nx-border)] bg-transparent p-0.5 cursor-pointer"
                />
                <button
                  type="button"
                  onClick={() => setDraftAccent('')}
                  className="min-h-[40px] rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-xs text-[var(--nx-text-muted)] cursor-pointer"
                >
                  Default
                </button>
              </div>
            </label>
          </div>

          <div className="space-y-1.5 border-t border-[var(--nx-border)] pt-3">
            <div className="text-[11px] font-medium text-[var(--nx-text-muted)]">Live preview</div>
            <div
              className="rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] p-3"
              style={draftAccent ? { borderColor: draftAccent } : undefined}
            >
              <WidgetCardContent
                kind={draftKind}
                title={draftTitle || 'Custom Widget'}
                content={draftContent}
                height={Math.min(200, draftHeight)}
                accentColor={draftAccent || undefined}
                activeTheme={activeTheme}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreating(false)}
              className="nx-press min-h-[42px] rounded-[var(--nx-radius)] border border-[var(--nx-border)] px-4 text-xs font-medium text-[var(--nx-text)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={saveCustomWidget}
              className="nx-press min-h-[42px] rounded-[var(--nx-radius)] bg-[var(--nx-accent)] px-4 text-xs font-semibold text-[var(--nx-accent-contrast)] cursor-pointer"
            >
              {editingId ? 'Save widget' : 'Add widget'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

interface WidgetInsertModalProps {
  open: boolean;
  customWidgets: CustomWidgetDef[];
  onClose: () => void;
  onInsert: (block: WidgetBlock) => void;
}

export const WidgetInsertModal: React.FC<WidgetInsertModalProps> = ({
  open,
  customWidgets,
  onClose,
  onInsert,
}) => {
  if (!open) return null;

  const insertBuiltIn = (type: BuiltInWidgetType, label: string) => {
    const now = Date.now();
    onInsert({
      id: createId('wblk'),
      type: 'widget',
      kind: 'builtin',
      builtInType: type,
      title: label,
      tasks: type === 'tasks' ? [] : undefined,
      content: '',
      createdAt: now,
      updatedAt: now,
    });
    onClose();
  };

  const insertCustom = (cw: CustomWidgetDef) => {
    const now = Date.now();
    onInsert({
      id: createId('wblk'),
      type: 'widget',
      kind: cw.kind,
      customWidgetId: cw.id,
      title: cw.title,
      content: cw.content,
      height: cw.height,
      accentColor: cw.accentColor,
      createdAt: now,
      updatedAt: now,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Insert widget"
    >
      <div
        className="nx-popover-enter nx-surface-card w-full max-w-md rounded-t-3xl border border-[var(--nx-border)] bg-[var(--nx-surface)] p-4 shadow-2xl sm:rounded-[var(--nx-radius)]"
        style={{ paddingBottom: 'max(var(--safe-bottom), 16px)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-[var(--nx-text)]">Insert widget into note</h3>
            <p className="text-xs text-[var(--nx-text-muted)]">
              Add a live card or one of your custom widgets.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close widget picker"
            className="flex h-9 w-9 items-center justify-center rounded-md text-[var(--nx-text-muted)] hover:bg-[var(--nx-surface-alt)] cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {BUILTIN_WIDGET_CATALOG.map(({ type, label, desc, Icon }) => (
            <button
              key={type}
              type="button"
              onClick={() => {
                triggerHaptic('tap');
                insertBuiltIn(type, label);
              }}
              className="nx-press flex flex-col items-start gap-1 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] p-3 text-left hover:border-[var(--nx-accent)] cursor-pointer"
            >
              <Icon className="h-4 w-4 text-[var(--nx-accent)]" aria-hidden="true" />
              <div className="text-xs font-semibold text-[var(--nx-text)]">{label}</div>
              <div className="line-clamp-1 text-[11px] text-[var(--nx-text-muted)]">{desc}</div>
            </button>
          ))}
        </div>

        {customWidgets.length > 0 && (
          <div className="mt-4 border-t border-[var(--nx-border)] pt-3">
            <div className="mb-2 text-xs font-semibold text-[var(--nx-text-muted)]">Custom widgets</div>
            <div className="space-y-1.5 max-h-40 overflow-y-auto">
              {customWidgets.map((cw) => (
                <button
                  key={cw.id}
                  type="button"
                  onClick={() => {
                    triggerHaptic('tap');
                    insertCustom(cw);
                  }}
                  className="nx-press flex min-h-[42px] w-full items-center justify-between gap-2 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-left text-xs font-medium text-[var(--nx-text)] hover:border-[var(--nx-accent)] cursor-pointer"
                >
                  <span className="truncate">{cw.title}</span>
                  <span className="shrink-0 text-[11px] text-[var(--nx-text-muted)]">
                    {cw.kind === 'html' ? 'HTML' : 'Text'}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
