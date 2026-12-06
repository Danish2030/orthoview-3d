import { describe, expect, it } from 'vitest';
import { DEFAULT_PRO_PROJECT, ProProjectState, ProRoom, sanitizeProProject } from '../types/pro';
import {
  buildFloorPlanGeometry,
  buildJoinerySchedule,
  buildWall3DSegments,
  buildWallSolidSpans,
  polygonAreaMm2,
  polygonSignedAreaMm2,
} from '../utils/floorPlanGeometry';
import { computeBuildingMetrics } from '../utils/proMetrics';
import {
  buildBoqCsv,
  buildProProjectDxf,
  computeBoqTakeoff,
  computeProjectJoinerySchedule,
} from '../utils/proExport';
import { applyStarterPreset, PRO_STARTER_PRESETS } from '../utils/proPresets';

function makeProjectWithRooms(rooms: ProRoom[], floorHeightMm = 3000): ProProjectState {
  return {
    ...DEFAULT_PRO_PROJECT,
    rooms,
    buildingLevels: {
      ...DEFAULT_PRO_PROJECT.buildingLevels,
      floorHeightMm,
      numFloors: 1,
    },
    sitePlot: {
      ...DEFAULT_PRO_PROJECT.sitePlot,
      proposedFloors: 1,
    },
  };
}

