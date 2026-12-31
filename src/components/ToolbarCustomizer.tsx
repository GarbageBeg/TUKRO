import React, { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  ImagePlus,
  Paintbrush,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import type {
  EditorToolbarItemId,
  HomeToolbarItemId,
  ToolbarButtonSize,
  ToolbarButtonStyle,
  ToolbarConfig,
  ToolbarLayoutAddon,
} from '../types/settings';
import { EDITOR_TOOLBAR_META, HOME_TOOLBAR_META } from '../core/constants';
import { compressAndStoreImage } from '../core/imageUtils';
import {
  PRESET_SYMBOL_GLYPHS,
  PRESET_TOOLBAR_ICONS,
  ToolbarButtonIconView,
} from '../core/toolbarIcons';

interface HomeToolbarGroupProps {
  config: ToolbarConfig<HomeToolbarItemId>;
  onChange: (next: ToolbarConfig<HomeToolbarItemId>) => void;
}

const HomeToolbarGroup: React.FC<HomeToolbarGroupProps> = ({ config, onChange }) => {
  const move = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= config.order.length) return;
    const order = [...config.order];
    const [item] = order.splice(idx, 1);
    order.splice(target, 0, item);
    onChange({ ...config, order });
  };

  const toggle = (id: HomeToolbarItemId) => {
    const isHidden = config.hidden.includes(id);
    const hidden = isHidden
      ? config.hidden.filter((h) => h !== id)
      : [...config.hidden, id];
    onChange({ ...config, hidden });
  };

  return (
    <div className="space-y-2.5">
      <div>
        <h3 className="text-sm font-semibold text-[var(--nx-text)]">Home screen toolbar</h3>
        <p className="text-xs text-[var(--nx-text-muted)]">
          Reorder or hide quick actions on the home bar.
        </p>
      </div>
      <ul className="divide-y divide-[var(--nx-border)] rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)]">
        {config.order.map((id, idx) => {
          const isHidden = config.hidden.includes(id);
          return (
            <li key={id} className="flex items-center justify-between gap-2 px-3.5 py-2.5">
              <span
                className={`text-sm ${
                  isHidden ? 'text-[var(--nx-text-muted)] line-through' : 'text-[var(--nx-text)]'
                }`}
              >
                {HOME_TOOLBAR_META[id]?.label ?? id}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => move(idx, -1)}
                  disabled={idx === 0}
                  aria-label={`Move ${HOME_TOOLBAR_META[id]?.label ?? id} up`}
                  className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-md text-[var(--nx-text-muted)] hover:bg-[var(--nx-surface-alt)] disabled:opacity-30 cursor-pointer"
                >
                  <ArrowUp className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => move(idx, 1)}
                  disabled={idx === config.order.length - 1}
                  aria-label={`Move ${HOME_TOOLBAR_META[id]?.label ?? id} down`}
                  className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-md text-[var(--nx-text-muted)] hover:bg-[var(--nx-surface-alt)] disabled:opacity-30 cursor-pointer"
                >
                  <ArrowDown className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => toggle(id)}
                  aria-label={
                    isHidden
                      ? `Show ${HOME_TOOLBAR_META[id]?.label ?? id}`
                      : `Hide ${HOME_TOOLBAR_META[id]?.label ?? id}`
                  }
                  className={`min-h-[42px] min-w-[42px] flex items-center justify-center rounded-md cursor-pointer ${
                    isHidden
                      ? 'text-[var(--nx-text-muted)] hover:bg-[var(--nx-surface-alt)]'
                      : 'text-[var(--nx-accent)] hover:bg-[var(--nx-surface-alt)]'
                  }`}
                >
                  {isHidden ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
};

interface EditorToolbarGroupProps {
  config: ToolbarConfig<EditorToolbarItemId>;
  onChange: (next: ToolbarConfig<EditorToolbarItemId>) => void;
}

const BUTTON_SIZE_OPTIONS: { id: ToolbarButtonSize; label: string; cls: string; iconCls: string }[] = [
  { id: 'compact', label: 'Compact', cls: 'min-h-[34px] px-2 text-[11px]', iconCls: 'h-3 w-3' },
  { id: 'medium', label: 'Medium', cls: 'min-h-[42px] px-2.5 text-xs', iconCls: 'h-3.5 w-3.5' },
  { id: 'large', label: 'Large', cls: 'min-h-[50px] px-3.5 text-sm', iconCls: 'h-4 w-4' },
];

const EditorToolbarGroup: React.FC<EditorToolbarGroupProps> = ({ config, onChange }) => {
  const [editingId, setEditingId] = useState<EditorToolbarItemId | null>(null);
  const [uploadError, setUploadError] = useState('');
  const iconFileRef = useRef<HTMLInputElement>(null);

  const rows = Math.min(4, Math.max(1, config.rows ?? 1));
  const columns = config.columns ?? 'auto';
  const buttonSize: ToolbarButtonSize = config.buttonSize ?? 'medium';
  const itemStyles = config.items ?? {};

  const sizeMeta =
    BUTTON_SIZE_OPTIONS.find((s) => s.id === buttonSize) ?? BUTTON_SIZE_OPTIONS[1];

  const move = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= config.order.length) return;
    const order = [...config.order];
    const [item] = order.splice(idx, 1);
    order.splice(target, 0, item);
    onChange({ ...config, order });
  };

  const toggle = (id: EditorToolbarItemId) => {
    const isHidden = config.hidden.includes(id);
    const hidden = isHidden
      ? config.hidden.filter((h) => h !== id)
      : [...config.hidden, id];
    onChange({ ...config, hidden });
  };

  const updateItemStyle = (id: EditorToolbarItemId, patch: Partial<ToolbarButtonStyle>) => {
    const current = itemStyles[id] ?? {};
    const merged: ToolbarButtonStyle = { ...current, ...patch };
    onChange({
      ...config,
      items: {
        ...itemStyles,
        [id]: merged,
      },
    });
  };

  const resetItemStyle = (id: EditorToolbarItemId) => {
    const next = { ...itemStyles };
    delete next[id];
    onChange({ ...config, items: next });
  };

  const resetAllStyles = () => {
    onChange({
      ...config,
      rows: 1,
      columns: 'auto',
      buttonSize: 'medium',
      items: {},
    });
    setEditingId(null);
  };

  const handleIconFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !editingId) return;
    setUploadError('');
    try {
      const record = await compressAndStoreImage(file, {
        maxWidth: 128,
        maxHeight: 128,
        quality: 0.85,
      });
      updateItemStyle(editingId, {
        iconType: 'image',
        iconValue: record.id,
      });
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Could not load custom icon image.');
    }
  };

  const visibleIds = config.order.filter((id) => !config.hidden.includes(id));

  const previewGridStyle: React.CSSProperties =
    typeof columns === 'number'
      ? {
          display: 'grid',
          gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
          gap: 6,
        }
      : rows > 1
        ? {
            display: 'grid',
            gridTemplateRows: `repeat(${rows}, auto)`,
            gridAutoFlow: 'column',
            gridAutoColumns: 'max-content',
            gap: 6,
          }
        : {
            display: 'flex',
            flexWrap: 'wrap',
            gap: 6,
          };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-[var(--nx-text)]">Editor toolbar studio</h3>
          <p className="text-xs text-[var(--nx-text-muted)]">
            Configure rows, columns, button size, labels, custom icons, and colors.
          </p>
        </div>
        <button
          type="button"
          onClick={resetAllStyles}
          className="nx-press inline-flex min-h-[38px] items-center gap-1.5 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] px-3 text-xs font-medium text-[var(--nx-text)] hover:border-[var(--nx-accent)] whitespace-nowrap cursor-pointer"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Reset layout &amp; styles
        </button>
      </div>

      {/* Layout Grid & Size Controls */}
      <div className="grid grid-cols-1 gap-3 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-3.5 sm:grid-cols-3">
        <div>
          <div className="text-xs font-medium text-[var(--nx-text-muted)]">Rows</div>
          <div className="mt-1.5 grid grid-cols-4 gap-1" role="group" aria-label="Editor toolbar rows">
            {[1, 2, 3, 4].map((r) => (
              <button
                key={r}
                type="button"
                aria-pressed={rows === r}
                onClick={() => onChange({ ...config, rows: r })}
                className={`min-h-[38px] rounded-md border text-xs font-semibold tabular-nums cursor-pointer ${
                  rows === r
                    ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                    : 'border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)]'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block">
            <span className="text-xs font-medium text-[var(--nx-text-muted)]">Columns</span>
            <select
              value={String(columns)}
              onChange={(e) => {
                const val = e.target.value;
                onChange({
                  ...config,
                  columns: val === 'auto' ? 'auto' : Number(val),
                });
              }}
              className="mt-1.5 w-full min-h-[38px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs text-[var(--nx-text)]"
            >
              <option value="auto">Auto (scrollable / wrap)</option>
              {[2, 3, 4, 5, 6, 7, 8].map((c) => (
                <option key={c} value={String(c)}>
                  {c} columns
                </option>
              ))}
            </select>
          </label>
        </div>

        <div>
          <div className="text-xs font-medium text-[var(--nx-text-muted)]">Button size</div>
          <div
            className="mt-1.5 grid grid-cols-3 gap-1"
            role="group"
            aria-label="Editor toolbar button size"
          >
            {BUTTON_SIZE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={buttonSize === opt.id}
                onClick={() => onChange({ ...config, buttonSize: opt.id })}
                className={`min-h-[38px] rounded-md border px-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
                  buttonSize === opt.id
                    ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                    : 'border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Live Preview */}
      <div className="rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] p-3">
        <div className="mb-2 flex items-center justify-between text-[11px] font-medium text-[var(--nx-text-muted)]">
          <span>Live toolbar preview</span>
          <span className="tabular-nums">
            {visibleIds.length} active · {rows} row{rows > 1 ? 's' : ''} ·{' '}
            {columns === 'auto' ? 'Auto cols' : `${columns} cols`}
          </span>
        </div>
        <div className="nx-scroll-x pb-1">
          <div style={previewGridStyle}>
            {visibleIds.map((id) => {
              const custom = itemStyles[id];
              const defaultLabel = EDITOR_TOOLBAR_META[id]?.label ?? id;
              const resolvedLabel =
                custom?.label === ''
                  ? ''
                  : custom?.label !== undefined
                    ? custom.label
                    : defaultLabel;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setEditingId((cur) => (cur === id ? null : id))}
                  title={`Customize ${defaultLabel}`}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-[calc(var(--nx-radius)-3px)] border font-medium whitespace-nowrap cursor-pointer ${sizeMeta.cls}`}
                  style={{
                    backgroundColor: custom?.bgColor || 'var(--nx-surface)',
                    color: custom?.textColor || 'var(--nx-text)',
                    borderColor:
                      editingId === id
                        ? 'var(--nx-accent)'
                        : custom?.borderColor || 'var(--nx-border)',
                  }}
                >
                  <ToolbarButtonIconView itemId={id} custom={custom} iconClass={sizeMeta.iconCls} />
                  {resolvedLabel && <span className="truncate">{resolvedLabel}</span>}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Hidden input for uploading custom icon images */}
      <input
        ref={iconFileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleIconFileUpload}
      />

      {uploadError && (
        <p className="text-xs text-red-600" role="alert">
          {uploadError}
        </p>
      )}

      {/* Per-button Ordering & Style Editor */}
      <ul className="divide-y divide-[var(--nx-border)] rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)]">
        {config.order.map((id, idx) => {
          const isHidden = config.hidden.includes(id);
          const custom = itemStyles[id];
          const defaultLabel = EDITOR_TOOLBAR_META[id]?.label ?? id;
          const isEditing = editingId === id;
          const isIconOnly = custom?.label === '';
          const customLabelVal = custom?.label ?? defaultLabel;
          const iconType = custom?.iconType ?? 'default';

          return (
            <li key={id} className="px-3.5 py-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border"
                    style={{
                      backgroundColor: custom?.bgColor || 'var(--nx-bg)',
                      color: custom?.textColor || 'var(--nx-text)',
                      borderColor: custom?.borderColor || 'var(--nx-border)',
                    }}
                  >
                    <ToolbarButtonIconView itemId={id} custom={custom} iconClass="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <div
                      className={`truncate text-sm font-medium ${
                        isHidden
                          ? 'text-[var(--nx-text-muted)] line-through'
                          : 'text-[var(--nx-text)]'
                      }`}
                    >
                      {custom?.label === ''
                        ? `${defaultLabel} (Icon only)`
                        : custom?.label
                          ? `${custom.label}`
                          : defaultLabel}
                    </div>
                    {custom?.label && custom.label !== defaultLabel && (
                      <div className="text-[11px] text-[var(--nx-text-muted)]">
                        Default: {defaultLabel}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setEditingId(isEditing ? null : id)}
                    aria-expanded={isEditing}
                    aria-label={`Customize ${defaultLabel}`}
                    className={`min-h-[40px] inline-flex items-center gap-1 rounded-md border px-2.5 text-xs font-medium cursor-pointer ${
                      isEditing
                        ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                        : 'border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)] hover:border-[var(--nx-accent)]'
                    }`}
                  >
                    <Paintbrush className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">Customize</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => move(idx, -1)}
                    disabled={idx === 0}
                    aria-label={`Move ${defaultLabel} up`}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-md text-[var(--nx-text-muted)] hover:bg-[var(--nx-surface-alt)] disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowUp className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => move(idx, 1)}
                    disabled={idx === config.order.length - 1}
                    aria-label={`Move ${defaultLabel} down`}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-md text-[var(--nx-text-muted)] hover:bg-[var(--nx-surface-alt)] disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowDown className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => toggle(id)}
                    aria-label={isHidden ? `Show ${defaultLabel}` : `Hide ${defaultLabel}`}
                    className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-md cursor-pointer ${
                      isHidden
                        ? 'text-[var(--nx-text-muted)] hover:bg-[var(--nx-surface-alt)]'
                        : 'text-[var(--nx-accent)] hover:bg-[var(--nx-surface-alt)]'
                    }`}
                  >
                    {isHidden ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {isEditing && (
                <div className="mt-3 space-y-3 rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg)] p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--nx-text)]">
                      <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--nx-accent)]" />
                      Customize “{defaultLabel}”
                    </span>
                    <button
                      type="button"
                      onClick={() => resetItemStyle(id)}
                      className="text-xs font-medium text-[var(--nx-text-muted)] hover:text-[var(--nx-text)] cursor-pointer"
                    >
                      Reset button
                    </button>
                  </div>

                  {/* Label + Icon-only toggle */}
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 sm:items-end">
                    <label className="block">
                      <span className="text-[11px] font-medium text-[var(--nx-text-muted)]">
                        Button text
                      </span>
                      <input
                        type="text"
                        value={isIconOnly ? '' : customLabelVal}
                        disabled={isIconOnly}
                        onChange={(e) => updateItemStyle(id, { label: e.target.value })}
                        placeholder={defaultLabel}
                        className="mt-1 w-full min-h-[38px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-surface)] px-2.5 text-xs text-[var(--nx-text)] disabled:opacity-50"
                      />
                    </label>
                    <label className="inline-flex min-h-[38px] items-center gap-2 text-xs text-[var(--nx-text)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isIconOnly}
                        onChange={(e) =>
                          updateItemStyle(id, {
                            label: e.target.checked ? '' : undefined,
                          })
                        }
                        className="h-4 w-4 accent-[var(--nx-accent)]"
                      />
                      Icon only (hide label)
                    </label>
                  </div>

                  {/* Icon Picker */}
                  <div className="space-y-2">
                    <div className="text-[11px] font-medium text-[var(--nx-text-muted)]">
                      Icon source
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          ['default', 'Default'],
                          ['preset', 'Icon library'],
                          ['emoji', 'Emoji / Symbol'],
                          ['image', 'Custom image'],
                        ] as const
                      ).map(([modeKey, modeLabel]) => (
                        <button
                          key={modeKey}
                          type="button"
                          onClick={() => {
                            if (modeKey === 'default') {
                              updateItemStyle(id, { iconType: 'default', iconValue: undefined });
                            } else if (modeKey === 'preset') {
                              updateItemStyle(id, {
                                iconType: 'preset',
                                iconValue:
                                  custom?.iconType === 'preset' && custom.iconValue
                                    ? custom.iconValue
                                    : PRESET_TOOLBAR_ICONS[0].id,
                              });
                            } else if (modeKey === 'emoji') {
                              updateItemStyle(id, {
                                iconType: 'emoji',
                                iconValue:
                                  custom?.iconType === 'emoji' && custom.iconValue
                                    ? custom.iconValue
                                    : '✦',
                              });
                            } else {
                              updateItemStyle(id, { iconType: 'image' });
                            }
                          }}
                          className={`min-h-[34px] rounded-md border px-2.5 text-xs font-medium cursor-pointer ${
                            iconType === modeKey
                              ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                              : 'border-[var(--nx-border)] bg-[var(--nx-surface)] text-[var(--nx-text)]'
                          }`}
                        >
                          {modeLabel}
                        </button>
                      ))}
                    </div>

                    {iconType === 'preset' && (
                      <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-10 pt-1">
                        {PRESET_TOOLBAR_ICONS.map(({ id: iconId, label: iconLabel, Icon }) => {
                          const selected = custom?.iconValue === iconId;
                          return (
                            <button
                              key={iconId}
                              type="button"
                              title={iconLabel}
                              aria-label={`Select ${iconLabel} icon`}
                              aria-pressed={selected}
                              onClick={() =>
                                updateItemStyle(id, { iconType: 'preset', iconValue: iconId })
                              }
                              className={`min-h-[38px] flex items-center justify-center rounded-md border cursor-pointer ${
                                selected
                                  ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                                  : 'border-[var(--nx-border)] bg-[var(--nx-surface)] text-[var(--nx-text)]'
                              }`}
                            >
                              <Icon className="h-4 w-4" />
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {iconType === 'emoji' && (
                      <div className="space-y-2 pt-1">
                        <input
                          type="text"
                          value={custom?.iconValue ?? ''}
                          maxLength={4}
                          onChange={(e) =>
                            updateItemStyle(id, { iconType: 'emoji', iconValue: e.target.value })
                          }
                          placeholder="Type an emoji or symbol (e.g. ✦, ★, 🎨)"
                          className="w-full max-w-xs min-h-[38px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-surface)] px-2.5 text-sm text-[var(--nx-text)]"
                        />
                        <div className="flex flex-wrap gap-1.5">
                          {PRESET_SYMBOL_GLYPHS.map((glyph) => (
                            <button
                              key={glyph}
                              type="button"
                              onClick={() =>
                                updateItemStyle(id, { iconType: 'emoji', iconValue: glyph })
                              }
                              className={`min-h-[36px] min-w-[36px] rounded-md border text-sm cursor-pointer ${
                                custom?.iconValue === glyph
                                  ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)]'
                                  : 'border-[var(--nx-border)] bg-[var(--nx-surface)]'
                              }`}
                            >
                              {glyph}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {iconType === 'image' && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => iconFileRef.current?.click()}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md bg-[var(--nx-accent)] px-3 text-xs font-medium text-[var(--nx-accent-contrast)] cursor-pointer"
                        >
                          <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                          {custom?.iconValue ? 'Replace icon image' : 'Upload icon image'}
                        </button>
                        {custom?.iconValue && (
                          <button
                            type="button"
                            onClick={() =>
                              updateItemStyle(id, { iconType: 'default', iconValue: undefined })
                            }
                            className="min-h-[38px] rounded-md border border-[var(--nx-border)] px-3 text-xs text-[var(--nx-text)] cursor-pointer"
                          >
                            Clear image
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Per-Button Color Pickers */}
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 pt-1">
                    {(
                      [
                        ['bgColor', 'Background color', '#f5f2eb'],
                        ['textColor', 'Text & icon color', '#1f1e1b'],
                        ['borderColor', 'Border color', '#d4d0c7'],
                      ] as const
                    ).map(([field, label, fallback]) => (
                      <div key={field}>
                        <span className="text-[11px] font-medium text-[var(--nx-text-muted)]">
                          {label}
                        </span>
                        <div className="mt-1 flex items-center gap-1.5">
                          <input
                            type="color"
                            value={custom?.[field] || fallback}
                            onChange={(e) => updateItemStyle(id, { [field]: e.target.value })}
                            aria-label={`${defaultLabel} ${label}`}
                            className="h-9 w-11 rounded border border-[var(--nx-border)] bg-transparent p-0.5 cursor-pointer"
                          />
                          <button
                            type="button"
                            onClick={() => updateItemStyle(id, { [field]: undefined })}
                            className="min-h-[36px] rounded border border-[var(--nx-border)] px-2 text-[11px] text-[var(--nx-text-muted)] hover:text-[var(--nx-text)] cursor-pointer"
                          >
                            Auto
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
};

interface ToolbarCustomizerProps {
  homeConfig: ToolbarConfig<HomeToolbarItemId>;
  editorConfig: ToolbarConfig<EditorToolbarItemId>;
  addonLayouts: ToolbarLayoutAddon[];
  onChangeHome: (next: ToolbarConfig<HomeToolbarItemId>) => void;
  onChangeEditor: (next: ToolbarConfig<EditorToolbarItemId>) => void;
}

export const ToolbarCustomizer: React.FC<ToolbarCustomizerProps> = ({
  homeConfig,
  editorConfig,
  addonLayouts,
  onChangeHome,
  onChangeEditor,
}) => {
  const applyLayout = (layout: ToolbarLayoutAddon) => {
    if (layout.target === 'home') {
      const validIds = Object.keys(HOME_TOOLBAR_META) as HomeToolbarItemId[];
      const ordered = layout.order.filter((id): id is HomeToolbarItemId =>
        validIds.includes(id as HomeToolbarItemId),
      );
      const missing = validIds.filter((id) => !ordered.includes(id));
      const hidden = layout.hidden.filter((id): id is HomeToolbarItemId =>
        validIds.includes(id as HomeToolbarItemId),
      );
      onChangeHome({ ...homeConfig, order: [...ordered, ...missing], hidden });
    } else {
      const validIds = Object.keys(EDITOR_TOOLBAR_META) as EditorToolbarItemId[];
      const ordered = layout.order.filter((id): id is EditorToolbarItemId =>
        validIds.includes(id as EditorToolbarItemId),
      );
      const missing = validIds.filter((id) => !ordered.includes(id));
      const hidden = layout.hidden.filter((id): id is EditorToolbarItemId =>
        validIds.includes(id as EditorToolbarItemId),
      );
      onChangeEditor({ ...editorConfig, order: [...ordered, ...missing], hidden });
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="xl:col-span-4">
          <HomeToolbarGroup config={homeConfig} onChange={onChangeHome} />
        </div>
        <div className="xl:col-span-8">
          <EditorToolbarGroup config={editorConfig} onChange={onChangeEditor} />
        </div>
      </div>

      {addonLayouts.length > 0 && (
        <div className="space-y-2 border-t border-[var(--nx-border)] pt-4">
          <h3 className="text-sm font-semibold text-[var(--nx-text)]">Toolbar presets from addons</h3>
          <div className="flex flex-wrap gap-2">
            {addonLayouts.map((layout) => (
              <button
                key={layout.id}
                type="button"
                onClick={() => applyLayout(layout)}
                className="min-h-[42px] rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] px-3.5 py-2 text-xs font-medium text-[var(--nx-text)] hover:border-[var(--nx-accent)] cursor-pointer"
              >
                Apply “{layout.name}” ({layout.target})
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
