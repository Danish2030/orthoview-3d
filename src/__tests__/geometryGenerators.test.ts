import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  createSolidGeometry,
  DEFAULT_SLOTTED_CYLINDER_SPEC,
  SOLID_PRESETS,
} from '../utils/geometryGenerators';

function assertValidGeometry(geom: THREE.BufferGeometry) {
  const pos = geom.getAttribute('position');
  expect(pos).toBeDefined();
  expect(pos.count).toBeGreaterThan(0);

  for (let i = 0; i < pos.count; i++) {
    expect(Number.isFinite(pos.getX(i))).toBe(true);
    expect(Number.isFinite(pos.getY(i))).toBe(true);
    expect(Number.isFinite(pos.getZ(i))).toBe(true);
  }

  geom.computeBoundingBox();
  const size = new THREE.Vector3();
  geom.boundingBox?.getSize(size);
  expect(size.x).toBeGreaterThan(1);
  expect(size.y).toBeGreaterThan(1);
  expect(size.z).toBeGreaterThan(1);
}

describe('geometryGenerators', () => {
  it('generates valid finite 3D BufferGeometry for every preset solid', () => {
    expect(SOLID_PRESETS.length).toBeGreaterThanOrEqual(15);

    for (const preset of SOLID_PRESETS) {
      const geom = createSolidGeometry(preset.id, preset.defaultDimensions);
      assertValidGeometry(geom);
      geom.dispose();
    }
  });

  it('builds slotted cylinder bracket CSG geometry matching nominal envelope', () => {
    const geom = createSolidGeometry('slotted-cylinder-bracket', {
      length: 140,
      width: 50,
      height: 50,
    });
    assertValidGeometry(geom);
    geom.computeBoundingBox();
    const size = new THREE.Vector3();
    geom.boundingBox?.getSize(size);

    // Composite parts >110mm are proportionally scaled to 105mm max span to fit the frustum
    expect(size.x).toBeCloseTo(105, 1);
    expect(size.z).toBeCloseTo(64 * (105 / 140), 1);
    expect(size.y).toBeCloseTo(50 * (105 / 140), 1);
    geom.dispose();
  });

  it('builds stepped T-block with R10 groove matching 40×50×30 dimensions', () => {
    const geom = createSolidGeometry('stepped-t-block', {
      length: 40,
      width: 50,
      height: 30,
    });
    assertValidGeometry(geom);
    geom.computeBoundingBox();
    const size = new THREE.Vector3();
    geom.boundingBox?.getSize(size);

    expect(size.x).toBeCloseTo(40, 1);
    expect(size.y).toBeCloseTo(30, 1);
    expect(size.z).toBeCloseTo(50, 1);
    geom.dispose();
  });

  it('supports custom-composite specs and universal-cad fallback cleanly', () => {
    const custom = createSolidGeometry(
      'custom-composite',
      { length: 120, width: 48, height: 42 },
      { ...DEFAULT_SLOTTED_CYLINDER_SPEC, bossShape: 'box', hasEndSlots: false }
    );
    assertValidGeometry(custom);
    custom.dispose();

    const fallback = createSolidGeometry('universal-cad', { length: 70, width: 45, height: 35 });
    assertValidGeometry(fallback);
    fallback.dispose();
  });
});
