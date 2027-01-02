import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Play,
  RotateCcw,
  Sliders,
  Sparkles,
} from 'lucide-react';
import type {
  AnimationEasing,
  AnimationPresetStyle,
  AnimationSpeed,
  AppSettings,
  HapticStrength,
  MorphStrength,
  OpeningAnimationConfig,
  OpeningAnimationStyle,
  ScrollAnimationConfig,
  ScrollAnimationStyle,
} from '../types/settings';
import {
  DEFAULT_MORPHING_CONFIG,
  DEFAULT_OPENING_ANIMATION,
  DEFAULT_SCROLL_ANIMATION,
} from '../storage/defaults';
import { configureHaptics, triggerHaptic } from '../ui/utils';
import { OpeningAnimationOverlay } from './OpeningAnimationOverlay';
import { TukroLogo } from '../ui/TukroLogo';

interface AnimationStudioProps {
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => Promise<void>;
}

const OPENING_STYLES: { id: OpeningAnimationStyle; label: string; desc: string }[] = [
  { id: 'morph-icon', label: 'Morph to Icon', desc: 'Organic shape settles into monogram' },
  { id: 'letter-bloom', label: 'Letter Bloom', desc: 'Elastic T-U-K-R-O stagger' },
  { id: 'glass-ripple', label: 'Glass Ripple', desc: 'Radial wave with soft wordmark' },
  { id: 'zoom-wipe', label: 'Zoom Wipe', desc: 'Crisp editorial zoom reveal' },
  { id: 'none', label: 'Off', desc: 'Open Home instantaneously' },
];

const SPEED_MULTIPLIER_PRESETS = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5];

const EASING_OPTIONS: { id: AnimationEasing; label: string; desc: string }[] = [
  { id: 'gentle-spring', label: 'Gentle Spring', desc: 'Balanced smooth settle' },
  { id: 'spring', label: 'Spring', desc: 'Playful overshoot bounce' },
  { id: 'elastic', label: 'Elastic', desc: 'Expressive snap & rebound' },
  { id: 'smooth', label: 'Smooth', desc: 'Fluid silk deceleration' },
  { id: 'snappy', label: 'Snappy', desc: 'Fast tactile response' },
  { id: 'ease-out', label: 'Ease Out', desc: 'Classic calm settle' },
  { id: 'decelerate', label: 'Decelerate', desc: 'Gentle brake to stop' },
  { id: 'linear', label: 'Linear', desc: 'Uniform constant motion' },
];

const MORPH_STRENGTHS: { id: MorphStrength; label: string; desc: string }[] = [
  { id: 'off', label: 'Off', desc: 'Static instant swaps' },
  { id: 'subtle', label: 'Subtle', desc: 'Light radius & lift' },
  { id: 'fluid', label: 'Fluid', desc: 'Balanced spring morph' },
  { id: 'expressive', label: 'Expressive', desc: 'Bold elastic expansion' },
];

const PAGE_TRANSITION_STYLES: { id: AnimationPresetStyle; label: string; desc: string }[] = [
  { id: 'fade-lift', label: 'Fade & Lift', desc: 'Crisp upward settle' },
  { id: 'scale-pop', label: 'Scale & Pop', desc: 'Centered zoom bloom' },
  { id: 'slide-up', label: 'Slide Up', desc: 'Pronounced travel' },
  { id: 'spring-bounce', label: 'Spring Bounce', desc: 'Elastic overshoot' },
  { id: 'blur-in', label: 'Blur Dissolve', desc: 'Soft optical focus' },
  { id: 'glide-left', label: 'Glide Lateral', desc: 'Sleek side slide' },
  { id: 'flip-in', label: 'Editorial Tilt', desc: '3D perspective lift' },
  { id: 'zoom-fade', label: 'Zoom Fade', desc: 'Subtle depth pull-in' },
  { id: 'slide-down', label: 'Drop Curtain', desc: 'Calm top-down reveal' },
  { id: 'ribbon-sweep', label: 'Ribbon Sweep', desc: 'Clean clip-path wipe' },
  { id: 'drift-up', label: 'Soft Drift', desc: 'Whisper-gentle rise' },
  { id: 'gentle', label: 'Gentle Fade', desc: 'Opacity dissolve' },
  { id: 'none', label: 'Off', desc: 'Instant snaps' },
];

