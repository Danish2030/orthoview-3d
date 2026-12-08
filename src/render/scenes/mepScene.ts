import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { MepNode, ProRoom } from '../../types/pro';
import { buildFloorPlanGeometry } from '../../utils/floorPlanGeometry';
import type { ResourceTracker } from '../core/ResourceTracker';
import { mmBoundsToM, mmToM } from '../core/units';
import type { RenderMode } from '../core/RenderHost';

export interface DeclutteredMepLabel {
  nodeId: string;
  xMm: number;
  yMm: number;
  anchor: 'start' | 'end' | 'middle';
  leaderRequired: boolean;
}

interface Box2D {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

function boxesOverlap(a: Box2D, b: Box2D): boolean {
  return a.minX < b.maxX && a.maxX > b.minX && a.minY < b.maxY && a.maxY > b.minY;
}

/**
 * Pure label-collision decluttering helper (`S7-03`).
 * Computes non-overlapping 2D SVG label positions around closely spaced MEP nodes
 * so tags (`LT-1`, `AC-1`, `TAP-1`, etc.) never stack over one another.
 */
export function declutterMepLabels(nodes: readonly MepNode[]): Record<string, DeclutteredMepLabel> {
  const placed: Box2D[] = [];
  const result: Record<string, DeclutteredMepLabel> = {};

  for (const node of nodes) {
    const estW = Math.max(240, node.tag.length * 88 + 80);
    const estH = 170;

    const candidates: Array<{
      dx: number;
      dy: number;
      anchor: 'start' | 'end' | 'middle';
      leader: boolean;
    }> = [
      { dx: 120, dy: 40, anchor: 'start', leader: false },
      { dx: -120, dy: 40, anchor: 'end', leader: false },
      { dx: 0, dy: -145, anchor: 'middle', leader: false },
      { dx: 0, dy: 210, anchor: 'middle', leader: false },
      { dx: 260, dy: -165, anchor: 'start', leader: true },
      { dx: -260, dy: -165, anchor: 'end', leader: true },
      { dx: 260, dy: 245, anchor: 'start', leader: true },
      { dx: -260, dy: 245, anchor: 'end', leader: true },
      { dx: 0, dy: -330, anchor: 'middle', leader: true },
      { dx: 0, dy: 380, anchor: 'middle', leader: true },
    ];

    let chosen = candidates[0];
    let chosenBox: Box2D = {
      minX: node.x + chosen.dx,
      maxX: node.x + chosen.dx + estW,
      minY: node.y + chosen.dy - estH * 0.75,
      maxY: node.y + chosen.dy + estH * 0.25,
    };

    for (let idx = 0; idx < candidates.length; idx++) {
      const c = candidates[idx];
      const lx = node.x + c.dx;
      const ly = node.y + c.dy;
      const box: Box2D =
        c.anchor === 'start'
          ? { minX: lx, maxX: lx + estW, minY: ly - estH * 0.75, maxY: ly + estH * 0.25 }
          : c.anchor === 'end'
            ? { minX: lx - estW, maxX: lx, minY: ly - estH * 0.75, maxY: ly + estH * 0.25 }
            : {
                minX: lx - estW * 0.5,
                maxX: lx + estW * 0.5,
                minY: ly - estH * 0.75,
                maxY: ly + estH * 0.25,
              };

      if (!placed.some((p) => boxesOverlap(p, box))) {
        chosen = c;
        chosenBox = box;
        break;
      }
      if (idx === candidates.length - 1) {
        // Guaranteed staggered fallback row if dense cluster fills first 10 rings
        const ring = placed.length;
        const extraY = (ring % 2 === 0 ? -1 : 1) * (420 + ring * 65);
        chosen = { dx: 140, dy: extraY, anchor: 'start', leader: true };
        chosenBox = {
          minX: node.x + 140,
          maxX: node.x + 140 + estW,
          minY: node.y + extraY - estH * 0.75,
          maxY: node.y + extraY + estH * 0.25,
        };
      }
    }

    placed.push(chosenBox);
    result[node.id] = {
      nodeId: node.id,
      xMm: node.x + chosen.dx,
      yMm: node.y + chosen.dy,
      anchor: chosen.anchor,
      leaderRequired: chosen.leader,
    };
  }

  return result;
}

export interface MepSceneOptions {
  rooms: ProRoom[];
  mepNodes: MepNode[];
  floorHeightMm: number;
  showElec: boolean;
  showPlumb: boolean;
  showHvac: boolean;
  mode: RenderMode;
  isDark: boolean;
  tracker: ResourceTracker;
}

export interface MepSceneResult {
  group: THREE.Group;
  centerM: [number, number, number];
  spanMaxM: number;
  heightM: number;
  elecRunCount: number;
  plumbRunCount: number;
  hvacRunCount: number;
}

function makeTubeRunGeom(pts: THREE.Vector3[], radiusM: number): THREE.BufferGeometry | null {
  if (pts.length < 2) return null;
  const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.1);
  return new THREE.TubeGeometry(curve, Math.max(12, pts.length * 6), radiusM, 8, false);
}

