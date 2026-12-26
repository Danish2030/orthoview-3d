import * as THREE from 'three';
import type { PbrMaterialId, PlanometricParams } from '../../types';
import type { ResolvedQualityTier } from '../core/QualityManager';
import type { ResourceTracker } from '../core/ResourceTracker';
import type { RenderMode } from '../core/RenderHost';
import { PBR_MATERIAL_LIBRARY } from '../materials/library';
import { buildPbrMaterialForPreset } from '../materials/procedural/ProceduralMaterials';
import { applyWorldSpaceBoxUVs } from '../materials/uv';

/**
 * Scales compact academic planometric units (typically `20..120 mm` plate models)
 * into architectural diorama room metres (`1 unit = 0.05 m`, e.g., `100` -> `5.0 m` bay)
 * so world-space PBR tiles/plaster/brick materials read at realistic room proportions (`S8-02`).
 */
export const PLANOMETRIC_UNIT_TO_M = 0.05;

export interface DioramaCameraPose {
  pos: [number, number, number];
  target: [number, number, number];
}

/**
 * True isometric camera pose (`45°` azimuth, `arcsin(1/sqrt(3)) ≈ 35.264°` elevation)
 * framing the center of the planometric diorama cleanly (`S8-02`).
 */
export function computeIsometricCameraPose(
  centerM: [number, number, number],
  spanMaxM: number
): DioramaCameraPose {
  const safeSpan = Math.max(2.5, spanMaxM);
  const dist = safeSpan * 1.45;
  const invSqrt3 = 1 / Math.sqrt(3);
  return {
    pos: [centerM[0] + dist * invSqrt3, centerM[1] + dist * invSqrt3, centerM[2] + dist * invSqrt3],
    target: [...centerM],
  };
}

/**
 * Elevated 45-degree planometric view emphasizing rotated plan orthogonality + vertical Z heights (`S8-02`).
 */
export function computePlanometricCameraPose(
  centerM: [number, number, number],
  spanMaxM: number
): DioramaCameraPose {
  const safeSpan = Math.max(2.5, spanMaxM);
  return {
    pos: [centerM[0] + safeSpan * 0.62, centerM[1] + safeSpan * 1.28, centerM[2] + safeSpan * 0.62],
    target: [...centerM],
  };
}

export interface PlanometricDioramaOptions {
  params: PlanometricParams;
  mode: RenderMode;
  tier: ResolvedQualityTier;
  isDark: boolean;
  presentationMode: boolean;
  anisotropy: number;
  tracker: ResourceTracker;
}

export interface PlanometricDioramaResult {
  group: THREE.Group;
  centerM: [number, number, number];
  spanMaxM: number;
  maxHeightM: number;
  blockMeshCount: number;
  presentationBackdrop: boolean;
}

const BLOCK_MATERIAL_CYCLE: readonly PbrMaterialId[] = [
  'plaster-warm',
  'brick-clay',
  'rcc-concrete',
  'plaster-white',
];

/**
 * Builds the Stage 8 Planometric 3D Textured Room/Block Diorama (`S8-02`)
 * with world-space UV PBR materials, tabletop furniture/plinth detailing,
 * crisp silhouette lines in Technical/Shaded modes, and clean Presentation backdrop.
 */