const SCROLL_STYLES: { id: ScrollAnimationStyle; label: string; desc: string }[] = [
  { id: 'none', label: 'Off', desc: 'Instant static scrolling' },
  { id: 'fade-rise', label: 'Fade & Rise', desc: 'Gentle upward reveal' },
  { id: 'scale-reveal', label: 'Scale Reveal', desc: 'Subtle zoom settle' },
  { id: 'glide-sides', label: 'Side Glide', desc: 'Alternating lateral entry' },
  { id: 'editorial-tilt', label: 'Editorial Tilt', desc: 'Subtle 3D tilt unfold' },
  { id: 'parallax-drift', label: 'Parallax Drift', desc: 'Continuous scroll depth' },
  { id: 'card-stack', label: 'Deck Stack', desc: 'Layered rising deck' },
  { id: 'bounce-settle', label: 'Spring Settle', desc: 'Elastic arrival bounce' },
  { id: 'blur-soft', label: 'Soft Focus', desc: 'Optical blur dissolve' },
  { id: 'focus-dim', label: 'Spotlight Focus', desc: 'Highlight center cards' },
  { id: 'slide-up-skew', label: 'Kinetic Skew', desc: 'Angled dynamic entry' },
  { id: 'zoom-out-settle', label: 'Pull-Back', desc: 'Calm zoom-out settle' },
  { id: 'horizon-wipe', label: 'Horizon Wipe', desc: 'Clip-path veil reveal' },
  { id: 'flip-card', label: 'Page Flip', desc: 'Gentle Y-axis unfold' },
];

