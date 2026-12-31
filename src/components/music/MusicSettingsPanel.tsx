import React from 'react';
import {
  ArrowDown,
  ArrowUp,
  Music,
  Play,
  RotateCcw,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  MUSIC_BUTTON_LABELS,
  type LyricHighlightStyle,
  type MusicBarSize,
  type MusicControlButtonId,
  type MusicPlayerSettings,
  type MusicPositionMode,
  type MusicThemeMode,
  type MusicVisibilityScope,
} from '../../types/music';

interface MusicSettingsPanelProps {
  settings: MusicPlayerSettings;
  palette: { bg: string; text: string; accent: string; progress: string; border: string; muted: string };
  onUpdate: (patch: Partial<MusicPlayerSettings>) => void;
  onReset: () => void;
  onClearCachedAudio: () => void;
  onClose: () => void;
}

export const MusicSettingsPanel: React.FC<MusicSettingsPanelProps> = ({
  settings,
  palette,
  onUpdate,
  onReset,
  onClearCachedAudio,
  onClose,
}) => {
  const moveButton = (idx: number, delta: -1 | 1) => {
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= settings.buttonOrder.length) return;
    const copy = [...settings.buttonOrder];
    const [moved] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, moved);
    onUpdate({ buttonOrder: copy });
  };

  return (
    <div
      className="flex max-h-80 w-full flex-col overflow-hidden border-b"
      style={{ borderColor: palette.border, color: palette.text }}
      role="region"
      aria-label="Music player customization settings"
    >
      {/* Header */}
      <div
        className="flex shrink-0 items-center justify-between gap-2 border-b px-3 py-2"
        style={{ borderColor: palette.border }}
      >
        <div className="flex items-center gap-1.5 text-xs font-semibold">
          <SlidersHorizontal className="h-3.5 w-3.5" style={{ color: palette.accent }} aria-hidden="true" />
          <span>Customize Player</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onReset}
            className="inline-flex min-h-[28px] items-center gap-1 rounded-md border px-2 text-[11px] font-medium cursor-pointer"
            style={{ borderColor: palette.border, color: palette.muted }}
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            Reset
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close player settings"
            className="flex min-h-[28px] min-w-[28px] items-center justify-center rounded-md cursor-pointer"
            style={{ color: palette.muted }}
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Scrollable controls */}
      <div className="min-h-0 flex-1 space-y-3.5 overflow-y-auto px-3 py-3 text-xs">
        {/* Live Mini Preview */}
        <div
          className="border p-2.5"
          style={{
            borderColor: palette.border,
            borderRadius: `${settings.cornerRadius}px`,
            backgroundColor: palette.bg,
            opacity: settings.opacity / 100,
          }}
          aria-label="Live player style preview"
        >
          <div className="flex items-center gap-2">
            {settings.showAlbumArt && (
              <div
                className="flex shrink-0 items-center justify-center rounded"
                style={{
                  width: settings.size === 'compact' ? 24 : settings.size === 'normal' ? 30 : 36,
                  height: settings.size === 'compact' ? 24 : settings.size === 'normal' ? 30 : 36,
                  backgroundColor: `color-mix(in srgb, ${palette.accent} 24%, transparent)`,
                  color: palette.accent,
                }}
              >
                <Music className="h-3.5 w-3.5" aria-hidden="true" />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="truncate text-[11px] font-semibold" style={{ color: palette.text }}>
                Midnight Rain
              </div>
              <div className="truncate text-[10px]" style={{ color: palette.muted }}>
                Lo-Fi Studio
              </div>
            </div>
            <div
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full"
              style={{ backgroundColor: palette.accent, color: '#0f1117' }}
            >
              <Play className="h-3 w-3" aria-hidden="true" />
            </div>
          </div>
          <div className="mt-2 h-1 w-full overflow-hidden rounded-full" style={{ backgroundColor: palette.border }}>
            <div className="h-full w-2/5 rounded-full" style={{ backgroundColor: palette.progress }} />
          </div>
          {settings.showTime && (
            <div className="mt-1 flex justify-between font-mono text-[9px] tabular-nums" style={{ color: palette.muted }}>
              <span>1:12</span>
              <span>3:04</span>
            </div>
          )}
        </div>

        {/* Theme */}
        <div className="space-y-1.5">
          <div className="text-[11px] font-semibold" style={{ color: palette.muted }}>
            Theme
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {(['light', 'dark', 'custom'] as MusicThemeMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                aria-pressed={settings.theme === mode}
                onClick={() => onUpdate({ theme: mode })}
                className="min-h-[32px] rounded-md border text-[11px] font-medium capitalize cursor-pointer"
                style={{
                  borderColor: settings.theme === mode ? palette.accent : palette.border,
                  color: settings.theme === mode ? palette.accent : palette.text,
                  backgroundColor: settings.theme === mode ? `color-mix(in srgb, ${palette.accent} 12%, transparent)` : 'transparent',
                }}
              >
                {mode}
              </button>
            ))}
          </div>
          {settings.theme === 'custom' && (
            <div className="grid grid-cols-2 gap-2 pt-1 sm:grid-cols-4">
              {(
                [
                  { key: 'background', label: 'Background' },
                  { key: 'text', label: 'Text' },
                  { key: 'accent', label: 'Accent' },
                  { key: 'progress', label: 'Progress' },
                ] as const
              ).map(({ key, label }) => (
                <label key={key} className="flex items-center justify-between gap-1.5 rounded-md border px-2 py-1 text-[10px]" style={{ borderColor: palette.border }}>
                  <span style={{ color: palette.muted }}>{label}</span>
                  <input
                    type="color"
                    value={settings.customColors[key]}
                    onChange={(e) =>
                      onUpdate({
                        customColors: { ...settings.customColors, [key]: e.target.value },
                      })
                    }
                    className="h-5 w-6 cursor-pointer border-0 bg-transparent p-0"
                  />
                </label>
              ))}
            </div>
          )}
        </div>

        {/* Size + Opacity + Radius */}
        <div className="space-y-2">
          <div className="grid grid-cols-3 gap-1.5">
            {(['compact', 'normal', 'expanded'] as MusicBarSize[]).map((sz) => (
              <button
                key={sz}
                type="button"
                aria-pressed={settings.size === sz}
                onClick={() => onUpdate({ size: sz })}
                className="min-h-[30px] rounded-md border text-[11px] font-medium capitalize cursor-pointer"
                style={{
                  borderColor: settings.size === sz ? palette.accent : palette.border,
                  color: settings.size === sz ? palette.accent : palette.text,
                }}
              >
                {sz}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="flex justify-between text-[10px] tabular-nums" style={{ color: palette.muted }}>
                <span>Opacity</span>
                <span>{settings.opacity}%</span>
              </span>
              <input
                type="range"
                min={40}
                max={100}
                value={settings.opacity}
                onChange={(e) => onUpdate({ opacity: Number(e.target.value) })}
                className="mt-1 w-full accent-[var(--nx-accent)] cursor-pointer"
              />
            </label>
            <label className="block">
              <span className="flex justify-between text-[10px] tabular-nums" style={{ color: palette.muted }}>
                <span>Corner radius</span>
                <span>{settings.cornerRadius}px</span>
              </span>
              <input
                type="range"
                min={0}
                max={28}
                value={settings.cornerRadius}
                onChange={(e) => onUpdate({ cornerRadius: Number(e.target.value) })}
                className="mt-1 w-full accent-[var(--nx-accent)] cursor-pointer"
              />
            </label>
          </div>
        </div>

        {/* Layout Visibility */}
        <div className="space-y-1.5">
          <div className="text-[11px] font-semibold" style={{ color: palette.muted }}>
            Show on bar
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {(
              [
                { key: 'showAlbumArt', label: 'Album art' },
                { key: 'showLyricsButton', label: 'Lyrics button' },
                { key: 'showVolume', label: 'Volume' },
                { key: 'showTime', label: 'Timestamps' },
              ] as const
            ).map(({ key, label }) => (
              <label
                key={key}
                className="flex min-h-[32px] items-center gap-2 rounded-md border px-2 text-[11px] cursor-pointer"
                style={{ borderColor: palette.border }}
              >
                <input
                  type="checkbox"
                  checked={settings[key]}
                  onChange={(e) => onUpdate({ [key]: e.target.checked })}
                  className="accent-[var(--nx-accent)] cursor-pointer"
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </div>

        {/* Button Reordering */}
        <div className="space-y-1.5">
          <div className="text-[11px] font-semibold" style={{ color: palette.muted }}>
            Button order
          </div>
          <ul className="divide-y rounded-md border" style={{ borderColor: palette.border }}>
            {settings.buttonOrder.map((btnId: MusicControlButtonId, idx) => (
              <li
                key={btnId}
                className="flex items-center justify-between px-2.5 py-1 text-[11px]"
                style={{ borderColor: palette.border }}
              >
                <span>{MUSIC_BUTTON_LABELS[btnId]}</span>
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveButton(idx, -1)}
                    aria-label={`Move ${MUSIC_BUTTON_LABELS[btnId]} left`}
                    className="flex h-6 w-6 items-center justify-center rounded cursor-pointer disabled:opacity-30"
                    style={{ color: palette.muted }}
                  >
                    <ArrowUp className="h-3 w-3" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === settings.buttonOrder.length - 1}
                    onClick={() => moveButton(idx, 1)}
                    aria-label={`Move ${MUSIC_BUTTON_LABELS[btnId]} right`}
                    className="flex h-6 w-6 items-center justify-center rounded cursor-pointer disabled:opacity-30"
                    style={{ color: palette.muted }}
                  >
                    <ArrowDown className="h-3 w-3" aria-hidden="true" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>

        {/* Lyrics Style */}
        <div className="space-y-2">
          <label className="block">
            <span className="flex justify-between text-[10px] tabular-nums" style={{ color: palette.muted }}>
              <span>Lyric font size</span>
              <span>{settings.lyricFontSize}px</span>
            </span>
            <input
              type="range"
              min={12}
              max={22}
              value={settings.lyricFontSize}
              onChange={(e) => onUpdate({ lyricFontSize: Number(e.target.value) })}
              className="mt-1 w-full accent-[var(--nx-accent)] cursor-pointer"
            />
          </label>
          <div className="grid grid-cols-3 gap-1.5">
            {(['bold', 'underline', 'background'] as LyricHighlightStyle[]).map((style) => (
              <button
                key={style}
                type="button"
                aria-pressed={settings.lyricHighlight === style}
                onClick={() => onUpdate({ lyricHighlight: style })}
                className="min-h-[30px] rounded-md border text-[11px] font-medium capitalize cursor-pointer"
                style={{
                  borderColor: settings.lyricHighlight === style ? palette.accent : palette.border,
                  color: settings.lyricHighlight === style ? palette.accent : palette.text,
                }}
              >
                {style}
              </button>
            ))}
          </div>
        </div>

        {/* Placement & Visibility Scope */}
        <div className="space-y-2">
          <div className="text-[11px] font-semibold" style={{ color: palette.muted }}>
            Position preference
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                { id: 'auto', label: 'Auto' },
                { id: 'top-of-keyboard', label: 'Above keys' },
                { id: 'bottom', label: 'Bottom' },
              ] as { id: MusicPositionMode; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={settings.position === opt.id}
                onClick={() => onUpdate({ position: opt.id })}
                className="min-h-[30px] rounded-md border text-[11px] font-medium cursor-pointer"
                style={{
                  borderColor: settings.position === opt.id ? palette.accent : palette.border,
                  color: settings.position === opt.id ? palette.accent : palette.text,
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            {(
              [
                { id: 'always', label: 'Always visible' },
                { id: 'notes-only', label: 'Only in notes' },
              ] as { id: MusicVisibilityScope; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={settings.visibilityScope === opt.id}
                onClick={() => onUpdate({ visibilityScope: opt.id })}
                className="min-h-[30px] rounded-md border text-[11px] font-medium cursor-pointer"
                style={{
                  borderColor: settings.visibilityScope === opt.id ? palette.accent : palette.border,
                  color: settings.visibilityScope === opt.id ? palette.accent : palette.text,
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Storage & Optional Online Features */}
        <div className="space-y-2 border-t pt-3" style={{ borderColor: palette.border }}>
          <div className="flex items-center justify-between gap-2">
            <label className="flex items-center gap-2 text-[11px] cursor-pointer">
              <input
                type="checkbox"
                checked={settings.persistLocalAudio}
                onChange={(e) => onUpdate({ persistLocalAudio: e.target.checked })}
                className="accent-[var(--nx-accent)] cursor-pointer"
              />
              <span>Save local audio files offline</span>
            </label>
            <button
              type="button"
              onClick={onClearCachedAudio}
              className="shrink-0 rounded-md border px-2 py-1 text-[10px] font-medium cursor-pointer"
              style={{ borderColor: palette.border, color: palette.muted }}
            >
              Clear cache
            </button>
          </div>

          <label className="flex items-center gap-2 text-[11px] cursor-pointer">
            <input
              type="checkbox"
              checked={settings.onlineEnabled}
              onChange={(e) => onUpdate({ onlineEnabled: e.target.checked })}
              className="accent-[var(--nx-accent)] cursor-pointer"
            />
            <span>Enable optional streaming URLs & LRCLIB lyrics lookup</span>
          </label>

          {settings.onlineEnabled && (
            <label className="block">
              <span className="text-[10px]" style={{ color: palette.muted }}>
                Lyrics API endpoint (LRCLIB compatible)
              </span>
              <input
                type="url"
                value={settings.lyricsApiEndpoint}
                onChange={(e) => onUpdate({ lyricsApiEndpoint: e.target.value })}
                className="mt-1 min-h-[32px] w-full rounded-md border px-2 font-mono text-[11px] outline-none"
                style={{ borderColor: palette.border, backgroundColor: 'rgba(128,128,128,0.08)', color: palette.text }}
              />
            </label>
          )}
        </div>
      </div>
    </div>
  );
};
