import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { ColumnGridConfig, ColumnItem } from '../../types/pro';
import type { ResolvedQualityTier } from '../core/QualityManager';
import type { ResourceTracker } from '../core/ResourceTracker';
import { mmToM } from '../core/units';
import { applyWorldSpaceBoxUVs } from '../materials/uv';
import { buildPbrMaterialForPreset } from '../materials/procedural/ProceduralMaterials';
import type { RenderMode } from '../core/RenderHost';

export const COLUMN_CLEAR_COVER_MM = 40;
export const FOUNDATION_DEPTH_M = 1.5;
export const PAD_FOOTING_THICK_M = 0.42;

export interface RebarOffset2DM {
  xM: number;
  zM: number;
}

export interface ColumnRebarLayout {
  columnId: string;
  widthM: number;
  depthM: number;
  heightM: number;
  clearCoverM: number;
  mainBarDiaM: number;
  mainBarCount: number;
  mainBarPositionsM: RebarOffset2DM[];
  stirrupDiaM: number;
  stirrupSpacingM: number;
  stirrupCount: number;
  stirrupOuterWidthM: number;
  stirrupOuterDepthM: number;
}

export interface ColumnGridSceneOptions {
  grid: ColumnGridConfig;
  plinthSegments: Array<{ x1: number; y1: number; x2: number; y2: number }>;
  colHeightM: number;
  selectedColId?: string;
  xrayMode: boolean;
  mode: RenderMode;
  tier: ResolvedQualityTier;
  isDark: boolean;
  accentHex: string;
  tracker: ResourceTracker;
}

export interface ColumnGridSceneResult {
  group: THREE.Group;
  centerM: [number, number, number];
  spanMaxM: number;
  heightM: number;
  rebarLayouts: ColumnRebarLayout[];
  totalMainBars: number;
  totalStirrups: number;
}

/**
 * Computes exact longitudinal bar positions (`count === col.mainBarsCount`) and
 * lateral stirrup geometry/counts matching `ColumnGridStudio` schedules (`S7-02`, `A12`).
 */
export function computeColumnRebarLayout(
  col: ColumnItem,
  colHeightM: number,
  clearCoverMm = COLUMN_CLEAR_COVER_MM
): ColumnRebarLayout {
  const safeW = Math.max(180, col.widthMm || 300);
  const safeD = Math.max(180, col.depthMm || 450);
  const safeHeightM = Math.max(1.5, Number.isFinite(colHeightM) ? colHeightM : 4.5);
  const mainCount = Math.max(4, Math.min(20, Math.round(col.mainBarsCount || 8)));
  const mainDiaMm = Math.max(10, Math.min(36, col.mainBarsDiaMm || 16));
  const stirrupDiaMm = Math.max(6, Math.min(16, col.stirrupDiaMm || 8));
  const stirrupSpacingMm = Math.max(75, Math.min(350, col.stirrupSpacingMm || 150));

  const coverM = mmToM(clearCoverMm);
  const widthM = mmToM(safeW);
  const depthM = mmToM(safeD);
  const stirrupOuterWidthM = Math.max(0.08, mmToM(safeW - 2 * clearCoverMm));
  const stirrupOuterDepthM = Math.max(0.08, mmToM(safeD - 2 * clearCoverMm));
  const barCenterInsetM = coverM + mmToM(stirrupDiaMm + mainDiaMm * 0.5);
  const halfInnerW = Math.max(0.03, widthM * 0.5 - barCenterInsetM);
  const halfInnerD = Math.max(0.03, depthM * 0.5 - barCenterInsetM);

  const positions: RebarOffset2DM[] = [
    { xM: -halfInnerW, zM: -halfInnerD },
    { xM: halfInnerW, zM: -halfInnerD },
    { xM: -halfInnerW, zM: halfInnerD },
    { xM: halfInnerW, zM: halfInnerD },
  ];

  let remaining = mainCount - 4;
  if (remaining > 0) {
    // Distribute intermediate bars symmetrically on alternating opposite faces
    const zFirst = safeD >= safeW;
    const primaryRemaining = Math.min(remaining, Math.floor(remaining / 2) * 2);
    const pairs = Math.ceil(primaryRemaining / 2);
    const sideZ = zFirst ? Math.ceil(pairs / 2) : Math.floor(pairs / 2);
    const sideX = pairs - sideZ;

    for (let i = 1; i <= sideZ && remaining >= 2; i++) {
      const zCoord = -halfInnerD + (2 * halfInnerD * i) / (sideZ + 1);
      positions.push({ xM: -halfInnerW, zM: zCoord }, { xM: halfInnerW, zM: zCoord });
      remaining -= 2;
    }
    for (let i = 1; i <= sideX && remaining >= 2; i++) {
      const xCoord = -halfInnerW + (2 * halfInnerW * i) / (sideX + 1);
      positions.push({ xM: xCoord, zM: -halfInnerD }, { xM: xCoord, zM: halfInnerD });
      remaining -= 2;
    }
    // If an odd count was configured, add final bar cleanly along centerline face
    if (remaining === 1) {
      positions.push(zFirst ? { xM: 0, zM: -halfInnerD } : { xM: -halfInnerW, zM: 0 });
    }
  }

  const stirrupCount = Math.ceil((safeHeightM * 1000) / stirrupSpacingMm);

  return {
    columnId: col.id,
    widthM,
    depthM,
    heightM: safeHeightM,
    clearCoverM: coverM,
    mainBarDiaM: mmToM(mainDiaMm),
    mainBarCount: mainCount,
    mainBarPositionsM: positions.slice(0, mainCount),
    stirrupDiaM: mmToM(stirrupDiaMm),
    stirrupSpacingM: mmToM(stirrupSpacingMm),
    stirrupCount,
    stirrupOuterWidthM,
    stirrupOuterDepthM,
  };
}

