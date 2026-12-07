import { escapeXml } from '../core/svgPrimitives';
import { ProProjectState } from '../types/pro';
import { buildFloorPlanGeometry } from './floorPlanGeometry';
import { computeBuildingMetrics } from './proMetrics';

export interface ThumbnailRect {
  x: number;
  y: number;
  width: number;
  height: number;
  kind: 'slab' | 'wall-ext' | 'wall-int' | 'window' | 'door' | 'column';
}

export interface ThumbnailLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  kind: 'door-leaf' | 'grid';
}

export interface ProjectThumbnailData {
  viewBox: string;
  minX: number;
  minY: number;
  width: number;
  height: number;
  roomCount: number;
  floorCount: number;
  builtUpAreaSqM: number;
  ariaLabel: string;
  rects: ThumbnailRect[];
  lines: ThumbnailLine[];
}

const VIEWPORT_W = 240;
const VIEWPORT_H = 140;
const PADDING = 16;

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

/**
 * Computes deterministic, aspect-preserved normalized 2D architectural thumbnail primitives
 * directly from `buildFloorPlanGeometry(project.rooms)` and structural columns (`S2-03`).
 */
export function computeProjectThumbnailData(project: ProProjectState): ProjectThumbnailData {
  const rooms = project.rooms.length > 0 ? project.rooms : project.floorPlans?.[0]?.rooms || [];
  const geo = buildFloorPlanGeometry(rooms);
  const metrics = computeBuildingMetrics(project);

  const rawMinX = Number.isFinite(geo.minX) ? geo.minX : 0;
  const rawMinY = Number.isFinite(geo.minY) ? geo.minY : 0;
  const rawMaxX = Number.isFinite(geo.maxX) ? geo.maxX : 8000;
  const rawMaxY = Number.isFinite(geo.maxY) ? geo.maxY : 6000;

  const spanX = Math.max(1000, rawMaxX - rawMinX);
  const spanY = Math.max(1000, rawMaxY - rawMinY);

  const innerW = VIEWPORT_W - PADDING * 2;
  const innerH = VIEWPORT_H - PADDING * 2;
  const scale = Math.min(innerW / spanX, innerH / spanY);

  const drawnW = spanX * scale;
  const drawnH = spanY * scale;
  const offsetX = PADDING + (innerW - drawnW) / 2;
  const offsetY = PADDING + (innerH - drawnH) / 2;

  const mapX = (wx: number) => round1(offsetX + (wx - rawMinX) * scale);
  const mapY = (wy: number) => round1(offsetY + (wy - rawMinY) * scale);
  const mapSize = (lenMm: number, minPx = 1) => Math.max(minPx, round1(lenMm * scale));

  const rects: ThumbnailRect[] = [];
  const lines: ThumbnailLine[] = [];

  for (const slab of geo.floorSlabs) {
    rects.push({
      x: mapX(slab.x0),
      y: mapY(slab.y0),
      width: mapSize(slab.x1 - slab.x0, 2),
      height: mapSize(slab.y1 - slab.y0, 2),
      kind: 'slab',
    });
  }

  for (const wall of geo.walls) {
    rects.push({
      x: mapX(wall.x0),
      y: mapY(wall.y0),
      width: mapSize(wall.x1 - wall.x0, wall.kind === 'exterior' ? 2.2 : 1.4),
      height: mapSize(wall.y1 - wall.y0, wall.kind === 'exterior' ? 2.2 : 1.4),
      kind: wall.kind === 'exterior' ? 'wall-ext' : 'wall-int',
    });
  }

  for (const op of geo.openings) {
    rects.push({
      x: mapX(op.x0),
      y: mapY(op.y0),
      width: mapSize(op.x1 - op.x0, 1.8),
      height: mapSize(op.y1 - op.y0, 1.8),
      kind: op.kind === 'door' ? 'door' : 'window',
    });
    if (op.kind === 'door') {
      const leafLen = mapSize(Math.min(1200, op.widthMm) * 0.75, 4);
      const sx = mapX(op.x0);
      const sy = mapY(op.y0);
      if (op.orientation === 'H') {
        lines.push({ x1: sx, y1: sy, x2: sx, y2: round1(sy + leafLen), kind: 'door-leaf' });
      } else {
        lines.push({ x1: sx, y1: sy, x2: round1(sx + leafLen), y2: sy, kind: 'door-leaf' });
      }
    }
  }

  for (const col of project.columnGrid.columns) {
    const colW = Math.max(200, col.widthMm);
    const colD = Math.max(200, col.depthMm);
    rects.push({
      x: mapX(col.x - colW / 2),
      y: mapY(col.y - colD / 2),
      width: mapSize(colW, 2.4),
      height: mapSize(colD, 2.4),
      kind: 'column',
    });
  }

  const areaRounded = Math.round(metrics.totalBuiltUpAreaSqM * 10) / 10;
  const floorCount = metrics.numFloors;

  return {
    viewBox: `0 0 ${VIEWPORT_W} ${VIEWPORT_H}`,
    minX: 0,
    minY: 0,
    width: VIEWPORT_W,
    height: VIEWPORT_H,
    roomCount: rooms.length,
    floorCount,
    builtUpAreaSqM: areaRounded,
    ariaLabel: `Architectural floor plan thumbnail for ${project.name}: ${rooms.length} rooms, ${floorCount} floor${floorCount > 1 ? 's' : ''}, ${areaRounded} sq m built-up area`,
    rects,
    lines,
  };
}

