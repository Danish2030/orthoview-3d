import React from 'react';

export type ViewportRenderMode = 'technical' | 'shaded' | 'realistic';

export interface ViewportRenderModeControlProps {
  value?: ViewportRenderMode;
  onChange?: (mode: ViewportRenderMode) => void;
  disabledModes?: readonly ViewportRenderMode[];
  fallbackReason?: string;
  className?: string;
}

const RENDER_MODE_OPTIONS: ReadonlyArray<{
  id: ViewportRenderMode;
  label: string;
  description: string;
}> = [
  {
    id: 'technical',
    label: 'Technical',
    description: 'Precision CAD edges and metric linework',
  },
  {
    id: 'shaded',
    label: 'Shaded',
    description: 'Neutral clay studio lighting with contact AO and soft shadows',
  },
  {
    id: 'realistic',
    label: 'Realistic',
    description: 'PBR architectural materials, ACES tone mapping, and SMAA',
  },
];

/**
 * Viewport render mode control (`S3-05`, `A3`, `A15`).
 * Exposes `Technical | Shaded | Realistic` radio buttons; gracefully disables GPU modes
 * only when WebGL2 hardware fallback forces `Technical`.
 */
export const ViewportRenderModeControl: React.FC<ViewportRenderModeControlProps> = ({
  value = 'technical',
  onChange,
  disabledModes = [],
  fallbackReason,
  className = '',
}) => {
  const disabledSet = new Set(disabledModes);

  return (
    <div
      role="radiogroup"
      aria-label="Viewport render mode"
      data-testid="viewport-render-mode-control"
      title={fallbackReason || 'Switch viewport render mode (Technical, Shaded, Realistic)'}
      className={`inline-flex items-center gap-0.5 rounded-[var(--radius-pill)] p-0.5 border border-[var(--border-subtle)] bg-[var(--surface-panel)] text-[11px] font-semibold select-none ${className}`}
    >
      {RENDER_MODE_OPTIONS.map((option) => {
        const isChecked = value === option.id;
        const isDisabled = disabledSet.has(option.id);
        return (
          <button
            key={option.id}
            type="button"
            role="radio"
            aria-checked={isChecked}
            disabled={isDisabled}
            title={isDisabled && fallbackReason ? fallbackReason : option.description}
            onClick={() => {
              if (!isDisabled && onChange && option.id !== value) {
                onChange(option.id);
              }
            }}
            data-testid={`render-mode-${option.id}`}
            className={`px-2 py-0.5 rounded-[var(--radius-pill)] transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed vd-focus-ring ${
              isChecked
                ? 'glass-pill-active shadow-xs'
                : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
};