function finalizeRunMesh(
  geoms: THREE.BufferGeometry[],
  material: THREE.Material,
  tracker: ResourceTracker,
  name: string,
  renderOrder: number
): THREE.Mesh | null {
  if (geoms.length === 0) return null;
  const nonIdx = geoms.map((g) => (g.index ? g.toNonIndexed() : g));
  const merged = mergeGeometries(nonIdx, false);
  for (const g of nonIdx) g.dispose();
  for (const g of geoms) g.dispose();
  if (!merged) return null;
  tracker.trackGeometry(merged);
  const mesh = new THREE.Mesh(merged, material);
  mesh.name = name;
  mesh.renderOrder = renderOrder;
  return mesh;
}

/**
 * Builds Stage 7 3D MEP Conduit / Piping / Ductwork scene (`S7-03`, `A12`)
 * with opaque discipline runs (`renderOrder = 1`, `depthWrite = true`) cleanly visible
 * inside translucent architectural shell walls (`renderOrder = 2`, `depthWrite = false`).
 */
export function buildMepScene(opts: MepSceneOptions): MepSceneResult {
  const { rooms, mepNodes, floorHeightMm, showElec, showPlumb, showHvac, isDark, tracker } = opts;
  const group = new THREE.Group();
  group.name = 'Mep3DRoot';

  const geom = buildFloorPlanGeometry(rooms, floorHeightMm);
  const b = mmBoundsToM(geom, 4000);
  const ceilingHM = mmToM(Math.max(2400, floorHeightMm));
  const elecCeilingYM = ceilingHM - 0.14;
  const hvacCeilingYM = ceilingHM - 0.34;
  const plumbFloorYM = 0.22;

  // Ground floor slab underlay (solid opaque dark/light architectural pad)
  const slabGeom = new THREE.BoxGeometry(b.spanXM + 0.6, 0.06, b.spanYM + 0.6);
  slabGeom.translate(b.centerXM, -0.03, b.centerYM);
  tracker.trackGeometry(slabGeom);
  const slabMat = tracker.trackMaterial(
    new THREE.MeshStandardMaterial({
      color: isDark ? 0x18181b : 0xe2e8f0,
      roughness: 0.9,
      metalness: 0.0,
    })
  );
  const slabMesh = new THREE.Mesh(slabGeom, slabMat);
  slabMesh.name = 'MepFloorSlab';
  slabMesh.receiveShadow = true;
  group.add(slabMesh);

  // Translucent wall shell: depthWrite = false & renderOrder = 2 so internal pipes never flicker
  const wallGeoms: THREE.BufferGeometry[] = [];
  for (const w of geom.walls) {
    const lenM = mmToM(w.lengthMm);
    const thickM = mmToM(w.thicknessMm);
    const wg = new THREE.BoxGeometry(Math.max(0.05, lenM), ceilingHM, Math.max(0.05, thickM));
    const cx = mmToM((w.x0 + w.x1) * 0.5);
    const cz = mmToM((w.y0 + w.y1) * 0.5);
    if (w.orientation === 'V') {
      wg.rotateY(Math.PI * 0.5);
    }
    wg.translate(cx, ceilingHM * 0.5, cz);
    wallGeoms.push(wg);
  }
  const translucentWallMat = tracker.trackMaterial(
    new THREE.MeshStandardMaterial({
      color: isDark ? 0x94a3b8 : 0x64748b,
      roughness: 0.65,
      metalness: 0.05,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const wallMesh = finalizeRunMesh(
    wallGeoms,
    translucentWallMat,
    tracker,
    'MepTranslucentWalls',
    2
  );
  if (wallMesh) group.add(wallMesh);

  let elecRunCount = 0;
  let plumbRunCount = 0;
  let hvacRunCount = 0;

  // 1. Electrical Conduits & Fixtures (E-LITE) — renderOrder = 1
  if (showElec) {
    const elecGeoms: THREE.BufferGeometry[] = [];
    const elecNodes = mepNodes.filter((n) => n.discipline === 'electrical');
    const db = elecNodes.find((n) => n.type === 'db') ?? elecNodes[0];
    const dbX = db ? mmToM(db.x) : b.minXM + 0.35;
    const dbZ = db ? mmToM(db.y) : b.minYM + 0.35;

    if (db) {
      const dbBox = new THREE.BoxGeometry(0.24, 0.42, 0.14);
      dbBox.translate(dbX, 1.45, dbZ);
      elecGeoms.push(dbBox);
      const riser = makeTubeRunGeom(
        [new THREE.Vector3(dbX, 1.65, dbZ), new THREE.Vector3(dbX, elecCeilingYM, dbZ)],
        0.022
      );
      if (riser) elecGeoms.push(riser);
    }

    for (const node of elecNodes) {
      if (node.type === 'db') continue;
      const nx = mmToM(node.x);
      const nz = mmToM(node.y);
      const nodeY = node.type === 'ac' ? 2.15 : node.type === 'switch' ? 1.25 : elecCeilingYM;

      const dropOrBranch = makeTubeRunGeom(
        [
          new THREE.Vector3(dbX, elecCeilingYM, dbZ),
          new THREE.Vector3(nx, elecCeilingYM, dbZ),
          new THREE.Vector3(nx, elecCeilingYM, nz),
          ...(Math.abs(nodeY - elecCeilingYM) > 0.05 ? [new THREE.Vector3(nx, nodeY, nz)] : []),
        ],
        0.018
      );
      if (dropOrBranch) {
        elecGeoms.push(dropOrBranch);
        elecRunCount += 1;
      }

      const fixGeom =
        node.type === 'ac'
          ? new THREE.BoxGeometry(0.65, 0.24, 0.22)
          : new THREE.CylinderGeometry(0.11, 0.11, 0.06, 12);
      fixGeom.translate(nx, nodeY, nz);
      elecGeoms.push(fixGeom);
    }

    const elecMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        roughness: 0.35,
        metalness: 0.2,
      })
    );
    const elecMesh = finalizeRunMesh(elecGeoms, elecMat, tracker, 'MepElectricalRuns', 1);
    if (elecMesh) group.add(elecMesh);
  }

  // 2. Plumbing Supply & 1:60 Sloped Soil Drainage + IC-1 (P-PIPE)
  if (showPlumb) {
    const plumbGeoms: THREE.BufferGeometry[] = [];
    const plumbNodes = mepNodes.filter((n) => n.discipline === 'plumbing');
    const icXM = b.minXM + b.spanXM * 0.55;
    const icZM = b.maxYM + 0.62;

    for (let i = 0; i < plumbNodes.length; i++) {
      const node = plumbNodes[i];
      const nx = mmToM(node.x);
      const nz = mmToM(node.y);
      const tapY = node.type === 'tap' ? 0.95 : 0.08;

      const nodeMesh = new THREE.CylinderGeometry(0.065, 0.065, 0.14, 10);
      nodeMesh.translate(nx, tapY, nz);
      plumbGeoms.push(nodeMesh);

      const riser = makeTubeRunGeom(
        [new THREE.Vector3(nx, tapY, nz), new THREE.Vector3(nx, plumbFloorYM, nz)],
        0.028
      );
      if (riser) plumbGeoms.push(riser);

      if (i < plumbNodes.length - 1) {
        const nxt = plumbNodes[i + 1];
        const seg = makeTubeRunGeom(
          [
            new THREE.Vector3(nx, plumbFloorYM, nz),
            new THREE.Vector3(mmToM(nxt.x), plumbFloorYM - 0.02, mmToM(nxt.y)),
          ],
          0.032
        );
        if (seg) {
          plumbGeoms.push(seg);
          plumbRunCount += 1;
        }
      }
    }

    if (plumbNodes.length > 0) {
      const last = plumbNodes[plumbNodes.length - 1];
      const drainOutlet = makeTubeRunGeom(
        [
          new THREE.Vector3(mmToM(last.x), plumbFloorYM, mmToM(last.y)),
          new THREE.Vector3(b.maxXM + 0.45, plumbFloorYM - 0.06, mmToM(last.y)),
          new THREE.Vector3(b.maxXM + 0.45, 0.08, icZM),
          new THREE.Vector3(icXM, 0.04, icZM),
        ],
        0.045
      );
      if (drainOutlet) {
        plumbGeoms.push(drainOutlet);
        plumbRunCount += 1;
      }

      // Exterior Inspection Chamber IC-1 (450 x 450 mm)
      const icBox = new THREE.BoxGeometry(0.45, 0.35, 0.45);
      icBox.translate(icXM, 0.04, icZM);
      plumbGeoms.push(icBox);
    }

    const plumbMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x06b6d4,
        roughness: 0.28,
        metalness: 0.35,
      })
    );
    const plumbMesh = finalizeRunMesh(plumbGeoms, plumbMat, tracker, 'MepPlumbingRuns', 1);
    if (plumbMesh) group.add(plumbMesh);
  }

  // 3. HVAC Supply Trunk & Diffuser Branches (M-HVAC)
  if (showHvac) {
    const hvacGeoms: THREE.BufferGeometry[] = [];
    const hvacNodes = mepNodes.filter((n) => n.discipline === 'hvac');
    const trunkXM =
      hvacNodes.length > 0
        ? hvacNodes.reduce((s, n) => s + mmToM(n.x), 0) / hvacNodes.length
        : b.minXM + b.spanXM * 0.28;
    const topZM = b.minYM + b.spanYM * 0.14;
    const botZM = b.maxYM - b.spanYM * 0.14;
    const trunkLenM = Math.max(1.2, Math.abs(botZM - topZM));

    const trunkBox = new THREE.BoxGeometry(0.34, 0.22, trunkLenM);
    trunkBox.translate(trunkXM, hvacCeilingYM, (topZM + botZM) * 0.5);
    hvacGeoms.push(trunkBox);

    for (const hn of hvacNodes) {
      const nx = mmToM(hn.x);
      const nz = mmToM(hn.y);
      const branch = makeTubeRunGeom(
        [new THREE.Vector3(trunkXM, hvacCeilingYM, nz), new THREE.Vector3(nx, hvacCeilingYM, nz)],
        0.085
      );
      if (branch) {
        hvacGeoms.push(branch);
        hvacRunCount += 1;
      }
      const diffuser = new THREE.BoxGeometry(0.36, 0.08, 0.36);
      diffuser.translate(nx, hvacCeilingYM - 0.06, nz);
      hvacGeoms.push(diffuser);
    }

    const hvacMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xa855f7,
        roughness: 0.32,
        metalness: 0.55,
      })
    );
    const hvacMesh = finalizeRunMesh(hvacGeoms, hvacMat, tracker, 'MepHvacRuns', 1);
    if (hvacMesh) group.add(hvacMesh);
  }

  return {
    group,
    centerM: [b.centerXM, ceilingHM * 0.45, b.centerYM],
    spanMaxM: Math.max(b.spanMaxM, 5.0),
    heightM: ceilingHM,
    elecRunCount,
    plumbRunCount,
    hvacRunCount,
  };
}
