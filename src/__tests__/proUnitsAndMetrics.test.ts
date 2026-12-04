import { describe, expect, it } from 'vitest';
import {
  buildColumnGridFromRooms,
  DEFAULT_PRO_PROJECT,
  sanitizeProProject,
} from '../types/pro';
import { computeBuildingMetrics } from '../utils/proMetrics';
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
    expect(formatArea(-5, 'metric')).toBe('0.00 m²');
    expect(formatArea(10, 'imperial')).toContain('sq.ft');

    expect(formatVolume(24.1, 'metric')).toBe('24.1 m³');
    expect(formatVolume(10, 'imperial')).toContain('cu.ft');

    const plotMetric = formatPlotArea(404.68564, 'metric');
    expect(plotMetric.cents).toBe('10.00 Cents');
    expect(plotMetric.primary).toContain('m²');
    expect(formatPlotArea(404.68564, 'imperial').primary).toContain('sq.ft');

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
});
