import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  Music,
  Play,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import {
  BUILTIN_MUSIC_PRESETS,
  MUSIC_BAR_LYRICS_MODE_META,
  MUSIC_BUTTON_LABELS,
  MUSIC_GESTURE_ACTION_META,
  MUSIC_GESTURE_SURFACE_META,
  MUSIC_PROGRESS_STYLE_META,
  extractPresetSnapshot,
  type LyricHighlightStyle,
  type MusicBarLyricsMode,
  type MusicBarSize,
  type MusicButtonAlign,
  type MusicControlButtonId,
  type MusicGestureActionId,
  type MusicGestureSurface,
  type MusicMediaSource,
  type MusicPlayerSettings,
  type MusicPositionMode,
  type MusicPreset,
  type MusicThemeMode,
  type MusicVisibilityScope,
} from '../../types/music';
import { getExternalMediaBridge, isExternalMediaBridgeAvailable } from '../../core/externalMediaBridge';
import { isNativePlatform } from '../../core/native';
import { createId } from '../../core/dates';

interface MusicSettingsPanelProps {
  settings: MusicPlayerSettings;
  palette: { bg: string; text: string; accent: string; progress: string; border: string; muted: string };
  /** When true, renders full-height inside Settings -> Music instead of a compact drawer. */
  standalone?: boolean;
  onUpdate: (patch: Partial<MusicPlayerSettings>) => void;
  onReset: () => void;
  onClearCachedAudio: () => void;
  onClose?: () => void;
}

const GESTURE_ACTIONS = Object.entries(MUSIC_GESTURE_ACTION_META) as [MusicGestureActionId, string][];

