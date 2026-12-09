import * as THREE from 'three';
import type { ProProjectState } from '../../types/pro';
import { computeBuildingMetrics, type UnifiedBuildingMetrics } from '../../utils/proMetrics';
import { getRoomsForFloorIndex } from './siteVolumeScene';
import type { ResolvedQualityTier } from '../core/QualityManager';
import type { ResourceTracker } from '../core/ResourceTracker';
import { mmToM } from '../core/units';
import { PBR_MATERIAL_LIBRARY } from '../materials/library';
import { buildPbrMaterialForPreset } from '../materials/procedural/ProceduralMaterials';
import { applyWorldSpaceBoxUVs } from '../materials/uv';
import { buildBuildingScene, type BuildingRenderMode } from './buildingScene';

export type ElevationViewMode = 'front' | 'rear' | 'side' | 'section';

export interface ElevationProjectionFrame {
  viewMode: ElevationViewMode;
  spanMm: number;
  spanM: number;
  totalHeightM: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
  near: number;
  far: number;
  centerY: number;
  camPos: [number, number, number];
  camTarget: [number, number, number];
}

/**
 * Pure deterministic orthographic camera projection framing (`S7-05`, `A12`).
 * Aligns the 3D orthographic view bounds cleanly to the exact 2D architectural
 * elevation width/depth span and vertical stack (`plinth + floors + parapet`).
 */
export function computeElevationProjectionFrame(
  viewMode: ElevationViewMode,
  metrics: UnifiedBuildingMetrics,
  aspect = 16 / 10,
  zoom = 1
): ElevationProjectionFrame {
  const totalWidthMm = Math.max(3000, metrics.maxX - metrics.minX);
  const totalDepthMm = Math.max(3000, metrics.maxY - metrics.minY);
  const spanMm = viewMode === 'side' ? totalDepthMm : totalWidthMm;
  const spanM = mmToM(spanMm);
  const totalHeightM = Math.max(3.0, mmToM(metrics.totalHeightAboveGlMm));

  const bottomPadM = viewMode === 'section' ? 0.95 : 0.6;
  const topPadM = 0.85;
  const sidePadM = Math.max(1.35, spanM * 0.16);

  const contentW = spanM + sidePadM * 2;
  const contentH = totalHeightM + bottomPadM + topPadM;
  const centerY = (totalHeightM + topPadM - bottomPadM) * 0.5;
  const safeAspect = Math.max(0.25, aspect);
  const safeZoom = Math.max(0.4, Math.min(4.0, zoom));

  const halfH = Math.max(contentH * 0.5, (contentW * 0.5) / safeAspect) / safeZoom;
  const halfW = halfH * safeAspect;

  const dist = 48;
  let camPos: [number, number, number] = [0, centerY, dist];
  if (viewMode === 'rear') {
    camPos = [0, centerY, -dist];
  } else if (viewMode === 'side') {
    camPos = [dist, centerY, 0];
  }

  return {
    viewMode,
    spanMm,
    spanM,
    totalHeightM,
    left: -halfW,
    right: halfW,
    top: halfH,
    bottom: -halfH,
    near: 0.1,
    far: 150,
    centerY,
    camPos,
    camTarget: [0, centerY, 0],
  };
}

/**
 * Returns the horizontal section clipping plane (`z <= 0` kept for Front-facing
 * Section A-A camera) or `null` for unclipped orthogonal elevations.
 */
export function createSectionClipPlane(viewMode: ElevationViewMode): THREE.Plane | null {
  if (viewMode !== 'section') return null;
  return new THREE.Plane(new THREE.Vector3(0, 0, -1), 0);
}

/**
 * Generates a world-space architectural 45-degree hatch texture for stencil-capped
 * section cut faces (`CanvasTexture` in browser, deterministic RGBA `DataTexture` in Node/Vitest).
 */
