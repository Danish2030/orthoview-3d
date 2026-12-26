import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { buildAsciiStl } from '../core/stlWriter';
import { ProProjectState } from '../types/pro';
import { buildWall3DSegments } from '../utils/floorPlanGeometry';
import { resolveProjectFloors } from '../utils/proMetrics';

interface BoxSpec {
  cx: number;
  cy: number;
  cz: number;
  sx: number;
  sy: number;
  sz: number;
}

function appendBox(
  list: BoxSpec[],
  cx: number,
  cy: number,
  cz: number,
  sx: number,
  sy: number,
  sz: number
): void {
  if (sx > 1 && sy > 1 && sz > 1) {
    list.push({ cx, cy, cz, sx, sy, sz });
  }
}

/**
 * Generates an ASCII STL 3D mesh for a Pro building project (slabs, walls with openings,
 * columns, and isolated footings in millimetres) cleanly without requiring WebGL or DOM.
 */
export function buildProProjectStl(project: ProProjectState): string {
  const levels = project.buildingLevels;
  const plinthH = Math.max(0, levels.plinthHeightMm ?? 600);
  const floorH = Math.max(2000, levels.floorHeightMm ?? 3000);
  const slabT = Math.max(50, levels.slabThicknessMm ?? 125);
  const parapetH = Math.max(0, levels.parapetHeightMm ?? 900);
  const floors = resolveProjectFloors(project, floorH);

  const boxes: BoxSpec[] = [];

  for (const fm of floors) {
    const floorBaseY = plinthH + fm.floorIndex * (floorH + slabT);
    const explicit = project.floorPlans?.find((f) => f.floorIndex === fm.floorIndex);
    const floorRooms =
      explicit?.rooms && explicit.rooms.length > 0 ? explicit.rooms : project.rooms;

    // Room floor slabs
    for (const room of floorRooms) {
      appendBox(
        boxes,
        room.x + room.width / 2,
        floorBaseY - slabT / 2,
        room.y + room.depth / 2,
        room.width,
        slabT,
        room.depth
      );
    }

    // Wall piers, sills, and lintels around doors/windows
    for (const wall of fm.geom.walls) {
      const segs = buildWall3DSegments(wall, floorH, floorBaseY, false);
      for (const seg of segs) {
        appendBox(boxes, seg.cx, seg.cy, seg.cz, seg.sx, seg.sy, seg.sz);
      }
    }

    // Roof slab over top storey + parapet
    const topGeom = fm.geom;
    if (fm.floorIndex === floors.length - 1 && topGeom.walls.length > 0) {
      const roofW = Math.max(100, topGeom.maxX - topGeom.minX);
      const roofD = Math.max(100, topGeom.maxY - topGeom.minY);
      const roofCx = (topGeom.minX + topGeom.maxX) / 2;
      const roofCz = (topGeom.minY + topGeom.maxY) / 2;
      const roofY = floorBaseY + floorH + slabT / 2;
      appendBox(boxes, roofCx, roofY, roofCz, roofW, slabT, roofD);

      if (parapetH > 10) {
        const pw = 115;
        const pMidY = roofY + slabT / 2 + parapetH / 2;
        appendBox(boxes, roofCx, pMidY, topGeom.minY + pw / 2, roofW, parapetH, pw);
        appendBox(boxes, roofCx, pMidY, topGeom.maxY - pw / 2, roofW, parapetH, pw);
        appendBox(boxes, topGeom.minX + pw / 2, pMidY, roofCz, pw, parapetH, roofD);
        appendBox(boxes, topGeom.maxX - pw / 2, pMidY, roofCz, pw, parapetH, roofD);
      }
    }
  }

  // Structural columns & footings
  const totalColTopY = plinthH + floors.length * (floorH + slabT);
  for (const col of project.columnGrid.columns) {
    appendBox(boxes, col.x, totalColTopY / 2, col.y, col.widthMm, totalColTopY, col.depthMm);
    appendBox(boxes, col.x, -150, col.y, col.footingWidthMm, 300, col.footingLengthMm);
  }

  if (boxes.length === 0) {
    appendBox(boxes, 500, 500, 500, 1000, 1000, 1000);
  }

  const geoms: THREE.BufferGeometry[] = [];
  for (const b of boxes) {
    const g = new THREE.BoxGeometry(b.sx, b.sy, b.sz);
    g.translate(b.cx, b.cy, b.cz);
    const nonIdx = g.index ? g.toNonIndexed() : g;
    if (nonIdx !== g) g.dispose();
    nonIdx.deleteAttribute('uv');
    geoms.push(nonIdx);
  }

  const merged = geoms.length === 1 ? geoms[0] : mergeGeometries(geoms, false);
  if (geoms.length > 1) {
    for (const g of geoms) g.dispose();
  }

  const target = merged ?? new THREE.BoxGeometry(1000, 1000, 1000);
  try {
    return buildAsciiStl(target, project.name || 'VectorDesk_Building');
  } finally {
    target.dispose();
  }
}