export const MusicSettingsPanel: React.FC<MusicSettingsPanelProps> = ({
  settings,
  palette,
  standalone = false,
  onUpdate,
  onReset,
  onClearCachedAudio,
  onClose,
}) => {
  const [presetName, setPresetName] = useState('');
  const [notifAccessGranted, setNotifAccessGranted] = useState<boolean | null>(null);
  const bridgeReady = isExternalMediaBridgeAvailable();
  const isNative = isNativePlatform();

  useEffect(() => {
    if (settings.mediaSource !== 'external-android') {
      setNotifAccessGranted(null);
      return;
    }
    const bridge = getExternalMediaBridge();
    if (!bridge?.hasPermission) {
      setNotifAccessGranted(bridge ? true : null);
      return;
    }
    let mounted = true;
    const check = () => {
      void bridge.hasPermission?.().then((granted) => {
        if (mounted) setNotifAccessGranted(granted);
      });
    };
    check();
    window.addEventListener('focus', check);
    return () => {
      mounted = false;
      window.removeEventListener('focus', check);
    };
  }, [settings.mediaSource]);

  const moveButton = (idx: number, delta: -1 | 1) => {
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= settings.buttonOrder.length) return;
    const copy = [...settings.buttonOrder];
    const [moved] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, moved);
    onUpdate({ buttonOrder: copy });
  };

  const toggleButtonHidden = (id: MusicControlButtonId) => {
    const hidden = new Set(settings.hiddenButtons);
    if (hidden.has(id)) hidden.delete(id);
    else hidden.add(id);
    onUpdate({ hiddenButtons: Array.from(hidden) });
  };

  const handleSavePreset = (e: React.FormEvent) => {
    e.preventDefault();
    const label = presetName.trim();
    if (!label) return;
    const nextPreset: MusicPreset = {
      id: createId('mpreset'),
      name: label,
      builtIn: false,
      config: extractPresetSnapshot(settings),
    };
    onUpdate({ customPresets: [...settings.customPresets, nextPreset] });
    setPresetName('');
  };

  const handleDeletePreset = (id: string) => {
    onUpdate({ customPresets: settings.customPresets.filter((p) => p.id !== id) });
  };

  const allPresets = [...BUILTIN_MUSIC_PRESETS, ...settings.customPresets];

  return (
    <div
      className={
        standalone
          ? 'flex w-full min-w-0 flex-col space-y-4'
          : 'flex max-h-80 w-full flex-col overflow-hidden border-b'
      }
      style={{ borderColor: palette.border, color: palette.text }}
      role="region"
      aria-label="Music player customization settings"
    >
      {/* Header */}
      <div
        className={`flex shrink-0 items-center justify-between gap-2 ${
          standalone ? 'pb-1' : 'border-b px-3 py-2'
        }`}
        style={{ borderColor: palette.border }}
      >
        <div className="flex items-center gap-1.5 text-xs font-semibold">
          <SlidersHorizontal className="h-3.5 w-3.5" style={{ color: palette.accent }} aria-hidden="true" />
          <span>{standalone ? 'Music & Lyrics Studio' : 'Customize Player'}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onReset}
            className="inline-flex min-h-[30px] items-center gap-1 rounded-md border px-2.5 text-[11px] font-medium cursor-pointer"
            style={{ borderColor: palette.border, color: palette.muted }}
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            Reset defaults
          </button>
          {!standalone && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close player settings"
              className="flex min-h-[28px] min-w-[28px] items-center justify-center rounded-md cursor-pointer"
              style={{ color: palette.muted }}
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Scrollable controls */}
      <div
        className={
          standalone
            ? 'space-y-4 text-xs'
            : 'min-h-0 flex-1 space-y-3.5 overflow-y-auto px-3 py-3 text-xs'
        }
      >
        {/* Master Enable Toggle */}
        <label
          className="flex min-h-[44px] items-center justify-between gap-3 rounded-[var(--nx-radius)] border px-3 py-2 cursor-pointer"
          style={{ borderColor: palette.border, backgroundColor: 'rgba(128,128,128,0.06)' }}
        >
          <div>
            <div className="text-xs font-semibold" style={{ color: palette.text }}>
              Show Music &amp; Lyrics player bar
            </div>
            <div className="text-[11px]" style={{ color: palette.muted }}>
              Stacks above the Home bottom tray and on-screen keyboard automatically.
            </div>
          </div>
          <input
            type="checkbox"
            checked={settings.enabled}
            onChange={(e) => onUpdate({ enabled: e.target.checked })}
            className="h-4 w-4 shrink-0 accent-[var(--nx-accent)] cursor-pointer"
          />
        </label>

        {/* Live Mini Preview */}
        <div
          className="relative overflow-hidden border p-2.5"
          style={{
            borderColor: palette.border,
            borderRadius: `${settings.cornerRadius}px`,
            backgroundColor: palette.bg,
            opacity: settings.opacity / 100,
          }}
          aria-label="Live player style preview"
        >
          {settings.progressStyle === 'full-bar' && (
            <div
              className="pointer-events-none absolute inset-y-0 left-0 w-2/5"
              style={{ backgroundColor: `color-mix(in srgb, ${palette.progress} 24%, transparent)` }}
            />
          )}
          {settings.progressStyle === 'top-hairline' && (
            <div className="pointer-events-none absolute inset-x-0 top-0 h-[3px]" style={{ backgroundColor: palette.border }}>
              <div className="h-full w-2/5" style={{ backgroundColor: palette.progress }} />
            </div>
          )}
          <div className="relative flex items-center gap-2">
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
              {settings.barLyricsMode === 'current-next' ? (
                <>
                  <div className="truncate text-[11px] font-semibold" style={{ color: palette.accent }}>
                    ♪ Soft rain falls across the late night
                  </div>
                  <div className="truncate text-[10px]" style={{ color: palette.muted }}>
                    Warm chords echo under dim streetlamps
                  </div>
                </>
              ) : settings.barLyricsMode === 'replace-artist' ? (
                <>
                  <div className="truncate text-[11px] font-semibold" style={{ color: palette.text }}>
                    Midnight Rain
                  </div>
                  <div className="truncate text-[10px] font-medium" style={{ color: palette.accent }}>
                    ♪ Soft rain falls across the late night
                  </div>
                </>
              ) : settings.barLyricsMode === 'together' ? (
                <>
                  <div className="truncate text-[11px] font-semibold" style={{ color: palette.text }}>
                    Midnight Rain · <span className="font-normal" style={{ color: palette.muted }}>Lo-Fi Studio</span>
                  </div>
                  <div className="truncate text-[10px] font-medium" style={{ color: palette.accent }}>
                    ♪ Soft rain falls across the late night
                  </div>
                </>
              ) : settings.barLyricsMode === 'lyrics-only-1line' ? (
                <div className="truncate text-[11px] font-medium" style={{ color: palette.accent }}>
                  ♪ Soft rain falls across the late night
                </div>
              ) : (
                <>
                  <div className="truncate text-[11px] font-semibold" style={{ color: palette.text }}>
                    Midnight Rain
                  </div>
                  <div className="truncate text-[10px]" style={{ color: palette.muted }}>
                    Lo-Fi Studio {settings.progressStyle === 'full-bar' ? '· Full-bar scrub' : ''}
                  </div>
                </>
              )}
            </div>
            <div
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full"
              style={{ backgroundColor: palette.accent, color: '#0f1117' }}
            >
              <Play className="h-3 w-3" aria-hidden="true" />
            </div>
          </div>
          {settings.progressStyle === 'slider' && (
            <div className="relative mt-2 h-1 w-full overflow-hidden rounded-full" style={{ backgroundColor: palette.border }}>
              <div className="h-full w-2/5 rounded-full" style={{ backgroundColor: palette.progress }} />
            </div>
          )}
          {settings.progressStyle === 'segmented' && (
            <div className="relative mt-2 flex items-center gap-0.5">
              {Array.from({ length: 16 }).map((_, i) => (
                <span
                  key={i}
                  className="h-1.5 flex-1 rounded-sm"
                  style={{ backgroundColor: i < 7 ? palette.progress : palette.border }}
                />
              ))}
            </div>
          )}
          {(settings.progressStyle === 'bottom-hairline' || settings.progressStyle === 'glow-edge') && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px]" style={{ backgroundColor: palette.border }}>
              <div
                className="h-full w-2/5"
                style={{
                  backgroundColor: palette.progress,
                  boxShadow: settings.progressStyle === 'glow-edge' ? `0 0 8px ${palette.progress}` : undefined,
                }}
              />
            </div>
          )}
          {settings.showTime && (
            <div className="relative mt-1 flex justify-between font-mono text-[9px] tabular-nums" style={{ color: palette.muted }}>
              <span>1:12</span>
              <span>3:04</span>
            </div>
          )}
        </div>

        {/* Presets Studio */}
        <div className="space-y-2">
          <div className="text-[11px] font-semibold" style={{ color: palette.muted }}>
            Presets
          </div>
          <div className="flex flex-wrap gap-1.5">
            {allPresets.map((preset) => (
              <div key={preset.id} className="inline-flex items-center overflow-hidden rounded-md border" style={{ borderColor: palette.border }}>
                <button
                  type="button"
                  onClick={() => onUpdate({ ...preset.config })}
                  className="min-h-[30px] px-2.5 text-[11px] font-medium cursor-pointer hover:bg-white/5"
                  style={{ color: palette.text }}
                >
                  {preset.name}
                </button>
                {!preset.builtIn && (
                  <button
                    type="button"
                    onClick={() => handleDeletePreset(preset.id)}
                    aria-label={`Delete preset ${preset.name}`}
                    className="flex min-h-[30px] min-w-[26px] items-center justify-center border-l text-red-400/80 hover:text-red-400 cursor-pointer"
                    style={{ borderColor: palette.border }}
                  >
                    <Trash2 className="h-3 w-3" aria-hidden="true" />
                  </button>
                )}
              </div>
            ))}
          </div>
          <form onSubmit={handleSavePreset} className="flex gap-1.5">
            <input
              type="text"
              value={presetName}
              onChange={(e) => setPresetName(e.target.value)}
              placeholder="Save current look as preset…"
              aria-label="New preset name"
              className="min-h-[34px] min-w-0 flex-1 rounded-md border px-2.5 text-xs outline-none"
              style={{ borderColor: palette.border, backgroundColor: 'rgba(128,128,128,0.08)', color: palette.text }}
            />
            <button
              type="submit"
              className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-md px-3 text-xs font-medium cursor-pointer"
              style={{ backgroundColor: palette.accent, color: '#0f1117' }}
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Save
            </button>
          </form>
        </div>

        {/* Progress Bar Styles */}
        <div className="space-y-1.5">
          <div className="text-[11px] font-semibold" style={{ color: palette.muted }}>
            Progress bar style
          </div>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
            {MUSIC_PROGRESS_STYLE_META.map((opt) => {
              const active = settings.progressStyle === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onUpdate({ progressStyle: opt.id })}
                  className="min-h-[44px] rounded-md border px-2.5 py-1.5 text-left cursor-pointer"
                  style={{
                    borderColor: active ? palette.accent : palette.border,
                    color: active ? palette.accent : palette.text,
                    backgroundColor: active ? `color-mix(in srgb, ${palette.accent} 12%, transparent)` : 'transparent',
                  }}
                >
                  <div className="text-[11px] font-semibold">{opt.label}</div>
                  <div className="line-clamp-1 text-[10px]" style={{ color: palette.muted }}>
                    {opt.desc}
                  </div>
                </button>
              );
            })}
          </div>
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

        {/* Button Alignment + Order + Show/Hide */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-semibold" style={{ color: palette.muted }}>
              Buttons &amp; placement
            </span>
            <div className="flex gap-1">
              {(['left', 'center', 'right', 'split'] as MusicButtonAlign[]).map((align) => (
                <button
                  key={align}
                  type="button"
                  aria-pressed={settings.buttonAlign === align}
                  onClick={() => onUpdate({ buttonAlign: align })}
                  className="rounded border px-2 py-0.5 text-[10px] capitalize cursor-pointer"
                  style={{
                    borderColor: settings.buttonAlign === align ? palette.accent : palette.border,
                    color: settings.buttonAlign === align ? palette.accent : palette.muted,
                  }}
                >
                  {align}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            {(
              [
                { key: 'showAlbumArt', label: 'Album art' },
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

          <ul className="divide-y rounded-md border" style={{ borderColor: palette.border }}>
            {settings.buttonOrder.map((btnId: MusicControlButtonId, idx) => {
              const hidden = settings.hiddenButtons.includes(btnId);
              return (
                <li
                  key={btnId}
                  className="flex items-center justify-between gap-2 px-2.5 py-1 text-[11px]"
                  style={{ borderColor: palette.border, opacity: hidden ? 0.52 : 1 }}
                >
                  <span>{MUSIC_BUTTON_LABELS[btnId]}</span>
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => toggleButtonHidden(btnId)}
                      aria-label={`${hidden ? 'Show' : 'Hide'} ${MUSIC_BUTTON_LABELS[btnId]}`}
                      className="flex h-7 w-7 items-center justify-center rounded cursor-pointer"
                      style={{ color: hidden ? palette.muted : palette.accent }}
                    >
                      {hidden ? <EyeOff className="h-3.5 w-3.5" aria-hidden="true" /> : <Eye className="h-3.5 w-3.5" aria-hidden="true" />}
                    </button>
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveButton(idx, -1)}
                      aria-label={`Move ${MUSIC_BUTTON_LABELS[btnId]} up`}
                      className="flex h-7 w-7 items-center justify-center rounded cursor-pointer disabled:opacity-30"
                      style={{ color: palette.muted }}
                    >
                      <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === settings.buttonOrder.length - 1}
                      onClick={() => moveButton(idx, 1)}
                      aria-label={`Move ${MUSIC_BUTTON_LABELS[btnId]} down`}
                      className="flex h-7 w-7 items-center justify-center rounded cursor-pointer disabled:opacity-30"
                      style={{ color: palette.muted }}
                    >
                      <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        {/* Swipe Gestures */}
        <div className="space-y-2 border-t pt-3" style={{ borderColor: palette.border }}>
          <label className="flex items-center justify-between gap-2 text-[11px] font-semibold cursor-pointer">
            <span>Swipe gestures on music bar</span>
            <input
              type="checkbox"
              checked={settings.gestures.enabled}
              onChange={(e) => onUpdate({ gestures: { ...settings.gestures, enabled: e.target.checked } })}
              className="accent-[var(--nx-accent)] cursor-pointer"
            />
          </label>
          {settings.gestures.enabled && (
            <div className="space-y-2">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {(
                  [
                    { key: 'swipeRight', label: 'Swipe right' },
                    { key: 'swipeLeft', label: 'Swipe left' },
                    { key: 'swipeDown', label: 'Swipe down' },
                    { key: 'swipeUp', label: 'Swipe up' },
                  ] as const
                ).map(({ key, label }) => (
                  <label key={key} className="block space-y-0.5 text-[10px]">
                    <span style={{ color: palette.muted }}>{label}</span>
                    <select
                      value={settings.gestures[key]}
                      onChange={(e) =>
                        onUpdate({
                          gestures: {
                            ...settings.gestures,
                            [key]: e.target.value as MusicGestureActionId,
                          },
                        })
                      }
                      className="min-h-[32px] w-full rounded-md border px-2 text-[11px]"
                      style={{ borderColor: palette.border, backgroundColor: palette.bg, color: palette.text }}
                    >
                      {GESTURE_ACTIONS.map(([id, text]) => (
                        <option key={id} value={id}>
                          {text}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
              <div className="space-y-1">
                <div className="text-[10px]" style={{ color: palette.muted }}>
                  Where swipe gestures work
                </div>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                  {MUSIC_GESTURE_SURFACE_META.map((opt) => {
                    const active = (settings.gestures.gestureSurface ?? 'non-slider') === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() =>
                          onUpdate({
                            gestures: {
                              ...settings.gestures,
                              gestureSurface: opt.id as MusicGestureSurface,
                            },
                          })
                        }
                        className="min-h-[40px] rounded-md border px-2 py-1 text-left cursor-pointer"
                        style={{
                          borderColor: active ? palette.accent : palette.border,
                          color: active ? palette.accent : palette.text,
                          backgroundColor: active
                            ? `color-mix(in srgb, ${palette.accent} 10%, transparent)`
                            : 'transparent',
                        }}
                      >
                        <div className="text-[11px] font-semibold">{opt.label}</div>
                        <div className="text-[9px]" style={{ color: palette.muted }}>
                          {opt.desc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
              <label className="block">
                <span className="flex justify-between text-[10px] tabular-nums" style={{ color: palette.muted }}>
                  <span>Gesture sensitivity</span>
                  <span>
                    {settings.gestures.sensitivity < 0.8
                      ? 'Gentle'
                      : settings.gestures.sensitivity > 1.2
                        ? 'Firm'
                        : 'Balanced'}
                  </span>
                </span>
                <input
                  type="range"
                  min={0.4}
                  max={1.6}
                  step={0.1}
                  value={settings.gestures.sensitivity}
                  onChange={(e) =>
                    onUpdate({ gestures: { ...settings.gestures, sensitivity: Number(e.target.value) } })
                  }
                  className="mt-1 w-full accent-[var(--nx-accent)] cursor-pointer"
                />
              </label>
            </div>
          )}
        </div>

        {/* Inline Lyrics Beside Album Art */}
        <div className="space-y-1.5 border-t pt-3" style={{ borderColor: palette.border }}>
          <div className="text-[11px] font-semibold" style={{ color: palette.muted }}>
            Inline lyrics beside album art
          </div>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
            {MUSIC_BAR_LYRICS_MODE_META.map((opt) => {
              const active = settings.barLyricsMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onUpdate({ barLyricsMode: opt.id as MusicBarLyricsMode })}
                  className="min-h-[42px] rounded-md border px-2 py-1 text-left cursor-pointer"
                  style={{
                    borderColor: active ? palette.accent : palette.border,
                    color: active ? palette.accent : palette.text,
                    backgroundColor: active
                      ? `color-mix(in srgb, ${palette.accent} 10%, transparent)`
                      : 'transparent',
                  }}
                >
                  <div className="text-[11px] font-semibold">{opt.label}</div>
                  <div className="line-clamp-1 text-[9px]" style={{ color: palette.muted }}>
                    {opt.desc}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Lyrics Styling & Embedded Reader */}
        <div className="space-y-2 border-t pt-3" style={{ borderColor: palette.border }}>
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
          <label className="flex items-center gap-2 text-[11px] cursor-pointer">
            <input
              type="checkbox"
              checked={settings.autoReadEmbeddedLyrics}
              onChange={(e) => onUpdate({ autoReadEmbeddedLyrics: e.target.checked })}
              className="accent-[var(--nx-accent)] cursor-pointer"
            />
            <span>Auto-read embedded lyrics (MP3 ID3, M4A ©lyr, FLAC/OGG)</span>
          </label>
        </div>

        {/* Placement & Visibility Scope */}
        <div className="space-y-2 border-t pt-3" style={{ borderColor: palette.border }}>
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

        {/* Media Control Source (In-app vs External Android Media Bridge) */}
        <div className="space-y-2 border-t pt-3" style={{ borderColor: palette.border }}>
          <div className="text-[11px] font-semibold" style={{ color: palette.muted }}>
            Media control source
          </div>
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {(
              [
                {
                  id: 'in-app',
                  label: 'In-app player (Web & PWA)',
                  desc: 'Local files, folders, lyrics & Media Session',
                },
                {
                  id: 'external-android',
                  label: 'External Android Bridge',
                  desc: 'Control Spotify / YouTube in Android build',
                },
              ] as { id: MusicMediaSource; label: string; desc: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={settings.mediaSource === opt.id}
                onClick={() => onUpdate({ mediaSource: opt.id })}
                className="min-h-[48px] rounded-md border px-2.5 py-1.5 text-left cursor-pointer"
                style={{
                  borderColor: settings.mediaSource === opt.id ? palette.accent : palette.border,
                  color: settings.mediaSource === opt.id ? palette.accent : palette.text,
                  backgroundColor: settings.mediaSource === opt.id ? `color-mix(in srgb, ${palette.accent} 10%, transparent)` : 'transparent',
                }}
              >
                <div className="text-[11px] font-semibold">{opt.label}</div>
                <div className="text-[10px]" style={{ color: palette.muted }}>
                  {opt.desc}
                </div>
              </button>
            ))}
          </div>
          {settings.mediaSource === 'external-android' && (
            <div className="space-y-2 rounded-md border px-2.5 py-2 text-[11px] leading-relaxed" style={{ borderColor: palette.border, color: palette.muted }}>
              <p>
                {bridgeReady
                  ? notifAccessGranted === false
                    ? 'Android External Media plugin is active. Grant Notification Access so TUKRO can read and control Spotify, YouTube, or other music apps.'
                    : 'Native Android Media Bridge is active. Background app controls are ready.'
                  : 'Standard web browsers block controlling other apps’ music (OS sandbox). Install the native Android APK build to control Spotify, YouTube, or other apps directly.'}
              </p>
              {isNative && bridgeReady && (
                <button
                  type="button"
                  onClick={() => void getExternalMediaBridge()?.openSettings?.()}
                  className="inline-flex min-h-[34px] items-center rounded-md border px-3 text-[11px] font-medium cursor-pointer"
                  style={{
                    borderColor: palette.accent,
                    color: palette.accent,
                    backgroundColor: `color-mix(in srgb, ${palette.accent} 10%, transparent)`,
                  }}
                >
                  {notifAccessGranted ? 'Manage Notification Access' : 'Grant Notification Access'}
                </button>
              )}
            </div>
          )}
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
              <span>Copy browser files into app cache (off = direct storage)</span>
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
            <span>Enable optional streaming URLs &amp; LRCLIB lyrics lookup</span>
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
