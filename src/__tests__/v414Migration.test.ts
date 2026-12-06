import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LocalStorageProjectStore } from '../services/providers';
import { sanitizeProProject } from '../types/pro';
import { computeBuildingMetrics } from '../utils/proMetrics';
import { buildBoqCsv, buildProProjectDxf, computeBoqTakeoff } from '../utils/proExport';
import { STORAGE_KEYS } from '../utils/storage';

/**
 * Migration fixture shaped directly from git tag `v4.1.4` (`src/types/pro.ts` and
 * `src/App.tsx`): raw unwrapped `localStorage['vectordesk-pro-project']` JSON,
 * no `__vdSchema` wrapper, no `floorPlans`, no `ProRoom.polygon`, and `v4.1.4`
 * multi-storey-sized (`230x450` / `1500x1500` & `1650x1650`) column definitions.
 */
const V414_FIXTURE_RAW = {
  id: 'proj-v414-deployed-shape',
  name: 'Kochi Duplex Residence (v4.1.4)',
  unitSystem: 'metric' as const,
  activeLayerIds: ['A-WALL', 'A-DOOR', 'S-COLS', 'E-LITE', 'P-PIPE', 'M-HVAC', 'A-DIMS'],
  layers: [
    {
      id: 'A-WALL',
      label: 'Walls & Slabs (A-WALL)',
      color: '#38bdf8',
      visible: true,
      lineWeight: 0.5,
    },
    {
      id: 'A-DOOR',
      label: 'Doors & Windows (A-DOOR)',
      color: '#fbbf24',
      visible: true,
      lineWeight: 0.25,
    },
    {
      id: 'S-COLS',
      label: 'Columns & Footings (S-COLS)',
      color: '#ef4444',
      visible: true,
      lineWeight: 0.35,
    },
    {
      id: 'E-LITE',
      label: 'Electrical & Lighting (E-LITE)',
      color: '#eab308',
      visible: true,
      lineWeight: 0.25,
    },
    {
      id: 'P-PIPE',
      label: 'Plumbing & Drainage (P-PIPE)',
      color: '#06b6d4',
      visible: true,
      lineWeight: 0.3,
    },
    {
      id: 'M-HVAC',
      label: 'HVAC & Ducts (M-HVAC)',
      color: '#a855f7',
      visible: true,
      lineWeight: 0.3,
    },
    {
      id: 'A-DIMS',
      label: 'Dimensions & Grids (A-DIMS)',
      color: '#94a3b8',
      visible: true,
      lineWeight: 0.18,
    },
  ],
  rooms: [
    {
      id: 'v414-liv',
      name: 'Living Hall',
      x: 0,
      y: 0,
      width: 5000,
      depth: 4000,
      wallExtMm: 230,
      wallIntMm: 115,
      doors: [{ id: 'd1', wall: 'S', offset: 1800, widthMm: 1200, tag: 'D-Main' }],
      windows: [
        {
          id: 'w1',
          wall: 'W',
          offset: 1200,
          widthMm: 1500,
          sillMm: 900,
          heightMm: 1200,
          tag: 'W1',
        },
      ],
      floorType: 'vitrified',
    },
    {
      id: 'v414-bed',
      name: 'Bedroom',
      x: 5000,
      y: 0,
      width: 4000,
      depth: 4000,
      wallExtMm: 230,
      wallIntMm: 115,
      doors: [{ id: 'd2', wall: 'W', offset: 1500, widthMm: 900, tag: 'D2' }],
      windows: [
        {
          id: 'w2',
          wall: 'N',
          offset: 1200,
          widthMm: 1500,
          sillMm: 900,
          heightMm: 1200,
          tag: 'W1',
        },
      ],
      floorType: 'hardwood',
    },
  ],
  buildingLevels: {
    plinthHeightMm: 0,
    floorHeightMm: 3000,
    sillLevelMm: 900,
    lintelLevelMm: 2100,
    slabThicknessMm: 125,
    parapetHeightMm: 900,
    numFloors: 2,
  },
  columnGrid: {
    xSpans: [
      { label: 'A-B', spanMm: 5000 },
      { label: 'B-C', spanMm: 4000 },
    ],
    ySpans: [{ label: '1-2', spanMm: 4000 }],
    columns: [
      {
        id: 'c1',
        gridX: 'A',
        gridY: '1',
        x: 0,
        y: 0,
        widthMm: 230,
        depthMm: 450,
        footingType: 'isolated',
        footingWidthMm: 1500,
        footingLengthMm: 1500,
        mainBarsCount: 6,
        mainBarsDiaMm: 16,
        stirrupDiaMm: 8,
        stirrupSpacingMm: 150,
      },
      {
        id: 'c2',
        gridX: 'B',
        gridY: '1',
        x: 5000,
        y: 0,
        widthMm: 230,
        depthMm: 450,
        footingType: 'isolated',
        footingWidthMm: 1650,
        footingLengthMm: 1650,
        mainBarsCount: 8,
        mainBarsDiaMm: 16,
        stirrupDiaMm: 8,
        stirrupSpacingMm: 150,
      },
      {
        id: 'c3',
        gridX: 'C',
        gridY: '1',
        x: 9000,
        y: 0,
        widthMm: 230,
        depthMm: 450,
        footingType: 'isolated',
        footingWidthMm: 1500,
        footingLengthMm: 1500,
        mainBarsCount: 6,
        mainBarsDiaMm: 16,
        stirrupDiaMm: 8,
        stirrupSpacingMm: 150,
      },
    ],
    showPlinthBeam: true,
    beamWidthMm: 230,
    beamDepthMm: 380,
  },
  staircase: {
    type: 'dog-legged',
    floorHeightMm: 3000,
    riserMm: 150,
    treadMm: 300,
    flightWidthMm: 1000,
    waistSlabMm: 150,
    landingWidthMm: 1000,
    handrailHeightMm: 900,
  },
  sitePlot: {
    plotWidthMm: 12000,
    plotDepthMm: 15000,
    roadWidthMm: 7000,
    roadLocation: 'front',
    setbackFrontMm: 2500,
    setbackRearMm: 1500,
    setbackLeftMm: 1200,
    setbackRightMm: 1200,
    proposedFloors: 2,
    maxPermissibleFar: 2.0,
    maxGroundCoveragePct: 60,
    northAngleDeg: 15,
  },
  mepNodes: [
    {
      id: 'm-1',
      roomId: 'v414-liv',
      type: 'db',
      discipline: 'electrical',
      x: 300,
      y: 300,
      tag: 'DB-1',
      specs: 'Main DB',
    },
  ],
  gfcMeta: {
    projectTitle: 'KOCHI V414 RESIDENCE',
    clientName: 'A. Menon',
    architectName: 'Studio ArchForm',
    contractorName: 'BuildCo',
    drawingNo: 'VD-414-01',
    sheetSize: 'A1',
    scale: '1:100',
    northAngle: 15,
    revisions: [{ rev: 'R0', date: '01/12/2026', description: 'Issued in v4.1.4', status: 'GFC' }],
  },
  boqSettings: {
    brickType: 'clay-brick',
    tileSizeMm: 600,
    concreteGrade: 'M25',
    steelRateKg: 78,
    cementBagRate: 420,
  },
};

