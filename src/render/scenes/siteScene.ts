import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { ProExteriorConfig, SitePlotParams } from '../../types/pro';
import type { ResolvedQualityTier } from '../core/QualityManager';
import type { ResourceTracker } from '../core/ResourceTracker';
import { mmToM, type MetreBounds2D } from '../core/units';
import { PBR_MATERIAL_LIBRARY } from '../materials/library';
import { buildPbrMaterialForPreset } from '../materials/procedural/ProceduralMaterials';
import { applyWorldSpaceBoxUVs } from '../materials/uv';

export interface SiteBoxSpecM {
  cx: number;
  cy: number;
  cz: number;
  sx: number;
  sy: number;
  sz: number;
}

export interface TreeInstancePlacement {
  x: number;
  z: number;
  scale: number;
  rotY: number;
  variant: 'broadleaf' | 'cypress';
  phase: number;
}

export interface SiteLayoutMetrics {
  plotMinX: number;
  plotMaxX: number;
  plotMinZ: number;
  plotMaxZ: number;
  plotWidthM: number;
  plotDepthM: number;
  roadDepthM: number;
  gateCenterX: number;
  gateWidthM: number;
  siteSpanMaxM: number;
  treePlacements: TreeInstancePlacement[];
}

export interface BuiltSiteSceneResult {
  group: THREE.Group;
  layout: SiteLayoutMetrics;
  instancedTreeMeshCount: number;
  totalTreeCount: number;
  windSwayEnabled: boolean;
  /** Optional deterministic sway updater; strict no-op when reducedMotion=true or tier='low'. */
  updateWindSway: (timeSec: number) => boolean;
}

/**
 * Deterministic mulberry32 PRNG (`A11`, `S5-04`) so site trees and jitter are
 * bit-identical across screenshots, CI runs, and reloads.
 */
