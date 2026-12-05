import { describe, expect, it } from 'vitest';
import { DEFAULT_PRO_PROJECT, ProProjectState } from '../../src/types/pro';
import { computeBoqTakeoff } from '../../src/utils/proExport';
import { computeBuildingMetrics } from '../../src/utils/proMetrics';

describe('Task B.1: Hand-Calculated Multi-Floor & Stair/Lift Void Checklist', () => {
  /**
   * Hand-calculated baseline rectangle:
   * - Room: 10,000 mm × 8,000 mm (`10.0 m × 8.0 m`), zero doors/windows, `wallExtMm = 230 mm` (`0.23 m`), `wallIntMm = 115 mm`.
   * - Plot: 15,000 mm × 20,000 mm => `plotAreaSqM = 300.0 m²`.
   * - `slabThicknessMm = 125 mm` (`0.125 m`), `brickType = 'clay-brick'`, `tileSizeMm = 600` (`0.36 m²/tile`).
   *
   * Ground Floor (exact arithmetic):
   * - Gross Built-Up Area = 10.0 × 8.0 = 80.0 m².
   * - Inset exterior walls by 0.23 m on all 4 sides:
   *   Clear width = 10.0 - 2(0.23) = 9.54 m; Clear depth = 8.0 - 2(0.23) = 7.54 m.
   *   Net Clear Floor Area = 9.54 × 7.54 = 71.9316 m².
   * - Exterior Wall Footprint = 80.0 - 71.9316 = 8.0684 m²; Interior Partition Footprint = 0 m².
   * - RERA-Style Carpet Estimate = 71.9316 + 0 = 71.9316 m².
   * - Ground Coverage = (80.0 / 300.0) × 100 = 26.666666...%.
   *
   * Two Floors (`numFloors = 2`) + Stair Void `3.6 m²` + Lift Void `2.25 m²` = `5.85 m²` void on Floor 2:
   * - Floor 1 (Ground): Built-Up = 80.0 m², Net Clear = 71.9316 m², Ground Coverage unchanged = 26.666666...%.
   * - Floor 2: Built-Up = 80.0 - 5.85 = 74.15 m²; Net Clear = 71.9316 - 5.85 = 66.0816 m².
   *   Floor 1 Net Clear - Floor 2 Net Clear = 5.85 m² (exact void deduction).
   * - Total Built-Up = 80.0 + 74.15 = 154.15 m².
   * - Total Drawn FAR = 154.15 / 300.0 = 0.5138333... (vs 0.266666... on 1F).
   * - Slab Concrete = 154.15 × 0.125 = 19.26875 m³ (vs 80.0 × 0.125 = 10.0 m³ on 1F).
   */
  const singleRectBase: ProProjectState = {
    ...DEFAULT_PRO_PROJECT,
    id: 'hand-calc-rect',
    name: 'Hand-Calculated 10x8 Test Building',
    rooms: [
      {
        id: 'rect-1',
        name: 'Main Hall',
        x: 0,
        y: 0,
        width: 10000,
        depth: 8000,
        wallExtMm: 230,
        wallIntMm: 115,
        doors: [],
        windows: [],
        floorType: 'vitrified',
      },
    ],
    buildingLevels: {
      ...DEFAULT_PRO_PROJECT.buildingLevels,
      plinthHeightMm: 600,
      floorHeightMm: 3000,
      slabThicknessMm: 125,
      parapetHeightMm: 900,
      numFloors: 1,
    },
    sitePlot: {
      ...DEFAULT_PRO_PROJECT.sitePlot,
      plotWidthMm: 15000,
      plotDepthMm: 20000,
      proposedFloors: 2,
    },
    boqSettings: {
      ...DEFAULT_PRO_PROJECT.boqSettings,
      brickType: 'clay-brick',
      tileSizeMm: 600,
    },
  };

  it('matches hand-calculated single-floor and 2nd-floor stair+lift void metrics identically', () => {
    const oneFloorMetrics = computeBuildingMetrics(singleRectBase);
    const oneFloorBoq = computeBoqTakeoff(singleRectBase);

    expect(oneFloorMetrics.groundFloorBuiltUpSqM).toBeCloseTo(80.0, 6);
    expect(oneFloorMetrics.totalBuiltUpAreaSqM).toBeCloseTo(80.0, 6);
    expect(oneFloorMetrics.totalNetClearFloorAreaSqM).toBeCloseTo(71.9316, 6);
    expect(oneFloorMetrics.groundCoveragePct).toBeCloseTo((80.0 / 300.0) * 100, 6);
    expect(oneFloorMetrics.achievedFar).toBeCloseTo(80.0 / 300.0, 6);
    expect(oneFloorBoq.concreteBreakdown.slabsCuM).toBeCloseTo(10.0, 6);

    const twoFloorWithVoids: ProProjectState = {
      ...singleRectBase,
      buildingLevels: {
        ...singleRectBase.buildingLevels,
        numFloors: 2,
      },
      floorPlans: [
        {
          id: 'floor-0',
          floorIndex: 0,
          label: 'Ground Floor',
          rooms: singleRectBase.rooms,
          stairVoidSqM: 3.6, // ignored on Ground Floor by contract
          liftVoidSqM: 2.25,
        },
        {
          id: 'floor-1',
          floorIndex: 1,
          label: 'Floor 2',
          rooms: singleRectBase.rooms,
          stairVoidSqM: 3.6,
          liftVoidSqM: 2.25,
        },
      ],
    };

    const twoFloorMetrics = computeBuildingMetrics(twoFloorWithVoids);
    const twoFloorBoq = computeBoqTakeoff(twoFloorWithVoids);

    // (a) Ground coverage % stays unchanged
    expect(twoFloorMetrics.groundFloorBuiltUpSqM).toBeCloseTo(80.0, 6);
    expect(twoFloorMetrics.groundCoveragePct).toBeCloseTo(oneFloorMetrics.groundCoveragePct, 6);

    // (b) Built-up, FAR, slab concrete, plaster, and tile quantities all strictly increase
    expect(twoFloorMetrics.totalBuiltUpAreaSqM).toBeCloseTo(154.15, 6);
    expect(twoFloorMetrics.totalBuiltUpAreaSqM).toBeGreaterThan(
      oneFloorMetrics.totalBuiltUpAreaSqM
    );
    expect(twoFloorMetrics.achievedFar).toBeCloseTo(154.15 / 300.0, 6);
    expect(twoFloorMetrics.achievedFar).toBeGreaterThan(oneFloorMetrics.achievedFar);
    expect(twoFloorBoq.concreteBreakdown.slabsCuM).toBeCloseTo(19.26875, 6);
    expect(twoFloorBoq.concreteBreakdown.slabsCuM).toBeGreaterThan(
      oneFloorBoq.concreteBreakdown.slabsCuM
    );
    expect(twoFloorBoq.plasterAreaSqM).toBeGreaterThan(oneFloorBoq.plasterAreaSqM);
    expect(twoFloorBoq.tileCount).toBeGreaterThan(oneFloorBoq.tileCount);

    // (c) Upper floor net clear area is smaller than ground floor by exact stair+lift void area (5.85 m²)
    const floor1 = twoFloorMetrics.floorMetrics[0];
    const floor2 = twoFloorMetrics.floorMetrics[1];
    expect(floor1.netClearFloorAreaSqM).toBeCloseTo(71.9316, 6);
    expect(floor2.netClearFloorAreaSqM).toBeCloseTo(66.0816, 6);
    expect(floor1.netClearFloorAreaSqM - floor2.netClearFloorAreaSqM).toBeCloseTo(5.85, 6);
  });

  it('never produces negative or NaN values when extreme voids exceed floor area', () => {
    const extremeVoids: ProProjectState = {
      ...singleRectBase,
      buildingLevels: {
        ...singleRectBase.buildingLevels,
        numFloors: 2,
      },
      floorPlans: [
        {
          id: 'floor-0',
          floorIndex: 0,
          label: 'Ground Floor',
          rooms: singleRectBase.rooms,
        },
        {
          id: 'floor-1',
          floorIndex: 1,
          label: 'Floor 2',
          rooms: singleRectBase.rooms,
          stairVoidSqM: 500,
          liftVoidSqM: 500,
        },
      ],
    };

    const m = computeBuildingMetrics(extremeVoids);
    const boq = computeBoqTakeoff(extremeVoids);
    const f2 = m.floorMetrics[1];

    expect(Number.isFinite(f2.netClearFloorAreaSqM)).toBe(true);
    expect(f2.netClearFloorAreaSqM).toBeGreaterThanOrEqual(0);
    expect(f2.builtUpSqM).toBeGreaterThanOrEqual(0);
    expect(f2.reraCarpetAreaSqM).toBeGreaterThanOrEqual(0);
    expect(boq.totalConcreteCuM).toBeGreaterThan(0);
    expect(boq.tileCount).toBeGreaterThan(0);
    expect(boq.plasterAreaSqM).toBeGreaterThan(0);
  });
});
