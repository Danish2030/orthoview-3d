import type * as THREE from 'three';

export interface WorldUVCoord {
  u: number;
  v: number;
}

/**
 * Pure box-projected world-space UV coordinate helper (`S4-02`, Section 3.3).
 *
 * Selects the dominant planar axes directly from vertex normals and divides world
 * coordinates in metres by the material's real-world `tileSizeM` so adjoining piers,
 * lintels, and multi-span walls share bit-exact texel seams and constant physical scale.
 */
export function computeWorldSpaceBoxUV(
  xM: number,
  yM: number,
  zM: number,
  nx: number,
  ny: number,
  nz: number,
  tileSizeM: number,
  uvScale = 1
): WorldUVCoord {
  const safeTileM = Number.isFinite(tileSizeM) ? Math.max(0.05, tileSizeM) : 1.0;
  const safeScale = Number.isFinite(uvScale) ? Math.min(8, Math.max(0.25, uvScale)) : 1.0;
  const divisor = safeTileM / safeScale;

  const ax = Math.abs(nx);
  const ay = Math.abs(ny);
  const az = Math.abs(nz);

  if (ay >= ax && ay >= az) {
    // Horizontal slabs, sills, lintel undersides & ground aprons project XZ plan coords
    return { u: xM / divisor, v: zM / divisor };
  }
  if (ax >= az) {
    // East / West facing vertical walls project Z along width, Y along height
    return { u: zM / divisor, v: yM / divisor };
  }
  // North / South facing vertical walls project X along width, Y along height
  return { u: xM / divisor, v: yM / divisor };
}

/**
 * Projects world-space metre triplanar box UVs in-place across every vertex of a
 * translated `BufferGeometry`. Expects vertex coordinates in world metres (`MM_TO_M`).
 */
export function applyWorldSpaceBoxUVs(
  geom: THREE.BufferGeometry,
  tileSizeM: number,
  uvScale = 1
): void {
  const pos = geom.getAttribute('position');
  const norm = geom.getAttribute('normal');
  const uv = geom.getAttribute('uv');
  if (!pos || !norm || !uv) return;

  for (let i = 0; i < pos.count; i++) {
    const { u, v } = computeWorldSpaceBoxUV(
      pos.getX(i),
      pos.getY(i),
      pos.getZ(i),
      norm.getX(i),
      norm.getY(i),
      norm.getZ(i),
      tileSizeM,
      uvScale
    );
    uv.setXY(i, u, v);
  }
  uv.needsUpdate = true;
}
