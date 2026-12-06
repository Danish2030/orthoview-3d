import { describe, expect, it } from 'vitest';
import { buildColumnGridFromRooms, DEFAULT_PRO_PROJECT, sanitizeProProject } from '../types/pro';
import { computeBuildingMetrics } from '../utils/proMetrics';
import { buildBoqCsv, computeBoqTakeoff } from '../utils/proExport';
import { applyStarterPreset, PRO_STARTER_PRESETS } from '../utils/proPresets';
import {
  formatArea,
  formatElevation,
  formatLength,
  formatPlotArea,
  formatVolume,
  getUnitLabel,
  toNumericUnit,
} from '../utils/proUnits';

describe('proUnits', () => {
  it('formats metric and imperial linear lengths including inch-carry edge cases', () => {
    expect(formatLength(850, 'metric')).toBe('850 mm');
    expect(formatLength(3000, 'metric')).toBe('3.00 m');
    expect(formatLength(-450, 'metric')).toBe('-450 mm');
    expect(formatLength(Number.NaN, 'metric')).toBe('0 mm');

    // 304.8 mm = exactly 12 inches -> carries over to 1'-0"
    expect(formatLength(304.8, 'imperial')).toBe(`1'-0"`);
    expect(formatLength(3048, 'imperial')).toBe(`10'-0"`);
    expect(formatLength(-1524, 'imperial')).toBe(`-5'-0"`);
  });

  it('formats signed elevations accurately', () => {
    expect(formatElevation(0, 'metric')).toBe('±0.00 m');
    expect(formatElevation(0.2, 'imperial')).toBe(`±0'-0"`);
    expect(formatElevation(600, 'metric')).toBe('+0.60 m');
    expect(formatElevation(-1200, 'metric')).toBe('-1.20 m');
    expect(formatElevation(3048, 'imperial')).toBe(`+10'-0"`);
  });

  it('formats areas, volumes, plot Cents, numeric conversions and labels', () => {
    expect(formatArea(68.22, 'metric')).toBe('68.22 m²');
    expect(formatArea(68.226, 'metric')).toBe('68.23 m²');
    expect(formatArea(-5, 'metric')).toBe('0.00 m²');
    expect(formatArea(10, 'imperial')).toBe('107.64 sq.ft');

    expect(formatVolume(24.1, 'metric')).toBe('24.1 m³');
    expect(formatVolume(10, 'imperial')).toContain('cu.ft');

    const plotMetric = formatPlotArea(300, 'metric');
    expect(plotMetric.primary).toBe('300.00 m²');
    expect(plotMetric.secondary).toBe('3,229.17 sq.ft');
    expect(plotMetric.cents).toBe('7.41 Cents');

    const plotImperial = formatPlotArea(300, 'imperial');
    expect(plotImperial.primary).toBe('3,229.17 sq.ft');
    expect(plotImperial.secondary).toBe('300.00 m²');
    expect(plotImperial.cents).toBe('7.41 Cents');

    // Internal calculation precision stays full IEEE-754 float64 (>2 decimal places)
    const defaultMetrics = computeBuildingMetrics(DEFAULT_PRO_PROJECT);
    expect(Math.abs(defaultMetrics.totalNetClearFloorAreaSqM - 56.8687)).toBeLessThan(0.001);
    expect(defaultMetrics.totalNetClearFloorAreaSqM).not.toBe(56.87);

    expect(toNumericUnit(1000, 'metric')).toBe(1);
    expect(toNumericUnit(304.8, 'imperial')).toBeCloseTo(1, 5);
    expect(getUnitLabel('metric')).toBe('m');
    expect(getUnitLabel('imperial')).toBe('ft');
  });
});