describe('v4.1.4-shaped localStorage project migration', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('migrates a raw unwrapped v4.1.4-shaped localStorage payload into valid metrics, BOQ, and strict AC1009 DXF', () => {
    localStorage.setItem(STORAGE_KEYS.PRO_PROJECT, JSON.stringify(V414_FIXTURE_RAW));

    const store = new LocalStorageProjectStore();
    const loaded = store.loadProProject();
    const sanitizedDirect = sanitizeProProject(V414_FIXTURE_RAW);

    expect(loaded).toEqual(sanitizedDirect);
    expect(loaded.id).toBe('proj-v414-deployed-shape');
    expect(loaded.name).toBe('Kochi Duplex Residence (v4.1.4)');
    expect(loaded.floorPlans).toBeUndefined();
    expect(loaded.rooms).toHaveLength(2);
    expect(loaded.buildingLevels.plinthHeightMm).toBe(0);
    expect(loaded.buildingLevels.numFloors).toBe(2);
    expect(loaded.columnGrid.columns).toHaveLength(3);

    const metrics = computeBuildingMetrics(loaded);
    // Two adjacent rooms forming 9 m x 4 m = 36 m² per floor, 2 floors = 72.00 m²
    expect(metrics.hasCustomFloorPlans).toBe(false);
    expect(metrics.builtUpPerFloorSqM).toBeCloseTo(36.0, 5);
    expect(metrics.totalBuiltUpAreaSqM).toBeCloseTo(72.0, 5);
    expect(metrics.plotAreaSqM).toBeCloseTo(180.0, 5);
    expect(metrics.groundCoveragePct).toBeCloseTo(20.0, 4);
    expect(metrics.achievedFar).toBeCloseTo(0.4, 4);
    expect(metrics.totalReraCarpetAreaSqM).toBeCloseTo(
      metrics.totalNetClearFloorAreaSqM + metrics.totalInteriorWallFootprintSqM,
      5
    );
    expect(metrics.totalReraCarpetAreaSqM + metrics.totalExteriorWallFootprintSqM).toBeCloseTo(
      metrics.totalBuiltUpAreaSqM,
      5
    );

    const boq = computeBoqTakeoff(loaded);
    const cb = boq.concreteBreakdown;
    expect(
      cb.footingsCuM +
        cb.columnsCuM +
        cb.plinthBeamsCuM +
        cb.floorBeamsCuM +
        cb.slabsCuM +
        cb.stairsCuM
    ).toBeCloseTo(boq.totalConcreteCuM, 6);
    expect(boq.grandTotal).toBeGreaterThan(0);

    const dxf = buildProProjectDxf(loaded);
    expect(dxf).toContain('$ACADVER\r\n1\r\nAC1009');
    expect(dxf).not.toContain('$INSUNITS');
    expect(dxf).toContain('A-WALL');

    const csv = buildBoqCsv(loaded, undefined, '05/12/2026');
    expect(csv).toContain('KOCHI V414 RESIDENCE');
    expect(csv).toContain('CONCRETE ELEMENT BREAKDOWN (HEURISTIC ESTIMATE)');
  });
});
