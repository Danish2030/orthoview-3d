import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { calculateProjectedBounds, SNAP_ANGLES } from '../utils/projectionMath';

describe('projectionMath', () => {
  it('computes exact projected bounds for an unrotated cuboid', () => {
    const geom = new THREE.BoxGeometry(60, 40, 20);
    const bounds = calculateProjectedBounds(geom, { x: 0, y: 0, z: 0 });

    expect(bounds.front.width).toBeCloseTo(60, 3);
    expect(bounds.front.height).toBeCloseTo(40, 3);
    expect(bounds.top.width).toBeCloseTo(60, 3);
    expect(bounds.top.height).toBeCloseTo(20, 3);
    expect(bounds.leftSide.width).toBeCloseTo(20, 3);
    expect(bounds.leftSide.height).toBeCloseTo(40, 3);

    geom.dispose();
  });

  it('swaps front/top depths accurately on a 90° X rotation', () => {
    const geom = new THREE.BoxGeometry(80, 50, 20);
    const bounds = calculateProjectedBounds(geom, { x: 90, y: 0, z: 0 });

    // Rotating 90° around X maps original Y (50) onto Z depth and original Z (20) onto Y height
    expect(bounds.front.width).toBeCloseTo(80, 3);
    expect(bounds.front.height).toBeCloseTo(20, 3);
    expect(bounds.top.width).toBeCloseTo(80, 3);
    expect(bounds.top.height).toBeCloseTo(50, 3);
    expect(bounds.leftSide.width).toBeCloseTo(50, 3);
    expect(bounds.leftSide.height).toBeCloseTo(20, 3);

    geom.dispose();
  });

  it('swaps width and depth accurately on a 90° Y rotation', () => {
    const geom = new THREE.BoxGeometry(100, 30, 40);
    const bounds = calculateProjectedBounds(geom, { x: 0, y: 90, z: 0 });

    expect(bounds.front.width).toBeCloseTo(40, 3);
    expect(bounds.front.height).toBeCloseTo(30, 3);
    expect(bounds.leftSide.width).toBeCloseTo(100, 3);
    expect(bounds.leftSide.height).toBeCloseTo(30, 3);

    geom.dispose();
  });

  it('returns safe default fallback bounds when geometry lacks a position attribute', () => {
    const emptyGeom = new THREE.BufferGeometry();
    const bounds = calculateProjectedBounds(emptyGeom, { x: 30, y: 45, z: 0 });

    expect(bounds.front).toEqual({
      minX: -25,
      maxX: 25,
      minY: -25,
      maxY: 25,
      width: 50,
      height: 50,
    });
    expect(bounds.top.width).toBe(50);
    expect(bounds.leftSide.height).toBe(50);
  });

  it('exports standard engineering snap angles', () => {
    expect(SNAP_ANGLES).toEqual([0, 30, 45, 60, 90, 180]);
  });
});