export function createSectionHatchTexture(
  isDark: boolean,
  tracker: ResourceTracker
): THREE.Texture {
  const size = 128;
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = isDark ? '#27272a' : '#e2e8f0';
      ctx.fillRect(0, 0, size, size);
      ctx.strokeStyle = isDark ? '#a1a1aa' : '#334155';
      ctx.lineWidth = 3;
      for (let d = -size; d <= size * 2; d += 16) {
        ctx.beginPath();
        ctx.moveTo(d, 0);
        ctx.lineTo(d + size, size);
        ctx.stroke();
      }
      ctx.strokeStyle = isDark ? 'rgba(244,244,246,0.28)' : 'rgba(15,23,42,0.22)';
      ctx.lineWidth = 1.5;
      for (let d = -size + 8; d <= size * 2; d += 16) {
        ctx.beginPath();
        ctx.moveTo(d, 0);
        ctx.lineTo(d + size, size);
        ctx.stroke();
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tracker.trackTexture(tex);
  }

  // Deterministic Node/Vitest RGBA fallback
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const idx = (y * size + x) * 4;
      const isLine = (x + y) % 16 < 3;
      const v = isLine ? (isDark ? 168 : 52) : isDark ? 42 : 228;
      data[idx] = v;
      data[idx + 1] = v;
      data[idx + 2] = v + (isLine ? 0 : 8);
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tracker.trackTexture(tex);
}

export interface BuiltElevationSectionResult {
  group: THREE.Group;
  clipPlane: THREE.Plane | null;
  stencilSolidCount: number;
  stencilCapMesh: THREE.Mesh | null;
  hatchTexture: THREE.Texture | null;
  metrics: UnifiedBuildingMetrics;
  floorCount: number;
}

function attachClipPlaneToObject(root: THREE.Object3D, clipPlane: THREE.Plane): void {
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if (mat) {
        mat.clippingPlanes = [clipPlane];
        mat.clipShadows = true;
        mat.needsUpdate = true;
      }
    }
  });
}

function collectWatertightSolids(root: THREE.Object3D): THREE.Mesh[] {
  const solids: THREE.Mesh[] = [];
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    if (!mat || mat.transparent) return;
    solids.push(obj);
  });
  return solids;
}

/**
 * Builds the Stage 7 Rendered Ortho Elevation / Stencil-Capped Hatched Section scene (`S7-05`, `A12`).
 * Centered cleanly at XZ `(0, 0)` with Ground Level `GL` at `Y = 0` so orthographic cameras frame 1:1
 * against the 2D CAD SVG elevation/section bounds.
 */