describe('proMetrics & pro.ts sanitization', () => {
  it('computes consistent building, plot, FAR and column height metrics', () => {
    const metrics = computeBuildingMetrics(DEFAULT_PRO_PROJECT);
    expect(metrics.roomCount).toBe(DEFAULT_PRO_PROJECT.rooms.length);
    expect(metrics.totalCarpetAreaSqM).toBeGreaterThan(0);
    expect(metrics.totalBuiltUpAreaSqM).toBeGreaterThanOrEqual(metrics.totalCarpetAreaSqM);
    expect(metrics.columnHeightM).toBeCloseTo(
      (1500 +
        DEFAULT_PRO_PROJECT.buildingLevels.plinthHeightMm +
        DEFAULT_PRO_PROJECT.buildingLevels.numFloors *
          (DEFAULT_PRO_PROJECT.buildingLevels.floorHeightMm +
            DEFAULT_PRO_PROJECT.buildingLevels.slabThicknessMm)) /
        1000,
      4
    );
    expect(metrics.hasZeroBuildableArea).toBe(false);
  });

  it('flags zero buildable area when combined setbacks exceed plot dimensions', () => {
    const tightPlot = {
      ...DEFAULT_PRO_PROJECT,
      sitePlot: {
        ...DEFAULT_PRO_PROJECT.sitePlot,
        plotWidthMm: 5000,
        plotDepthMm: 6000,
        setbackLeftMm: 3000,
        setbackRightMm: 2500,
      },
    };
    const metrics = computeBuildingMetrics(tightPlot);
    expect(metrics.hasZeroBuildableArea).toBe(true);
    expect(metrics.buildableFootprintSqM).toBe(0);
    expect(metrics.footprintFitsSetbackEnvelope).toBe(false);
    expect(metrics.farCompliant).toBe(false);
    expect(metrics.coverageCompliant).toBe(false);
  });

  it('computes drawn ground coverage, drawn FAR, and allowable envelope metrics for 3BHK Duplex on 300 m² plot', () => {
    /**
     * Hand calculation for 3BHK Duplex preset on default 15 m × 20 m (300 m²) plot:
     *   - Ground floor drawn built-up footprint: 106.30 m² (2 floors => 212.60 m² total drawn built-up)
     *   - Drawn ground coverage = 106.30 / 300 * 100 = 35.4333...%
     *   - Drawn FAR (achievedFar = actualPlanFar) = 212.60 / 300 = 0.708666...
     *   - Buildable setback envelope = (15 - 1.5 - 1.5) × (20 - 3 - 2) = 12 m × 15 m = 180.00 m²
     *   - Allowable envelope coverage = 180 / 300 * 100 = 60.00%
     *   - Allowable envelope FAR (2 proposed floors) = (180 * 2) / 300 = 1.20
     */
    const duplex = applyStarterPreset(DEFAULT_PRO_PROJECT, '3bhk-duplex');
    const metrics = computeBuildingMetrics(duplex);

    expect(metrics.groundFloorBuiltUpSqM).toBeCloseTo(106.3, 4);
    expect(metrics.totalBuiltUpAreaSqM).toBeCloseTo(212.6, 4);
    expect(metrics.plotAreaSqM).toBeCloseTo(300, 4);
    expect(metrics.groundCoveragePct).toBeCloseTo(35.4333, 3);
    expect(metrics.achievedFar).toBeCloseTo(0.7087, 3);
    expect(metrics.actualPlanFar).toBeCloseTo(metrics.achievedFar, 6);
    expect(metrics.allowableGroundCoveragePct).toBeCloseTo(60.0, 4);
    expect(metrics.allowableEnvelopeFar).toBeCloseTo(1.2, 4);
    expect(metrics.footprintFitsSetbackEnvelope).toBe(true);
    expect(metrics.coverageCompliant).toBe(true);
    expect(metrics.farCompliant).toBe(true);
  });

  it('decouples drawn compliance from allowable envelope limits in both directions', () => {
    const duplex = applyStarterPreset(DEFAULT_PRO_PROJECT, '3bhk-duplex');

    // Case A: Allowable envelope (60% coverage, 1.20 FAR) exceeds bylaw caps (40% / 0.75),
    // while drawn 3BHK building (35.43% coverage, 0.7087 FAR) still passes.
    const drawnPassesEnvelopeFails = computeBuildingMetrics({
      ...duplex,
      sitePlot: {
        ...duplex.sitePlot,
        maxGroundCoveragePct: 40,
        maxPermissibleFar: 0.75,
      },
    });
    expect(drawnPassesEnvelopeFails.allowableGroundCoveragePct).toBeCloseTo(60, 4);
    expect(drawnPassesEnvelopeFails.allowableEnvelopeFar).toBeCloseTo(1.2, 4);
    expect(drawnPassesEnvelopeFails.coverageCompliant).toBe(true);
    expect(drawnPassesEnvelopeFails.farCompliant).toBe(true);

    // Case B: Tight setback envelope (9 m × 10 m = 90 m² => 30% coverage, 1F => 0.30 FAR) fits
    // within bylaw limits (35% / 0.50), while drawn 3BHK (35.43% coverage, 0.7087 FAR) fails both.
    const drawnFailsEnvelopePasses = computeBuildingMetrics({
      ...duplex,
      sitePlot: {
        ...duplex.sitePlot,
        setbackLeftMm: 3000,
        setbackRightMm: 3000,
        setbackFrontMm: 5000,
        setbackRearMm: 5000,
        proposedFloors: 1,
        maxGroundCoveragePct: 35,
        maxPermissibleFar: 0.5,
      },
    });
    expect(drawnFailsEnvelopePasses.allowableGroundCoveragePct).toBeCloseTo(30, 4);
    expect(drawnFailsEnvelopePasses.allowableEnvelopeFar).toBeCloseTo(0.3, 4);
    expect(drawnFailsEnvelopePasses.footprintFitsSetbackEnvelope).toBe(false);
    expect(drawnFailsEnvelopePasses.coverageCompliant).toBe(false);
    expect(drawnFailsEnvelopePasses.farCompliant).toBe(false);
  });

  it('sanitizes malformed, partial, or out-of-range localStorage payloads safely', () => {
    expect(sanitizeProProject(null)).toEqual(DEFAULT_PRO_PROJECT);
    expect(sanitizeProProject('corrupt')).toEqual(DEFAULT_PRO_PROJECT);

    const sanitized = sanitizeProProject({
      unitSystem: 'martian',
      activeLayerIds: ['A-WALL', 'NOT-A-LAYER'],
      rooms: [
        {
          id: 'r-test',
          name: 'Room 1',
          x: -999999,
          y: Number.NaN,
          width: 200, // clamped to >= 900
          depth: 999999, // clamped to <= 30000
          doors: [{ wall: 'Z', offset: 100, widthMm: 50 }],
          windows: [{ wall: 'E', widthMm: 10000, heightMm: 100 }],
          floorType: 'lava',
        },
      ],
      buildingLevels: { numFloors: 99, floorHeightMm: 100 },
      staircase: { type: 'spiral-invalid', riserMm: 999 },
    });

    expect(sanitized.unitSystem).toBe('metric');
    expect(sanitized.activeLayerIds).toEqual(['A-WALL']);
    expect(sanitized.rooms).toHaveLength(1);
    expect(sanitized.rooms[0].width).toBe(900);
    expect(sanitized.rooms[0].depth).toBe(30000);
    expect(sanitized.rooms[0].doors[0].wall).toBe('S');
    expect(sanitized.rooms[0].doors[0].widthMm).toBe(600);
    expect(sanitized.rooms[0].floorType).toBe('vitrified');
    expect(sanitized.buildingLevels.numFloors).toBe(12);
    expect(sanitized.buildingLevels.floorHeightMm).toBe(2200);
    expect(sanitized.staircase.type).toBe(DEFAULT_PRO_PROJECT.staircase.type);
    expect(sanitized.staircase.riserMm).toBe(220);
  });

  it('builds structural column grids dynamically from room layouts and preserves starter settings', () => {
    for (const preset of PRO_STARTER_PRESETS) {
      const next = applyStarterPreset(
        { ...DEFAULT_PRO_PROJECT, unitSystem: 'imperial' },
        preset.id
      );
      expect(next.unitSystem).toBe('imperial');
      expect(next.rooms.length).toBeGreaterThan(0);
      expect(next.columnGrid.xSpans.length).toBeGreaterThan(0);
      expect(next.columnGrid.ySpans.length).toBeGreaterThan(0);
      expect(next.columnGrid.columns.length).toBeGreaterThan(0);

      const rebuilt = buildColumnGridFromRooms(next.rooms, next.columnGrid);
      expect(rebuilt.columns.length).toBeGreaterThan(0);
    }
  });

  it('preserves explicit zero values for plinth, parapet, and setbacks across sanitize, metrics, and BOQ', () => {
    const zeroProject = sanitizeProProject({
      ...DEFAULT_PRO_PROJECT,
      buildingLevels: {
        ...DEFAULT_PRO_PROJECT.buildingLevels,
        plinthHeightMm: 0,
        parapetHeightMm: 0,
      },
      sitePlot: {
        ...DEFAULT_PRO_PROJECT.sitePlot,
        setbackFrontMm: 0,
        setbackRearMm: 0,
        setbackLeftMm: 0,
        setbackRightMm: 0,
      },
    });

    expect(zeroProject.buildingLevels.plinthHeightMm).toBe(0);
    expect(zeroProject.buildingLevels.parapetHeightMm).toBe(0);
    expect(zeroProject.sitePlot.setbackFrontMm).toBe(0);
    expect(zeroProject.sitePlot.setbackRearMm).toBe(0);
    expect(zeroProject.sitePlot.setbackLeftMm).toBe(0);
    expect(zeroProject.sitePlot.setbackRightMm).toBe(0);

    const metrics = computeBuildingMetrics(zeroProject);
    // 1F * (3000 + 125) + 0 plinth + 0 parapet = 3125 mm
    expect(metrics.totalHeightAboveGlMm).toBe(3125);
    expect(metrics.columnHeightM).toBeCloseTo(4.625, 4);
    expect(metrics.allowableGroundCoveragePct).toBeCloseTo(100, 4);
    expect(metrics.validationErrors).toEqual([]);

    const defaultBoq = computeBoqTakeoff(DEFAULT_PRO_PROJECT);
    const zeroPlinthBoq = computeBoqTakeoff(zeroProject);
    // Zero plinth lowers column concrete volume below default 600mm plinth project
    expect(zeroPlinthBoq.totalConcreteCuM).toBeLessThan(defaultBoq.totalConcreteCuM);
  });

  it('reports explicit validation errors and warnings for physically invalid inputs', () => {
    const invalidMetrics = computeBuildingMetrics({
      ...DEFAULT_PRO_PROJECT,
      buildingLevels: {
        ...DEFAULT_PRO_PROJECT.buildingLevels,
        plinthHeightMm: -100,
        parapetHeightMm: -50,
        slabThicknessMm: 0,
        floorHeightMm: 1900,
        numFloors: 0,
      },
      sitePlot: {
        ...DEFAULT_PRO_PROJECT.sitePlot,
        plotWidthMm: 0,
        plotDepthMm: -500,
        setbackFrontMm: -200,
        proposedFloors: 0,
        maxPermissibleFar: 0,
        maxGroundCoveragePct: 120,
      },
    });

    expect(invalidMetrics.validationErrors).toContain('Plinth height cannot be negative.');
    expect(invalidMetrics.validationErrors).toContain('Parapet height cannot be negative.');
    expect(invalidMetrics.validationErrors).toContain(
      'Roof slab thickness must be greater than 0 mm.'
    );
    expect(invalidMetrics.validationErrors).toContain('Number of floors must be at least 1.');
    expect(invalidMetrics.validationErrors).toContain('Plot width must be greater than 0 mm.');
    expect(invalidMetrics.validationErrors).toContain('Plot depth must be greater than 0 mm.');
    expect(invalidMetrics.validationErrors).toContain('Plot setbacks cannot be negative.');
    expect(invalidMetrics.validationErrors).toContain('Proposed storeys must be at least 1.');
    expect(invalidMetrics.validationErrors).toContain(
      'Max permissible FAR must be greater than 0.'
    );
    expect(invalidMetrics.validationErrors).toContain(
      'Max ground coverage (%) must be greater than 0 and at most 100%.'
    );
    expect(invalidMetrics.validationWarnings).toContain(
      'Floor-to-ceiling clear height below 2100 mm may violate habitable headroom rules.'
    );
    expect(invalidMetrics.farCompliant).toBe(false);
    expect(invalidMetrics.coverageCompliant).toBe(false);
  });

  it('produces physically ordered concrete breakdown with beams, plinth beam, 1500mm pedestal, and documented heuristics across all 4 presets', () => {
    const byId = Object.fromEntries(
      PRO_STARTER_PRESETS.map((preset) => {
        const proj = applyStarterPreset(DEFAULT_PRO_PROJECT, preset.id);
        const boq = computeBoqTakeoff(proj);
        const metrics = computeBuildingMetrics(proj);
        const cb = boq.concreteBreakdown;
        expect(cb.columnHeightM).toBeCloseTo(metrics.columnHeightM, 6);
        expect(cb.plinthBeamsCuM).toBeGreaterThan(0);
        expect(cb.floorBeamsCuM).toBeGreaterThan(0);
        expect(
          cb.footingsCuM +
            cb.columnsCuM +
            cb.plinthBeamsCuM +
            cb.floorBeamsCuM +
            cb.slabsCuM +
            cb.stairsCuM
        ).toBeCloseTo(boq.totalConcreteCuM, 6);
        return [preset.id, boq] as const;
      })
    );

    expect(byId['1bhk-compact'].totalConcreteCuM).toBeLessThan(byId['2bhk-villa'].totalConcreteCuM);
    expect(byId['2bhk-villa'].totalConcreteCuM).toBeLessThan(
      byId['commercial-shop'].totalConcreteCuM
    );
    expect(byId['commercial-shop'].totalConcreteCuM).toBeLessThan(
      byId['3bhk-duplex'].totalConcreteCuM
    );
    expect(byId['1bhk-compact'].concreteBreakdown.stairsCuM).toBe(0);
    expect(byId['3bhk-duplex'].concreteBreakdown.stairsCuM).toBeGreaterThan(0);

    const noPlinthBeamBoq = computeBoqTakeoff({
      ...DEFAULT_PRO_PROJECT,
      columnGrid: { ...DEFAULT_PRO_PROJECT.columnGrid, showPlinthBeam: false },
    });
    expect(noPlinthBeamBoq.concreteBreakdown.plinthBeamsCuM).toBe(0);

    const csv = buildBoqCsv(DEFAULT_PRO_PROJECT, undefined, '04/12/2026');
    expect(csv).toContain('CONCRETE ELEMENT BREAKDOWN (HEURISTIC ESTIMATE)');
    expect(csv).toContain('1500 mm foundation pedestal heuristic');
  });
});
