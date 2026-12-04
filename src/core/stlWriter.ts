import * as THREE from 'three';

/**
 * Generates an ASCII STL 3D mesh for AutoCAD 3D, Fusion 360, SolidWorks, or 3D printing.
 */
export function buildAsciiStl(geometry: THREE.BufferGeometry, solidName: string): string {
  const nonIdx = geometry.index ? geometry.toNonIndexed() : geometry;
  const pos = nonIdx.getAttribute('position');
  const safeName = solidName.replace(/\W+/g, '_');
  const out: string[] = [`solid ${safeName}`];

  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const n = new THREE.Vector3();

  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i);
    b.fromBufferAttribute(pos, i + 1);
    c.fromBufferAttribute(pos, i + 2);
    ab.subVectors(b, a);
    ac.subVectors(c, a);
    n.crossVectors(ab, ac).normalize();

    out.push(`  facet normal ${n.x.toFixed(5)} ${n.y.toFixed(5)} ${n.z.toFixed(5)}`);
    out.push('    outer loop');
    out.push(`      vertex ${a.x.toFixed(4)} ${a.y.toFixed(4)} ${a.z.toFixed(4)}`);
    out.push(`      vertex ${b.x.toFixed(4)} ${b.y.toFixed(4)} ${b.z.toFixed(4)}`);
    out.push(`      vertex ${c.x.toFixed(4)} ${c.y.toFixed(4)} ${c.z.toFixed(4)}`);
    out.push('    endloop');
    out.push('  endfacet');
  }

  out.push(`endsolid ${safeName}`);
  if (nonIdx !== geometry) nonIdx.dispose();
  return out.join('\n');
}
