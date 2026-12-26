const MAX_STL_SOLID_NAME_LENGTH = 80;

function safeFixed(value: number, digits: number): string {
  return (Number.isFinite(value) ? value : 0).toFixed(digits);
}

/**
 * Pure Web-Worker-safe ASCII STL builder operating directly on non-indexed
 * vertex position coordinates [x0, y0, z0, x1, y1, z1, ...].
 * Keeps Web Workers free of Three.js bundle weight.
 */
export function buildAsciiStlFromPositions(positions: Float32Array, solidName: string): string {
  const cleanedName = solidName
    .replace(/\W+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, MAX_STL_SOLID_NAME_LENGTH);
  const safeName = cleanedName || 'VectorDesk_Solid';
  const out: string[] = [`solid ${safeName}`];

  for (let i = 0; i + 8 < positions.length; i += 9) {
    const ax = positions[i];
    const ay = positions[i + 1];
    const az = positions[i + 2];

    const bx = positions[i + 3];
    const by = positions[i + 4];
    const bz = positions[i + 5];

    const cx = positions[i + 6];
    const cy = positions[i + 7];
    const cz = positions[i + 8];

    const abx = bx - ax;
    const aby = by - ay;
    const abz = bz - az;

    const acx = cx - ax;
    const acy = cy - ay;
    const acz = cz - az;

    let nx = aby * acz - abz * acy;
    let ny = abz * acx - abx * acz;
    let nz = abx * acy - aby * acx;
    const len = Math.hypot(nx, ny, nz);
    if (len > 0) {
      nx /= len;
      ny /= len;
      nz /= len;
    }

    out.push(`  facet normal ${safeFixed(nx, 5)} ${safeFixed(ny, 5)} ${safeFixed(nz, 5)}`);
    out.push('    outer loop');
    out.push(`      vertex ${safeFixed(ax, 4)} ${safeFixed(ay, 4)} ${safeFixed(az, 4)}`);
    out.push(`      vertex ${safeFixed(bx, 4)} ${safeFixed(by, 4)} ${safeFixed(bz, 4)}`);
    out.push(`      vertex ${safeFixed(cx, 4)} ${safeFixed(cy, 4)} ${safeFixed(cz, 4)}`);
    out.push('    endloop');
    out.push('  endfacet');
  }

  out.push(`endsolid ${safeName}`);
  return out.join('\n');
}