export function buildElevationSection3DScene(params: {
  scene: THREE.Scene;
  project: ProProjectState;
  viewMode: ElevationViewMode;
  mode: BuildingRenderMode;
  tier: Exclude<ResolvedQualityTier, 'technical-only'>;
  isDark: boolean;
  anisotropy: number;
  tracker: ResourceTracker;
}): BuiltElevationSectionResult {
  const { scene, project, viewMode, mode, tier, isDark, anisotropy, tracker } = params;
  const metrics = computeBuildingMetrics(project);
  const clipPlane = createSectionClipPlane(viewMode);

  const root = new THREE.Group();
  root.name = 'ElevationSectionSceneRoot';

  const totalWidthM = Math.max(3.0, mmToM(metrics.maxX - metrics.minX));
  const totalDepthM = Math.max(3.0, mmToM(metrics.maxY - metrics.minY));
  const centerOffsetXM = -mmToM((metrics.minX + metrics.maxX) * 0.5);
  const centerOffsetZM = -mmToM((metrics.minY + metrics.maxY) * 0.5);

  const plinthM = mmToM(Math.max(0, project.buildingLevels.plinthHeightMm ?? 450));
  const floorHM = mmToM(Math.max(2000, project.buildingLevels.floorHeightMm ?? 3000));
  const slabTM = mmToM(Math.max(80, project.buildingLevels.slabThicknessMm ?? 125));
  const parapetM = mmToM(Math.max(0, project.buildingLevels.parapetHeightMm ?? 900));
  const numFloors = metrics.numFloors;

  const buildingGroup = new THREE.Group();
  buildingGroup.name = 'ElevationBuildingSolids';

  // Ground apron pad (uncut below GL) receiving real facade shadows
  const groundW = Math.max(totalWidthM, totalDepthM) + 6.5;
  const groundD = Math.max(totalDepthM, totalWidthM) + 6.5;
  const groundGeom = tracker.trackGeometry(new THREE.BoxGeometry(groundW, 0.22, groundD));
  applyWorldSpaceBoxUVs(groundGeom, 2);
  const groundMat = tracker.trackMaterial(
    new THREE.MeshStandardMaterial({
      color: isDark ? 0x161b22 : 0xdbe5ef,
      roughness: 0.94,
      metalness: 0,
    })
  );
  const groundMesh = new THREE.Mesh(groundGeom, groundMat);
  groundMesh.name = 'ElevationGroundDatum';
  groundMesh.position.set(0, -0.11, 0);
  groundMesh.receiveShadow = true;
  root.add(groundMesh);

  // Structural materials
  const concreteMat =
    mode === 'realistic'
      ? buildPbrMaterialForPreset('rcc-concrete', { anisotropy, tracker, tier })
      : tracker.trackMaterial(
          new THREE.MeshStandardMaterial({
            color: isDark ? 0x3f3f46 : 0xbec7d4,
            roughness: 0.8,
            metalness: 0.05,
          })
        );

  const parapetMat =
    mode === 'realistic'
      ? buildPbrMaterialForPreset('plaster-warm', {
          anisotropy,
          tracker,
          tier,
          paintHex: project.render?.paintColors?.['exterior-wall'],
        })
      : tracker.trackMaterial(
          new THREE.MeshStandardMaterial({
            color: isDark ? 0x27272a : 0xe2e8f0,
            roughness: 0.72,
          })
        );

  // Section Subterranean Footings below GL (`viewMode === 'section'`)
  if (viewMode === 'section') {
    const footingPositionsX = [-totalWidthM * 0.5 + 0.115, 0.05, totalWidthM * 0.5 - 0.115];
    for (let i = 0; i < footingPositionsX.length; i += 1) {
      const fx = footingPositionsX[i];
      const padGeom = tracker.trackGeometry(new THREE.BoxGeometry(0.75, 0.24, totalDepthM + 0.2));
      applyWorldSpaceBoxUVs(padGeom, PBR_MATERIAL_LIBRARY['rcc-concrete'].tileSizeM);
      const padMesh = new THREE.Mesh(padGeom, concreteMat);
      padMesh.name = `SectionFootingPad-${i}`;
      padMesh.position.set(fx, -0.44, 0);
      buildingGroup.add(padMesh);

      const pedGeom = tracker.trackGeometry(new THREE.BoxGeometry(0.24, 0.32, totalDepthM));
      applyWorldSpaceBoxUVs(pedGeom, PBR_MATERIAL_LIBRARY['rcc-concrete'].tileSizeM);
      const pedMesh = new THREE.Mesh(pedGeom, concreteMat);
      pedMesh.name = `SectionFootingPedestal-${i}`;
      pedMesh.position.set(fx, -0.16, 0);
      buildingGroup.add(pedMesh);
    }
  }

  // Plinth base mass [0 .. plinthM]
  if (plinthM > 0.02) {
    const plinthGeom = tracker.trackGeometry(
      new THREE.BoxGeometry(totalWidthM, plinthM, totalDepthM)
    );
    applyWorldSpaceBoxUVs(plinthGeom, PBR_MATERIAL_LIBRARY['rcc-concrete'].tileSizeM);
    const plinthMesh = new THREE.Mesh(plinthGeom, concreteMat);
    plinthMesh.name = 'ElevationPlinth';
    plinthMesh.position.set(0, plinthM * 0.5, 0);
    plinthMesh.castShadow = tier !== 'low';
    plinthMesh.receiveShadow = true;
    buildingGroup.add(plinthMesh);
  }

  // Stacked floor structural shells + overhanging slabs matching 2D elevation stack
  let floorCount = 0;
  for (let floorIdx = 0; floorIdx < numFloors; floorIdx += 1) {
    const floorRooms = getRoomsForFloorIndex(project, floorIdx);
    const baseY = plinthM + floorIdx * (floorHM + slabTM);

    if (floorRooms.length > 0) {
      const tempScene = new THREE.Scene();
      const isTopFloor = floorIdx === numFloors - 1;
      const builtFloor = buildBuildingScene({
        scene: tempScene,
        rooms: floorRooms,
        floorHeightMm: project.buildingLevels.floorHeightMm || 3000,
        isDark,
        showWalls: true,
        showDoors: true,
        mode,
        anisotropy,
        tracker,
        tier,
        renderMaterials: project.render?.materials,
        renderPaintColors: project.render?.paintColors,
        exteriorConfig: isTopFloor
          ? project.render?.exterior
          : { ...project.render?.exterior, roofType: 'flat', showBalcony: false },
      });
      builtFloor.group.position.set(centerOffsetXM, baseY, centerOffsetZM);
      buildingGroup.add(builtFloor.group);
    }

    // Overhanging RCC floor/roof slab plate at top of floor (`+0.35 m` overhang matching CAD drawing)
    const slabOverhangW = totalWidthM + 0.7;
    const slabOverhangD = totalDepthM + 0.7;
    const slabGeom = tracker.trackGeometry(
      new THREE.BoxGeometry(slabOverhangW, slabTM, slabOverhangD)
    );
    applyWorldSpaceBoxUVs(slabGeom, PBR_MATERIAL_LIBRARY['rcc-concrete'].tileSizeM);
    const slabMesh = new THREE.Mesh(slabGeom, concreteMat);
    slabMesh.name = `ElevationSlabPlate-${floorIdx}`;
    slabMesh.position.set(0, baseY + floorHM + slabTM * 0.5, 0);
    slabMesh.castShadow = tier !== 'low';
    slabMesh.receiveShadow = true;
    buildingGroup.add(slabMesh);

    floorCount += 1;
  }

  // Roof Parapet Perimeter Walls (matching `totalHeightAboveGlMm`)
  const roofTopY = plinthM + numFloors * (floorHM + slabTM);
  if (parapetM > 0.04) {
    const wallT = 0.2;
    const parapetSpecs: Array<[string, number, number, number, number]> = [
      ['Front', 0, totalDepthM * 0.5 - wallT * 0.5, totalWidthM, wallT],
      ['Rear', 0, -totalDepthM * 0.5 + wallT * 0.5, totalWidthM, wallT],
      ['Left', -totalWidthM * 0.5 + wallT * 0.5, 0, wallT, Math.max(0.2, totalDepthM - wallT * 2)],
      ['Right', totalWidthM * 0.5 - wallT * 0.5, 0, wallT, Math.max(0.2, totalDepthM - wallT * 2)],
    ];
    for (const [tag, px, pz, sx, sz] of parapetSpecs) {
      const pg = tracker.trackGeometry(new THREE.BoxGeometry(sx, parapetM, sz));
      applyWorldSpaceBoxUVs(pg, PBR_MATERIAL_LIBRARY['plaster-warm'].tileSizeM);
      const pm = new THREE.Mesh(pg, parapetMat);
      pm.name = `ElevationParapet-${tag}`;
      pm.position.set(px, roofTopY + parapetM * 0.5, pz);
      pm.castShadow = tier !== 'low';
      pm.receiveShadow = true;
      buildingGroup.add(pm);
    }
  }

  root.add(buildingGroup);

  let stencilSolidCount = 0;
  let stencilCapMesh: THREE.Mesh | null = null;
  let hatchTexture: THREE.Texture | null = null;

  // Section A-A: Apply local clipping plane & two-pass stencil hatched capping
  if (clipPlane) {
    attachClipPlaneToObject(buildingGroup, clipPlane);
    buildingGroup.updateMatrixWorld(true);

    const solids = collectWatertightSolids(buildingGroup);
    stencilSolidCount = solids.length;

    const backStencilMat = tracker.trackMaterial(
      new THREE.MeshBasicMaterial({
        side: THREE.BackSide,
        colorWrite: false,
        depthWrite: false,
        depthTest: false,
        clippingPlanes: [clipPlane],
        stencilWrite: true,
        stencilFunc: THREE.AlwaysStencilFunc,
        stencilFail: THREE.IncrementWrapStencilOp,
        stencilZFail: THREE.IncrementWrapStencilOp,
        stencilZPass: THREE.IncrementWrapStencilOp,
      })
    );

    const frontStencilMat = tracker.trackMaterial(
      new THREE.MeshBasicMaterial({
        side: THREE.FrontSide,
        colorWrite: false,
        depthWrite: false,
        depthTest: false,
        clippingPlanes: [clipPlane],
        stencilWrite: true,
        stencilFunc: THREE.AlwaysStencilFunc,
        stencilFail: THREE.DecrementWrapStencilOp,
        stencilZFail: THREE.DecrementWrapStencilOp,
        stencilZPass: THREE.DecrementWrapStencilOp,
      })
    );

    const stencilGroup = new THREE.Group();
    stencilGroup.name = 'SectionStencilPasses';

    for (const solid of solids) {
      const backMesh = new THREE.Mesh(solid.geometry, backStencilMat);
      backMesh.matrixAutoUpdate = false;
      backMesh.matrixWorld.copy(solid.matrixWorld);
      backMesh.matrix.copy(solid.matrixWorld);
      backMesh.renderOrder = 1;
      backMesh.frustumCulled = false;

      const frontMesh = new THREE.Mesh(solid.geometry, frontStencilMat);
      frontMesh.matrixAutoUpdate = false;
      frontMesh.matrixWorld.copy(solid.matrixWorld);
      frontMesh.matrix.copy(solid.matrixWorld);
      frontMesh.renderOrder = 2;
      frontMesh.frustumCulled = false;

      stencilGroup.add(backMesh, frontMesh);
    }
    root.add(stencilGroup);

    // Hatched Cut-Face Cap Plane at Z = 0.002 with world-space 0.5 m UV tiling
    const capWidthM = totalWidthM + 1.8;
    const capHeightM = mmToM(metrics.totalHeightAboveGlMm) + 1.4;
    const capCenterY = (mmToM(metrics.totalHeightAboveGlMm) - 0.7) * 0.5;
    hatchTexture = createSectionHatchTexture(isDark, tracker);
    hatchTexture.repeat.set(capWidthM / 0.5, capHeightM / 0.5);

    const capGeom = tracker.trackGeometry(new THREE.PlaneGeometry(capWidthM, capHeightM));
    const capMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        map: hatchTexture,
        color: isDark ? 0xd4d4d8 : 0xffffff,
        roughness: 0.88,
        metalness: 0.04,
        side: THREE.DoubleSide,
        stencilWrite: true,
        stencilRef: 0,
        stencilFunc: THREE.NotEqualStencilFunc,
        stencilFail: THREE.ZeroStencilOp,
        stencilZFail: THREE.ZeroStencilOp,
        stencilZPass: THREE.ZeroStencilOp,
      })
    );

    stencilCapMesh = new THREE.Mesh(capGeom, capMat);
    stencilCapMesh.name = 'SectionHatchedStencilCap';
    stencilCapMesh.position.set(0, capCenterY, 0.002);
    stencilCapMesh.renderOrder = 3;
    stencilCapMesh.frustumCulled = false;
    root.add(stencilCapMesh);
  }

  scene.add(root);

  return {
    group: root,
    clipPlane,
    stencilSolidCount,
    stencilCapMesh,
    hatchTexture,
    metrics,
    floorCount,
  };
}
