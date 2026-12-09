import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type {
  PbrMaterialId,
  StaircaseConfig,
  StairRailingStyle,
  StairTreadMaterial,
} from '../../types/pro';
import type { StaircaseCalcMetrics } from '../../components/pro/Staircase3DCanvas';
import type { ResolvedQualityTier } from '../core/QualityManager';
import type { ResourceTracker } from '../core/ResourceTracker';
import { mmToM } from '../core/units';
import { applyWorldSpaceBoxUVs } from '../materials/uv';
import { buildPbrMaterialForPreset } from '../materials/procedural/ProceduralMaterials';
import type { RenderMode } from '../core/RenderHost';

export const MAX_BALUSTER_SPACING_M = 0.1;

export interface StaircaseSceneOptions {
  stair: StaircaseConfig;
  calc: StaircaseCalcMetrics;
  mode: RenderMode;
  tier: ResolvedQualityTier;
  isDark: boolean;
  accentHex: string;
  handrailH: number;
  treadMaterial?: StairTreadMaterial;
  railingStyle?: StairRailingStyle;
  tracker: ResourceTracker;
}

export interface StaircaseSceneResult {
  group: THREE.Group;
  centerM: [number, number, number];
  spanMaxM: number;
  heightM: number;
  balusterCount: number;
  maxBalusterSpacingM: number;
  nosingCount: number;
  railSegmentCount: number;
}

const TREAD_MAT_MAP: Record<StairTreadMaterial, PbrMaterialId> = {
  stone: 'marble-granite',
  tile: 'tile-porcelain',
  timber: 'timber-floor',
};

function createBoxGeomM(
  wM: number,
  hM: number,
  dM: number,
  xM: number,
  yM: number,
  zM: number
): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(Math.max(0.005, wM), Math.max(0.005, hM), Math.max(0.005, dM));
  g.translate(xM, yM, zM);
  return g;
}

function createTubeSegmentGeomM(
  p1: THREE.Vector3,
  p2: THREE.Vector3,
  radiusM: number,
  radialSegs = 10
): THREE.BufferGeometry | null {
  const dir = new THREE.Vector3().subVectors(p2, p1);
  const len = dir.length();
  if (len < 0.005) return null;
  const g = new THREE.CylinderGeometry(radiusM, radiusM, len, radialSegs);
  const quat = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    dir.normalize()
  );
  const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
  const mat4 = new THREE.Matrix4().compose(mid, quat, new THREE.Vector3(1, 1, 1));
  g.applyMatrix4(mat4);
  return g;
}

