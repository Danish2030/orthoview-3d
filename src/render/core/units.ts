/**
 * Strict scene-boundary unit conversion constants & helpers (`S-7`, `A12`).
 *
 * VectorDesk stores all project JSON, CAD geometry (`floorPlanGeometry.ts`),
 * metrics, and exporters strictly in millimetres (`mm`). 3D render scenes convert
 * coordinates once at the scene boundary into metres (`m`) via `MM_TO_M = 0.001`.
 */

export const MM_TO_M = 0.001;
export const M_TO_MM = 1000;

export interface MmBounds2D {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export interface MetreBounds2D {
  minXM: number;
  maxXM: number;
  minYM: number;
  maxYM: number;
  centerXM: number;
  centerYM: number;
  spanXM: number;
  spanYM: number;
  spanMaxM: number;
}

/**
 * Converts a finite millimetre scalar into metres (`0` fallback for non-finite inputs).
 */
export function mmToM(mm: number): number {
  return Number.isFinite(mm) ? mm * MM_TO_M : 0;
}

/**
 * Converts a finite metre scalar back into millimetres (`0` fallback for non-finite inputs).
 */
export function mToMm(m: number): number {
  return Number.isFinite(m) ? m * M_TO_MM : 0;
}

/**
 * Converts `[x, y, z]` coordinates in millimetres into metres.
 */
export function mmTupleToM(xMm: number, yMm: number, zMm: number): [number, number, number] {
  return [mmToM(xMm), mmToM(yMm), mmToM(zMm)];
}

/**
 * Converts a minimum span clamp in millimetres (`>= minSpanMm`) into metres.
 */
export function mmSpanToM(spanMm: number, minSpanMm = 4000): number {
  const safeSpan = Number.isFinite(spanMm) ? Math.max(minSpanMm, spanMm) : minSpanMm;
  return mmToM(safeSpan);
}

/**
 * Converts 2D millimetre bounds into centred plan metrics in metres.
 */
export function mmBoundsToM(bounds: MmBounds2D, minSpanMm = 4000): MetreBounds2D {
  const minXM = mmToM(bounds.minX);
  const maxXM = mmToM(bounds.maxX);
  const minYM = mmToM(bounds.minY);
  const maxYM = mmToM(bounds.maxY);
  const rawSpanX = Math.max(0, bounds.maxX - bounds.minX);
  const rawSpanY = Math.max(0, bounds.maxY - bounds.minY);
  const spanXM = mmToM(rawSpanX);
  const spanYM = mmToM(rawSpanY);
  const spanMaxM = mmSpanToM(Math.max(rawSpanX, rawSpanY), minSpanMm);

  return {
    minXM,
    maxXM,
    minYM,
    maxYM,
    centerXM: (minXM + maxXM) / 2,
    centerYM: (minYM + maxYM) / 2,
    spanXM,
    spanYM,
    spanMaxM,
  };
}
