import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LocalStorageProjectStore } from '../services/providers';
import {
  DEFAULT_PRO_PROJECT,
  MAX_PRESERVED_UNKNOWN_BYTES,
  MAX_PRESERVED_UNKNOWN_KEYS,
  sanitizeProProject,
} from '../types/pro';
import { buildBoqCsv, buildGfcSheetSvg, buildProProjectDxf } from '../utils/proExport';

describe('A10: sanitizeProProject unknown fields preservation bag', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('omits _preservedUnknown when no unknown keys exist', () => {
    const clean = sanitizeProProject(DEFAULT_PRO_PROJECT);
    expect('_preservedUnknown' in clean).toBe(false);
    expect(clean).toEqual(DEFAULT_PRO_PROJECT);
  });

  it('preserves unrecognized future fields across repeated sanitize + localStorage save/load round-trips', () => {
    const payload = {
      ...DEFAULT_PRO_PROJECT,
      futureRenderPrefs: { mode: 'shaded', exposure: 1.15, tags: ['north', 'v2'] },
      pluginFlag: true,
      numericSeed: 42,
    };

    const store = new LocalStorageProjectStore();
    const firstPass = sanitizeProProject(payload);
    expect(firstPass._preservedUnknown).toEqual({
      futureRenderPrefs: { mode: 'shaded', exposure: 1.15, tags: ['north', 'v2'] },
      pluginFlag: true,
      numericSeed: 42,
    });

    const edited = { ...firstPass, name: 'Edited Project Name' };
    store.saveProProject(edited);

    const reloaded = store.loadProProject(DEFAULT_PRO_PROJECT);
    expect(reloaded.name).toBe('Edited Project Name');
    expect(reloaded._preservedUnknown).toEqual(firstPass._preservedUnknown);

    // Direct top-level keys on newer payload override stale bag values cleanly
    const updated = sanitizeProProject({
      ...reloaded,
      numericSeed: 99,
    });
    expect(updated._preservedUnknown?.numericSeed).toBe(99);
    expect(updated._preservedUnknown?.pluginFlag).toBe(true);
  });

  it('enforces key-count, byte-size, depth, finite-number, and prototype-key safety caps', () => {
    const rawWithUnsafe = JSON.parse(
      JSON.stringify({
        ...DEFAULT_PRO_PROJECT,
        goodField: 'kept',
        nonFiniteNum: 123,
        tooDeep: { l1: { l2: { l3: { l4: { l5: 'dropped' } } } } },
        __proto__: { polluted: true },
        constructor: { hack: true },
      })
    ) as Record<string, unknown>;
    rawWithUnsafe.nonFiniteNum = Number.NaN;
    rawWithUnsafe.fnField = () => 'ignore';

    const sanitized = sanitizeProProject(rawWithUnsafe);
    expect(sanitized._preservedUnknown?.goodField).toBe('kept');
    expect(sanitized._preservedUnknown?.nonFiniteNum).toBeUndefined();
    expect(sanitized._preservedUnknown?.fnField).toBeUndefined();
    expect(
      Object.prototype.hasOwnProperty.call(sanitized._preservedUnknown ?? {}, 'constructor')
    ).toBe(false);
    expect(
      (
        (sanitized._preservedUnknown?.tooDeep as Record<string, unknown>)?.l1 as Record<
          string,
          unknown
        >
      )?.l2
    ).toBeDefined();

    // Verify byte limit clamp cleanly prevents localStorage quota exhaustion
    const oversized: Record<string, unknown> = { ...DEFAULT_PRO_PROJECT, smallKey: 'ok' };
    oversized.hugeBlob = 'x'.repeat(MAX_PRESERVED_UNKNOWN_BYTES + 2048);
    const bounded = sanitizeProProject(oversized);
    expect(bounded._preservedUnknown).toEqual({ smallKey: 'ok' });

    // Verify max key cap
    const manyKeys: Record<string, unknown> = { ...DEFAULT_PRO_PROJECT };
    for (let i = 0; i < MAX_PRESERVED_UNKNOWN_KEYS + 10; i += 1) {
      manyKeys[`extra_${i}`] = i;
    }
    const capped = sanitizeProProject(manyKeys);
    expect(Object.keys(capped._preservedUnknown ?? {}).length).toBeLessThanOrEqual(
      MAX_PRESERVED_UNKNOWN_KEYS
    );
  });

  it('never leaks _preservedUnknown contents into DXF, GFC SVG, or BOQ CSV exports', () => {
    const marker = '__SHOULD_NEVER_RENDER_OR_EXPORT__';
    const sanitized = sanitizeProProject({
      ...DEFAULT_PRO_PROJECT,
      opaquePluginData: marker,
    });
    expect(sanitized._preservedUnknown?.opaquePluginData).toBe(marker);

    expect(buildProProjectDxf(sanitized)).not.toContain(marker);
    expect(buildGfcSheetSvg(sanitized, '', 'FLOOR PLAN', '07/12/2026')).not.toContain(marker);
    expect(buildBoqCsv(sanitized, undefined, '07/12/2026')).not.toContain(marker);
  });
});
