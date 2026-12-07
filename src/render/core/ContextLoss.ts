export interface ContextLossCallbacks {
  onLost: () => void;
  onRestored: () => void;
}

/**
 * Registers `webglcontextlost` (preventing default browser blackouts so restore succeeds)
 * and `webglcontextrestored` lifecycle listeners cleanly on a WebGL `<canvas>` (`A15`).
 */
export function attachContextLossHandlers(
  canvas: HTMLCanvasElement,
  callbacks: ContextLossCallbacks
): () => void {
  const handleLost = (e: Event) => {
    e.preventDefault();
    callbacks.onLost();
  };

  const handleRestored = () => {
    callbacks.onRestored();
  };

  canvas.addEventListener('webglcontextlost', handleLost, false);
  canvas.addEventListener('webglcontextrestored', handleRestored, false);

  return () => {
    canvas.removeEventListener('webglcontextlost', handleLost, false);
    canvas.removeEventListener('webglcontextrestored', handleRestored, false);
  };
}