describe('Phase B: floorPlanGeometry — polygon areas, shared walls, openings & migration', () => {
  it('computes exact Shoelace area and wall/carpet decomposition for an L-shaped room', () => {
    /**
     * Hand calculation for L-shaped room polygon (mm):
     *   Outer silhouette: 6000 × 5000 box minus top-right 3000 × 2000 notch:
     *   Vertices: (0,0) -> (6000,0) -> (6000,3000) -> (3000,3000) -> (3000,5000) -> (0,5000)
     *
     *   1. Built-Up Area (Shoelace):
     *      = (6000 * 3000) + (3000 * 2000) = 18,000,000 + 6,000,000 = 24,000,000 mm² = 24.00 m²
     *      (Bounding box would wrongly report 6000 * 5000 = 30.00 m²!)
     *
     *   2. Exterior Wall Band (t = 230 mm flush inside all 6 edges):
     *      Outer perimeter P = 6000 + 3000 + 3000 + 2000 + 3000 + 5000 = 22,000 mm = 22.00 m.
     *      For a simple orthogonal polygon with 5 convex 90° corners and 1 reflex 270° corner
     *      (net convex excess = 4), the exact inward-offset wall footprint area is:
     *        A_wall = P * t - 4 * t²
     *               = 22000 * 230 - 4 * (230²)
     *               = 5,060,000 - 211,600 = 4,848,400 mm² = 4.8484 m².
     *      Sum of trimmed wall lengths = A_wall / t = 22000 - 4 * 230 = 21,080 mm = 21.08 m.
     *
     *   3. Clear Carpet Area = Built-Up - Wall Footprint:
     *      = 24.00 - 4.8484 = 19.1516 m².
     *      Check directly: (5540 * 2540) + (2540 * 2000) = 14,071,600 + 5,080,000 = 19,151,600 mm² = 19.1516 m².
     */
    const lRoom: ProRoom = {
      id: 'l-room',
      name: 'L-Shaped Living',
      x: 0,
      y: 0,
      width: 6000,
      depth: 5000,
      polygon: [
        { x: 0, y: 0 },
        { x: 6000, y: 0 },
        { x: 6000, y: 3000 },
        { x: 3000, y: 3000 },
        { x: 3000, y: 5000 },
        { x: 0, y: 5000 },
      ],
      wallExtMm: 230,
      wallIntMm: 115,
      doors: [],
      windows: [],
    };

    expect(polygonAreaMm2(lRoom.polygon!)).toBe(24_000_000);
    expect(Math.abs(polygonSignedAreaMm2(lRoom.polygon!))).toBe(24_000_000);

    const geom = buildFloorPlanGeometry([lRoom], 3000);
    expect(geom.builtUpAreaSqM).toBeCloseTo(24.0, 6);
    expect(geom.wallFootprintAreaSqM).toBeCloseTo(4.8484, 6);
    expect(geom.carpetAreaSqM).toBeCloseTo(19.1516, 6);
    expect(geom.totalWallLengthM).toBeCloseTo(21.08, 6);
    expect(geom.interiorWallLengthM).toBe(0);
    expect(geom.builtUpAreaSqM).toBeCloseTo(geom.carpetAreaSqM + geom.wallFootprintAreaSqM, 6);

    const metrics = computeBuildingMetrics(makeProjectWithRooms([lRoom]));
    expect(metrics.builtUpPerFloorSqM).toBeCloseTo(24.0, 6);
    expect(metrics.carpetAreaPerFloorSqM).toBeCloseTo(19.1516, 6);
    expect(metrics.groundFloorBuiltUpSqM).toBeCloseTo(24.0, 6);
    expect('plinthEnvelopeSqM' in metrics).toBe(false);
  });

  it('deduplicates a shared wall between two adjacent rooms with zero double-counting', () => {
    /**
     * Hand calculation for two adjacent 4000 × 3000 rooms side by side:
     *   Room A: [0..4000] × [0..3000], wallExt = 230 mm, wallInt = 115 mm
     *   Room B: [4000..8000] × [0..3000], wallExt = 230 mm, wallInt = 115 mm
     *   Shared boundary: vertical line x = 4000, y in [0..3000]
     *
     *   1. Built-Up Area (Union = 8000 × 3000): 24.00 m²
     *   2. Canonical Deduplicated Walls:
     *      - Exterior South (H): x in [0..8000], y in [0..230]       -> L = 8000 mm, t = 230 mm
     *      - Exterior North (H): x in [0..8000], y in [2770..3000]   -> L = 8000 mm, t = 230 mm
     *      - Exterior West  (V): x in [0..230], y in [230..2770]     -> L = 2540 mm, t = 230 mm
     *      - Exterior East  (V): x in [7770..8000], y in [230..2770] -> L = 2540 mm, t = 230 mm
     *      - Shared Interior(V): x in [3942.5..4057.5], y in [230..2770] -> L = 2540 mm, t = 115 mm
     *      Exterior length = 21.08 m, Interior length = 2.54 m, Total = 23.62 m.
     *      Wall Footprint = 21.08 * 0.230 + 2.54 * 0.115 = 4.8484 + 0.2921 = 5.1405 m².
     *   3. Clear Carpet Area = 2 * (3.7125 * 2.54) = 18.8595 m² (18.8595 + 5.1405 = 24.0000 m²).
     *   4. Wall Area (H=3.0m) = 23.62 * 3.0 = 70.86 m²; Net Masonry Vol = 14.5452 + 0.8763 = 15.4215 m³.
     */
    const roomA: ProRoom = {
      id: 'adj-a',
      name: 'Room A',
      x: 0,
      y: 0,
      width: 4000,
      depth: 3000,
      wallExtMm: 230,
      wallIntMm: 115,
      doors: [],
      windows: [],
    };
    const roomB: ProRoom = {
      id: 'adj-b',
      name: 'Room B',
      x: 4000,
      y: 0,
      width: 4000,
      depth: 3000,
      wallExtMm: 230,
      wallIntMm: 115,
      doors: [],
      windows: [],
    };

    const geom = buildFloorPlanGeometry([roomA, roomB], 3000);
    const sharedWalls = geom.walls.filter((w) => w.kind === 'interior');
    expect(sharedWalls).toHaveLength(1);
    expect(sharedWalls[0].thicknessMm).toBe(115);
    expect(sharedWalls[0].lengthMm).toBeCloseTo(2540, 4);
    expect(sharedWalls[0].roomIds).toEqual(['adj-a', 'adj-b']);

    expect(geom.builtUpAreaSqM).toBeCloseTo(24.0, 6);
    expect(geom.exteriorWallLengthM).toBeCloseTo(21.08, 6);
    expect(geom.interiorWallLengthM).toBeCloseTo(2.54, 6);
    expect(geom.totalWallLengthM).toBeCloseTo(23.62, 6);
    expect(geom.wallFootprintAreaSqM).toBeCloseTo(5.1405, 6);
    expect(geom.exteriorWallFootprintAreaSqM).toBeCloseTo(4.8484, 6);
    expect(geom.interiorWallFootprintAreaSqM).toBeCloseTo(0.2921, 6);
    expect(geom.carpetAreaSqM).toBeCloseTo(18.8595, 6);

    const adjMetrics = computeBuildingMetrics(makeProjectWithRooms([roomA, roomB], 3000));
    expect(adjMetrics.netClearFloorAreaPerFloorSqM).toBeCloseTo(18.8595, 6);
    expect(adjMetrics.interiorWallFootprintPerFloorSqM).toBeCloseTo(0.2921, 6);
    expect(adjMetrics.exteriorWallFootprintPerFloorSqM).toBeCloseTo(4.8484, 6);
    expect(adjMetrics.reraCarpetAreaPerFloorSqM).toBeCloseTo(19.1516, 6);
    expect(adjMetrics.reraCarpetAreaPerFloorSqM).toBeCloseTo(
      adjMetrics.netClearFloorAreaPerFloorSqM + adjMetrics.interiorWallFootprintPerFloorSqM,
      6
    );
    expect(
      adjMetrics.reraCarpetAreaPerFloorSqM + adjMetrics.exteriorWallFootprintPerFloorSqM
    ).toBeCloseTo(adjMetrics.builtUpPerFloorSqM, 6);
    expect(geom.roomMetricsById.get('adj-a')?.carpetAreaSqM).toBeCloseTo(9.42975, 6);
    expect(geom.roomMetricsById.get('adj-b')?.carpetAreaSqM).toBeCloseTo(9.42975, 6);
    expect(geom.netWallAreaSqM).toBeCloseTo(70.86, 6);
    expect(geom.netWallVolumeCuM).toBeCloseTo(15.4215, 6);

    const boq = computeBoqTakeoff(makeProjectWithRooms([roomA, roomB], 3000));
    expect(boq.totalFloorAreaSqM).toBeCloseTo(24.0, 6);
    expect(boq.totalCarpetAreaSqM).toBeCloseTo(18.8595, 6);
    expect(boq.wallLengthPerFloorM).toBeCloseTo(23.62, 6);
    expect(boq.netWallAreaSqM).toBeCloseTo(70.86, 6);
    expect(boq.wallVolumeCuM).toBeCloseTo(15.4215, 6);

    // 5 canonical deduplicated walls * 4 LINE entities = 20 A-WALL LINEs
    const dxf = buildProProjectDxf(makeProjectWithRooms([roomA, roomB], 3000));
    const wallLineCount = (dxf.match(/0\r\nLINE\r\n8\r\nA-WALL\r\n/g) || []).length;
    expect(wallLineCount).toBe(20);
  });

  it('computes exact separate areas without counting void space for disjoint rooms', () => {
    /**
     * Hand calculation for two disjoint 3000 × 2000 rooms separated by a 4000 mm courtyard gap:
     *   Room 1: [0..3000] × [0..2000], wallExt = 200 mm
     *   Room 2: [7000..10000] × [0..2000], wallExt = 200 mm
     *   Per room: Built-up = 6.00 m², Carpet = 2.6 * 1.6 = 4.16 m², Wall footprint = 1.84 m², Wall length = 9.20 m.
     *   Combined: Built-up = 12.00 m² (NOT 20.00 m² bbox), Carpet = 8.32 m², Wall footprint = 3.68 m², Wall length = 18.40 m.
     */
    const r1: ProRoom = {
      id: 'dis-1',
      name: 'Block 1',
      x: 0,
      y: 0,
      width: 3000,
      depth: 2000,
      wallExtMm: 200,
      wallIntMm: 100,
      doors: [],
      windows: [],
    };
    const r2: ProRoom = {
      id: 'dis-2',
      name: 'Block 2',
      x: 7000,
      y: 0,
      width: 3000,
      depth: 2000,
      wallExtMm: 200,
      wallIntMm: 100,
      doors: [],
      windows: [],
    };

    const geom = buildFloorPlanGeometry([r1, r2], 3000);
    expect(geom.unionPolygons).toHaveLength(2);
    expect(geom.builtUpAreaSqM).toBeCloseTo(12.0, 6);
    expect(geom.carpetAreaSqM).toBeCloseTo(8.32, 6);
    expect(geom.wallFootprintAreaSqM).toBeCloseTo(3.68, 6);
    expect(geom.totalWallLengthM).toBeCloseTo(18.4, 6);
    expect(geom.interiorWallLengthM).toBe(0);
  });

  it('cuts real non-overlapping 3D wall segments around a door and window and matches joinery schedule', () => {
    /**
     * Hand calculation for single 5000 × 4000 room, H = 3000 mm, wallExt = 230 mm:
     *   - Door D1 (South): offset 1000, width 1000, height 2100 -> opening = 2.10 m²
     *   - Window W1 (North): offset 1500, width 1500, sill 900, height 1200 -> opening = 1.80 m²
     *   - Total trimmed wall length = 5 + 5 + 3.54 + 3.54 = 17.08 m
     *   - Gross wall area = 51.24 m², Opening area = 3.90 m², Net wall area = 47.34 m²
     *   - Net masonry volume = 47.34 * 0.230 = 10.8882 m³
     */
    const room: ProRoom = {
      id: 'open-room',
      name: 'Studio Room',
      x: 0,
      y: 0,
      width: 5000,
      depth: 4000,
      wallExtMm: 230,
      wallIntMm: 115,
      doors: [{ id: 'd1', wall: 'S', offset: 1000, widthMm: 1000, tag: 'D1' }],
      windows: [
        {
          id: 'w1',
          wall: 'N',
          offset: 1500,
          widthMm: 1500,
          sillMm: 900,
          heightMm: 1200,
          tag: 'W1',
        },
      ],
    };

    const geom = buildFloorPlanGeometry([room], 3000);
    expect(geom.builtUpAreaSqM).toBeCloseTo(20.0, 6);
    expect(geom.carpetAreaSqM).toBeCloseTo(4.54 * 3.54, 6);
    expect(geom.totalWallLengthM).toBeCloseTo(17.08, 6);
    expect(geom.grossWallAreaSqM).toBeCloseTo(51.24, 6);
    expect(geom.openingAreaSqM).toBeCloseTo(3.9, 6);
    expect(geom.netWallAreaSqM).toBeCloseTo(47.34, 6);
    expect(geom.netWallVolumeCuM).toBeCloseTo(10.8882, 6);

    const southWall = geom.walls.find((w) => w.orientation === 'H' && w.lineCoord === 0)!;
    const northWall = geom.walls.find((w) => w.orientation === 'H' && w.lineCoord === 4000)!;

    expect(buildWallSolidSpans(southWall)).toEqual([
      { start: 0, end: 1000 },
      { start: 2000, end: 5000 },
    ]);
    expect(buildWallSolidSpans(northWall)).toEqual([
      { start: 0, end: 1500 },
      { start: 3000, end: 5000 },
    ]);

    const south3d = buildWall3DSegments(southWall, 3000, 100, true);
    expect(south3d.filter((b) => b.kind === 'pier')).toHaveLength(2);
    expect(south3d.filter((b) => b.kind === 'sill')).toHaveLength(0);
    expect(south3d.filter((b) => b.kind === 'lintel')).toHaveLength(1);
    expect(south3d.filter((b) => b.kind === 'frame')).toHaveLength(3);
    expect(south3d.filter((b) => b.kind === 'glass')).toHaveLength(0);

    const north3d = buildWall3DSegments(northWall, 3000, 100, true);
    expect(north3d.filter((b) => b.kind === 'pier')).toHaveLength(2);
    expect(north3d.filter((b) => b.kind === 'sill')).toHaveLength(1);
    expect(north3d.filter((b) => b.kind === 'lintel')).toHaveLength(1);
    expect(north3d.filter((b) => b.kind === 'frame')).toHaveLength(4);
    expect(north3d.filter((b) => b.kind === 'glass')).toHaveLength(1);

    const allMasonryBoxes = geom.walls.flatMap((w) => buildWall3DSegments(w, 3000, 100, false));
    for (let i = 0; i < allMasonryBoxes.length; i++) {
      for (let j = i + 1; j < allMasonryBoxes.length; j++) {
        const a = allMasonryBoxes[i];
        const b = allMasonryBoxes[j];
        const ox =
          Math.min(a.cx + a.sx / 2, b.cx + b.sx / 2) - Math.max(a.cx - a.sx / 2, b.cx - b.sx / 2);
        const oy =
          Math.min(a.cy + a.sy / 2, b.cy + b.sy / 2) - Math.max(a.cy - a.sy / 2, b.cy - b.sy / 2);
        const oz =
          Math.min(a.cz + a.sz / 2, b.cz + b.sz / 2) - Math.max(a.cz - a.sz / 2, b.cz - b.sz / 2);
        expect(ox > 0.5 && oy > 0.5 && oz > 0.5).toBe(false);
      }
    }

    const joinery = buildJoinerySchedule(geom);
    expect(joinery.reduce((s, item) => s + item.count, 0)).toBe(geom.openings.length);
    expect(joinery).toHaveLength(2);
    expect(joinery[0]).toMatchObject({
      tag: 'D1',
      kind: 'door',
      count: 1,
      widthMm: 1000,
      heightMm: 2100,
    });
    expect(joinery[1]).toMatchObject({
      tag: 'W1',
      kind: 'window',
      count: 1,
      widthMm: 1500,
      heightMm: 1200,
      sillMm: 900,
    });

    const csv = buildBoqCsv(makeProjectWithRooms([room], 3000), undefined, '04/12/2026');
    expect(csv).toContain('"D1","Flush Door / Hardwood",1000,2100,0,1');
    expect(csv).toContain('"W1","Glazed Window",1500,1200,900,1');
  });

  it('handles rooms with different exterior and interior wall thicknesses accurately', () => {
    /**
     * Hand calculation:
     *   Room A: [0..4000] × [0..3000], wallExt = 300 mm, wallInt = 150 mm
     *   Room B: [4000..7000] × [0..3000], wallExt = 150 mm, wallInt = 100 mm
     *   Built-Up = 21.00 m²
     *   Wall Footprint = 2*(4*0.30) + 2*(3*0.15) + 2.4*0.30 + 2.7*0.15 + 2.4*0.15 = 4.785 m²
     *   Carpet = 21.00 - 4.785 = 16.215 m² (Room A = 8.70 m², Room B = 7.515 m²)
     */
    const roomA: ProRoom = {
      id: 'thick-a',
      name: 'Vault Room',
      x: 0,
      y: 0,
      width: 4000,
      depth: 3000,
      wallExtMm: 300,
      wallIntMm: 150,
      doors: [],
      windows: [],
    };
    const roomB: ProRoom = {
      id: 'thin-b',
      name: 'Light Annex',
      x: 4000,
      y: 0,
      width: 3000,
      depth: 3000,
      wallExtMm: 150,
      wallIntMm: 100,
      doors: [],
      windows: [],
    };

    const geom = buildFloorPlanGeometry([roomA, roomB], 3000);
    expect(geom.builtUpAreaSqM).toBeCloseTo(21.0, 6);
    expect(geom.wallFootprintAreaSqM).toBeCloseTo(4.785, 6);
    expect(geom.carpetAreaSqM).toBeCloseTo(16.215, 6);
    expect(geom.roomMetricsById.get('thick-a')?.carpetAreaSqM).toBeCloseTo(8.7, 6);
    expect(geom.roomMetricsById.get('thin-b')?.carpetAreaSqM).toBeCloseTo(7.515, 6);

    const shared = geom.walls.find((w) => w.kind === 'interior')!;
    expect(shared.thicknessMm).toBe(150);
  });

  it('removes overlapping room area without double-counting and preserves exact area conservation across all presets', () => {
    /**
     * Hand calculation for DEFAULT_PRO_PROJECT (2BHK Villa):
     *   Raw sum = 68.22 m²; overlap between Room 2 & Room 5 = 500 mm × 1200 mm = 0.60 m²
     *   Exact Union Built-Up Area = 68.22 - 0.60 = 67.62 m²
     */
    const geom2bhk = buildFloorPlanGeometry(DEFAULT_PRO_PROJECT.rooms, 3000);
    expect(geom2bhk.rawRoomAreaSumSqM).toBeCloseTo(68.22, 6);
    expect(geom2bhk.overlappingAreaRemovedSqM).toBeCloseTo(0.6, 6);
    expect(geom2bhk.builtUpAreaSqM).toBeCloseTo(67.62, 6);

    for (const preset of PRO_STARTER_PRESETS) {
      const proj = applyStarterPreset(DEFAULT_PRO_PROJECT, preset.id);
      const geom = buildFloorPlanGeometry(proj.rooms, proj.buildingLevels.floorHeightMm);
      expect(geom.builtUpAreaSqM).toBeCloseTo(geom.carpetAreaSqM + geom.wallFootprintAreaSqM, 5);
      expect(geom.netWallAreaSqM).toBeGreaterThan(0);
      expect(geom.netWallVolumeCuM).toBeGreaterThan(0);

      const joinery = buildJoinerySchedule(geom);
      expect(joinery.reduce((s, j) => s + j.count, 0)).toBe(geom.openings.length);

      const boxes = geom.walls.flatMap((w) =>
        buildWall3DSegments(w, proj.buildingLevels.floorHeightMm, 100, false)
      );
      for (let i = 0; i < boxes.length; i++) {
        for (let j = i + 1; j < boxes.length; j++) {
          const a = boxes[i];
          const b = boxes[j];
          const ox =
            Math.min(a.cx + a.sx / 2, b.cx + b.sx / 2) - Math.max(a.cx - a.sx / 2, b.cx - b.sx / 2);
          const oy =
            Math.min(a.cy + a.sy / 2, b.cy + b.sy / 2) - Math.max(a.cy - a.sy / 2, b.cy - b.sy / 2);
          const oz =
            Math.min(a.cz + a.sz / 2, b.cz + b.sz / 2) - Math.max(a.cz - a.sz / 2, b.cz - b.sz / 2);
          expect(ox > 0.5 && oy > 0.5 && oz > 0.5).toBe(false);
        }
      }
    }
  });

  it('migrates legacy v4.1 saved projects without polygon fields and sanitizes malformed polygon payloads', () => {
    const legacySavedProject = {
      id: 'legacy-v41',
      name: 'Legacy Saved Villa',
      unitSystem: 'metric',
      rooms: [
        {
          id: 'r1',
          name: 'Hall',
          x: 0,
          y: 0,
          width: 4000,
          depth: 3000,
          wallExtMm: 230,
          wallIntMm: 115,
          doors: [{ id: 'd1', wall: 'S', offset: 1000, widthMm: 1000, tag: 'D1' }],
          windows: [],
        },
        {
          id: 'r2',
          name: 'Corrupt Polygon Fallback',
          x: 4000,
          y: 0,
          width: 3000,
          depth: 3000,
          polygon: [
            { x: 0, y: 0 },
            { x: Number.NaN, y: 100 },
          ],
          wallExtMm: 230,
          wallIntMm: 115,
          doors: [],
          windows: [],
        },
        {
          id: 'r3',
          name: 'Valid L-Room',
          x: 0,
          y: 3000,
          width: 4000,
          depth: 3000,
          polygon: [
            { x: 0, y: 3000 },
            { x: 4000, y: 3000 },
            { x: 4000, y: 5000 },
            { x: 2000, y: 5000 },
            { x: 2000, y: 6000 },
            { x: 0, y: 6000 },
          ],
          wallExtMm: 230,
          wallIntMm: 115,
          doors: [],
          windows: [],
        },
      ],
    };

    const migrated = sanitizeProProject(legacySavedProject);
    expect(migrated.id).toBe('legacy-v41');
    expect(migrated.rooms).toHaveLength(3);
    expect(migrated.rooms[0].polygon).toBeUndefined();
    expect(migrated.rooms[1].polygon).toBeUndefined();
    expect(migrated.rooms[2].polygon).toHaveLength(6);

    const metrics = computeBuildingMetrics(migrated);
    expect(metrics.builtUpPerFloorSqM).toBeCloseTo(31.0, 5);
    expect(metrics.carpetAreaPerFloorSqM).toBeGreaterThan(0);
    expect(metrics.carpetAreaPerFloorSqM).toBeLessThan(metrics.builtUpPerFloorSqM);
  });

  it('migrates realistic v4.1 single-plan JSON without floorPlans or polygon fields unchanged', () => {
    const v41Payload = {
      id: 'proj-v41-saved',
      name: 'Customer Saved 2-Storey Residence',
      unitSystem: 'metric',
      rooms: [
        {
          id: 'v41-r1',
          name: 'Hall',
          x: 0,
          y: 0,
          width: 6000,
          depth: 4000,
          wallExtMm: 230,
          wallIntMm: 115,
          doors: [{ id: 'd-1', wall: 'S', offset: 1200, widthMm: 1000, tag: 'D1' }],
          windows: [
            {
              id: 'w-1',
              wall: 'N',
              offset: 1500,
              widthMm: 1500,
              sillMm: 900,
              heightMm: 1200,
              tag: 'W1',
            },
          ],
        },
        {
          id: 'v41-r2',
          name: 'Bedroom',
          x: 6000,
          y: 0,
          width: 4000,
          depth: 4000,
          wallExtMm: 230,
          wallIntMm: 115,
          doors: [{ id: 'd-2', wall: 'W', offset: 800, widthMm: 900, tag: 'D2' }],
          windows: [
            {
              id: 'w-2',
              wall: 'E',
              offset: 1000,
              widthMm: 1200,
              sillMm: 900,
              heightMm: 1200,
              tag: 'W2',
            },
          ],
        },
      ],
      buildingLevels: {
        plinthHeightMm: 600,
        floorHeightMm: 3000,
        sillLevelMm: 900,
        lintelLevelMm: 2100,
        slabThicknessMm: 125,
        parapetHeightMm: 900,
        numFloors: 2,
      },
    };

    const migrated = sanitizeProProject(v41Payload);
    expect(migrated.floorPlans).toBeUndefined();

    // Exact union: 10 m * 4 m = 40.00 m²/flr across 2 identical floors = 80.00 m²
    const metrics = computeBuildingMetrics(migrated);
    expect(metrics.hasCustomFloorPlans).toBe(false);
    expect(metrics.groundFloorBuiltUpSqM).toBeCloseTo(40.0, 5);
    expect(metrics.totalBuiltUpAreaSqM).toBeCloseTo(80.0, 5);
    expect(metrics.totalVoidDeductionSqM).toBe(0);
    expect(metrics.totalCarpetAreaSqM).toBeCloseTo(metrics.carpetAreaPerFloorSqM * 2, 5);
    expect(computeProjectJoinerySchedule(migrated).reduce((s, j) => s + j.count, 0)).toBe(4);
  });

  it('computes distinct per-floor plans with upper-floor stair and lift void deductions cleanly', () => {
    /**
     * Hand calculation for 2-storey house on default 15 m × 20 m (300 m²) plot:
     *   - Ground Floor (floorIndex 0): single 10000 × 10000 room, 230 mm walls:
     *       Gross = Net Built-Up = 100.00 m² (Ground Coverage ignores any void input on floor 0)
     *       Wall Footprint = 100.00 - 9.54*9.54 = 100 - 91.0116 = 8.9884 m²
     *       Carpet = 91.0116 m², Joinery = 1 D1 door + 1 W1 window
     *
     *   - First Floor (floorIndex 1): smaller 8000 × 10000 room, 230 mm walls:
     *       Gross Built-Up = 80.00 m², Wall Footprint = 80.00 - 7.54*9.54 = 8.0684 m²
     *       Gross Carpet = 71.9316 m², Joinery = 1 D1 door + 1 W1 window
     *       Configured voids: stairVoidSqM = 6.0 m², liftVoidSqM = 3.0 m² => 9.0 m² total deduction
     *       Net Built-Up = 80.00 - 9.00 = 71.00 m²
     *       Net Carpet = 71.9316 - 9.00 = 62.9316 m²
     *
     *   - Totals on 300 m² plot:
     *       Ground Floor Footprint = 100.00 m² => Ground Coverage = 100 / 300 * 100 = 33.3333%
     *       Total Built-Up = 100.00 + 71.00 = 171.00 m² => Drawn FAR = 171 / 300 = 0.5700
     *       Total Carpet = 91.0116 + 62.9316 = 153.9432 m²
     */
    const groundRoom: ProRoom = {
      id: 'gf-hall',
      name: 'Ground Hall',
      x: 0,
      y: 0,
      width: 10000,
      depth: 10000,
      wallExtMm: 230,
      wallIntMm: 115,
      doors: [{ id: 'gf-d1', wall: 'S', offset: 2000, widthMm: 1000, tag: 'D1' }],
      windows: [
        {
          id: 'gf-w1',
          wall: 'N',
          offset: 2000,
          widthMm: 1500,
          sillMm: 900,
          heightMm: 1200,
          tag: 'W1',
        },
      ],
    };
    const firstRoom: ProRoom = {
      id: 'ff-hall',
      name: 'First Hall',
      x: 0,
      y: 0,
      width: 8000,
      depth: 10000,
      wallExtMm: 230,
      wallIntMm: 115,
      doors: [{ id: 'ff-d1', wall: 'S', offset: 2000, widthMm: 1000, tag: 'D1' }],
      windows: [
        {
          id: 'ff-w1',
          wall: 'N',
          offset: 2000,
          widthMm: 1500,
          sillMm: 900,
          heightMm: 1200,
          tag: 'W1',
        },
      ],
    };

    const project = sanitizeProProject({
      ...DEFAULT_PRO_PROJECT,
      rooms: [groundRoom],
      buildingLevels: {
        ...DEFAULT_PRO_PROJECT.buildingLevels,
        numFloors: 2,
      },
      sitePlot: {
        ...DEFAULT_PRO_PROJECT.sitePlot,
        proposedFloors: 2,
      },
      floorPlans: [
        {
          id: 'flr-0',
          floorIndex: 0,
          label: 'Ground Floor',
          rooms: [groundRoom],
          stairVoidSqM: 5, // Must NOT be deducted on Ground Floor (floorIndex 0)
        },
        {
          id: 'flr-1',
          floorIndex: 1,
          label: 'First Floor',
          rooms: [firstRoom],
          stairVoidSqM: 6,
          liftVoidSqM: 3,
        },
      ],
    });

    const metrics = computeBuildingMetrics(project);
    expect(metrics.hasCustomFloorPlans).toBe(true);
    expect(metrics.groundFloorBuiltUpSqM).toBeCloseTo(100.0, 5);
    expect(metrics.floorMetrics[0].voidDeductionSqM).toBe(0);
    expect(metrics.floorMetrics[1].grossBuiltUpSqM).toBeCloseTo(80.0, 5);
    expect(metrics.floorMetrics[1].builtUpSqM).toBeCloseTo(71.0, 5);
    expect(metrics.floorMetrics[1].carpetAreaSqM).toBeCloseTo(62.9316, 4);
    expect(metrics.totalVoidDeductionSqM).toBeCloseTo(9.0, 5);
    expect(metrics.totalBuiltUpAreaSqM).toBeCloseTo(171.0, 5);
    expect(metrics.totalCarpetAreaSqM).toBeCloseTo(153.9432, 4);
    expect(metrics.groundCoveragePct).toBeCloseTo(33.3333, 3);
    expect(metrics.achievedFar).toBeCloseTo(0.57, 4);

    // BOQ deducts upper-floor voids from slab concrete, plaster ceiling, and floor tiles
    const takeoff = computeBoqTakeoff(project);
    expect(takeoff.totalFloorAreaSqM).toBeCloseTo(171.0, 5);
    expect(takeoff.totalCarpetAreaSqM).toBeCloseTo(153.9432, 4);

    const noVoidProject: ProProjectState = {
      ...project,
      floorPlans: project.floorPlans?.map((f) => ({ ...f, stairVoidSqM: 0, liftVoidSqM: 0 })),
    };
    const noVoidBoq = computeBoqTakeoff(noVoidProject);
    expect(noVoidBoq.totalConcreteCuM - takeoff.totalConcreteCuM).toBeCloseTo(9.0 * 0.125, 4);
    expect(noVoidBoq.plasterAreaSqM - takeoff.plasterAreaSqM).toBeCloseTo(9.0, 4);
    expect(takeoff.tileCount).toBeLessThan(noVoidBoq.tileCount);

    // Joinery sums openings across both customized floors
    const joinery = computeProjectJoinerySchedule(project);
    expect(joinery.find((j) => j.tag === 'D1')?.count).toBe(2);
    expect(joinery.find((j) => j.tag === 'W1')?.count).toBe(2);
  });

  it('maintains net clear + internal partition = RERA-style carpet and RERA-style carpet + exterior wall = built-up across voids and presets', () => {
    const gfRooms: ProRoom[] = [
      {
        id: 'c-gf-a',
        name: 'Hall A',
        x: 0,
        y: 0,
        width: 5000,
        depth: 4000,
        wallExtMm: 230,
        wallIntMm: 115,
        doors: [],
        windows: [],
      },
      {
        id: 'c-gf-b',
        name: 'Hall B',
        x: 5000,
        y: 0,
        width: 5000,
        depth: 4000,
        wallExtMm: 230,
        wallIntMm: 115,
        doors: [],
        windows: [],
      },
    ];

    const project: ProProjectState = {
      ...DEFAULT_PRO_PROJECT,
      buildingLevels: {
        ...DEFAULT_PRO_PROJECT.buildingLevels,
        numFloors: 2,
        floorHeightMm: 3000,
      },
      rooms: gfRooms,
      floorPlans: [
        { id: 'floor-0', floorIndex: 0, label: 'Ground Floor', rooms: gfRooms },
        {
          id: 'floor-1',
          floorIndex: 1,
          label: 'First Floor',
          rooms: gfRooms,
          stairVoidSqM: 5.0,
          liftVoidSqM: 2.0,
        },
      ],
    };

    const m = computeBuildingMetrics(project);
    for (const fm of m.floorMetrics) {
      expect(fm.netClearFloorAreaSqM).toBeCloseTo(fm.carpetAreaSqM, 6);
      expect(fm.reraCarpetAreaSqM).toBeCloseTo(
        fm.netClearFloorAreaSqM + fm.interiorWallFootprintSqM,
        6
      );
      expect(fm.reraCarpetAreaSqM + fm.exteriorWallFootprintSqM).toBeCloseTo(fm.builtUpSqM, 6);
    }
    expect(m.totalReraCarpetAreaSqM).toBeCloseTo(
      m.totalNetClearFloorAreaSqM + m.totalInteriorWallFootprintSqM,
      6
    );
    expect(m.totalReraCarpetAreaSqM + m.totalExteriorWallFootprintSqM).toBeCloseTo(
      m.totalBuiltUpAreaSqM,
      6
    );
  });
});