/**
 * Generates an accessible standalone deterministic SVG string from real project floor-plan geometry.
 */
export function buildProjectPlanThumbnailSvg(
  project: ProProjectState,
  options?: { isDark?: boolean; accentHex?: string }
): string {
  const isDark = options?.isDark ?? false;
  const accentHex = options?.accentHex || (isDark ? '#38bdf8' : '#0284c7');
  const model = computeProjectThumbnailData(project);

  const bgFill = isDark ? '#0f172a' : '#f8fafc';
  const slabFill = isDark ? 'rgba(56, 189, 248, 0.08)' : 'rgba(2, 132, 199, 0.07)';
  const slabStroke = isDark ? 'rgba(148, 163, 184, 0.25)' : 'rgba(100, 116, 139, 0.25)';
  const extWallFill = isDark ? '#e2e8f0' : '#0f172a';
  const intWallFill = isDark ? '#94a3b8' : '#334155';
  const doorFill = '#f59e0b';
  const winFill = accentHex;
  const colFill = '#ef4444';

  const body = model.rects
    .map((r) => {
      if (r.kind === 'slab') {
        return `<rect x="${r.x}" y="${r.y}" width="${r.width}" height="${r.height}" fill="${slabFill}" stroke="${slabStroke}" stroke-width="0.6" />`;
      }
      if (r.kind === 'wall-ext') {
        return `<rect x="${r.x}" y="${r.y}" width="${r.width}" height="${r.height}" fill="${extWallFill}" />`;
      }
      if (r.kind === 'wall-int') {
        return `<rect x="${r.x}" y="${r.y}" width="${r.width}" height="${r.height}" fill="${intWallFill}" />`;
      }
      if (r.kind === 'door') {
        return `<rect x="${r.x}" y="${r.y}" width="${r.width}" height="${r.height}" fill="${doorFill}" />`;
      }
      if (r.kind === 'window') {
        return `<rect x="${r.x}" y="${r.y}" width="${r.width}" height="${r.height}" fill="${winFill}" />`;
      }
      return `<rect x="${r.x}" y="${r.y}" width="${r.width}" height="${r.height}" fill="${colFill}" rx="0.4" />`;
    })
    .join('');

  const lineSvg = model.lines
    .map(
      (l) =>
        `<line x1="${l.x1}" y1="${l.y1}" x2="${l.x2}" y2="${l.y2}" stroke="${doorFill}" stroke-width="1" stroke-dasharray="2 1" />`
    )
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${model.viewBox}" role="img" aria-label="${escapeXml(model.ariaLabel)}"><rect x="0" y="0" width="${model.width}" height="${model.height}" fill="${bgFill}" />${body}${lineSvg}</svg>`;
}
