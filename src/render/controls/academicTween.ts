export interface AcademicTweenOptions {
  durationMs: number;
  reducedMotion?: boolean;
  onUpdate: (easedT: number) => void;
  onComplete?: () => void;
}

export interface AcademicTweenHandle {
  cancel: () => void;
  skipToEnd: () => void;
  isActive: () => boolean;
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Small cancellable requestAnimationFrame tween controller (`S8-01`).
 * Snaps immediately to completion (`easedT = 1`) when `reducedMotion` is enabled
 * so unfold sweeps, exploded offsets, and rotation transitions stay motion-safe.
 */
export function startAcademicTween(opts: AcademicTweenOptions): AcademicTweenHandle {
  const { durationMs, onUpdate, onComplete } = opts;
  const reduced = opts.reducedMotion ?? prefersReducedMotion();

  let cancelled = false;
  let active = true;
  let rafId: number | null = null;

  if (reduced || durationMs <= 0 || typeof requestAnimationFrame !== 'function') {
    active = false;
    onUpdate(1);
    onComplete?.();
    return {
      cancel: () => {
        cancelled = true;
      },
      skipToEnd: () => undefined,
      isActive: () => false,
    };
  }

  const startMs = typeof performance !== 'undefined' ? performance.now() : Date.now();

  const step = (now: number) => {
    if (cancelled || !active) return;
    const raw = Math.min(1, Math.max(0, (now - startMs) / durationMs));
    const eased = raw < 0.5 ? 2 * raw * raw : 1 - Math.pow(-2 * raw + 2, 2) / 2;
    onUpdate(eased);
    if (raw >= 1) {
      active = false;
      rafId = null;
      onComplete?.();
      return;
    }
    rafId = requestAnimationFrame(step);
  };

  rafId = requestAnimationFrame(step);

  return {
    cancel: () => {
      if (cancelled) return;
      cancelled = true;
      active = false;
      if (rafId !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    },
    skipToEnd: () => {
      if (cancelled || !active) return;
      active = false;
      if (rafId !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      onUpdate(1);
      onComplete?.();
    },
    isActive: () => active,
  };
}
