import { Point2D, ProRoom } from '../types/pro';

const EPS = 1e-4;
const MIN_SEGMENT_MM = 1;
const DEFAULT_DOOR_HEIGHT_MM = 2100;

export type WallOrientation = 'H' | 'V';
export type WallKind = 'exterior' | 'interior';
export type OpeningKind = 'door' | 'window';

export interface ResolvedOpening {
  id: string;
  kind: OpeningKind;
  tag: string;
  roomId: string;
  wallId: string;
  wallSide: 'N' | 'S' | 'E' | 'W';
  orientation: WallOrientation;
  /** Coordinate along host wall's primary axis (X for H walls, Y for V walls), mm */
  start: number;
  end: number;
  widthMm: number;
  sillMm: number;
  heightMm: number;
  /** Clamped host wall footprint coordinates for 2D/3D alignment (mm) */
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /** Boundary line coordinate (Y for H wall, X for V wall) */
  lineCoord: number;
  wallThicknessMm: number;
}

export interface CanonicalWall {
  id: string;
  orientation: WallOrientation;
  kind: WallKind;
  /** Boundary line coordinate (Y for H wall, X for V wall), mm */
  lineCoord: number;
  /** Trimmed span along primary axis (X for H wall, Y for V wall), mm */
  start: number;
  end: number;
  lengthMm: number;
  thicknessMm: number;
  /** Exact non-overlapping 2D plan footprint box (mm) */
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /** +1 if interior lies in +normal direction, -1 if -normal, 0 if shared interior wall */
  inwardNormal: -1 | 0 | 1;
  /** Owner room IDs (1+ IDs for exterior wall, 2+ IDs for shared interior wall) */
  roomIds: string[];
  openings: ResolvedOpening[];
  grossAreaSqM: number;
  openingAreaSqM: number;
  netAreaSqM: number;
  netVolumeCuM: number;
}

