import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_PRO_PROJECT } from '../types/pro';
import {
  ACCENT_THEMES,
  getAccentConfig,
  getResolvedAccent,
  getSavedAccent,
  saveAccent,
} from '../utils/accentTheme';
import { EXAM_BANK_24EST1004C } from '../utils/examBank';
import { computeBoqTakeoff } from '../utils/proExport';

describe('accentTheme', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('exposes all 4 themes with distinct light and dark resolved tokens', () => {
    expect(ACCENT_THEMES.map((t) => t.id)).toEqual(['mono', 'cyan', 'emerald', 'amber']);

    for (const theme of ACCENT_THEMES) {
      const dark = getResolvedAccent(theme.id, true);
      const light = getResolvedAccent(theme.id, false);
      expect(dark.hex).toBe(theme.hex);
      expect(light.hex).toBe(theme.lightHex);
      expect(dark.onAccent).toBe('#09090b');
      expect(light.onAccent).toBe('#ffffff');
    }

    // Fallback check
    expect(getAccentConfig('mono').id).toBe('mono');
  });

  it('persists and restores saved accent safely from localStorage', () => {
    expect(getSavedAccent()).toBe('mono');
    saveAccent('emerald');
    expect(getSavedAccent()).toBe('emerald');

    localStorage.setItem('orthoview-accent', 'invalid-accent');
    expect(getSavedAccent()).toBe('mono');
  });
});

describe('examBank & BOQ takeoff', () => {
  it('ships complete valid Q1–Q10 exam bank entries', () => {
    expect(EXAM_BANK_24EST1004C).toHaveLength(10);
    const ids = new Set(EXAM_BANK_24EST1004C.map((q) => q.id));
    expect(ids.size).toBe(10);

    for (const q of EXAM_BANK_24EST1004C) {
      expect(q.title.length).toBeGreaterThan(3);
      expect(q.statement.length).toBeGreaterThan(20);
      expect(['orthographic', 'lines', 'planometric']).toContain(q.targetModule);
    }
  });

  it('scales BOQ takeoff by numFloors and switches brick vs AAC block counts', () => {
    const singleFloor = computeBoqTakeoff({
      ...DEFAULT_PRO_PROJECT,
      buildingLevels: { ...DEFAULT_PRO_PROJECT.buildingLevels, numFloors: 1 },
      boqSettings: {
        ...DEFAULT_PRO_PROJECT.boqSettings,
        brickType: 'clay-brick',
        concreteGrade: 'M25',
      },
    });

    const twoFloors = computeBoqTakeoff({
      ...DEFAULT_PRO_PROJECT,
      buildingLevels: { ...DEFAULT_PRO_PROJECT.buildingLevels, numFloors: 2 },
      boqSettings: {
        ...DEFAULT_PRO_PROJECT.boqSettings,
        brickType: 'aac-block',
        concreteGrade: 'M20',
      },
    });

    expect(twoFloors.totalFloorAreaSqM).toBeCloseTo(singleFloor.totalFloorAreaSqM * 2, 5);
    expect(twoFloors.totalConcreteCuM).toBeGreaterThan(singleFloor.totalConcreteCuM);
    expect(twoFloors.brickCount).toBeLessThan(singleFloor.brickCount); // AAC uses 42 blocks/m3 vs 500 bricks/m3
    expect(singleFloor.rows).toHaveLength(6);
    expect(twoFloors.grandTotal).toBeGreaterThan(0);
  });
});
