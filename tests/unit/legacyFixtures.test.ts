import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LocalStorageProjectStore } from '../../src/services/providers';
import { DEFAULT_PRO_PROJECT, ProProjectState, sanitizeProProject } from '../../src/types/pro';
import { buildBoqCsv, buildProProjectDxf, computeBoqTakeoff } from '../../src/utils/proExport';
import { computeBuildingMetrics } from '../../src/utils/proMetrics';
import {
  CURRENT_STORAGE_SCHEMA_VERSION,
  inspectStorageSchema,
  STORAGE_KEYS,
} from '../../src/utils/storage';

interface LegacyFixtureFile {
  tag: string;
  gitRef: string;
  gitCommit: string;
  capturedAt: string;
  source: string;
  storage: Record<string, string>;
}

const FIXTURES_DIR = path.resolve(process.cwd(), 'tests', 'fixtures', 'legacy');

function loadCapturedFixtures(): Array<{ fileName: string; payload: LegacyFixtureFile }> {
  if (!fs.existsSync(FIXTURES_DIR)) return [];
  const files = fs
    .readdirSync(FIXTURES_DIR)
    .filter((f) => f.endsWith('.json'))
    .sort();
  return files.map((fileName) => {
    const raw = fs.readFileSync(path.join(FIXTURES_DIR, fileName), 'utf8');
    return { fileName, payload: JSON.parse(raw) as LegacyFixtureFile };
  });
}

function assertAllNumbersFinite(value: unknown, trail = 'root'): void {
  if (typeof value === 'number') {
    expect(Number.isFinite(value), `Non-finite number at ${trail}: ${value}`).toBe(true);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, idx) => assertAllNumbersFinite(item, `${trail}[${idx}]`));
    return;
  }
  if (value && typeof value === 'object') {
    for (const [key, v] of Object.entries(value)) {
      assertAllNumbersFinite(v, `${trail}.${key}`);
    }
  }
}