export interface FloorSlabTile {
  roomId: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface RoomGeometryMetrics {
  roomId: string;
  polygon: Point2D[];
  rawAreaSqM: number;
  disjointBuiltUpSqM: number;
  carpetAreaSqM: number;
  centroid: Point2D;
}

export interface JoineryScheduleItem {
  tag: string;
  kind: OpeningKind;
  isVentilator: boolean;
  widthMm: number;
  heightMm: number;
  sillMm: number;
  count: number;
  desc: string;
}

export interface Box3DSpec {
  kind: 'pier' | 'sill' | 'lintel' | 'frame' | 'glass';
  /** Center X in 3D world space (mm) */
  cx: number;
  /** Center Y (vertical elevation, mm) */
  cy: number;
  /** Center Z in 3D world space (plan Y, mm) */
  cz: number;
  /** Size along X, Y (height), Z (plan Y) in mm */
  sx: number;
  sy: number;
  sz: number;
}

export interface FloorPlanGeometry {
  unionPolygons: Point2D[][];
  builtUpAreaMm2: number;
  builtUpAreaSqM: number;
  carpetAreaMm2: number;
  carpetAreaSqM: number;
  wallFootprintAreaMm2: number;
  wallFootprintAreaSqM: number;
  exteriorWallFootprintAreaMm2: number;
  exteriorWallFootprintAreaSqM: number;
  interiorWallFootprintAreaMm2: number;
  interiorWallFootprintAreaSqM: number;
  rawRoomAreaSumSqM: number;
  overlappingAreaRemovedSqM: number;
  walls: CanonicalWall[];
  openings: ResolvedOpening[];
  floorSlabs: FloorSlabTile[];
  roomMetrics: RoomGeometryMetrics[];
  roomMetricsById: Map<string, RoomGeometryMetrics>;
  totalWallLengthM: number;
  exteriorWallLengthM: number;
  interiorWallLengthM: number;
  grossWallAreaSqM: number;
  openingAreaSqM: number;
  netWallAreaSqM: number;
  netWallVolumeCuM: number;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/**
 * Shoelace formula (Gauss area formula) returning signed area in mm².
 * Formula: A_signed = 0.5 * sum_{i=0..n-1} (x_i * y_{i+1} - x_{i+1} * y_i).
 */
export function polygonSignedAreaMm2(points: readonly Point2D[]): number {
  if (points.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return sum * 0.5;
}

/**
 * Unsigned polygon area in mm² using the Shoelace formula: |A_signed|.
 */
export function polygonAreaMm2(points: readonly Point2D[]): number {
  return Math.abs(polygonSignedAreaMm2(points));
}

/**
 * Returns normalized closed polygon vertices (mm) for a room.
 * Supports explicit `room.polygon` (e.g. L-shaped rooms) or falls back to
 * its axis-aligned rectangle `[x, y, width, depth]`.
 */
export function getRoomPolygon(room: ProRoom): Point2D[] {
  if (Array.isArray(room.polygon) && room.polygon.length >= 3) {
    const cleaned: Point2D[] = [];
    for (const pt of room.polygon) {
      if (!Number.isFinite(pt.x) || !Number.isFinite(pt.y)) continue;
      const prev = cleaned[cleaned.length - 1];
      if (!prev || Math.abs(prev.x - pt.x) > EPS || Math.abs(prev.y - pt.y) > EPS) {
        cleaned.push({ x: pt.x, y: pt.y });
      }
    }
    if (cleaned.length >= 2) {
      const first = cleaned[0];
      const last = cleaned[cleaned.length - 1];
      if (Math.abs(first.x - last.x) <= EPS && Math.abs(first.y - last.y) <= EPS) {
        cleaned.pop();
      }
    }
    if (cleaned.length >= 3) return cleaned;
  }

  const x = Number.isFinite(room.x) ? room.x : 0;
  const y = Number.isFinite(room.y) ? room.y : 0;
  const w = Math.max(0, Number.isFinite(room.width) ? room.width : 0);
  const d = Math.max(0, Number.isFinite(room.depth) ? room.depth : 0);
  return [
    { x, y },
    { x: x + w, y },
    { x: x + w, y: y + d },
    { x, y: y + d },
  ];
}

/**
 * Even-odd ray-casting point-in-polygon test.
 */
export function pointInPolygon(px: number, py: number, polygon: readonly Point2D[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;
    const intersects = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

function uniqueSorted(values: number[]): number[] {
  const sorted = [...values].sort((a, b) => a - b);
  const out: number[] = [];
  for (const v of sorted) {
    if (out.length === 0 || Math.abs(v - out[out.length - 1]) > EPS) {
      out.push(v);
    }
  }
  return out;
}

/**
 * Traces exact closed orthogonal boundary loops around occupied cells of the
 * coordinate-compressed grid. Signed Shoelace areas of outer loops (+) and
 * internal courtyard holes (-) sum to the exact union built-up area.
 */
function traceUnionBoundaryPolygons(
  xs: number[],
  ys: number[],
  ownerGrid: number[][]
): Point2D[][] {
  const nx = xs.length - 1;
  const ny = ys.length - 1;

  interface DirEdge {
    ax: number;
    ay: number;
    bx: number;
    by: number;
    used: boolean;
  }
  const edges: DirEdge[] = [];

  for (let iy = 0; iy < ny; iy++) {
    for (let ix = 0; ix < nx; ix++) {
      if (ownerGrid[iy][ix] < 0) continue;
      if (iy === 0 || ownerGrid[iy - 1][ix] < 0) {
        edges.push({ ax: xs[ix], ay: ys[iy], bx: xs[ix + 1], by: ys[iy], used: false });
      }
      if (ix === nx - 1 || ownerGrid[iy][ix + 1] < 0) {
        edges.push({ ax: xs[ix + 1], ay: ys[iy], bx: xs[ix + 1], by: ys[iy + 1], used: false });
      }
      if (iy === ny - 1 || ownerGrid[iy + 1][ix] < 0) {
        edges.push({ ax: xs[ix + 1], ay: ys[iy + 1], bx: xs[ix], by: ys[iy + 1], used: false });
      }
      if (ix === 0 || ownerGrid[iy][ix - 1] < 0) {
        edges.push({ ax: xs[ix], ay: ys[iy + 1], bx: xs[ix], by: ys[iy], used: false });
      }
    }
  }

  const key = (x: number, y: number) => `${Math.round(x * 100)},${Math.round(y * 100)}`;
  const byStart = new Map<string, DirEdge[]>();
  for (const e of edges) {
    const k = key(e.ax, e.ay);
    const list = byStart.get(k);
    if (list) list.push(e);
    else byStart.set(k, [e]);
  }

  const loops: Point2D[][] = [];
  for (const startEdge of edges) {
    if (startEdge.used) continue;
    const rawPts: Point2D[] = [];
    let cur: DirEdge | undefined = startEdge;
    while (cur && !cur.used) {
      cur.used = true;
      rawPts.push({ x: cur.ax, y: cur.ay });
      const candidates: DirEdge[] = (byStart.get(key(cur.bx, cur.by)) || []).filter((e) => !e.used);
      if (candidates.length === 0) break;
      if (candidates.length === 1) {
        cur = candidates[0];
      } else {
        const prevDx = cur.bx - cur.ax;
        const prevDy = cur.by - cur.ay;
        cur = candidates.reduce((best, cand) => {
          const score = (e: DirEdge) => {
            const dx = e.bx - e.ax;
            const dy = e.by - e.ay;
            const cross = prevDx * dy - prevDy * dx;
            if (cross > 0) return 0;
            if (cross === 0) return 1;
            return 2;
          };
          return score(cand) < score(best) ? cand : best;
        });
      }
    }

    const simplified: Point2D[] = [];
    for (let i = 0; i < rawPts.length; i++) {
      const prev = rawPts[(i - 1 + rawPts.length) % rawPts.length];
      const curr = rawPts[i];
      const next = rawPts[(i + 1) % rawPts.length];
      const cross = (curr.x - prev.x) * (next.y - curr.y) - (curr.y - prev.y) * (next.x - curr.x);
      if (Math.abs(cross) > EPS) {
        simplified.push(curr);
      }
    }
    if (simplified.length >= 3) {
      loops.push(simplified);
    }
  }

  return loops;
}

interface RawWallBand {
  orientation: WallOrientation;
  kind: WallKind;
  lineCoord: number;
  start: number;
  end: number;
  thicknessMm: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  inwardNormal: -1 | 0 | 1;
  roomIds: string[];
}

interface Span1D {
  start: number;
  end: number;
}

function subtractIntervals(baseStart: number, baseEnd: number, cuts: Span1D[]): Span1D[] {
  let intervals: Span1D[] = [{ start: baseStart, end: baseEnd }];
  for (const cut of cuts) {
    if (cut.end <= baseStart + EPS || cut.start >= baseEnd - EPS) continue;
    const next: Span1D[] = [];
    for (const seg of intervals) {
      if (cut.end <= seg.start + EPS || cut.start >= seg.end - EPS) {
        next.push(seg);
        continue;
      }
      if (cut.start > seg.start + MIN_SEGMENT_MM) {
        next.push({ start: seg.start, end: cut.start });
      }
      if (cut.end < seg.end - MIN_SEGMENT_MM) {
        next.push({ start: cut.end, end: seg.end });
      }
    }
    intervals = next;
  }
  return intervals.filter((s) => s.end - s.start >= MIN_SEGMENT_MM);
}

/**
 * Returns solid 1D wall spans (along primary axis X for H walls, Y for V walls)
 * with door and window openings removed cleanly.
 */
export function buildWallSolidSpans(wall: CanonicalWall): Span1D[] {
  const cuts = wall.openings.map((o) => ({ start: o.start, end: o.end }));
  return subtractIntervals(wall.start, wall.end, cuts);
}

/**
 * Decomposes a canonical wall segment into non-overlapping 3D solid boxes
 * around door and window openings (piers, sills, lintels) plus recessed
 * architectural frames and translucent glazing panes with zero z-fighting.
 */
export function buildWall3DSegments(
  wall: CanonicalWall,
  floorHeightMm: number,
  baseY = 100,
  includeFramesAndGlass = true
): Box3DSpec[] {
  const wallH = Math.max(2000, floorHeightMm || 3000);
  const boxes: Box3DSpec[] = [];
  const t = wall.thicknessMm;
  const wallCenterCross =
    wall.orientation === 'H' ? (wall.y0 + wall.y1) / 2 : (wall.x0 + wall.x1) / 2;

  const pushBox = (
    kind: Box3DSpec['kind'],
    alongStart: number,
    alongEnd: number,
    yStart: number,
    yEnd: number,
    crossThickness: number
  ) => {
    const alongLen = alongEnd - alongStart;
    const sy = yEnd - yStart;
    if (alongLen < MIN_SEGMENT_MM || sy < MIN_SEGMENT_MM || crossThickness < MIN_SEGMENT_MM) {
      return;
    }
    const alongMid = (alongStart + alongEnd) / 2;
    const cy = baseY + (yStart + yEnd) / 2;
    if (wall.orientation === 'H') {
      boxes.push({
        kind,
        cx: alongMid,
        cy,
        cz: wallCenterCross,
        sx: alongLen,
        sy,
        sz: crossThickness,
      });
    } else {
      boxes.push({
        kind,
        cx: wallCenterCross,
        cy,
        cz: alongMid,
        sx: crossThickness,
        sy,
        sz: alongLen,
      });
    }
  };

  const solidSpans = buildWallSolidSpans(wall);
  for (const span of solidSpans) {
    pushBox('pier', span.start, span.end, 0, wallH, t);
  }

  const sortedOpenings = [...wall.openings].sort((a, b) => a.start - b.start);
  for (const op of sortedOpenings) {
    const sillY = op.kind === 'door' ? 0 : Math.max(0, Math.min(op.sillMm, wallH - 300));
    const headY = Math.max(sillY + 200, Math.min(sillY + op.heightMm, wallH));

    if (sillY > MIN_SEGMENT_MM) {
      pushBox('sill', op.start, op.end, 0, sillY, t);
    }
    if (wallH - headY > MIN_SEGMENT_MM) {
      pushBox('lintel', op.start, op.end, headY, wallH, t);
    }

    if (includeFramesAndGlass) {
      const frameDepth = Math.max(24, t - 16);
      const jambW = Math.min(42, (op.end - op.start) * 0.12);
      const inset = 1;

      pushBox(
        'frame',
        op.start + inset,
        op.start + jambW,
        sillY + inset,
        headY - inset,
        frameDepth
      );
      pushBox('frame', op.end - jambW, op.end - inset, sillY + inset, headY - inset, frameDepth);
      pushBox(
        'frame',
        op.start + jambW + inset,
        op.end - jambW - inset,
        headY - jambW,
        headY - inset,
        frameDepth
      );

      if (op.kind === 'window') {
        pushBox(
          'frame',
          op.start + jambW + inset,
          op.end - jambW - inset,
          sillY + inset,
          sillY + jambW,
          frameDepth
        );
        const glassDepth = Math.min(14, Math.max(8, frameDepth * 0.2));
        pushBox(
          'glass',
          op.start + jambW + inset,
          op.end - jambW - inset,
          sillY + jambW + inset,
          headY - jambW - inset,
          glassDepth
        );
      }
    }
  }

  return boxes;
}

/**
 * Builds the canonical Door & Window Joinery Schedule directly from resolved
 * model openings so UI tables, CSV exports, 2D symbols, and 3D cutouts match 1:1.
 */
export function buildJoinerySchedule(geometry: FloorPlanGeometry): JoineryScheduleItem[] {
  const map = new Map<string, JoineryScheduleItem>();

  for (const op of geometry.openings) {
    const key = `${op.kind}:${op.tag}`;
    const existing = map.get(key);
    if (existing) {
      existing.count += 1;
      continue;
    }
    const isVentilator = op.kind === 'window' && op.tag.toUpperCase().startsWith('V');
    map.set(key, {
      tag: op.tag,
      kind: op.kind,
      isVentilator,
      widthMm: op.widthMm,
      heightMm: op.heightMm,
      sillMm: op.sillMm,
      count: 1,
      desc:
        op.kind === 'door'
          ? 'First quality Teak wood frame with 35mm factory flush shutter & brass hardware'
          : isVentilator
            ? 'Aluminum anodized frame with frosted glass louvers & 150mm exhaust opening'
            : 'UPVC 2.5-track sliding window with stainless steel mosquito mesh & 5mm toughened float glass',
    });
  }

  const items = Array.from(map.values());
  return [...items.filter((i) => i.kind === 'door'), ...items.filter((i) => i.kind === 'window')];
}

/**
 * Single geometric source of truth for VectorDesk Professional Floor Plans.
 * Documented in `docs/geometry-formulas.md`.
 */
export function buildFloorPlanGeometry(
  rooms: readonly ProRoom[],
  floorHeightMm = 3000
): FloorPlanGeometry {
  const safeHeightM = Math.max(2.0, (Number.isFinite(floorHeightMm) ? floorHeightMm : 3000) / 1000);
  const safeHeightMm = safeHeightM * 1000;

  if (!rooms || rooms.length === 0) {
    return {
      unionPolygons: [],
      builtUpAreaMm2: 0,
      builtUpAreaSqM: 0,
      carpetAreaMm2: 0,
      carpetAreaSqM: 0,
      wallFootprintAreaMm2: 0,
      wallFootprintAreaSqM: 0,
      exteriorWallFootprintAreaMm2: 0,
      exteriorWallFootprintAreaSqM: 0,
      interiorWallFootprintAreaMm2: 0,
      interiorWallFootprintAreaSqM: 0,
      rawRoomAreaSumSqM: 0,
      overlappingAreaRemovedSqM: 0,
      walls: [],
      openings: [],
      floorSlabs: [],
      roomMetrics: [],
      roomMetricsById: new Map(),
      totalWallLengthM: 0,
      exteriorWallLengthM: 0,
      interiorWallLengthM: 0,
      grossWallAreaSqM: 0,
      openingAreaSqM: 0,
      netWallAreaSqM: 0,
      netWallVolumeCuM: 0,
      minX: 0,
      minY: 0,
      maxX: 8000,
      maxY: 8000,
    };
  }

  const roomPolys = rooms.map((r) => getRoomPolygon(r));
  const rawRoomAreasMm2 = roomPolys.map((poly) => polygonAreaMm2(poly));
  const rawRoomAreaSumSqM = rawRoomAreasMm2.reduce((s, a) => s + a, 0) / 1_000_000;

  const rawXs: number[] = [];
  const rawYs: number[] = [];
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const poly of roomPolys) {
    for (const pt of poly) {
      rawXs.push(pt.x);
      rawYs.push(pt.y);
      if (pt.x < minX) minX = pt.x;
      if (pt.y < minY) minY = pt.y;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.y > maxY) maxY = pt.y;
    }
  }

  const xs = uniqueSorted(rawXs);
  const ys = uniqueSorted(rawYs);
  const nx = Math.max(0, xs.length - 1);
  const ny = Math.max(0, ys.length - 1);

  const ownerGrid: number[][] = Array.from({ length: ny }, () => Array<number>(nx).fill(-1));
  const disjointRoomAreaMm2 = new Array<number>(rooms.length).fill(0);

  for (let iy = 0; iy < ny; iy++) {
    const cy = (ys[iy] + ys[iy + 1]) * 0.5;
    const ch = ys[iy + 1] - ys[iy];
    for (let ix = 0; ix < nx; ix++) {
      const cx = (xs[ix] + xs[ix + 1]) * 0.5;
      const cw = xs[ix + 1] - xs[ix];
      for (let ri = 0; ri < rooms.length; ri++) {
        if (pointInPolygon(cx, cy, roomPolys[ri])) {
          ownerGrid[iy][ix] = ri;
          disjointRoomAreaMm2[ri] += cw * ch;
          break;
        }
      }
    }
  }

  const unionPolygons = traceUnionBoundaryPolygons(xs, ys, ownerGrid);
  const builtUpAreaMm2 = Math.abs(
    unionPolygons.reduce((sum, loop) => sum + polygonSignedAreaMm2(loop), 0)
  );
  const builtUpAreaSqM = builtUpAreaMm2 / 1_000_000;
  const overlappingAreaRemovedSqM = Math.max(0, rawRoomAreaSumSqM - builtUpAreaSqM);

  const floorSlabs: FloorSlabTile[] = [];
  for (let iy = 0; iy < ny; iy++) {
    let ix = 0;
    while (ix < nx) {
      const owner = ownerGrid[iy][ix];
      if (owner < 0) {
        ix++;
        continue;
      }
      let endIx = ix + 1;
      while (endIx < nx && ownerGrid[iy][endIx] === owner) {
        endIx++;
      }
      floorSlabs.push({
        roomId: rooms[owner].id,
        x0: xs[ix],
        y0: ys[iy],
        x1: xs[endIx],
        y1: ys[iy + 1],
      });
      ix = endIx;
    }
  }

  const isPointOccupied = (px: number, py: number): boolean => {
    for (let iy = 0; iy < ny; iy++) {
      if (py >= ys[iy] - EPS && py <= ys[iy + 1] + EPS) {
        for (let ix = 0; ix < nx; ix++) {
          if (px >= xs[ix] - EPS && px <= xs[ix + 1] + EPS) {
            return ownerGrid[iy][ix] >= 0;
          }
        }
      }
    }
    return false;
  };

  const rawHoriz: RawWallBand[] = [];
  const rawVert: RawWallBand[] = [];

  const getWallExt = (r: ProRoom) => Math.max(50, Number.isFinite(r.wallExtMm) ? r.wallExtMm : 230);
  const getWallInt = (r: ProRoom) => Math.max(50, Number.isFinite(r.wallIntMm) ? r.wallIntMm : 115);

  for (let iy = 0; iy <= ny; iy++) {
    const y = ys[iy];
    let current: RawWallBand | null = null;
    for (let ix = 0; ix < nx; ix++) {
      const topOwner = iy > 0 ? ownerGrid[iy - 1][ix] : -1;
      const botOwner = iy < ny ? ownerGrid[iy][ix] : -1;
      if (topOwner === botOwner) {
        if (current) {
          rawHoriz.push(current);
          current = null;
        }
        continue;
      }

      let kind: WallKind;
      let thicknessMm: number;
      let y0: number;
      let y1: number;
      let inwardNormal: -1 | 0 | 1;
      let roomIds: string[];

      if (topOwner < 0 && botOwner >= 0) {
        kind = 'exterior';
        thicknessMm = getWallExt(rooms[botOwner]);
        y0 = y;
        y1 = y + thicknessMm;
        inwardNormal = 1;
        roomIds = [rooms[botOwner].id];
      } else if (botOwner < 0 && topOwner >= 0) {
        kind = 'exterior';
        thicknessMm = getWallExt(rooms[topOwner]);
        y0 = y - thicknessMm;
        y1 = y;
        inwardNormal = -1;
        roomIds = [rooms[topOwner].id];
      } else {
        kind = 'interior';
        thicknessMm = Math.max(getWallInt(rooms[topOwner]), getWallInt(rooms[botOwner]));
        y0 = y - thicknessMm / 2;
        y1 = y + thicknessMm / 2;
        inwardNormal = 0;
        roomIds = [rooms[topOwner].id, rooms[botOwner].id].sort();
      }

      const canMerge =
        current &&
        current.kind === kind &&
        Math.abs(current.thicknessMm - thicknessMm) <= EPS &&
        current.inwardNormal === inwardNormal &&
        Math.abs(current.end - xs[ix]) <= EPS;

      if (canMerge && current) {
        current.end = xs[ix + 1];
        current.x1 = xs[ix + 1];
        for (const rid of roomIds) {
          if (!current.roomIds.includes(rid)) current.roomIds.push(rid);
        }
      } else {
        if (current) rawHoriz.push(current);
        current = {
          orientation: 'H',
          kind,
          lineCoord: y,
          start: xs[ix],
          end: xs[ix + 1],
          thicknessMm,
          x0: xs[ix],
          y0,
          x1: xs[ix + 1],
          y1,
          inwardNormal,
          roomIds,
        };
      }
    }
    if (current) rawHoriz.push(current);
  }

  for (let ix = 0; ix <= nx; ix++) {
    const x = xs[ix];
    let current: RawWallBand | null = null;
    for (let iy = 0; iy < ny; iy++) {
      const leftOwner = ix > 0 ? ownerGrid[iy][ix - 1] : -1;
      const rightOwner = ix < nx ? ownerGrid[iy][ix] : -1;
      if (leftOwner === rightOwner) {
        if (current) {
          rawVert.push(current);
          current = null;
        }
        continue;
      }

      let kind: WallKind;
      let thicknessMm: number;
      let x0: number;
      let x1: number;
      let inwardNormal: -1 | 0 | 1;
      let roomIds: string[];

      if (leftOwner < 0 && rightOwner >= 0) {
        kind = 'exterior';
        thicknessMm = getWallExt(rooms[rightOwner]);
        x0 = x;
        x1 = x + thicknessMm;
        inwardNormal = 1;
        roomIds = [rooms[rightOwner].id];
      } else if (rightOwner < 0 && leftOwner >= 0) {
        kind = 'exterior';
        thicknessMm = getWallExt(rooms[leftOwner]);
        x0 = x - thicknessMm;
        x1 = x;
        inwardNormal = -1;
        roomIds = [rooms[leftOwner].id];
      } else {
        kind = 'interior';
        thicknessMm = Math.max(getWallInt(rooms[leftOwner]), getWallInt(rooms[rightOwner]));
        x0 = x - thicknessMm / 2;
        x1 = x + thicknessMm / 2;
        inwardNormal = 0;
        roomIds = [rooms[leftOwner].id, rooms[rightOwner].id].sort();
      }

      const canMerge =
        current &&
        current.kind === kind &&
        Math.abs(current.thicknessMm - thicknessMm) <= EPS &&
        current.inwardNormal === inwardNormal &&
        Math.abs(current.end - ys[iy]) <= EPS;

      if (canMerge && current) {
        current.end = ys[iy + 1];
        current.y1 = ys[iy + 1];
        for (const rid of roomIds) {
          if (!current.roomIds.includes(rid)) current.roomIds.push(rid);
        }
      } else {
        if (current) rawVert.push(current);
        current = {
          orientation: 'V',
          kind,
          lineCoord: x,
          start: ys[iy],
          end: ys[iy + 1],
          thicknessMm,
          x0,
          y0: ys[iy],
          x1,
          y1: ys[iy + 1],
          inwardNormal,
          roomIds,
        };
      }
    }
    if (current) rawVert.push(current);
  }

  for (const hw of rawHoriz) {
    if (hw.kind !== 'exterior') continue;
    const midY = (hw.y0 + hw.y1) * 0.5;
    for (const vw of rawVert) {
      if (vw.kind !== 'exterior') continue;
      if (
        Math.abs(vw.lineCoord - hw.start) <= EPS &&
        (Math.abs(vw.start - hw.lineCoord) <= EPS || Math.abs(vw.end - hw.lineCoord) <= EPS) &&
        vw.x0 < hw.x0 - EPS
      ) {
        const testX = (vw.x0 + hw.x0) * 0.5;
        if (isPointOccupied(testX, midY)) {
          hw.x0 = vw.x0;
          hw.start = vw.x0;
        }
      }
      if (
        Math.abs(vw.lineCoord - hw.end) <= EPS &&
        (Math.abs(vw.start - hw.lineCoord) <= EPS || Math.abs(vw.end - hw.lineCoord) <= EPS) &&
        vw.x1 > hw.x1 + EPS
      ) {
        const testX = (hw.x1 + vw.x1) * 0.5;
        if (isPointOccupied(testX, midY)) {
          hw.x1 = vw.x1;
          hw.end = vw.x1;
        }
      }
    }
  }

  const orderedRaw: RawWallBand[] = [
    ...rawHoriz.filter((w) => w.kind === 'exterior'),
    ...rawVert.filter((w) => w.kind === 'exterior'),
    ...rawHoriz.filter((w) => w.kind === 'interior'),
    ...rawVert.filter((w) => w.kind === 'interior'),
  ];

  const trimmedWalls: CanonicalWall[] = [];
  let wallSeq = 1;

  for (const band of orderedRaw) {
    const cuts: Span1D[] = [];
    for (const placed of trimmedWalls) {
      if (band.orientation === 'H') {
        if (placed.y0 < band.y1 - EPS && placed.y1 > band.y0 + EPS) {
          cuts.push({ start: placed.x0, end: placed.x1 });
        }
      } else {
        if (placed.x0 < band.x1 - EPS && placed.x1 > band.x0 + EPS) {
          cuts.push({ start: placed.y0, end: placed.y1 });
        }
      }
    }

    const spans = subtractIntervals(band.start, band.end, cuts);
    for (const sp of spans) {
      const lengthMm = sp.end - sp.start;
      const x0 = band.orientation === 'H' ? sp.start : band.x0;
      const x1 = band.orientation === 'H' ? sp.end : band.x1;
      const y0 = band.orientation === 'H' ? band.y0 : sp.start;
      const y1 = band.orientation === 'H' ? band.y1 : sp.end;
      const grossAreaSqM = (lengthMm / 1000) * safeHeightM;

      trimmedWalls.push({
        id: `wall-${wallSeq++}`,
        orientation: band.orientation,
        kind: band.kind,
        lineCoord: band.lineCoord,
        start: sp.start,
        end: sp.end,
        lengthMm,
        thicknessMm: band.thicknessMm,
        x0,
        y0,
        x1,
        y1,
        inwardNormal: band.inwardNormal,
        roomIds: band.roomIds,
        openings: [],
        grossAreaSqM,
        openingAreaSqM: 0,
        netAreaSqM: grossAreaSqM,
        netVolumeCuM: grossAreaSqM * (band.thicknessMm / 1000),
      });
    }
  }

  const allOpenings: ResolvedOpening[] = [];

  const attachOpening = (
    room: ProRoom,
    id: string,
    kind: OpeningKind,
    tag: string,
    wallSide: 'N' | 'S' | 'E' | 'W',
    offset: number,
    widthMm: number,
    sillMm: number,
    heightMm: number
  ) => {
    const orientation: WallOrientation = wallSide === 'N' || wallSide === 'S' ? 'H' : 'V';
    const targetCoord =
      wallSide === 'S'
        ? room.y
        : wallSide === 'N'
          ? room.y + room.depth
          : wallSide === 'W'
            ? room.x
            : room.x + room.width;
    const rawStart = (orientation === 'H' ? room.x : room.y) + offset;
    const rawEnd = rawStart + widthMm;

    let bestWall: CanonicalWall | null = null;
    let bestScore = -Infinity;
    for (const w of trimmedWalls) {
      if (w.orientation !== orientation) continue;
      if (Math.abs(w.lineCoord - targetCoord) > EPS) continue;
      const overlap = Math.min(w.end, rawEnd) - Math.max(w.start, rawStart);
      if (overlap > bestScore) {
        bestScore = overlap;
        bestWall = w;
      }
    }

    if (!bestWall || bestWall.lengthMm < 200) return;

    const clampedWidth = Math.min(widthMm, Math.max(100, bestWall.lengthMm - 40));
    const minStart = bestWall.start + Math.min(20, (bestWall.lengthMm - clampedWidth) * 0.5);
    const maxStart =
      bestWall.end - clampedWidth - Math.min(20, (bestWall.lengthMm - clampedWidth) * 0.5);
    const start = Math.max(minStart, Math.min(rawStart, maxStart));
    const end = start + clampedWidth;

    // Deduplicate co-located same-kind openings declared by both rooms sharing an interior wall
    const isDuplicate = bestWall.openings.some((existing) => {
      if (existing.kind !== kind) return false;
      const ov = Math.min(existing.end, end) - Math.max(existing.start, start);
      const minW = Math.min(existing.widthMm, clampedWidth);
      return minW > 0 && ov / minW > 0.5;
    });
    if (isDuplicate) return;

    // Resolve partial collisions against existing openings on the same wall so 2D/3D cutouts never overlap
    let finalStart = start;
    let finalEnd = end;
    const mullionGap = 40;
    for (const existing of bestWall.openings) {
      const ov = Math.min(existing.end, finalEnd) - Math.max(existing.start, finalStart);
      if (ov > -EPS) {
        const shiftLeftStart = existing.start - mullionGap - clampedWidth;
        const shiftRightStart = existing.end + mullionGap;
        const canShiftLeft = shiftLeftStart >= bestWall.start + 20;
        const canShiftRight = shiftRightStart + clampedWidth <= bestWall.end - 20;
        if (
          canShiftLeft &&
          (!canShiftRight ||
            Math.abs(shiftLeftStart - finalStart) <= Math.abs(shiftRightStart - finalStart))
        ) {
          finalStart = shiftLeftStart;
          finalEnd = finalStart + clampedWidth;
        } else if (canShiftRight) {
          finalStart = shiftRightStart;
          finalEnd = finalStart + clampedWidth;
        }
      }
    }
    const stillOverlaps = bestWall.openings.some(
      (existing) => Math.min(existing.end, finalEnd) - Math.max(existing.start, finalStart) > EPS
    );
    if (stillOverlaps) return;

    const clampedSill = kind === 'door' ? 0 : Math.max(0, Math.min(sillMm, safeHeightMm - 300));
    const clampedHeight =
      kind === 'door'
        ? Math.min(heightMm, safeHeightMm)
        : Math.max(200, Math.min(heightMm, safeHeightMm - clampedSill));

    const opening: ResolvedOpening = {
      id,
      kind,
      tag,
      roomId: room.id,
      wallId: bestWall.id,
      wallSide,
      orientation,
      start: finalStart,
      end: finalEnd,
      widthMm: clampedWidth,
      sillMm: clampedSill,
      heightMm: clampedHeight,
      x0: orientation === 'H' ? finalStart : bestWall.x0,
      y0: orientation === 'H' ? bestWall.y0 : finalStart,
      x1: orientation === 'H' ? finalEnd : bestWall.x1,
      y1: orientation === 'H' ? bestWall.y1 : finalEnd,
      lineCoord: bestWall.lineCoord,
      wallThicknessMm: bestWall.thicknessMm,
    };

    bestWall.openings.push(opening);
    allOpenings.push(opening);
  };

  for (const room of rooms) {
    for (const d of room.doors) {
      attachOpening(
        room,
        d.id,
        'door',
        d.tag,
        d.wall,
        d.offset,
        d.widthMm,
        0,
        DEFAULT_DOOR_HEIGHT_MM
      );
    }
    for (const win of room.windows) {
      attachOpening(
        room,
        win.id,
        'window',
        win.tag,
        win.wall,
        win.offset,
        win.widthMm,
        win.sillMm,
        win.heightMm
      );
    }
  }

  let totalWallLengthMm = 0;
  let exteriorWallLengthMm = 0;
  let interiorWallLengthMm = 0;
  let grossWallAreaSqM = 0;
  let openingAreaSqM = 0;
  let netWallAreaSqM = 0;
  let netWallVolumeCuM = 0;

  for (const w of trimmedWalls) {
    w.openings.sort((a, b) => a.start - b.start);
    const wallOpenSqM = w.openings.reduce(
      (sum, op) => sum + (op.widthMm / 1000) * (op.heightMm / 1000),
      0
    );
    w.openingAreaSqM = Math.min(w.grossAreaSqM, wallOpenSqM);
    w.netAreaSqM = Math.max(0, w.grossAreaSqM - w.openingAreaSqM);
    w.netVolumeCuM = w.netAreaSqM * (w.thicknessMm / 1000);

    totalWallLengthMm += w.lengthMm;
    if (w.kind === 'exterior') exteriorWallLengthMm += w.lengthMm;
    else interiorWallLengthMm += w.lengthMm;

    grossWallAreaSqM += w.grossAreaSqM;
    openingAreaSqM += w.openingAreaSqM;
    netWallAreaSqM += w.netAreaSqM;
    netWallVolumeCuM += w.netVolumeCuM;
  }

  const fineXs = uniqueSorted([...xs, ...trimmedWalls.flatMap((w) => [w.x0, w.x1])]);
  const fineYs = uniqueSorted([...ys, ...trimmedWalls.flatMap((w) => [w.y0, w.y1])]);

  const roomCarpetMm2 = new Array<number>(rooms.length).fill(0);
  const roomCentroidXSum = new Array<number>(rooms.length).fill(0);
  const roomCentroidYSum = new Array<number>(rooms.length).fill(0);
  let wallFootprintAreaMm2 = 0;
  let exteriorWallFootprintAreaMm2 = 0;
  let interiorWallFootprintAreaMm2 = 0;

  for (let iy = 0; iy < fineYs.length - 1; iy++) {
    const cy = (fineYs[iy] + fineYs[iy + 1]) * 0.5;
    const ch = fineYs[iy + 1] - fineYs[iy];
    for (let ix = 0; ix < fineXs.length - 1; ix++) {
      const cx = (fineXs[ix] + fineXs[ix + 1]) * 0.5;
      const cw = fineXs[ix + 1] - fineXs[ix];
      const cellArea = cw * ch;

      let owner = -1;
      for (let ri = 0; ri < rooms.length; ri++) {
        if (pointInPolygon(cx, cy, roomPolys[ri])) {
          owner = ri;
          break;
        }
      }
      if (owner < 0) continue;

      let hitExtWall = false;
      let hitIntWall = false;
      for (const w of trimmedWalls) {
        if (cx >= w.x0 - EPS && cx <= w.x1 + EPS && cy >= w.y0 - EPS && cy <= w.y1 + EPS) {
          if (w.kind === 'exterior') {
            hitExtWall = true;
            break;
          }
          hitIntWall = true;
        }
      }
      if (hitExtWall) {
        wallFootprintAreaMm2 += cellArea;
        exteriorWallFootprintAreaMm2 += cellArea;
      } else if (hitIntWall) {
        wallFootprintAreaMm2 += cellArea;
        interiorWallFootprintAreaMm2 += cellArea;
      } else {
        roomCarpetMm2[owner] += cellArea;
        roomCentroidXSum[owner] += cx * cellArea;
        roomCentroidYSum[owner] += cy * cellArea;
      }
    }
  }

  const carpetAreaMm2 = roomCarpetMm2.reduce((s, a) => s + a, 0);
  const roomMetrics: RoomGeometryMetrics[] = rooms.map((room, ri) => {
    const carpet = roomCarpetMm2[ri];
    const centroid =
      carpet > EPS
        ? { x: roomCentroidXSum[ri] / carpet, y: roomCentroidYSum[ri] / carpet }
        : { x: room.x + room.width * 0.5, y: room.y + room.depth * 0.5 };
    return {
      roomId: room.id,
      polygon: roomPolys[ri],
      rawAreaSqM: rawRoomAreasMm2[ri] / 1_000_000,
      disjointBuiltUpSqM: disjointRoomAreaMm2[ri] / 1_000_000,
      carpetAreaSqM: carpet / 1_000_000,
      centroid,
    };
  });

  const roomMetricsById = new Map<string, RoomGeometryMetrics>(
    roomMetrics.map((m) => [m.roomId, m])
  );

  return {
    unionPolygons,
    builtUpAreaMm2,
    builtUpAreaSqM,
    carpetAreaMm2,
    carpetAreaSqM: carpetAreaMm2 / 1_000_000,
    wallFootprintAreaMm2,
    wallFootprintAreaSqM: wallFootprintAreaMm2 / 1_000_000,
    exteriorWallFootprintAreaMm2,
    exteriorWallFootprintAreaSqM: exteriorWallFootprintAreaMm2 / 1_000_000,
    interiorWallFootprintAreaMm2,
    interiorWallFootprintAreaSqM: interiorWallFootprintAreaMm2 / 1_000_000,
    rawRoomAreaSumSqM,
    overlappingAreaRemovedSqM,
    walls: trimmedWalls,
    openings: allOpenings,
    floorSlabs,
    roomMetrics,
    roomMetricsById,
    totalWallLengthM: totalWallLengthMm / 1000,
    exteriorWallLengthM: exteriorWallLengthMm / 1000,
    interiorWallLengthM: interiorWallLengthMm / 1000,
    grossWallAreaSqM,
    openingAreaSqM,
    netWallAreaSqM,
    netWallVolumeCuM,
    minX: Number.isFinite(minX) ? minX : 0,
    minY: Number.isFinite(minY) ? minY : 0,
    maxX: Number.isFinite(maxX) ? maxX : 8000,
    maxY: Number.isFinite(maxY) ? maxY : 8000,
  };
}
