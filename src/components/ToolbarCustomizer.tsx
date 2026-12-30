import React from 'react';
import { ArrowDown, ArrowUp, Eye, EyeOff } from 'lucide-react';
import type {
  EditorToolbarItemId,
  HomeToolbarItemId,
  ToolbarConfig,
  ToolbarLayoutAddon,
} from '../types/settings';
import { EDITOR_TOOLBAR_META, HOME_TOOLBAR_META } from '../core/constants';

interface ToolbarEditorGroupProps<T extends string> {
  title: string;
  config: ToolbarConfig<T>;
  meta: Record<T, { label: string }>;
  onChange: (next: ToolbarConfig<T>) => void;
}

function ToolbarEditorGroup<T extends string>({
  title,
  config,
  meta,
  onChange,
}: ToolbarEditorGroupProps<T>) {
  const move = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= config.order.length) return;
    const order = [...config.order];
    const [item] = order.splice(idx, 1);
    order.splice(target, 0, item);
    onChange({ ...config, order });
  };

  const toggle = (id: T) => {
    const isHidden = config.hidden.includes(id);
    const hidden = isHidden
      ? config.hidden.filter((h) => h !== id)
      : [...config.hidden, id];
    onChange({ ...config, hidden });
  };

  return (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold text-[var(--nx-text)]">{title}</h3>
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
                {meta[id]?.label ?? id}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => move(idx, -1)}
                  disabled={idx === 0}
                  aria-label={`Move ${meta[id]?.label ?? id} up`}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-md text-[var(--nx-text-muted)] hover:bg-[var(--nx-surface-alt)] disabled:opacity-30 cursor-pointer"
                >
                  <ArrowUp className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => move(idx, 1)}
                  disabled={idx === config.order.length - 1}
                  aria-label={`Move ${meta[id]?.label ?? id} down`}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-md text-[var(--nx-text-muted)] hover:bg-[var(--nx-surface-alt)] disabled:opacity-30 cursor-pointer"
                >
                  <ArrowDown className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => toggle(id)}
                  aria-label={isHidden ? `Show ${meta[id]?.label ?? id}` : `Hide ${meta[id]?.label ?? id}`}
                  className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-md cursor-pointer ${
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
}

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
      onChangeHome({ order: [...ordered, ...missing], hidden });
    } else {
      const validIds = Object.keys(EDITOR_TOOLBAR_META) as EditorToolbarItemId[];
      const ordered = layout.order.filter((id): id is EditorToolbarItemId =>
        validIds.includes(id as EditorToolbarItemId),
      );
      const missing = validIds.filter((id) => !ordered.includes(id));
      const hidden = layout.hidden.filter((id): id is EditorToolbarItemId =>
        validIds.includes(id as EditorToolbarItemId),
      );
      onChangeEditor({ order: [...ordered, ...missing], hidden });
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ToolbarEditorGroup
          title="Home screen toolbar"
          config={homeConfig}
          meta={HOME_TOOLBAR_META}
          onChange={onChangeHome}
        />
        <ToolbarEditorGroup
          title="Editor toolbar"
          config={editorConfig}
          meta={EDITOR_TOOLBAR_META}
          onChange={onChangeEditor}
        />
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
                className="min-h-[44px] rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] px-3.5 py-2 text-xs font-medium text-[var(--nx-text)] hover:border-[var(--nx-accent)] cursor-pointer"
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
