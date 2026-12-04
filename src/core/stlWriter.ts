import * as THREE from 'three';
import { buildAsciiStlFromPositions } from './stlPositions';

/**
 * Extracts a standalone non-indexed Float32Array of triangle vertex positions
 * suitable for zero-copy Transferable handoff to a Web Worker.
 */
export function extractNonIndexedPositions(geometry: THREE.BufferGeometry): Float32Array {
  const nonIdx = geometry.index ? geometry.toNonIndexed() : geometry;
  const pos = nonIdx.getAttribute('position');
  const copy = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i += 1) {
    copy[i * 3] = pos.getX(i);
    copy[i * 3 + 1] = pos.getY(i);
    copy[i * 3 + 2] = pos.getZ(i);
  }
  if (nonIdx !== geometry) nonIdx.dispose();
  return copy;
}

/**
 * Generates an ASCII STL 3D mesh for AutoCAD 3D, Fusion 360, SolidWorks, or 3D printing.
 */
export function buildAsciiStl(geometry: THREE.BufferGeometry, solidName: string): string {
  return buildAsciiStlFromPositions(extractNonIndexedPositions(geometry), solidName);
}