function createTranslatedBox(
  wM: number,
  hM: number,
  dM: number,
  xM: number,
  yM: number,
  zM: number
): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(Math.max(0.004, wM), Math.max(0.004, hM), Math.max(0.004, dM));
  g.translate(xM, yM, zM);
  return g;
}

function finalizeGroupMesh(
  geoms: THREE.BufferGeometry[],
  mat: THREE.Material,
  tracker: ResourceTracker,
  name: string,
  tileSizeM: number | null,
  castShadow: boolean,
  receiveShadow: boolean
): THREE.Mesh | null {
  if (geoms.length === 0) return null;
  const nonIdx = geoms.map((g) => (g.index ? g.toNonIndexed() : g));
  const merged = mergeGeometries(nonIdx, false);
  for (const g of nonIdx) g.dispose();
  for (const g of geoms) g.dispose();
  if (!merged) return null;
  if (tileSizeM !== null) {
    applyWorldSpaceBoxUVs(merged, tileSizeM);
  }
  tracker.trackGeometry(merged);
  const mesh = new THREE.Mesh(merged, mat);
  mesh.name = name;
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  return mesh;
}

/**
 * Builds Stage 7 3D Structural RCC Column Grid + Footings + Plinth Beams + X-Ray Rebar (`S7-02`).
 */