describe('Task A: Captured Legacy-Data Migration & Storage Resilience', () => {
  const fixtures = loadCapturedFixtures();

  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('has real captured legacy browser fixtures under tests/fixtures/legacy/', () => {
    expect(fixtures.length).toBeGreaterThanOrEqual(3);
  });

  for (const { fileName, payload } of fixtures) {
    it(`migrates real app-captured ${fileName} cleanly through load, metrics, BOQ, DXF, and CSV`, () => {
      for (const [k, v] of Object.entries(payload.storage)) {
        localStorage.setItem(k, v);
      }

      const rawLegacyPro = JSON.parse(
        payload.storage[STORAGE_KEYS.PRO_PROJECT] || '{}'
      ) as Partial<ProProjectState> & {
        buildingLevels?: { plinthHeightMm?: number; numFloors?: number };
        sitePlot?: { plotWidthMm?: number };
      };

      expect(inspectStorageSchema(STORAGE_KEYS.PRO_PROJECT).status).toBe('legacy');

      const store = new LocalStorageProjectStore();
      const loaded = store.loadProProject(DEFAULT_PRO_PROJECT);
      const sanitized = sanitizeProProject(rawLegacyPro);

      expect(loaded).toEqual(sanitized);

      // Schema marker is upgraded cleanly to CURRENT_STORAGE_SCHEMA_VERSION without losing user values
      expect(inspectStorageSchema(STORAGE_KEYS.PRO_PROJECT)).toEqual({
        status: 'current',
        schemaVersion: CURRENT_STORAGE_SCHEMA_VERSION,
      });

      const upgradedEnvelope = JSON.parse(
        localStorage.getItem(STORAGE_KEYS.PRO_PROJECT) || '{}'
      ) as {
        __vdSchema?: number;
        data?: ProProjectState;
      };
      expect(upgradedEnvelope.__vdSchema).toBe(CURRENT_STORAGE_SCHEMA_VERSION);
      expect(upgradedEnvelope.data?.name).toBe(rawLegacyPro.name);
      expect(upgradedEnvelope.data?.unitSystem).toBe(rawLegacyPro.unitSystem);
      expect(upgradedEnvelope.data?.rooms.length).toBe(rawLegacyPro.rooms?.length);
      expect(upgradedEnvelope.data?.rooms.map((r) => r.name)).toEqual(
        rawLegacyPro.rooms?.map((r) => r.name)
      );
      expect(upgradedEnvelope.data?.rooms[0]?.width).toBe(rawLegacyPro.rooms?.[0]?.width);
      expect(upgradedEnvelope.data?.buildingLevels.plinthHeightMm).toBe(
        rawLegacyPro.buildingLevels?.plinthHeightMm
      );
      expect(upgradedEnvelope.data?.sitePlot.plotWidthMm).toBe(rawLegacyPro.sitePlot?.plotWidthMm);

      // Metrics & BOQ invariants
      const metrics = computeBuildingMetrics(loaded);
      const takeoff = computeBoqTakeoff(loaded);

      assertAllNumbersFinite(metrics, `${fileName}.metrics`);
      assertAllNumbersFinite(takeoff, `${fileName}.takeoff`);

      expect(metrics.totalBuiltUpAreaSqM).toBeGreaterThan(0);
      expect(metrics.totalNetClearFloorAreaSqM).toBeGreaterThan(0);
      expect(metrics.totalNetClearFloorAreaSqM).toBeLessThanOrEqual(metrics.totalBuiltUpAreaSqM);

      const expectedCoveragePct = (metrics.groundFloorBuiltUpSqM / metrics.plotAreaSqM) * 100;
      const expectedFar = metrics.totalBuiltUpAreaSqM / metrics.plotAreaSqM;
      expect(metrics.groundCoveragePct).toBeCloseTo(expectedCoveragePct, 4);
      expect(metrics.achievedFar).toBeCloseTo(expectedFar, 4);
      expect(metrics.actualPlanFar).toBeCloseTo(expectedFar, 4);

      // CAD DXF & BOQ CSV generation
      const dxf = buildProProjectDxf(loaded);
      expect(dxf).toContain('$ACADVER');
      expect(dxf).toContain('AC1009');
      expect(dxf).toContain('A-WALL');
      expect(dxf).toContain('EOF');
      expect(dxf).not.toContain('NaN');
      expect(dxf).not.toContain('Infinity');

      const csv = buildBoqCsv(loaded, undefined, '06/12/2026');
      expect(csv).toContain('VECTORDESK PROFESSIONAL BILL OF QUANTITIES (BOQ)');
      expect(csv).not.toContain('NaN');
      expect(csv).not.toContain('Infinity');
    });
  }

  it('preserves explicit zero plinth height across unwrapped legacy payloads and upgrades schema', () => {
    const legacyZeroPlinth = {
      name: 'Zero Plinth Legacy Project',
      unitSystem: 'metric',
      rooms: DEFAULT_PRO_PROJECT.rooms,
      buildingLevels: {
        plinthHeightMm: 0,
        floorHeightMm: 3000,
        sillLevelMm: 900,
        lintelLevelMm: 2100,
        slabThicknessMm: 125,
        parapetHeightMm: 0,
        numFloors: 2,
      },
    };
    localStorage.setItem(STORAGE_KEYS.PRO_PROJECT, JSON.stringify(legacyZeroPlinth));

    const store = new LocalStorageProjectStore();
    const migrated = store.loadProProject(DEFAULT_PRO_PROJECT);
    expect(migrated.buildingLevels.plinthHeightMm).toBe(0);
    expect(migrated.buildingLevels.parapetHeightMm).toBe(0);
    expect(inspectStorageSchema(STORAGE_KEYS.PRO_PROJECT).schemaVersion).toBe(
      CURRENT_STORAGE_SCHEMA_VERSION
    );
  });

  it('handles empty storage, corrupted JSON, future schema version, and quota-exceeded safely', () => {
    const store = new LocalStorageProjectStore();

    // 1. Empty storage
    const fromEmpty = store.loadProProject(DEFAULT_PRO_PROJECT);
    expect(fromEmpty).toEqual(DEFAULT_PRO_PROJECT);
    expect(computeBuildingMetrics(fromEmpty).totalBuiltUpAreaSqM).toBeGreaterThan(0);

    // 2. Corrupted JSON
    localStorage.setItem(STORAGE_KEYS.PRO_PROJECT, '{not valid json');
    const fromCorrupt = store.loadProProject(DEFAULT_PRO_PROJECT);
    expect(fromCorrupt).toEqual(DEFAULT_PRO_PROJECT);

    // 3. Future schema version: must not crash and must preserve newer payload intact
    const futureRaw = JSON.stringify({
      __vdSchema: CURRENT_STORAGE_SCHEMA_VERSION + 98,
      data: { name: 'Future Schema Project' },
    });
    localStorage.setItem(STORAGE_KEYS.PRO_PROJECT, futureRaw);
    const onFutureSchema = vi.fn();
    const guardedStore = new LocalStorageProjectStore({ onFutureSchema });
    const fromFuture = guardedStore.loadProProject(DEFAULT_PRO_PROJECT);
    expect(fromFuture).toEqual(DEFAULT_PRO_PROJECT);
    expect(onFutureSchema).toHaveBeenCalledWith(
      STORAGE_KEYS.PRO_PROJECT,
      CURRENT_STORAGE_SCHEMA_VERSION + 98
    );
    expect(localStorage.getItem(STORAGE_KEYS.PRO_PROJECT)).toBe(futureRaw);

    // 4. QuotaExceededError on save
    const onQuotaExceeded = vi.fn();
    const quotaStore = new LocalStorageProjectStore({ onQuotaExceeded });
    const storageProto =
      typeof Storage !== 'undefined' && localStorage instanceof Storage
        ? Storage.prototype
        : localStorage;
    vi.spyOn(storageProto, 'setItem').mockImplementation(() => {
      const err = new Error('Quota exceeded');
      err.name = 'QuotaExceededError';
      throw err;
    });
    expect(quotaStore.saveProProject(DEFAULT_PRO_PROJECT)).toBe(false);
    expect(onQuotaExceeded).toHaveBeenCalledWith(STORAGE_KEYS.PRO_PROJECT);
  });
});