export const AnimationStudio: React.FC<AnimationStudioProps> = ({
  settings,
  onUpdateSettings,
}) => {
  const [activeTab, setActiveTab] = useState<'opening' | 'speed' | 'morphing' | 'transitions'>('opening');
  const [replayOpeningKey, setReplayOpeningKey] = useState<number | null>(null);
  const [previewKey, setPreviewKey] = useState(0);
  const [demoCardExpanded, setDemoCardExpanded] = useState(false);
  const [demoToolbarExpanded, setDemoToolbarExpanded] = useState(false);

  const morphing = settings.morphing ?? DEFAULT_MORPHING_CONFIG;
  const opening = settings.openingAnimation ?? DEFAULT_OPENING_ANIMATION;
  const scrollAnim = settings.scrollAnimation ?? DEFAULT_SCROLL_ANIMATION;
  const speedMult = settings.animation.speedMultiplier ?? 1;

  const updateOpening = (patch: Partial<OpeningAnimationConfig>) => {
    void onUpdateSettings({
      openingAnimation: { ...opening, ...patch },
    });
  };

  const updateMorph = (patch: Partial<typeof morphing>) => {
    void onUpdateSettings({
      morphing: { ...morphing, ...patch },
    });
  };

  const updateAnim = (patch: Partial<AppSettings['animation']>) => {
    void onUpdateSettings({
      animation: { ...settings.animation, ...patch },
    });
    setPreviewKey((k) => k + 1);
  };

  const updateScroll = (patch: Partial<ScrollAnimationConfig>) => {
    void onUpdateSettings({
      scrollAnimation: { ...scrollAnim, ...patch },
    });
  };

  const cardSurface = 'nx-surface-card rounded-[var(--nx-radius)] p-4 sm:p-5';
  const tileBtn = (active: boolean) =>
    `nx-press min-h-[48px] rounded-[var(--nx-radius)] border px-3 py-2 text-left transition-colors cursor-pointer ${
      active
        ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)] ring-1 ring-[var(--nx-accent)]'
        : 'border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)] hover:border-[var(--nx-text-muted)]'
    }`;

  return (
    <div className="space-y-6">
      {replayOpeningKey !== null && (
        <OpeningAnimationOverlay
          key={replayOpeningKey}
          config={{
            ...opening,
            style: opening.style === 'none' ? 'morph-icon' : opening.style,
          }}
          performanceMode={false}
          label="Previewing opening animation"
          onComplete={() => setReplayOpeningKey(null)}
        />
      )}

      {/* Compact Live Motion Preview Strip */}
      <div className="nx-surface-card flex flex-wrap items-center justify-between gap-3 rounded-[var(--nx-radius)] p-3.5">
        <div key={`strip-${previewKey}`} className="nx-view-enter flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={() => {
              triggerHaptic('tick');
              setDemoCardExpanded((v) => !v);
            }}
            aria-label="Toggle morph preview"
            className={`nx-morph-card nx-press flex h-10 shrink-0 items-center gap-2 border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 cursor-pointer ${
              demoCardExpanded ? 'rounded-[var(--nx-radius)]' : 'rounded-full'
            }`}
          >
            <TukroLogo size={20} className="shrink-0" />
            <span className="text-xs font-semibold text-[var(--nx-text)] whitespace-nowrap">
              {demoCardExpanded ? 'Expanded sheet' : 'Tap to morph'}
            </span>
          </button>
          <div className="hidden sm:block min-w-0">
            <div className="truncate text-xs font-semibold text-[var(--nx-text)] tabular-nums">
              {speedMult.toFixed(2)}× speed · {opening.style === 'none' ? 'Splash off' : opening.style}
            </div>
            <div className="truncate text-[11px] text-[var(--nx-text-muted)]">
              Morph: {morphing.cardMorph ?? 'fluid'} · Page: {settings.animation.style}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPreviewKey((k) => k + 1)}
            className="nx-press inline-flex min-h-[36px] items-center gap-1 rounded-[calc(var(--nx-radius)-3px)] border border-[var(--nx-border)] bg-[var(--nx-bg)] px-2.5 text-xs font-medium text-[var(--nx-text)] cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5 text-[var(--nx-accent)]" aria-hidden="true" />
            <span>Replay</span>
          </button>
          <button
            type="button"
            onClick={() => {
              triggerHaptic('tap');
              setReplayOpeningKey((k) => (k ?? 0) + 1);
            }}
            className="nx-press inline-flex min-h-[36px] items-center gap-1 rounded-[calc(var(--nx-radius)-3px)] bg-[var(--nx-accent)] px-3 text-xs font-semibold text-[var(--nx-accent-contrast)] cursor-pointer whitespace-nowrap"
          >
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Test splash</span>
          </button>
        </div>
      </div>

      {/* Two-column layout on desktop: Controls left, compact interactive sandbox right */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        <div className="space-y-4">
          {/* Sub-tab navigation */}
          <div
            role="tablist"
            aria-label="Animation studio sections"
            className="nx-scroll-x flex items-center gap-1 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface)] p-1"
          >
            {(
              [
                { id: 'opening', label: 'Opening' },
                { id: 'speed', label: 'Speed & Springs' },
                { id: 'morphing', label: 'Morphing' },
                { id: 'transitions', label: 'Transitions & Motion' },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    triggerHaptic('tick');
                    setActiveTab(tab.id);
                  }}
                  className={`nx-press flex min-h-[40px] flex-1 shrink-0 items-center justify-center rounded-[calc(var(--nx-radius)-3px)] px-3 text-xs font-semibold whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[var(--nx-accent)] text-[var(--nx-accent-contrast)]'
                      : 'text-[var(--nx-text-muted)] hover:text-[var(--nx-text)]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* 1. Opening Animation */}
          {activeTab === 'opening' && (
          <section key="anim-opening" role="tabpanel" className={`${cardSurface} nx-tab-enter space-y-4`} aria-label="Opening animation">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-[var(--nx-text)]">Opening animation</h3>
                <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
                  Pick how TUKRO greets you when launching the app.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('tap');
                  setReplayOpeningKey((k) => (k ?? 0) + 1);
                }}
                className="nx-press inline-flex min-h-[44px] items-center gap-2 rounded-[var(--nx-radius)] bg-[var(--nx-accent)] px-4 text-xs font-semibold text-[var(--nx-accent-contrast)] whitespace-nowrap cursor-pointer"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                Replay opening
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {OPENING_STYLES.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={opening.style === opt.id}
                  onClick={() => updateOpening({ style: opt.id })}
                  className={tileBtn(opening.style === opt.id)}
                >
                  <div className="text-xs font-semibold">{opt.label}</div>
                  <div className="mt-0.5 line-clamp-1 text-[11px] text-[var(--nx-text-muted)]">
                    {opt.desc}
                  </div>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-4 border-t border-[var(--nx-border)] pt-4 sm:grid-cols-2">
              <label className="block">
                <span className="flex items-center justify-between text-xs text-[var(--nx-text-muted)] tabular-nums">
                  <span>Opening speed</span>
                  <span className="font-mono text-[var(--nx-text)]">
                    {opening.speedMultiplier.toFixed(2)}×
                  </span>
                </span>
                <input
                  type="range"
                  min={0.5}
                  max={2.0}
                  step={0.05}
                  value={opening.speedMultiplier}
                  onChange={(e) => updateOpening({ speedMultiplier: Number(e.target.value) })}
                  className="mt-2 w-full accent-[var(--nx-accent)]"
                />
              </label>

              <label className="block">
                <span className="text-xs text-[var(--nx-text-muted)]">When to play</span>
                <select
                  value={opening.frequency}
                  onChange={(e) =>
                    updateOpening({
                      frequency: e.target.value as OpeningAnimationConfig['frequency'],
                    })
                  }
                  className="mt-1.5 w-full min-h-[44px] rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-sm text-[var(--nx-text)]"
                >
                  <option value="per-session">Once per session</option>
                  <option value="every-open">Every app open</option>
                </select>
              </label>
            </div>

            <label className="inline-flex min-h-[44px] items-center gap-2.5 text-sm text-[var(--nx-text)] cursor-pointer">
              <input
                type="checkbox"
                checked={opening.showWordmark}
                onChange={(e) => updateOpening({ showWordmark: e.target.checked })}
                className="h-4 w-4 accent-[var(--nx-accent)] cursor-pointer"
              />
              <span>Show TUKRO wordmark beneath icon</span>
            </label>
          </section>
          )}

          {/* 2. Global Speed Multiplier & Spring Curves */}
          {activeTab === 'speed' && (
          <section key="anim-speed" role="tabpanel" className={`${cardSurface} nx-tab-enter space-y-4`} aria-label="Global speed and spring curves">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-semibold text-[var(--nx-text)]">
                <Sliders className="h-4 w-4 text-[var(--nx-text-muted)]" aria-hidden="true" />
                Speed multiplier &amp; spring curves
              </h3>
              <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
                Scale every transition faster or slower with one master multiplier.
              </p>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs text-[var(--nx-text-muted)] tabular-nums">
                <span>Global speed multiplier</span>
                <span className="font-mono font-semibold text-[var(--nx-text)]">
                  {speedMult.toFixed(2)}×
                </span>
              </div>
              <input
                type="range"
                min={0.5}
                max={2.5}
                step={0.05}
                value={speedMult}
                onChange={(e) => updateAnim({ speedMultiplier: Number(e.target.value) })}
                className="w-full accent-[var(--nx-accent)]"
              />
              <div className="flex flex-wrap gap-1.5">
                {SPEED_MULTIPLIER_PRESETS.map((val) => {
                  const active = Math.abs(speedMult - val) < 0.01;
                  return (
                    <button
                      key={val}
                      type="button"
                      aria-pressed={active}
                      onClick={() => updateAnim({ speedMultiplier: val })}
                      className={`nx-press min-h-[38px] rounded-md border px-2.5 text-xs font-medium tabular-nums cursor-pointer ${
                        active
                          ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                          : 'border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text-muted)] hover:text-[var(--nx-text)]'
                      }`}
                    >
                      {val}×
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="text-xs text-[var(--nx-text-muted)]">Base duration preset</span>
                <select
                  value={settings.animation.speed}
                  onChange={(e) =>
                    updateAnim({
                      speed: e.target.value as AnimationSpeed,
                      customDurationMs: undefined,
                    })
                  }
                  className="mt-1.5 w-full min-h-[44px] rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3 text-sm text-[var(--nx-text)]"
                >
                  <option value="ultra-slow">Ultra slow (600ms)</option>
                  <option value="slow">Slow (420ms)</option>
                  <option value="normal">Normal (260ms)</option>
                  <option value="fast">Fast (150ms)</option>
                  <option value="snappiest">Snappiest (95ms)</option>
                  <option value="off">Off (0ms)</option>
                </select>
              </label>

              <label className="block">
                <span className="flex items-center justify-between text-xs text-[var(--nx-text-muted)] tabular-nums">
                  <span>Custom duration override</span>
                  <span className="font-mono text-[var(--nx-text)]">
                    {settings.animation.customDurationMs
                      ? `${settings.animation.customDurationMs}ms`
                      : 'Preset'}
                  </span>
                </span>
                <input
                  type="range"
                  min={80}
                  max={700}
                  step={10}
                  value={settings.animation.customDurationMs ?? 260}
                  onChange={(e) => updateAnim({ customDurationMs: Number(e.target.value) })}
                  className="mt-3 w-full accent-[var(--nx-accent)]"
                />
              </label>
            </div>

            <div>
              <span className="block text-xs font-medium text-[var(--nx-text-muted)]">
                Spring &amp; easing curve
              </span>
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {EASING_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={settings.animation.easing === opt.id}
                    onClick={() => updateAnim({ easing: opt.id })}
                    className={tileBtn(settings.animation.easing === opt.id)}
                  >
                    <div className="text-xs font-semibold truncate">{opt.label}</div>
                    <div className="mt-0.5 line-clamp-1 text-[10px] text-[var(--nx-text-muted)]">
                      {opt.desc}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </section>
          )}

          {/* 3. Morphing Transitions */}
          {activeTab === 'morphing' && (
          <section key="anim-morphing" role="tabpanel" className={`${cardSurface} nx-tab-enter space-y-5`} aria-label="Morphing transitions">
            <div>
              <h3 className="text-sm font-semibold text-[var(--nx-text)]">Morphing transitions</h3>
              <p className="mt-0.5 text-xs text-[var(--nx-text-muted)]">
                Tune fluid shape, radius, and expansion feel across cards and toolbars.
              </p>
            </div>

            <div>
              <span className="block text-xs font-medium text-[var(--nx-text-muted)]">
                Card morphing
              </span>
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {MORPH_STRENGTHS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={morphing.cardMorph === opt.id}
                    onClick={() => {
                      updateMorph({ cardMorph: opt.id });
                      setDemoCardExpanded((v) => !v);
                    }}
                    className={tileBtn(morphing.cardMorph === opt.id)}
                  >
                    <div className="text-xs font-semibold">{opt.label}</div>
                    <div className="mt-0.5 line-clamp-1 text-[10px] text-[var(--nx-text-muted)]">
                      {opt.desc}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-xs font-medium text-[var(--nx-text-muted)]">
                Toolbar morphing
              </span>
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {MORPH_STRENGTHS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={morphing.toolbarMorph === opt.id}
                    onClick={() => {
                      updateMorph({ toolbarMorph: opt.id });
                      setDemoToolbarExpanded((v) => !v);
                    }}
                    className={tileBtn(morphing.toolbarMorph === opt.id)}
                  >
                    <div className="text-xs font-semibold">{opt.label}</div>
                    <div className="mt-0.5 line-clamp-1 text-[10px] text-[var(--nx-text-muted)]">
                      {opt.desc}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <label className="inline-flex min-h-[44px] items-center gap-2.5 text-sm text-[var(--nx-text)] cursor-pointer">
              <input
                type="checkbox"
                checked={morphing.cornerMorph}
                onChange={(e) => updateMorph({ cornerMorph: e.target.checked })}
                className="h-4 w-4 accent-[var(--nx-accent)] cursor-pointer"
              />
              <span>Morph corner radius smoothly during press &amp; expansion</span>
            </label>
          </section>
          )}

          {/* 4. Page Transition & Scroll Reveal Presets */}
          {activeTab === 'transitions' && (
          <section key="anim-transitions" role="tabpanel" className={`${cardSurface} nx-tab-enter space-y-5`} aria-label="Page and scroll transitions">
            <div>
              <h3 className="text-sm font-semibold text-[var(--nx-text)]">
                Page transition preset
              </h3>
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {PAGE_TRANSITION_STYLES.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={(settings.animation.style ?? 'blur-in') === opt.id}
                    onClick={() => updateAnim({ style: opt.id })}
                    className={tileBtn((settings.animation.style ?? 'blur-in') === opt.id)}
                  >
                    <div className="text-xs font-semibold truncate">{opt.label}</div>
                    <div className="mt-0.5 line-clamp-1 text-[10px] text-[var(--nx-text-muted)]">
                      {opt.desc}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div className="border-t border-[var(--nx-border)] pt-4">
              <h3 className="text-sm font-semibold text-[var(--nx-text)]">Scroll reveal style</h3>
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {SCROLL_STYLES.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={scrollAnim.style === opt.id}
                    onClick={() => updateScroll({ style: opt.id })}
                    className={tileBtn(scrollAnim.style === opt.id)}
                  >
                    <div className="text-xs font-semibold truncate">{opt.label}</div>
                    <div className="mt-0.5 line-clamp-1 text-[10px] text-[var(--nx-text-muted)]">
                      {opt.desc}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 border-t border-[var(--nx-border)] pt-4 sm:grid-cols-2">
              <label className="block">
                <span className="flex items-center justify-between text-xs text-[var(--nx-text-muted)] tabular-nums">
                  <span>Motion travel intensity</span>
                  <span className="font-mono text-[var(--nx-text)]">
                    {(settings.animation.intensity ?? 1).toFixed(1)}×
                  </span>
                </span>
                <input
                  type="range"
                  min={0.4}
                  max={1.8}
                  step={0.1}
                  value={settings.animation.intensity ?? 1}
                  onChange={(e) => updateAnim({ intensity: Number(e.target.value) })}
                  className="mt-2 w-full accent-[var(--nx-accent)]"
                />
              </label>

              <label className="block">
                <span className="flex items-center justify-between text-xs text-[var(--nx-text-muted)] tabular-nums">
                  <span>Scroll reveal intensity</span>
                  <span className="font-mono text-[var(--nx-text)]">
                    {scrollAnim.intensity.toFixed(1)}×
                  </span>
                </span>
                <input
                  type="range"
                  min={0.4}
                  max={1.6}
                  step={0.1}
                  value={scrollAnim.intensity}
                  onChange={(e) => updateScroll({ intensity: Number(e.target.value) })}
                  className="mt-2 w-full accent-[var(--nx-accent)]"
                />
              </label>
            </div>

            {/* Behavior, Haptics & Performance */}
            <div className="grid grid-cols-1 gap-2 border-t border-[var(--nx-border)] pt-4 sm:grid-cols-2">
              <label className="inline-flex min-h-[44px] items-center gap-2.5 text-sm text-[var(--nx-text)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.animation.staggerCards !== false}
                  onChange={(e) => updateAnim({ staggerCards: e.target.checked })}
                  className="h-4 w-4 accent-[var(--nx-accent)] cursor-pointer"
                />
                <span>Stagger note card entrances</span>
              </label>
              <label className="inline-flex min-h-[44px] items-center gap-2.5 text-sm text-[var(--nx-text)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.animation.interactiveMotion !== false}
                  onChange={(e) => updateAnim({ interactiveMotion: e.target.checked })}
                  className="h-4 w-4 accent-[var(--nx-accent)] cursor-pointer"
                />
                <span>Tactile button press feedback</span>
              </label>
              <label className="inline-flex min-h-[44px] items-center gap-2.5 text-sm text-[var(--nx-text)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={scrollAnim.smoothScroll}
                  onChange={(e) => updateScroll({ smoothScroll: e.target.checked })}
                  className="h-4 w-4 accent-[var(--nx-accent)] cursor-pointer"
                />
                <span>Smooth scrolling</span>
              </label>
              <label className="inline-flex min-h-[44px] items-center gap-2.5 text-sm text-[var(--nx-text)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={scrollAnim.repeat}
                  onChange={(e) => updateScroll({ repeat: e.target.checked })}
                  className="h-4 w-4 accent-[var(--nx-accent)] cursor-pointer"
                />
                <span>Replay scroll reveal on revisit</span>
              </label>
              <label className="inline-flex min-h-[44px] items-center gap-2.5 text-sm text-[var(--nx-text)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={scrollAnim.progressBar}
                  onChange={(e) => updateScroll({ progressBar: e.target.checked })}
                  className="h-4 w-4 accent-[var(--nx-accent)] cursor-pointer"
                />
                <span>Top reading progress hairline</span>
              </label>
              <label className="inline-flex min-h-[44px] items-center gap-2.5 text-sm text-[var(--nx-text)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.animation.respectReducedMotion}
                  onChange={(e) => updateAnim({ respectReducedMotion: e.target.checked })}
                  className="h-4 w-4 accent-[var(--nx-accent)] cursor-pointer"
                />
                <span>Respect system reduced motion</span>
              </label>
              <label className="inline-flex min-h-[44px] items-center gap-2.5 text-sm text-[var(--nx-text)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(settings.performanceMode)}
                  onChange={(e) => void onUpdateSettings({ performanceMode: e.target.checked })}
                  className="h-4 w-4 accent-[var(--nx-accent)] cursor-pointer"
                />
                <span>Performance mode (lightweight blurs)</span>
              </label>
              <label className="inline-flex min-h-[44px] items-center gap-2.5 text-sm text-[var(--nx-text)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.hapticsEnabled !== false}
                  onChange={(e) => {
                    const enabled = e.target.checked;
                    configureHaptics(enabled, settings.hapticStrength ?? 'medium');
                    void onUpdateSettings({ hapticsEnabled: enabled });
                    if (enabled) triggerHaptic('tap');
                  }}
                  className="h-4 w-4 accent-[var(--nx-accent)] cursor-pointer"
                />
                <span>Tactile haptic feedback</span>
              </label>
            </div>

            {settings.hapticsEnabled !== false && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-[var(--nx-text-muted)] mr-1">Haptic feel:</span>
                {(['light', 'medium', 'crisp'] as HapticStrength[]).map((strength) => (
                  <button
                    key={strength}
                    type="button"
                    aria-pressed={(settings.hapticStrength ?? 'medium') === strength}
                    onClick={() => {
                      configureHaptics(settings.hapticsEnabled ?? true, strength);
                      void onUpdateSettings({ hapticStrength: strength });
                      triggerHaptic('snap');
                    }}
                    className={`nx-press min-h-[40px] rounded-md border px-3 text-xs font-medium capitalize cursor-pointer ${
                      (settings.hapticStrength ?? 'medium') === strength
                        ? 'border-[var(--nx-accent)] bg-[var(--nx-surface-alt)] text-[var(--nx-accent)]'
                        : 'border-[var(--nx-border)] bg-[var(--nx-bg)] text-[var(--nx-text)]'
                    }`}
                  >
                    {strength}
                  </button>
                ))}
              </div>
            )}
          </section>
          )}
        </div>

        {/* Right Sticky Live Preview Stage */}
        <aside className="lg:sticky lg:top-24 space-y-4" aria-label="Live motion preview stage">
          <div className={`${cardSurface} space-y-4`}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[var(--nx-accent)]" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-[var(--nx-text)]">Live preview</h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewKey((k) => k + 1)}
                className="nx-press inline-flex min-h-[36px] items-center gap-1 rounded-md border border-[var(--nx-border)] px-2.5 text-xs text-[var(--nx-text-muted)] hover:text-[var(--nx-text)] cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Replay
              </button>
            </div>

            {/* Interactive Card Morph Sandbox */}
            <div key={`card-${previewKey}`} className="nx-view-enter space-y-1.5">
              <span className="block text-[11px] text-[var(--nx-text-muted)]">
                Card morph (tap to expand)
              </span>
              <button
                type="button"
                onClick={() => setDemoCardExpanded((v) => !v)}
                className="nx-morph-card nx-press w-full rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-bg)] p-3.5 text-left cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <TukroLogo size={24} className="shrink-0" />
                    <span className="truncate text-sm font-semibold text-[var(--nx-text)]">
                      Morning draft
                    </span>
                  </div>
                  {demoCardExpanded ? (
                    <ChevronUp className="h-4 w-4 text-[var(--nx-text-muted)]" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-[var(--nx-text-muted)]" aria-hidden="true" />
                  )}
                </div>
                <div className="nx-accordion" data-open={demoCardExpanded ? 'true' : 'false'}>
                  <div className="nx-accordion-inner">
                    <p className="pt-2.5 text-xs leading-relaxed text-[var(--nx-text-muted)]">
                      Smooth radius morphing and spring timing make every card open like a tactile sheet.
                    </p>
                  </div>
                </div>
              </button>
            </div>

            {/* Interactive Toolbar Morph Sandbox */}
            <div className="space-y-1.5">
              <span className="block text-[11px] text-[var(--nx-text-muted)]">
                Toolbar morph (tap to toggle)
              </span>
              <button
                type="button"
                onClick={() => setDemoToolbarExpanded((v) => !v)}
                className={`nx-morph-toolbar nx-press flex w-full items-center justify-between border border-[var(--nx-border)] bg-[var(--nx-bg)] px-3.5 text-xs font-medium text-[var(--nx-text)] cursor-pointer ${
                  demoToolbarExpanded ? 'min-h-[56px] rounded-[var(--nx-radius)]' : 'min-h-[42px] rounded-full'
                }`}
              >
                <span>{demoToolbarExpanded ? 'Expanded quick actions' : 'Compact dock'}</span>
                <span className="text-[var(--nx-text-muted)]">
                  {demoToolbarExpanded ? '5 tools' : 'Tap'}
                </span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                triggerHaptic('tap');
                setReplayOpeningKey((k) => (k ?? 0) + 1);
              }}
              className="nx-press flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[var(--nx-radius)] border border-[var(--nx-border)] bg-[var(--nx-surface-alt)] text-xs font-semibold text-[var(--nx-text)] cursor-pointer"
            >
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
              Test full-screen opening
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
};
