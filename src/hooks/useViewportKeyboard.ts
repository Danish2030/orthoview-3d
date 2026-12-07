import { useEffect, useRef } from 'react';

export interface ViewportKeyboardOptions {
  enabled?: boolean;
  onOrbit: (deltaYaw: number, deltaPitch: number) => void;
  onZoom?: (factor: number) => void;
  onAdjust?: (delta: number) => void;
  onReset: () => void;
}

/**
 * Shared A5 keyboard camera handler for focusable 3D canvas containers.
 * Binds Arrow keys (orbit), +/- (zoom or unfold adjust), and R/0 (reset)
 * only when the container itself holds focus so nested toolbar buttons remain unaffected.
 */
export function useViewportKeyboard(
  containerRef: React.RefObject<HTMLElement | null>,
  options: ViewportKeyboardOptions
): void {
  const optRef = useRef(options);
  useEffect(() => {
    optRef.current = options;
  });

  useEffect(() => {
    const el = containerRef.current;
    if (!el || options.enabled === false) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target !== el) return;
      const cur = optRef.current;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        cur.onOrbit(-0.22, 0);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        cur.onOrbit(0.22, 0);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        cur.onOrbit(0, -0.15);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        cur.onOrbit(0, 0.15);
      } else if (e.key === '+' || e.key === '=') {
        if (cur.onZoom || cur.onAdjust) {
          e.preventDefault();
          cur.onZoom?.(0.86);
          cur.onAdjust?.(10);
        }
      } else if (e.key === '-') {
        if (cur.onZoom || cur.onAdjust) {
          e.preventDefault();
          cur.onZoom?.(1.16);
          cur.onAdjust?.(-10);
        }
      } else if (e.key === '0' || e.key.toLowerCase() === 'r') {
        e.preventDefault();
        cur.onReset();
      }
    };

    el.addEventListener('keydown', handleKeyDown);
    return () => el.removeEventListener('keydown', handleKeyDown);
  }, [containerRef, options.enabled]);
}
