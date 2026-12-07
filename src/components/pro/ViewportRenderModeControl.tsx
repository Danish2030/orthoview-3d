import React from 'react';
import { Compass } from 'lucide-react';

export type ViewportRenderMode = 'technical';

export interface ViewportRenderModeControlProps {
  className?: string;
}

/**
 * Viewport render mode control in the Pro shell (`S2-02` / Amendment `A3`).
 *
 * Stage 2 exposes `Technical` only — `Shaded` and `Realistic` options remain absent
 * from the DOM until the Stage 3 Three.js lighting and material pipeline lands.
 */
export const ViewportRenderModeControl: React.FC<ViewportRenderModeControlProps> = ({
  className = '',
}) => {
  return (
    <div
      role="radiogroup"
      aria-label="Viewport render mode"
      data-testid="viewport-render-mode-control"
      className={`inline-flex items-center p-0.5 rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] ${className}`}
    >
      <button
        type="button"
        role="radio"
        aria-checked="true"
        data-render-mode="technical"
        title="Active viewport mode: Technical orthographic / CAD lines"
        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--radius-pill)] text-[11px] font-semibold bg-[var(--surface-card)] text-[var(--ink-primary)] shadow-[var(--shadow-xs)] border border-[var(--border-subtle)] cursor-default vd-focus-ring"
      >
        <Compass aria-hidden="true" className="w-3.5 h-3.5 text-[var(--accent-ink)]" />
        <span>Technical</span>
      </button>
    </div>
  );
};
