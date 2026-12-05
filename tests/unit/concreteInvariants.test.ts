import fs from 'node:fs';
import path from 'node:path';
import { parse as parseCsv } from 'csv-parse/sync';
import { describe, expect, it } from 'vitest';
import { DEFAULT_PRO_PROJECT, ProProjectState } from '../../src/types/pro';
import {
  buildBoqCsv,
  COLUMN_DENSITY_WARNING_SQM_PER_COL,
  computeBoqTakeoff,
} from '../../src/utils/proExport';
import { computeBuildingMetrics } from '../../src/utils/proMetrics';
import { applyStarterPreset, PRO_STARTER_PRESETS } from '../../src/utils/proPresets';

describe('Task D: Concrete & Quantity Invariants and Preset Benchmarks', () => {
  for (const preset of PRO_STARTER_PRESETS) {
    it(`satisfies all concrete breakdown, floor-scaling, built-up-scaling, and CSV parity invariants for ${preset.id}`, () => {
      const project = applyStarterPreset(DEFAULT_PRO_PROJECT, preset.id);
      const metrics = computeBuildingMetrics(project);
      const boq = computeBoqTakeoff(project);
      const b = boq.concreteBreakdown;

      // 1. All parts finite and >= 0
      const parts = [
        b.footingsCuM,
        b.columnsCuM,
        b.plinthBeamsCuM,
        b.floorBeamsCuM,
        b.slabsCuM,
        b.stairsCuM,
      ];
      for (const val of parts) {
        expect(Number.isFinite(val)).toBe(true);
        expect(val).toBeGreaterThanOrEqual(0);
      }

      // 2. Parts sum cleanly to totalConcreteCuM
      const sumParts = parts.reduce((acc, v) => acc + v, 0);
      expect(sumParts).toBeCloseTo(boq.totalConcreteCuM, 8);

      // 3. Adding a floor strictly increases total concrete
      const plusOneFloor: ProProjectState = {
        ...project,
        buildingLevels: {
          ...project.buildingLevels,
          numFloors: (project.buildingLevels.numFloors ?? 1) + 1,
        },
      };
      const plusFloorBoq = computeBoqTakeoff(plusOneFloor);
      expect(plusFloorBoq.totalConcreteCuM).toBeGreaterThan(boq.totalConcreteCuM);
      expect(plusFloorBoq.concreteBreakdown.slabsCuM).toBeGreaterThan(b.slabsCuM);

      // 4. Increasing built-up area with identical column grid strictly increases slab concrete
      const expandedBuiltUp: ProProjectState = {
        ...project,
        rooms: [
          ...project.rooms,
          {
            id: 'extra-wing',
            name: 'Utility Extension',
            x: metrics.maxX + 500,
            y: 0,
            width: 3000,
            depth: 3000,
            wallExtMm: 230,
            wallIntMm: 115,
            doors: [],
            windows: [],
            floorType: 'vitrified',
          },
        ],
      };
      const expandedBoq = computeBoqTakeoff(expandedBuiltUp);
      expect(expandedBoq.concreteBreakdown.slabsCuM).toBeGreaterThan(b.slabsCuM);
      expect(expandedBoq.totalConcreteCuM).toBeGreaterThan(boq.totalConcreteCuM);

      // 5. Per-element breakdown matches BOQ CSV lines cleanly
      const csv = buildBoqCsv(project, undefined, '06/12/2026');
      const rows = parseCsv(csv, { relax_column_count: true }) as string[][];
      const findVol = (labelPrefix: string) => {
        const row = rows.find((r) => (r[0] ?? '').startsWith(labelPrefix));
        expect(row, `Missing CSV concrete row "${labelPrefix}"`).toBeTruthy();
        return Number(row?.[1] ?? NaN);
      };

      expect(findVol('Isolated Footings')).toBeCloseTo(Number(b.footingsCuM.toFixed(2)), 2);
      expect(findVol('RCC Columns')).toBeCloseTo(Number(b.columnsCuM.toFixed(2)), 2);
      expect(findVol('Plinth Beams')).toBeCloseTo(Number(b.plinthBeamsCuM.toFixed(2)), 2);
      expect(findVol('Floor / Roof Tie Beams')).toBeCloseTo(Number(b.floorBeamsCuM.toFixed(2)), 2);
      expect(findVol('RCC Slabs')).toBeCloseTo(Number(b.slabsCuM.toFixed(2)), 2);
      expect(findVol('Staircase Flight(s)')).toBeCloseTo(Number(b.stairsCuM.toFixed(2)), 2);
    });
  }

  it('flags unusually dense column spacing (> 1 column per 6 m2) as a non-failing warning in BOQ notes & CSV', () => {
    const oneBhk = applyStarterPreset(DEFAULT_PRO_PROJECT, '1bhk-compact');
    const oneBhkBoq = computeBoqTakeoff(oneBhk);
    expect(COLUMN_DENSITY_WARNING_SQM_PER_COL).toBe(6);
    expect(oneBhkBoq.columnDensityWarning).toContain('12 columns over 46.80 m²');
    expect(
      oneBhkBoq.concreteHeuristics.some((n) => n.startsWith('Warning (dense column layout):'))
    ).toBe(true);
    expect(buildBoqCsv(oneBhk, undefined, '06/12/2026')).toContain(
      'Warning (dense column layout):'
    );

    const twoBhk = applyStarterPreset(DEFAULT_PRO_PROJECT, '2bhk-villa');
    expect(computeBoqTakeoff(twoBhk).columnDensityWarning).toBeNull();
  });

  it('keeps docs/concrete-benchmarks.md synchronized with live preset concrete calculations', () => {
    const docPath = path.resolve(process.cwd(), 'docs', 'concrete-benchmarks.md');
    expect(fs.existsSync(docPath)).toBe(true);
    const md = fs.readFileSync(docPath, 'utf8');
    expect(md).toMatch(/licensed civil\/structural engineer/i);
    expect(md).toContain('1500 mm');

    for (const preset of PRO_STARTER_PRESETS) {
      const project = applyStarterPreset(DEFAULT_PRO_PROJECT, preset.id);
      const boq = computeBoqTakeoff(project);
      expect(md).toContain(`\`${preset.id}\``);
      expect(md).toContain(boq.totalConcreteCuM.toFixed(2));
    }
  });
});