export function buildPlanometricDioramaScene(
  opts: PlanometricDioramaOptions
): PlanometricDioramaResult {
  const { params, mode, tier, isDark, presentationMode, anisotropy, tracker } = opts;
  const safeTier = tier === 'technical-only' ? 'low' : tier;
  const shadows = mode !== 'technical';

  const group = new THREE.Group();
  group.name = 'PlanometricDioramaRoot';

  const baseW = Math.max(1.2, (params.baseX || 100) * PLANOMETRIC_UNIT_TO_M);
  const baseD = Math.max(1.2, (params.baseY || 50) * PLANOMETRIC_UNIT_TO_M);
  const slabThick = 0.14;
  const cx = baseW * 0.5;
  const cz = baseD * 0.5;

  // Base Floor Plate (`tile-porcelain` or `timber-floor` in Realistic, matte slab in Technical/Shaded)
  const floorPreset: PbrMaterialId = 'tile-porcelain';
  const baseMat =
    mode === 'realistic'
      ? buildPbrMaterialForPreset(floorPreset, { tier: safeTier, anisotropy, tracker })
      : tracker.trackMaterial(
          new THREE.MeshStandardMaterial({
            color: isDark ? 0x1e293b : 0xe2e8f0,
            roughness: 0.72,
            metalness: 0.04,
          })
        );

  const baseGeom = tracker.trackGeometry(new THREE.BoxGeometry(baseW, slabThick, baseD));
  applyWorldSpaceBoxUVs(baseGeom, PBR_MATERIAL_LIBRARY[floorPreset].tileSizeM);
  const baseMesh = new THREE.Mesh(baseGeom, baseMat);
  baseMesh.name = 'PlanometricBaseFloor';
  baseMesh.position.set(cx, -slabThick * 0.5, cz);
  baseMesh.receiveShadow = true;
  baseMesh.castShadow = shadows;
  group.add(baseMesh);

  // Subtle floor room accent rug/deck trim in Realistic / Presentation mode
  const trimGeom = tracker.trackGeometry(
    new THREE.BoxGeometry(Math.max(0.5, baseW - 0.18), 0.015, Math.max(0.5, baseD - 0.18))
  );
  applyWorldSpaceBoxUVs(trimGeom, PBR_MATERIAL_LIBRARY['timber-floor'].tileSizeM);
  const trimMat =
    mode === 'realistic'
      ? buildPbrMaterialForPreset('timber-floor', { tier: safeTier, anisotropy, tracker })
      : tracker.trackMaterial(
          new THREE.MeshStandardMaterial({
            color: isDark ? 0x273549 : 0xf1f5f9,
            roughness: 0.8,
          })
        );
  const trimMesh = new THREE.Mesh(trimGeom, trimMat);
  trimMesh.name = 'PlanometricDeckInlay';
  trimMesh.position.set(cx, 0.008, cz);
  trimMesh.receiveShadow = true;
  group.add(trimMesh);

  let maxHeightM = 1.2;
  let blockMeshCount = 0;

  // Textured extruded Planometric massing / room blocks (`params.blocks`)
  params.blocks.forEach((blk, idx) => {
    const bw = Math.max(0.25, blk.dx * PLANOMETRIC_UNIT_TO_M);
    const bd = Math.max(0.25, blk.dy * PLANOMETRIC_UNIT_TO_M);
    const bh = Math.max(0.25, blk.dz * PLANOMETRIC_UNIT_TO_M);
    if (bh > maxHeightM) maxHeightM = bh;

    const px = blk.x * PLANOMETRIC_UNIT_TO_M + bw * 0.5;
    const pz = blk.y * PLANOMETRIC_UNIT_TO_M + bd * 0.5;

    const preset = BLOCK_MATERIAL_CYCLE[idx % BLOCK_MATERIAL_CYCLE.length];
    const blkMat =
      mode === 'realistic'
        ? buildPbrMaterialForPreset(preset, { tier: safeTier, anisotropy, tracker })
        : tracker.trackMaterial(
            new THREE.MeshStandardMaterial({
              color: idx % 2 === 0 ? (isDark ? 0x334155 : 0xf8fafc) : isDark ? 0x475569 : 0xdbeafe,
              roughness: 0.62,
              metalness: 0.06,
            })
          );

    const geom = tracker.trackGeometry(new THREE.BoxGeometry(bw, bh, bd));
    applyWorldSpaceBoxUVs(geom, PBR_MATERIAL_LIBRARY[preset].tileSizeM);
    const mesh = new THREE.Mesh(geom, blkMat);
    mesh.name = `PlanometricBlock-${idx}`;
    mesh.position.set(px, bh * 0.5 + 0.015, pz);
    mesh.castShadow = shadows;
    mesh.receiveShadow = true;
    group.add(mesh);
    blockMeshCount += 1;

    // Coping cap + window band accent on tallest blocks for diorama readability
    if (bw >= 0.7 && bd >= 0.6 && bh >= 0.6) {
      const capGeom = tracker.trackGeometry(new THREE.BoxGeometry(bw + 0.04, 0.04, bd + 0.04));
      applyWorldSpaceBoxUVs(capGeom, PBR_MATERIAL_LIBRARY['rcc-concrete'].tileSizeM);
      const capMat =
        mode === 'realistic'
          ? buildPbrMaterialForPreset('rcc-concrete', { tier: safeTier, anisotropy, tracker })
          : tracker.trackMaterial(
              new THREE.MeshStandardMaterial({
                color: isDark ? 0x64748b : 0x94a3b8,
                roughness: 0.78,
              })
            );
      const capMesh = new THREE.Mesh(capGeom, capMat);
      capMesh.position.set(px, bh + 0.035, pz);
      capMesh.castShadow = shadows;
      capMesh.receiveShadow = true;
      group.add(capMesh);

      if (mode !== 'technical') {
        const glassGeom = tracker.trackGeometry(
          new THREE.BoxGeometry(bw * 0.52, bh * 0.36, bd + 0.012)
        );
        const glassMat =
          mode === 'realistic'
            ? buildPbrMaterialForPreset('glass-clear', { tier: safeTier, anisotropy, tracker })
            : tracker.trackMaterial(
                new THREE.MeshStandardMaterial({ color: 0x7dd3fc, roughness: 0.15, metalness: 0.3 })
              );
        const glassBand = new THREE.Mesh(glassGeom, glassMat);
        glassBand.position.set(px, bh * 0.55 + 0.015, pz);
        group.add(glassBand);
      }
    }

    if (mode === 'technical' || (!presentationMode && mode === 'shaded')) {
      const edgeGeom = tracker.trackGeometry(new THREE.EdgesGeometry(geom));
      const edgeMat = tracker.trackMaterial(
        new THREE.LineBasicMaterial({ color: isDark ? 0xe2e8f0 : 0x0f172a })
      );
      const edges = new THREE.LineSegments(edgeGeom, edgeMat);
      edges.position.copy(mesh.position);
      group.add(edges);
    }
  });

  // Soft studio tabletop ground plinth in Presentation mode, or reference grid in CAD modes
  const spanMaxM = Math.max(baseW, baseD, maxHeightM * 1.4, 2.5);
  if (presentationMode) {
    const discGeom = tracker.trackGeometry(
      new THREE.CylinderGeometry(spanMaxM * 1.35, spanMaxM * 1.4, 0.06, 48)
    );
    const discMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: isDark ? 0x111827 : 0xf1f5f9,
        roughness: 0.94,
        metalness: 0.02,
      })
    );
    const disc = new THREE.Mesh(discGeom, discMat);
    disc.name = 'PlanometricPresentationPlinth';
    disc.position.set(cx, -slabThick - 0.035, cz);
    disc.receiveShadow = true;
    group.add(disc);
  } else {
    const grid = new THREE.GridHelper(
      Math.ceil(spanMaxM + 3),
      16,
      isDark ? 0x475569 : 0x94a3b8,
      isDark ? 0x1e293b : 0xe2e8f0
    );
    grid.position.set(cx, -slabThick - 0.002, cz);
    tracker.trackGeometry(grid.geometry);
    if (Array.isArray(grid.material)) {
      grid.material.forEach((m) => tracker.trackMaterial(m));
    } else {
      tracker.trackMaterial(grid.material);
    }
    group.add(grid);
  }

  return {
    group,
    centerM: [cx, maxHeightM * 0.42, cz],
    spanMaxM,
    maxHeightM,
    blockMeshCount,
    presentationBackdrop: presentationMode,
  };
}