function createGlassPanelGeomM(
  p1: THREE.Vector3,
  p2: THREE.Vector3,
  railHeightM: number
): THREE.BufferGeometry | null {
  const dx = p2.x - p1.x;
  const dz = p2.z - p1.z;
  const horiz = Math.hypot(dx, dz);
  if (horiz < 0.04) return null;

  // Slightly inset horizontally along span so glass never pokes past corner newel posts
  const insetT = Math.min(0.18, 0.028 / horiz);
  const s1 = p1.clone().lerp(p2, insetT);
  const s2 = p1.clone().lerp(p2, 1 - insetT);

  const nx = (-dz / horiz) * 0.007;
  const nz = (dx / horiz) * 0.007;
  const topClear = 0.055;
  const panelDrop = Math.max(0.38, railHeightM - 0.14);

  // Build closed vertical-sheared prism whose left/right edges are strictly vertical
  const a1 = [s1.x + nx, s1.y - panelDrop, s1.z + nz];
  const a2 = [s2.x + nx, s2.y - panelDrop, s2.z + nz];
  const a3 = [s2.x + nx, s2.y - topClear, s2.z + nz];
  const a4 = [s1.x + nx, s1.y - topClear, s1.z + nz];
  const b1 = [s1.x - nx, s1.y - panelDrop, s1.z - nz];
  const b2 = [s2.x - nx, s2.y - panelDrop, s2.z - nz];
  const b3 = [s2.x - nx, s2.y - topClear, s2.z - nz];
  const b4 = [s1.x - nx, s1.y - topClear, s1.z - nz];

  const quads = [
    [a1, a2, a3, a4],
    [b2, b1, b4, b3],
    [a4, a3, b3, b4],
    [b1, b2, a2, a1],
    [b1, a1, a4, b4],
    [a2, b2, b3, a3],
  ];
  const positions: number[] = [];
  for (const [v0, v1, v2, v3] of quads) {
    positions.push(...v0, ...v1, ...v2, ...v0, ...v2, ...v3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.computeVertexNormals();
  return g;
}

/**
 * Pure helper computing baluster vertical post positions along a sloped or flat handrail span,
 * enforcing the `<= 0.10 m` (100 mm) clear spacing safety rule (`S7-01`).
 */
export function generateBalusterSegmentPositions(
  p1: THREE.Vector3,
  p2: THREE.Vector3,
  maxSpacingM = MAX_BALUSTER_SPACING_M
): { positions: THREE.Vector3[]; actualSpacingM: number } {
  const horizLen = Math.hypot(p2.x - p1.x, p2.z - p1.z);
  if (horizLen < 0.015) {
    return { positions: [], actualSpacingM: 0 };
  }
  const safeMax = Math.max(0.05, Math.min(MAX_BALUSTER_SPACING_M, maxSpacingM));
  const spans = Math.max(2, Math.ceil(horizLen / safeMax));
  const actualSpacingM = horizLen / spans;
  const positions: THREE.Vector3[] = [];
  for (let i = 1; i < spans; i++) {
    const t = i / spans;
    positions.push(new THREE.Vector3().lerpVectors(p1, p2, t));
  }
  return { positions, actualSpacingM };
}

function finalizeMergedMesh(
  geoms: THREE.BufferGeometry[],
  material: THREE.Material,
  tracker: ResourceTracker,
  name: string,
  tileSizeM: number | null,
  castShadow: boolean,
  receiveShadow: boolean
): THREE.Mesh | null {
  if (geoms.length === 0) return null;
  const normalized = geoms.map((g) => (g.index ? g.toNonIndexed() : g));
  const merged = mergeGeometries(normalized, false);
  for (const g of normalized) g.dispose();
  for (const g of geoms) g.dispose();
  if (!merged) return null;
  if (tileSizeM !== null) {
    applyWorldSpaceBoxUVs(merged, tileSizeM);
  }
  tracker.trackGeometry(merged);
  const mesh = new THREE.Mesh(merged, material);
  mesh.name = name;
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  return mesh;
}

/**
 * Builds upgraded Stage 7 Staircase 3D scene in metres (`S7-01`, `A12`),
 * with stone/tile/timber treads, anti-slip projecting nosings, continuous landing handrails,
 * `<= 100 mm` baluster spacing, steel or glass balustrades, and merged draw-call discipline.
 */
export function buildStaircaseScene(opts: StaircaseSceneOptions): StaircaseSceneResult {
  const {
    stair,
    calc,
    mode,
    tier,
    isDark,
    accentHex,
    handrailH,
    treadMaterial = 'stone',
    railingStyle = 'steel',
    tracker,
  } = opts;

  const group = new THREE.Group();
  group.name = 'StaircaseRoot';

  const W = mmToM(stair.flightWidthMm);
  const T = mmToM(stair.treadMm);
  const R = mmToM(calc.actualRiser);
  const L = mmToM(stair.landingWidthMm);
  const slabT = mmToM(stair.waistSlabMm);
  const floorH = mmToM(stair.floorHeightMm);
  const railHM = mmToM(handrailH);
  const going1M = mmToM(calc.goingFlight1);
  const going2M = mmToM(calc.goingFlight2);
  const midLandY = mmToM(calc.midLandingHeight);
  const secLandY = mmToM(calc.secondLandingHeight);
  const wellGapM = mmToM(calc.wellGap);
  const totalLenM = mmToM(calc.totalStaircaseLength);
  const totalWidM = mmToM(calc.totalStaircaseWidth);

  const concreteGeoms: THREE.BufferGeometry[] = [];
  const treadGeoms: THREE.BufferGeometry[] = [];
  const nosingGeoms: THREE.BufferGeometry[] = [];
  const railGeoms: THREE.BufferGeometry[] = [];
  const balusterGeoms: THREE.BufferGeometry[] = [];
  const glassGeoms: THREE.BufferGeometry[] = [];

  const nosingOverhangM = 0.025;
  const treadThickM = 0.032;
  const nosingThickM = 0.014;
  let nosingCount = 0;

  const pushStep = (xM: number, stepTopYM: number, zM: number, dirAxis: 'x+' | 'x-' | 'z+') => {
    const wBox = dirAxis === 'z+' ? W : T;
    const dBox = dirAxis === 'z+' ? T : W;
    const blockH = Math.min(stepTopYM, slabT + R);
    concreteGeoms.push(createBoxGeomM(wBox, blockH, dBox, xM, stepTopYM - blockH / 2, zM));

    const wTread = dirAxis === 'z+' ? W + 0.012 : T + 0.02;
    const dTread = dirAxis === 'z+' ? T + 0.02 : W + 0.012;
    treadGeoms.push(
      createBoxGeomM(wTread, treadThickM, dTread, xM, stepTopYM + treadThickM / 2, zM)
    );

    // Metallic anti-slip nosing strip at front leading edge
    if (dirAxis === 'x+') {
      nosingGeoms.push(
        createBoxGeomM(
          nosingOverhangM,
          nosingThickM,
          W + 0.012,
          xM - T / 2 - nosingOverhangM * 0.35,
          stepTopYM + treadThickM + nosingThickM * 0.3,
          zM
        )
      );
    } else if (dirAxis === 'x-') {
      nosingGeoms.push(
        createBoxGeomM(
          nosingOverhangM,
          nosingThickM,
          W + 0.012,
          xM + T / 2 + nosingOverhangM * 0.35,
          stepTopYM + treadThickM + nosingThickM * 0.3,
          zM
        )
      );
    } else {
      nosingGeoms.push(
        createBoxGeomM(
          W + 0.012,
          nosingThickM,
          nosingOverhangM,
          xM,
          stepTopYM + treadThickM + nosingThickM * 0.3,
          zM - T / 2 - nosingOverhangM * 0.35
        )
      );
    }
    nosingCount += 1;
  };

  // Flight 1 steps
  for (let i = 0; i < calc.treadsFlight1; i++) {
    pushStep(i * T + T / 2, (i + 1) * R, W / 2, 'x+');
  }
  // Flight 1 -> Mid-landing throat beam
  concreteGeoms.push(
    createBoxGeomM(0.05, R + slabT, W, going1M + 0.025, midLandY - (R + slabT) / 2, W / 2)
  );

  // Continuous handrail polylines across flights & landings
  const railPolylines: THREE.Vector3[][] = [];

  if (stair.type === 'dog-legged') {
    concreteGeoms.push(
      createBoxGeomM(L, slabT, 2 * W + 0.1, going1M + L / 2, midLandY - slabT / 2, W + 0.05)
    );
    treadGeoms.push(
      createBoxGeomM(
        L,
        treadThickM,
        2 * W + 0.1,
        going1M + L / 2,
        midLandY + treadThickM / 2,
        W + 0.05
      )
    );

    for (let i = 0; i < calc.treadsFlight2; i++) {
      const stepTopY = midLandY + (i + 1) * R;
      const sx = going1M - (i * T + T / 2);
      const sz = W + 0.1 + W / 2;
      pushStep(sx, stepTopY, sz, 'x-');
    }

    // Continuous inside well-edge handrail: Flight 1 -> Mid-landing bridge -> Flight 2
    railPolylines.push([
      new THREE.Vector3(0.08, R + railHM, W - 0.055),
      new THREE.Vector3(going1M, midLandY + railHM, W - 0.055),
      new THREE.Vector3(going1M, midLandY + railHM, W + 0.155),
      new THREE.Vector3(0.08, floorH + railHM, W + 0.155),
    ]);
    // Outer wall-side handrail along landing edge
    railPolylines.push([
      new THREE.Vector3(0.08, R + railHM, 0.055),
      new THREE.Vector3(going1M + L - 0.06, midLandY + railHM, 0.055),
      new THREE.Vector3(going1M + L - 0.06, midLandY + railHM, 2 * W + 0.045),
      new THREE.Vector3(0.08, floorH + railHM, 2 * W + 0.045),
    ]);
  } else if (stair.type === 'l-shaped') {
    concreteGeoms.push(createBoxGeomM(W, slabT, W, going1M + W / 2, midLandY - slabT / 2, W / 2));
    treadGeoms.push(
      createBoxGeomM(W, treadThickM, W, going1M + W / 2, midLandY + treadThickM / 2, W / 2)
    );

    for (let i = 0; i < calc.treadsFlight2; i++) {
      const stepTopY = midLandY + (i + 1) * R;
      const sx = going1M + W / 2;
      const sz = W + i * T + T / 2;
      pushStep(sx, stepTopY, sz, 'z+');
    }

    railPolylines.push([
      new THREE.Vector3(0.08, R + railHM, W - 0.055),
      new THREE.Vector3(going1M + 0.055, midLandY + railHM, W - 0.055),
      new THREE.Vector3(going1M + 0.055, floorH + railHM, W + going2M),
    ]);
    railPolylines.push([
      new THREE.Vector3(0.08, R + railHM, 0.055),
      new THREE.Vector3(going1M + W - 0.055, midLandY + railHM, 0.055),
      new THREE.Vector3(going1M + W - 0.055, midLandY + railHM, W),
      new THREE.Vector3(going1M + W - 0.055, floorH + railHM, W + going2M),
    ]);
  } else {
    // Open-well double-turn
    const qL = L;
    concreteGeoms.push(createBoxGeomM(qL, slabT, W, going1M + qL / 2, midLandY - slabT / 2, W / 2));
    treadGeoms.push(
      createBoxGeomM(qL, treadThickM, W, going1M + qL / 2, midLandY + treadThickM / 2, W / 2)
    );

    for (let i = 0; i < calc.treadsMid; i++) {
      const stepTopY = midLandY + (i + 1) * R;
      const sx = going1M + qL / 2;
      const sz = W + i * T + T / 2;
      pushStep(sx, stepTopY, sz, 'z+');
    }

    const z2Start = W + wellGapM;
    concreteGeoms.push(
      createBoxGeomM(qL, slabT, W, going1M + qL / 2, secLandY - slabT / 2, z2Start + W / 2)
    );
    treadGeoms.push(
      createBoxGeomM(
        qL,
        treadThickM,
        W,
        going1M + qL / 2,
        secLandY + treadThickM / 2,
        z2Start + W / 2
      )
    );

    for (let i = 0; i < calc.treadsFlight2; i++) {
      const stepTopY = secLandY + (i + 1) * R;
      const sx = going1M - (i * T + T / 2);
      const sz = z2Start + W / 2;
      pushStep(sx, stepTopY, sz, 'x-');
    }

    railPolylines.push([
      new THREE.Vector3(0.08, R + railHM, W - 0.055),
      new THREE.Vector3(going1M + 0.055, midLandY + railHM, W - 0.055),
      new THREE.Vector3(going1M + 0.055, secLandY + railHM, z2Start + 0.055),
      new THREE.Vector3(0.08, floorH + railHM, z2Start + 0.055),
    ]);
  }

  let balusterCount = 0;
  let maxObservedSpacing = 0;
  let railSegmentCount = 0;

  for (const poly of railPolylines) {
    for (let i = 0; i < poly.length; i++) {
      const pt = poly[i];
      // Primary structural stanchion post at each endpoint & landing turn
      const postG = new THREE.CylinderGeometry(0.018, 0.018, railHM, 8);
      postG.translate(pt.x, pt.y - railHM / 2, pt.z);
      balusterGeoms.push(postG);
      balusterCount += 1;

      if (i > 0 && i < poly.length - 1) {
        // Miter elbow sphere at landing transition
        const elbow = new THREE.SphereGeometry(0.025, 10, 8);
        elbow.translate(pt.x, pt.y, pt.z);
        railGeoms.push(elbow);
      }

      if (i < poly.length - 1) {
        const p1 = poly[i];
        const p2 = poly[i + 1];
        const topSeg = createTubeSegmentGeomM(p1, p2, 0.024, 10);
        if (topSeg) {
          railGeoms.push(topSeg);
          railSegmentCount += 1;
        }

        if (railingStyle === 'glass') {
          const panelG = createGlassPanelGeomM(p1, p2, railHM);
          if (panelG) glassGeoms.push(panelG);
          // Clamp balusters/vertical posts at <= 100mm intervals (minimal slim stainless mullions in glass mode or full spaced mullions)
          const { positions, actualSpacingM } = generateBalusterSegmentPositions(p1, p2, 0.1);
          maxObservedSpacing = Math.max(maxObservedSpacing, actualSpacingM);
          // For glass balustrade, render stainless intermediate support posts at half-span / full compliance
          for (const bp of positions) {
            const bg = new THREE.CylinderGeometry(0.008, 0.008, railHM * 0.92, 6);
            bg.translate(bp.x, bp.y - railHM / 2, bp.z);
            balusterGeoms.push(bg);
            balusterCount += 1;
          }
        } else {
          // Steel balustrade: horizontal mid-rail + closely spaced vertical balusters (<= 100mm)
          const mid1 = new THREE.Vector3(p1.x, p1.y - railHM * 0.48, p1.z);
          const mid2 = new THREE.Vector3(p2.x, p2.y - railHM * 0.48, p2.z);
          const midSeg = createTubeSegmentGeomM(mid1, mid2, 0.012, 8);
          if (midSeg) railGeoms.push(midSeg);

          const { positions, actualSpacingM } = generateBalusterSegmentPositions(p1, p2, 0.1);
          maxObservedSpacing = Math.max(maxObservedSpacing, actualSpacingM);
          for (const bp of positions) {
            const bg = new THREE.CylinderGeometry(0.009, 0.009, railHM * 0.95, 6);
            bg.translate(bp.x, bp.y - railHM / 2, bp.z);
            balusterGeoms.push(bg);
            balusterCount += 1;
          }
        }
      }
    }
  }

  // Materials calibrated per mode (`technical` | `shaded` | `realistic`)
  const safeTier = tier === 'technical-only' ? 'low' : tier;
  const aniso = safeTier === 'high' ? 8 : safeTier === 'medium' ? 4 : 1;

  const concreteMat =
    mode === 'realistic'
      ? buildPbrMaterialForPreset('rcc-concrete', {
          tier: safeTier,
          anisotropy: aniso,
          tracker,
        })
      : tracker.trackMaterial(
          new THREE.MeshStandardMaterial({
            color:
              mode === 'technical' ? (isDark ? 0x3f4756 : 0xdbe2ea) : isDark ? 0x6b7280 : 0xd1d5db,
            roughness: 0.72,
            metalness: 0.06,
          })
        );

  const mappedTreadId = TREAD_MAT_MAP[treadMaterial];
  const treadMat =
    mode === 'realistic'
      ? buildPbrMaterialForPreset(mappedTreadId, {
          tier: safeTier,
          anisotropy: aniso,
          tracker,
        })
      : tracker.trackMaterial(
          new THREE.MeshStandardMaterial({
            color:
              treadMaterial === 'timber'
                ? 0x8b5a2b
                : treadMaterial === 'stone'
                  ? 0xdcd7cf
                  : isDark
                    ? 0x52525b
                    : 0xf8fafc,
            roughness: 0.35,
            metalness: 0.1,
          })
        );

  const nosingMat =
    mode === 'realistic'
      ? buildPbrMaterialForPreset('brushed-steel', {
          tier: safeTier,
          anisotropy: aniso,
          tracker,
        })
      : tracker.trackMaterial(
          new THREE.MeshStandardMaterial({
            color: isDark ? 0xcbd5e1 : 0x334155,
            roughness: 0.25,
            metalness: 0.85,
          })
        );

  const handrailMat = tracker.trackMaterial(
    new THREE.MeshStandardMaterial({
      color: mode === 'realistic' ? 0xd4d4d8 : new THREE.Color(accentHex),
      roughness: 0.24,
      metalness: 0.85,
    })
  );

  const balusterMat = tracker.trackMaterial(
    new THREE.MeshStandardMaterial({
      color: isDark ? 0xa1a1aa : 0x475569,
      roughness: 0.28,
      metalness: 0.78,
    })
  );

  const glassMat =
    mode === 'realistic'
      ? buildPbrMaterialForPreset('glass-clear', {
          tier: safeTier,
          anisotropy: aniso,
          tracker,
        })
      : tracker.trackMaterial(
          new THREE.MeshStandardMaterial({
            color: 0xbae6fd,
            transparent: true,
            opacity: 0.34,
            roughness: 0.08,
            metalness: 0.05,
            depthWrite: false,
            side: THREE.DoubleSide,
          })
        );

  const shadows = mode !== 'technical';
  const concreteMesh = finalizeMergedMesh(
    concreteGeoms,
    concreteMat,
    tracker,
    'StairConcreteWaist',
    0.8,
    shadows,
    shadows
  );
  if (concreteMesh) group.add(concreteMesh);

  const treadMesh = finalizeMergedMesh(
    treadGeoms,
    treadMat,
    tracker,
    'StairTreadsFinish',
    0.6,
    shadows,
    shadows
  );
  if (treadMesh) group.add(treadMesh);

  const nosingMesh = finalizeMergedMesh(
    nosingGeoms,
    nosingMat,
    tracker,
    'StairAntiSlipNosings',
    0.4,
    shadows,
    shadows
  );
  if (nosingMesh) group.add(nosingMesh);

  const railMesh = finalizeMergedMesh(
    railGeoms,
    handrailMat,
    tracker,
    'StairContinuousHandrails',
    null,
    shadows,
    shadows
  );
  if (railMesh) group.add(railMesh);

  const balusterMesh = finalizeMergedMesh(
    balusterGeoms,
    balusterMat,
    tracker,
    'StairBalusters',
    null,
    shadows,
    false
  );
  if (balusterMesh) group.add(balusterMesh);

  const glassMesh = finalizeMergedMesh(
    glassGeoms,
    glassMat,
    tracker,
    'StairGlassBalustrade',
    null,
    false,
    false
  );
  if (glassMesh) {
    glassMesh.renderOrder = 2;
    group.add(glassMesh);
  }

  // Reference floor shadow catcher in Shaded/Realistic modes
  const baseW = Math.max(totalLenM + 2.4, 5.0);
  const baseD = Math.max(totalWidM + 2.4, 5.0);
  const gridHelper = new THREE.GridHelper(
    Math.ceil(Math.max(baseW, baseD)),
    16,
    isDark ? 0x3f3f46 : 0x94a3b8,
    isDark ? 0x18181b : 0xe2e8f0
  );
  gridHelper.position.set(totalLenM / 2, -0.002, totalWidM / 2);
  tracker.trackGeometry(gridHelper.geometry);
  if (Array.isArray(gridHelper.material)) {
    gridHelper.material.forEach((m) => tracker.trackMaterial(m));
  } else {
    tracker.trackMaterial(gridHelper.material);
  }
  group.add(gridHelper);

  if (mode !== 'technical') {
    const floorGeom = createBoxGeomM(baseW, 0.04, baseD, totalLenM / 2, -0.024, totalWidM / 2);
    applyWorldSpaceBoxUVs(floorGeom, 1.0);
    tracker.trackGeometry(floorGeom);
    const floorMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: isDark ? 0x111827 : 0xe5e7eb,
        roughness: 0.92,
        metalness: 0.0,
      })
    );
    const floorMesh = new THREE.Mesh(floorGeom, floorMat);
    floorMesh.name = 'StairShadowCatcherFloor';
    floorMesh.receiveShadow = true;
    group.add(floorMesh);
  }

  const centerM: [number, number, number] = [totalLenM / 2, floorH / 2, totalWidM / 2];
  const spanMaxM = Math.max(totalLenM, totalWidM, floorH, 2.5);

  return {
    group,
    centerM,
    spanMaxM,
    heightM: floorH + railHM,
    balusterCount,
    maxBalusterSpacingM: maxObservedSpacing,
    nosingCount,
    railSegmentCount,
  };
}
