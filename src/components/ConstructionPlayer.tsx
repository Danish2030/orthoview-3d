import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  FastForward,
  HelpCircle,
  ListChecks,
} from 'lucide-react';
import type { ConstructionStep } from '../utils/constructionSteps';

export interface ConstructionPlayerProps {
  steps: ConstructionStep[];
  title?: string;
  isDark?: boolean;
  defaultAtEnd?: boolean;
  onStepChange?: (state: {
    stepIndex: number;
    step: ConstructionStep;
    showConstructionLines: boolean;
  }) => void;
}

/**
 * Accessible keyboard-operable Step-by-Step Construction Engine Player (`S8-04`, `A5`).
 * Features `Previous`, `Next`, `Show/Hide Construction`, `Hint`, `Final Answer`,
 * `aria-live="polite"` narration, and shortcuts (`[`, `]`, `H`, `F`).
 */
export const ConstructionPlayer: React.FC<ConstructionPlayerProps> = ({
  steps,
  title = 'Guided Construction Steps',
  isDark = false,
  defaultAtEnd = false,
  onStepChange,
}) => {
  const containerRef = useRef<HTMLElement | null>(null);
  const [stepIndex, setStepIndex] = useState(() =>
    defaultAtEnd ? Math.max(0, steps.length - 1) : 0
  );
  const [showConstructionLines, setShowConstructionLines] = useState(true);
  const [showHint, setShowHint] = useState(false);

  const safeIdx = Math.min(Math.max(0, stepIndex), Math.max(0, steps.length - 1));
  const currentStep = steps[safeIdx];

  // Clamp step index when step count changes cleanly
  useEffect(() => {
    if (steps.length > 0 && stepIndex >= steps.length) {
      queueMicrotask(() => setStepIndex(steps.length - 1));
    }
  }, [steps.length, stepIndex]);

  useEffect(() => {
    if (currentStep && onStepChange) {
      onStepChange({
        stepIndex: safeIdx,
        step: currentStep,
        showConstructionLines,
      });
    }
  }, [safeIdx, currentStep, showConstructionLines, onStepChange]);

  const goPrev = () => setStepIndex((i) => Math.max(0, i - 1));
  const goNext = () => setStepIndex((i) => Math.min(steps.length - 1, i + 1));
  const goFinal = () => setStepIndex(steps.length - 1);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === '[' || e.key === 'ArrowLeft') {
        e.preventDefault();
        setStepIndex((i) => Math.max(0, i - 1));
      } else if (e.key === ']' || e.key === 'ArrowRight') {
        e.preventDefault();
        setStepIndex((i) => Math.min(steps.length - 1, i + 1));
      } else if (e.key.toLowerCase() === 'h') {
        e.preventDefault();
        setShowHint((v) => !v);
      } else if (e.key.toLowerCase() === 'c') {
        e.preventDefault();
        setShowConstructionLines((v) => !v);
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setStepIndex(steps.length - 1);
      }
    };
    el.addEventListener('keydown', onKeyDown);
    return () => el.removeEventListener('keydown', onKeyDown);
  }, [steps.length]);

  if (!currentStep) return null;

  return (
    <section
      ref={containerRef}
      aria-label={title}
      data-testid="construction-player"
      className={`rounded-2xl border p-3.5 space-y-2.5 text-xs ${
        isDark
          ? 'bg-zinc-900/70 border-white/15 text-zinc-100'
          : 'bg-white/85 border-black/15 text-slate-900'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-semibold">
          <ListChecks className="w-3.5 h-3.5 opacity-80" aria-hidden="true" />
          <span>{title}</span>
          <span className="px-2 py-0.5 rounded-full glass-pill text-[10px] font-cad-mono tabular-nums">
            Step {safeIdx + 1} / {steps.length}
          </span>
        </div>

        <div className="flex items-center gap-1">
          {steps.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              data-testid={`construction-step-dot-${idx}`}
              aria-label={`Jump to step ${idx + 1}: ${s.title}`}
              aria-current={idx === safeIdx ? 'step' : undefined}
              onClick={() => setStepIndex(idx)}
              className={`w-6 h-6 rounded-full text-[10px] font-bold tabular-nums cursor-pointer transition-colors vd-focus-ring ${
                idx === safeIdx
                  ? 'bg-[var(--accent-hex)] text-[var(--accent-on)]'
                  : idx < safeIdx
                    ? 'glass-pill opacity-90'
                    : 'glass-pill opacity-55 hover:opacity-100'
              }`}
            >
              {idx + 1}
            </button>
          ))}
        </div>
      </div>

      {/* Live region announces step title and explanation clearly for screen readers */}
      <div
        role="status"
        aria-live="polite"
        data-testid="construction-step-live"
        className="space-y-1.5"
      >
        <div className="font-semibold text-[var(--accent-hex)]">{currentStep.title}</div>
        <p className="text-[11px] leading-relaxed opacity-85">{currentStep.explanation}</p>
        {currentStep.highlights.length > 0 && (
          <div className="flex flex-wrap gap-1 pt-0.5">
            {currentStep.highlights.map((h) => (
              <span
                key={h}
                className="px-2 py-0.5 rounded-full bg-current/10 text-[10px] font-cad-mono font-semibold"
              >
                {h}
              </span>
            ))}
          </div>
        )}
      </div>

      {showHint && (
        <div
          data-testid="construction-hint-box"
          className="p-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 text-[11px] leading-relaxed"
        >
          <span className="font-bold">Hint: </span>
          {currentStep.hint}
        </div>
      )}

      {/* Full Keyboard & Pointer Action Row */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1 border-t border-current/10">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-testid="step-prev"
            aria-label="Previous construction step"
            disabled={safeIdx === 0}
            onClick={goPrev}
            className="px-2.5 py-1 rounded-full glass-pill text-[11px] font-semibold flex items-center gap-1 disabled:opacity-40 cursor-pointer vd-focus-ring"
          >
            <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Previous</span>
          </button>
          <button
            type="button"
            data-testid="step-next"
            aria-label="Next construction step"
            disabled={safeIdx >= steps.length - 1}
            onClick={goNext}
            className="px-2.5 py-1 rounded-full bg-[var(--accent-hex)] text-[var(--accent-on)] text-[11px] font-semibold flex items-center gap-1 disabled:opacity-40 cursor-pointer vd-focus-ring"
          >
            <span>Next</span>
            <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            data-testid="step-toggle-construction"
            aria-pressed={showConstructionLines}
            onClick={() => setShowConstructionLines((v) => !v)}
            className="px-2.5 py-1 rounded-full glass-pill text-[10px] font-semibold flex items-center gap-1 cursor-pointer vd-focus-ring"
          >
            {showConstructionLines ? (
              <Eye className="w-3 h-3" aria-hidden="true" />
            ) : (
              <EyeOff className="w-3 h-3" aria-hidden="true" />
            )}
            <span>{showConstructionLines ? 'Hide Lines' : 'Show Lines'}</span>
          </button>
          <button
            type="button"
            data-testid="step-toggle-hint"
            aria-pressed={showHint}
            onClick={() => setShowHint((v) => !v)}
            className="px-2.5 py-1 rounded-full glass-pill text-[10px] font-semibold flex items-center gap-1 cursor-pointer vd-focus-ring"
          >
            <HelpCircle className="w-3 h-3" aria-hidden="true" />
            <span>Hint</span>
          </button>
          <button
            type="button"
            data-testid="step-final-answer"
            onClick={goFinal}
            disabled={safeIdx >= steps.length - 1}
            className="px-2.5 py-1 rounded-full glass-pill text-[10px] font-semibold flex items-center gap-1 disabled:opacity-40 cursor-pointer vd-focus-ring"
          >
            <FastForward className="w-3 h-3" aria-hidden="true" />
            <span>Final Answer</span>
          </button>
        </div>
      </div>
    </section>
  );
};