export function createMulberry32(seed: number): () => number {
  let a = seed >>> 0 || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildMergedSiteBoxes(
  specs: readonly SiteBoxSpecM[],
  tileSizeM: number,
  tracker: ResourceTracker
): THREE.BufferGeometry | null {
  if (specs.length === 0) return null;
  const parts: THREE.BufferGeometry[] = [];
  for (const s of specs) {
    if (s.sx <= 1e-4 || s.sy <= 1e-4 || s.sz <= 1e-4) continue;
    const g = new THREE.BoxGeometry(s.sx, s.sy, s.sz);
    g.translate(s.cx, s.cy, s.cz);
    applyWorldSpaceBoxUVs(g, tileSizeM);
    parts.push(g);
  }
  if (parts.length === 0) return null;
  if (parts.length === 1) return tracker.trackGeometry(parts[0]);
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (!merged) return null;
  return tracker.trackGeometry(merged);
}

/**
 * Pure site layout calculator (`S5-04`, `A12`) mapping `SitePlotParams` (mm) and
 * building footprint bounds (m) into plot boundaries, driveway/gate, and collision-free
 * seeded tree placements.
 */
export function computeSiteLayout(
  boundsM: MetreBounds2D,
  sitePlot: SitePlotParams | undefined,
  tier: Exclude<ResolvedQualityTier, 'technical-only'>,
  exteriorConfig?: ProExteriorConfig
): SiteLayoutMetrics {
  const bWidth = Math.max(3, boundsM.maxXM - boundsM.minXM);
  const bDepth = Math.max(3, boundsM.maxYM - boundsM.minYM);

  const reqPlotW = sitePlot ? mmToM(sitePlot.plotWidthMm) : bWidth + 6;
  const reqPlotD = sitePlot ? mmToM(sitePlot.plotDepthMm) : bDepth + 7;
  const setFront = Math.max(2.2, sitePlot ? mmToM(sitePlot.setbackFrontMm) : 3.0);
  const setRear = Math.max(1.6, sitePlot ? mmToM(sitePlot.setbackRearMm) : 2.0);
  const setLeft = Math.max(1.5, sitePlot ? mmToM(sitePlot.setbackLeftMm) : 1.8);
  const setRight = Math.max(1.5, sitePlot ? mmToM(sitePlot.setbackRightMm) : 1.8);
  const roadDepthM = Math.max(3.6, Math.min(12.0, sitePlot ? mmToM(sitePlot.roadWidthMm) : 6.0));

  const minWidth = bWidth + setLeft + setRight;
  const minDepth = bDepth + setFront + setRear;
  const plotWidthM = Math.max(minWidth, Math.min(48, reqPlotW));
  const plotDepthM = Math.max(minDepth, Math.min(56, reqPlotD));

  const extraX = Math.max(0, plotWidthM - minWidth);
  const extraZ = Math.max(0, plotDepthM - minDepth);

  const plotMinX = boundsM.minXM - setLeft - extraX * 0.5;
  const plotMaxX = boundsM.maxXM + setRight + extraX * 0.5;
  const plotMinZ = boundsM.minYM - setRear - extraZ * 0.5;
  const plotMaxZ = boundsM.maxYM + setFront + extraZ * 0.5;

  const gateWidthM = Math.min(3.8, Math.max(2.6, plotWidthM * 0.28));
  const gateCenterX = plotMinX + Math.min(plotWidthM * 0.28 + gateWidthM * 0.5, plotWidthM * 0.5);

  // Deterministic seeded tree placements inside setback margins, never intersecting building or driveway
  const maxTrees =
    exteriorConfig?.showTrees === false ? 0 : tier === 'low' ? 4 : tier === 'medium' ? 8 : 12;
  const rng = createMulberry32(exteriorConfig?.treeSeed ?? 4205);
  const placements: TreeInstancePlacement[] = [];

  const bPad = 1.25;
  const driveHalfW = gateWidthM * 0.5 + 0.65;
  const wallPad = 0.85;

  let attempts = 0;
  while (placements.length < maxTrees && attempts < maxTrees * 24) {
    attempts += 1;
    const x = plotMinX + wallPad + rng() * Math.max(0.5, plotWidthM - wallPad * 2);
    const z = plotMinZ + wallPad + rng() * Math.max(0.5, plotDepthM - wallPad * 2);

    // Avoid building footprint + buffer
    const inBuilding =
      x >= boundsM.minXM - bPad &&
      x <= boundsM.maxXM + bPad &&
      z >= boundsM.minYM - bPad &&
      z <= boundsM.maxYM + bPad;
    if (inBuilding) continue;

    // Avoid front vehicular driveway corridor
    const inDriveway =
      z >= boundsM.maxYM - 0.5 && z <= plotMaxZ + 0.5 && Math.abs(x - gateCenterX) <= driveHalfW;
    if (inDriveway) continue;

    // Minimum tree-to-tree spacing (1.8 m)
    let overlapsTree = false;
    for (const prev of placements) {
      const dx = prev.x - x;
      const dz = prev.z - z;
      if (dx * dx + dz * dz < 1.8 * 1.8) {
        overlapsTree = true;
        break;
      }
    }
    if (overlapsTree) continue;

    placements.push({
      x,
      z,
      scale: 0.78 + rng() * 0.48,
      rotY: rng() * Math.PI * 2,
      variant: rng() > 0.38 ? 'broadleaf' : 'cypress',
      phase: rng() * Math.PI * 2,
    });
  }

  const siteSpanMaxM = Math.max(plotWidthM, plotDepthM + roadDepthM + 2);

  return {
    plotMinX,
    plotMaxX,
    plotMinZ,
    plotMaxZ,
    plotWidthM,
    plotDepthM,
    roadDepthM,
    gateCenterX,
    gateWidthM,
    siteSpanMaxM,
    treePlacements: placements,
  };
}

/**
 * Builds the Stage 5 Exterior Site Context in metres (`S5-04`, `S5-05`):
 * - Grass plot terrain with world-space UVs
 * - Compound wall with front vehicular gate & steel grille
 * - Sidewalk, abutting asphalt road & driveway apron
 * - Configurable neighbour building massing boxes (merged into 1 draw call)
 * - Seeded `InstancedMesh` broadleaf & cypress trees (<= 4 draw calls total)
 */
export function buildSiteScene(params: {
  scene: THREE.Scene;
  boundsM: MetreBounds2D;
  sitePlot?: SitePlotParams;
  tier: Exclude<ResolvedQualityTier, 'technical-only'>;
  anisotropy: number;
  tracker: ResourceTracker;
  exteriorConfig?: ProExteriorConfig;
  reducedMotion?: boolean;
}): BuiltSiteSceneResult {
  const {
    scene,
    boundsM,
    sitePlot,
    tier,
    anisotropy,
    tracker,
    exteriorConfig,
    reducedMotion = false,
  } = params;

  const layout = computeSiteLayout(boundsM, sitePlot, tier, exteriorConfig);
  const root = new THREE.Group();
  root.name = 'SiteContextSceneMetres';

  const {
    plotMinX,
    plotMaxX,
    plotMinZ,
    plotMaxZ,
    plotWidthM,
    plotDepthM,
    roadDepthM,
    gateCenterX,
    gateWidthM,
  } = layout;

  const centerX = (plotMinX + plotMaxX) * 0.5;
  const centerZ = (plotMinZ + plotMaxZ) * 0.5;

  // 1. Grass plot terrain + subtle exterior surround plane
  const grassMat = buildPbrMaterialForPreset('grass', { anisotropy, tracker, tier });
  const grassGeom = tracker.trackGeometry(new THREE.BoxGeometry(plotWidthM, 0.08, plotDepthM));
  grassGeom.translate(centerX, -0.042, centerZ);
  applyWorldSpaceBoxUVs(grassGeom, PBR_MATERIAL_LIBRARY.grass.tileSizeM);
  const grassMesh = new THREE.Mesh(grassGeom, grassMat);
  grassMesh.name = 'SiteGrassTerrain';
  grassMesh.receiveShadow = true;
  root.add(grassMesh);

  // Extended quiet earth/ground skirt beyond plot & neighbours so horizon never exposes void
  const skirtSpan = Math.max(70, layout.siteSpanMaxM * 3.0);
  const skirtMat = tracker.trackMaterial(
    new THREE.MeshStandardMaterial({
      color: 0x6f7a68,
      roughness: 0.96,
      metalness: 0.0,
    })
  );
  const skirtGeom = tracker.trackGeometry(new THREE.PlaneGeometry(skirtSpan, skirtSpan));
  skirtGeom.rotateX(-Math.PI / 2);
  skirtGeom.translate(centerX, -0.085, centerZ);
  const skirtMesh = new THREE.Mesh(skirtGeom, skirtMat);
  skirtMesh.name = 'SiteHorizonGround';
  skirtMesh.receiveShadow = true;
  root.add(skirtMesh);

  // 2. Abutting asphalt road + sidewalk + driveway apron
  const sidewalkDepth = 1.25;
  const roadLength = plotWidthM + 26;
  const roadCenterZ = plotMaxZ + sidewalkDepth + roadDepthM * 0.5;

  const asphaltMat = buildPbrMaterialForPreset('asphalt', { anisotropy, tracker, tier });
  const roadGeom = tracker.trackGeometry(new THREE.BoxGeometry(roadLength, 0.06, roadDepthM));
  roadGeom.translate(centerX, -0.04, roadCenterZ);
  applyWorldSpaceBoxUVs(roadGeom, PBR_MATERIAL_LIBRARY.asphalt.tileSizeM);
  const roadMesh = new THREE.Mesh(roadGeom, asphaltMat);
  roadMesh.name = 'SiteAbuttingRoad';
  roadMesh.receiveShadow = true;
  root.add(roadMesh);

  const concreteMat = buildPbrMaterialForPreset('rcc-concrete', { anisotropy, tracker, tier });
  const pavingSpecs: SiteBoxSpecM[] = [
    // Sidewalk strip along front boundary
    {
      cx: centerX,
      cy: -0.015,
      cz: plotMaxZ + sidewalkDepth * 0.5,
      sx: roadLength,
      sy: 0.09,
      sz: sidewalkDepth,
    },
    // Driveway apron from sidewalk through gate toward building front
    {
      cx: gateCenterX,
      cy: -0.01,
      cz: (boundsM.maxYM + plotMaxZ + sidewalkDepth) * 0.5,
      sx: gateWidthM,
      sy: 0.06,
      sz: Math.max(1.2, plotMaxZ + sidewalkDepth - boundsM.maxYM + 0.4),
    },
  ];
  const pavingGeom = buildMergedSiteBoxes(
    pavingSpecs,
    PBR_MATERIAL_LIBRARY['rcc-concrete'].tileSizeM,
    tracker
  );
  if (pavingGeom) {
    const pavingMesh = new THREE.Mesh(pavingGeom, concreteMat);
    pavingMesh.name = 'SiteSidewalkAndDriveway';
    pavingMesh.receiveShadow = true;
    root.add(pavingMesh);
  }

  // 3. Compound boundary wall (1.6 m tall) + gate pillars + steel gate bars
  const wallH = 1.55;
  const wallT = 0.2;
  const gateLeftX = Math.max(plotMinX + 0.4, gateCenterX - gateWidthM * 0.5);
  const gateRightX = Math.min(plotMaxX - 0.4, gateCenterX + gateWidthM * 0.5);

  const compoundWallSpecs: SiteBoxSpecM[] = [
    // Rear wall (-Z)
    {
      cx: centerX,
      cy: wallH * 0.5,
      cz: plotMinZ + wallT * 0.5,
      sx: plotWidthM,
      sy: wallH,
      sz: wallT,
    },
    // Left wall (-X)
    {
      cx: plotMinX + wallT * 0.5,
      cy: wallH * 0.5,
      cz: centerZ,
      sx: wallT,
      sy: wallH,
      sz: plotDepthM,
    },
    // Right wall (+X)
    {
      cx: plotMaxX - wallT * 0.5,
      cy: wallH * 0.5,
      cz: centerZ,
      sx: wallT,
      sy: wallH,
      sz: plotDepthM,
    },
    // Gate pillars
    {
      cx: gateLeftX - 0.18,
      cy: (wallH + 0.25) * 0.5,
      cz: plotMaxZ - wallT * 0.5,
      sx: 0.36,
      sy: wallH + 0.25,
      sz: 0.36,
    },
    {
      cx: gateRightX + 0.18,
      cy: (wallH + 0.25) * 0.5,
      cz: plotMaxZ - wallT * 0.5,
      sx: 0.36,
      sy: wallH + 0.25,
      sz: 0.36,
    },
  ];
  const frontLeftLen = gateLeftX - 0.36 - plotMinX;
  if (frontLeftLen > 0.25) {
    compoundWallSpecs.push({
      cx: plotMinX + frontLeftLen * 0.5,
      cy: wallH * 0.5,
      cz: plotMaxZ - wallT * 0.5,
      sx: frontLeftLen,
      sy: wallH,
      sz: wallT,
    });
  }
  const frontRightLen = plotMaxX - (gateRightX + 0.36);
  if (frontRightLen > 0.25) {
    compoundWallSpecs.push({
      cx: gateRightX + 0.36 + frontRightLen * 0.5,
      cy: wallH * 0.5,
      cz: plotMaxZ - wallT * 0.5,
      sx: frontRightLen,
      sy: wallH,
      sz: wallT,
    });
  }

  const wallMat = buildPbrMaterialForPreset('plaster-warm', {
    anisotropy,
    tracker,
    tier,
    paintHex: '#dfd8cc',
  });
  const compoundGeom = buildMergedSiteBoxes(
    compoundWallSpecs,
    PBR_MATERIAL_LIBRARY['plaster-warm'].tileSizeM,
    tracker
  );
  if (compoundGeom) {
    const compoundMesh = new THREE.Mesh(compoundGeom, wallMat);
    compoundMesh.name = 'MergedCompoundWall';
    compoundMesh.castShadow = tier !== 'low';
    compoundMesh.receiveShadow = true;
    root.add(compoundMesh);
  }

  // Front metal gate frame + horizontal louvers (merged into 1 draw call)
  const gateSpan = Math.max(1.2, gateRightX - gateLeftX);
  const gateSpecs: SiteBoxSpecM[] = [
    {
      cx: (gateLeftX + gateRightX) * 0.5,
      cy: 1.38,
      cz: plotMaxZ - wallT * 0.5,
      sx: gateSpan,
      sy: 0.06,
      sz: 0.06,
    },
    {
      cx: (gateLeftX + gateRightX) * 0.5,
      cy: 0.22,
      cz: plotMaxZ - wallT * 0.5,
      sx: gateSpan,
      sy: 0.06,
      sz: 0.06,
    },
    {
      cx: (gateLeftX + gateRightX) * 0.5,
      cy: 0.8,
      cz: plotMaxZ - wallT * 0.5,
      sx: 0.05,
      sy: 1.22,
      sz: 0.05,
    },
  ];
  const slatCount = 5;
  for (let i = 1; i <= slatCount; i += 1) {
    const y = 0.28 + (i * 1.02) / (slatCount + 1);
    gateSpecs.push({
      cx: (gateLeftX + gateRightX) * 0.5,
      cy: y,
      cz: plotMaxZ - wallT * 0.5,
      sx: gateSpan - 0.08,
      sy: 0.045,
      sz: 0.035,
    });
  }
  const gateMat = buildPbrMaterialForPreset('brushed-steel', { anisotropy, tracker, tier });
  const gateGeom = buildMergedSiteBoxes(
    gateSpecs,
    PBR_MATERIAL_LIBRARY['brushed-steel'].tileSizeM,
    tracker
  );
  if (gateGeom) {
    const gateMesh = new THREE.Mesh(gateGeom, gateMat);
    gateMesh.name = 'MergedCompoundGate';
    gateMesh.castShadow = tier !== 'low';
    gateMesh.receiveShadow = true;
    root.add(gateMesh);
  }

  // 4. Configurable Neighbour Massing Boxes (merged into 1 draw call)
  if (exteriorConfig?.showNeighbours !== false) {
    const nHeight = mmToM(
      Math.max(3000, Math.min(15000, exteriorConfig?.neighbourHeightMm ?? 6000))
    );
    const nGap = 3.2;
    const nW = Math.min(11, Math.max(6.5, plotWidthM * 0.65));
    const nD = Math.min(12, Math.max(7.0, plotDepthM * 0.6));
    const neighbourSpecs: SiteBoxSpecM[] = [
      // Left neighbour
      {
        cx: plotMinX - nGap - nW * 0.5,
        cy: nHeight * 0.5,
        cz: centerZ,
        sx: nW,
        sy: nHeight,
        sz: nD,
      },
      // Right neighbour (slightly stepped height for architectural massing realism)
      {
        cx: plotMaxX + nGap + nW * 0.5,
        cy: nHeight * 0.85 * 0.5,
        cz: centerZ - 0.6,
        sx: nW,
        sy: Math.max(3.0, nHeight * 0.85),
        sz: nD,
      },
      // Rear neighbour
      {
        cx: centerX + 0.8,
        cy: nHeight * 0.92 * 0.5,
        cz: plotMinZ - nGap - nD * 0.45,
        sx: Math.min(14, plotWidthM * 0.85),
        sy: Math.max(3.0, nHeight * 0.92),
        sz: nD * 0.75,
      },
    ];
    const neighbourMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xd8dce3,
        roughness: 0.92,
        metalness: 0.0,
      })
    );
    const neighbourGeom = buildMergedSiteBoxes(neighbourSpecs, 2.0, tracker);
    if (neighbourGeom) {
      const neighbourMesh = new THREE.Mesh(neighbourGeom, neighbourMat);
      neighbourMesh.name = 'MergedNeighbourMassing';
      neighbourMesh.castShadow = tier === 'high';
      neighbourMesh.receiveShadow = true;
      root.add(neighbourMesh);
    }
  }

  // 5. Seeded InstancedMesh Trees (2 variants: broadleaf + cypress -> <= 4 instanced draw calls)
  const broadleafTrees = layout.treePlacements.filter((t) => t.variant === 'broadleaf');
  const cypressTrees = layout.treePlacements.filter((t) => t.variant === 'cypress');

  let instancedTreeMeshCount = 0;
  const swayCanopies: Array<{
    mesh: THREE.InstancedMesh;
    placements: TreeInstancePlacement[];
    baseY: number;
  }> = [];

  if (layout.treePlacements.length > 0) {
    const trunkMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0x6b4f3a, roughness: 0.9, metalness: 0.0 })
    );
    const broadCanopyMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0x456b3a, roughness: 0.86, metalness: 0.0 })
    );
    const cypressCanopyMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0x345938, roughness: 0.88, metalness: 0.0 })
    );

    const dummy = new THREE.Object3D();

    if (broadleafTrees.length > 0) {
      const trunkGeom = tracker.trackGeometry(new THREE.CylinderGeometry(0.11, 0.16, 1.45, 7));
      const canopyGeom = tracker.trackGeometry(new THREE.IcosahedronGeometry(1.05, 1));
      const trunkInst = new THREE.InstancedMesh(trunkGeom, trunkMat, broadleafTrees.length);
      const canopyInst = new THREE.InstancedMesh(canopyGeom, broadCanopyMat, broadleafTrees.length);
      trunkInst.name = 'InstancedBroadleafTrunks';
      canopyInst.name = 'InstancedBroadleafCanopies';
      trunkInst.castShadow = tier !== 'low';
      canopyInst.castShadow = tier !== 'low';
      canopyInst.receiveShadow = true;

      broadleafTrees.forEach((p, idx) => {
        dummy.position.set(p.x, 0.725 * p.scale, p.z);
        dummy.rotation.set(0, p.rotY, 0);
        dummy.scale.set(p.scale, p.scale, p.scale);
        dummy.updateMatrix();
        trunkInst.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(p.x, 2.05 * p.scale, p.z);
        dummy.scale.set(p.scale * 1.05, p.scale * 0.92, p.scale * 1.05);
        dummy.updateMatrix();
        canopyInst.setMatrixAt(idx, dummy.matrix);
      });
      trunkInst.instanceMatrix.needsUpdate = true;
      canopyInst.instanceMatrix.needsUpdate = true;
      tracker.trackDisposable(trunkInst);
      tracker.trackDisposable(canopyInst);
      root.add(trunkInst, canopyInst);
      instancedTreeMeshCount += 2;
      swayCanopies.push({ mesh: canopyInst, placements: broadleafTrees, baseY: 2.05 });
    }

    if (cypressTrees.length > 0) {
      const trunkGeom = tracker.trackGeometry(new THREE.CylinderGeometry(0.08, 0.12, 0.95, 6));
      const canopyGeom = tracker.trackGeometry(new THREE.ConeGeometry(0.68, 2.65, 8));
      const trunkInst = new THREE.InstancedMesh(trunkGeom, trunkMat, cypressTrees.length);
      const canopyInst = new THREE.InstancedMesh(canopyGeom, cypressCanopyMat, cypressTrees.length);
      trunkInst.name = 'InstancedCypressTrunks';
      canopyInst.name = 'InstancedCypressCanopies';
      trunkInst.castShadow = tier !== 'low';
      canopyInst.castShadow = tier !== 'low';
      canopyInst.receiveShadow = true;

      cypressTrees.forEach((p, idx) => {
        dummy.position.set(p.x, 0.475 * p.scale, p.z);
        dummy.rotation.set(0, p.rotY, 0);
        dummy.scale.set(p.scale, p.scale, p.scale);
        dummy.updateMatrix();
        trunkInst.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(p.x, 2.1 * p.scale, p.z);
        dummy.scale.set(p.scale, p.scale, p.scale);
        dummy.updateMatrix();
        canopyInst.setMatrixAt(idx, dummy.matrix);
      });
      trunkInst.instanceMatrix.needsUpdate = true;
      canopyInst.instanceMatrix.needsUpdate = true;
      tracker.trackDisposable(trunkInst);
      tracker.trackDisposable(canopyInst);
      root.add(trunkInst, canopyInst);
      instancedTreeMeshCount += 2;
      swayCanopies.push({ mesh: canopyInst, placements: cypressTrees, baseY: 2.1 });
    }
  }

  scene.add(root);

  const windSwayEnabled = !reducedMotion && tier !== 'low' && swayCanopies.length > 0;
  const swayDummy = new THREE.Object3D();

  const updateWindSway = (timeSec: number): boolean => {
    if (!windSwayEnabled) return false;
    for (const group of swayCanopies) {
      group.placements.forEach((p, idx) => {
        const swayX = Math.sin(timeSec * 1.15 + p.phase) * 0.025;
        const swayZ = Math.cos(timeSec * 0.92 + p.phase) * 0.02;
        swayDummy.position.set(p.x, group.baseY * p.scale, p.z);
        swayDummy.rotation.set(swayZ, p.rotY, swayX);
        swayDummy.scale.set(p.scale, p.scale, p.scale);
        swayDummy.updateMatrix();
        group.mesh.setMatrixAt(idx, swayDummy.matrix);
      });
      group.mesh.instanceMatrix.needsUpdate = true;
    }
    return true;
  };

  return {
    group: root,
    layout,
    instancedTreeMeshCount,
    totalTreeCount: layout.treePlacements.length,
    windSwayEnabled,
    updateWindSway,
  };
}