export function buildColumnGridScene(opts: ColumnGridSceneOptions): ColumnGridSceneResult {
  const {
    grid,
    plinthSegments,
    colHeightM,
    selectedColId,
    xrayMode,
    mode,
    tier,
    isDark,
    accentHex,
    tracker,
  } = opts;

  const group = new THREE.Group();
  group.name = 'ColumnGridRoot';

  const concreteShaftGeoms: THREE.BufferGeometry[] = [];
  const concreteFootingGeoms: THREE.BufferGeometry[] = [];
  const plinthBeamGeoms: THREE.BufferGeometry[] = [];
  const mainRebarGeoms: THREE.BufferGeometry[] = [];
  const stirrupGeoms: THREE.BufferGeometry[] = [];
  const rebarLayouts: ColumnRebarLayout[] = [];

  let minXM = Infinity;
  let maxXM = -Infinity;
  let minZM = Infinity;
  let maxZM = -Infinity;

  const baseYM = -FOUNDATION_DEPTH_M;
  const topYM = baseYM + colHeightM;
  const shaftMidYM = baseYM + colHeightM * 0.5;

  let totalMainBars = 0;
  let totalStirrups = 0;

  for (const col of grid.columns) {
    const cxM = mmToM(col.x);
    const czM = mmToM(col.y);
    const ftWM = mmToM(Math.max(600, col.footingWidthMm));
    const ftLM = mmToM(Math.max(600, col.footingLengthMm));
    const layout = computeColumnRebarLayout(col, colHeightM);
    rebarLayouts.push(layout);

    minXM = Math.min(minXM, cxM - ftWM / 2);
    maxXM = Math.max(maxXM, cxM + ftWM / 2);
    minZM = Math.min(minZM, czM - ftLM / 2);
    maxZM = Math.max(maxZM, czM + ftLM / 2);

    // Pad footing at foundation level (-1.5m .. -1.08m)
    concreteFootingGeoms.push(
      createTranslatedBox(
        ftWM,
        PAD_FOOTING_THICK_M,
        ftLM,
        cxM,
        baseYM + PAD_FOOTING_THICK_M / 2,
        czM
      )
    );
    // Column RCC shaft from footing pad up through building storeys
    concreteShaftGeoms.push(
      createTranslatedBox(layout.widthM, layout.heightM, layout.depthM, cxM, shaftMidYM, czM)
    );

    if (col.id === selectedColId) {
      const highlightG = new THREE.RingGeometry(
        Math.max(ftWM, ftLM) * 0.55,
        Math.max(ftWM, ftLM) * 0.64,
        24
      );
      highlightG.rotateX(-Math.PI / 2);
      highlightG.translate(cxM, 0.015, czM);
      tracker.trackGeometry(highlightG);
      const hiMat = tracker.trackMaterial(
        new THREE.MeshBasicMaterial({
          color: new THREE.Color(accentHex),
          side: THREE.DoubleSide,
        })
      );
      const hiMesh = new THREE.Mesh(highlightG, hiMat);
      hiMesh.name = 'SelectedColumnRing';
      group.add(hiMesh);
    }

    // Fe500 main longitudinal rebar bars + footing dowels
    const barR = layout.mainBarDiaM * 0.5;
    for (const bp of layout.mainBarPositionsM) {
      const bg = new THREE.CylinderGeometry(barR, barR, layout.heightM - 0.08, 6);
      bg.translate(cxM + bp.xM, shaftMidYM, czM + bp.zM);
      mainRebarGeoms.push(bg);
      totalMainBars += 1;
    }

    // Fe500 transverse rectangular stirrup links along column height
    const sBar = Math.max(0.006, layout.stirrupDiaM);
    const sW = layout.stirrupOuterWidthM;
    const sD = layout.stirrupOuterDepthM;
    for (let sIdx = 0; sIdx < layout.stirrupCount; sIdx++) {
      const yPos = baseYM + PAD_FOOTING_THICK_M * 0.6 + sIdx * layout.stirrupSpacingM;
      if (yPos > topYM - 0.06) break;
      // 4 legs of rectangular stirrup link inside 40 mm concrete cover
      stirrupGeoms.push(
        createTranslatedBox(sW, sBar, sBar, cxM, yPos, czM - sD * 0.5),
        createTranslatedBox(sW, sBar, sBar, cxM, yPos, czM + sD * 0.5),
        createTranslatedBox(sBar, sBar, sD, cxM - sW * 0.5, yPos, czM),
        createTranslatedBox(sBar, sBar, sD, cxM + sW * 0.5, yPos, czM)
      );
      totalStirrups += 1;
    }
  }

  // Plinth beams at Ground Floor level (y = 0)
  if (grid.showPlinthBeam) {
    const beamWM = mmToM(Math.max(150, grid.beamWidthMm));
    const beamDM = mmToM(Math.max(200, grid.beamDepthMm));
    for (const seg of plinthSegments) {
      const p1 = new THREE.Vector3(mmToM(seg.x1), -beamDM / 2, mmToM(seg.y1));
      const p2 = new THREE.Vector3(mmToM(seg.x2), -beamDM / 2, mmToM(seg.y2));
      const diff = new THREE.Vector3().subVectors(p2, p1);
      const len = diff.length();
      if (len < 0.05) continue;
      const bg = new THREE.BoxGeometry(len, beamDM, beamWM);
      const quat = new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(1, 0, 0),
        diff.normalize()
      );
      const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
      bg.applyMatrix4(new THREE.Matrix4().compose(mid, quat, new THREE.Vector3(1, 1, 1)));
      plinthBeamGeoms.push(bg);
    }
  }

  if (!Number.isFinite(minXM)) {
    minXM = 0;
    maxXM = 6;
    minZM = 0;
    maxZM = 6;
  }

  const centerXM = (minXM + maxXM) / 2;
  const centerZM = (minZM + maxZM) / 2;
  const spanMaxM = Math.max(maxXM - minXM, maxZM - minZM, colHeightM, 4.0);

  const safeTier = tier === 'technical-only' ? 'low' : tier;
  const aniso = safeTier === 'high' ? 8 : safeTier === 'medium' ? 4 : 1;

  const baseRccMat =
    mode === 'realistic' && !xrayMode
      ? buildPbrMaterialForPreset('rcc-concrete', { tier: safeTier, anisotropy: aniso, tracker })
      : tracker.trackMaterial(
          new THREE.MeshStandardMaterial({
            color: isDark ? 0x64748b : 0x94a3b8,
            roughness: 0.85,
            metalness: 0.05,
            transparent: xrayMode,
            opacity: xrayMode ? 0.24 : 1.0,
            depthWrite: !xrayMode,
          })
        );

  const footingMat = xrayMode
    ? tracker.trackMaterial(
        new THREE.MeshStandardMaterial({
          color: isDark ? 0x475569 : 0xcbd5e1,
          roughness: 0.9,
          transparent: true,
          opacity: 0.28,
          depthWrite: false,
        })
      )
    : baseRccMat;

  const beamMat = xrayMode
    ? tracker.trackMaterial(
        new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          roughness: 0.65,
          transparent: true,
          opacity: 0.3,
          depthWrite: false,
        })
      )
    : tracker.trackMaterial(
        new THREE.MeshStandardMaterial({
          color: mode === 'realistic' ? 0x9ca3af : isDark ? 0x0284c7 : 0x38bdf8,
          roughness: 0.72,
          metalness: 0.08,
        })
      );

  const mainRebarMat = tracker.trackMaterial(
    new THREE.MeshStandardMaterial({
      color: xrayMode ? 0xef4444 : 0x7c2d12,
      roughness: 0.35,
      metalness: 0.85,
    })
  );

  const stirrupMat = tracker.trackMaterial(
    new THREE.MeshStandardMaterial({
      color: xrayMode ? 0x38bdf8 : 0x475569,
      roughness: 0.32,
      metalness: 0.82,
    })
  );

  const shadows = mode !== 'technical' && !xrayMode;

  const rebarMesh = finalizeGroupMesh(
    mainRebarGeoms,
    mainRebarMat,
    tracker,
    'ColumnMainRebar',
    null,
    false,
    false
  );
  if (rebarMesh) {
    rebarMesh.renderOrder = 1;
    group.add(rebarMesh);
  }

  const stirrupMesh = finalizeGroupMesh(
    stirrupGeoms,
    stirrupMat,
    tracker,
    'ColumnStirrups',
    null,
    false,
    false
  );
  if (stirrupMesh) {
    stirrupMesh.renderOrder = 1;
    group.add(stirrupMesh);
  }

  const footingMesh = finalizeGroupMesh(
    concreteFootingGeoms,
    footingMat,
    tracker,
    'ColumnFootings',
    0.8,
    shadows,
    shadows
  );
  if (footingMesh) {
    footingMesh.renderOrder = xrayMode ? 2 : 0;
    group.add(footingMesh);
  }

  const shaftMesh = finalizeGroupMesh(
    concreteShaftGeoms,
    baseRccMat,
    tracker,
    'ColumnConcreteShafts',
    0.8,
    shadows,
    shadows
  );
  if (shaftMesh) {
    shaftMesh.renderOrder = xrayMode ? 2 : 0;
    group.add(shaftMesh);
  }

  const beamMesh = finalizeGroupMesh(
    plinthBeamGeoms,
    beamMat,
    tracker,
    'ColumnPlinthBeams',
    0.8,
    shadows,
    shadows
  );
  if (beamMesh) {
    beamMesh.renderOrder = xrayMode ? 2 : 0;
    group.add(beamMesh);
  }

  // Reference ground level plane grid at y = 0 (separating sub-grade footings from superstructure)
  const gridHelper = new THREE.GridHelper(
    Math.ceil(spanMaxM + 4),
    18,
    isDark ? 0x3f3f46 : 0x94a3b8,
    isDark ? 0x18181b : 0xe2e8f0
  );
  gridHelper.position.set(centerXM, 0, centerZM);
  tracker.trackGeometry(gridHelper.geometry);
  if (Array.isArray(gridHelper.material)) {
    gridHelper.material.forEach((m) => tracker.trackMaterial(m));
  } else {
    tracker.trackMaterial(gridHelper.material);
  }
  group.add(gridHelper);

  return {
    group,
    centerM: [centerXM, (baseYM + topYM) * 0.5, centerZM],
    spanMaxM,
    heightM: colHeightM,
    rebarLayouts,
    totalMainBars,
    totalStirrups,
  };
}
