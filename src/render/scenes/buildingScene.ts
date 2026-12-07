import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { PbrMaterialId, ProRoom, SurfaceId } from '../../types/pro';
import { buildFloorPlanGeometry, buildWall3DSegments } from '../../utils/floorPlanGeometry';
import type { ResolvedQualityTier } from '../core/QualityManager';
import type { ResourceTracker } from '../core/ResourceTracker';
import { mmBoundsToM, mmToM, type MetreBounds2D } from '../core/units';
import {
  createArchitecturalMaterials,
  type MaterialExternalMaps,
} from '../materials/procedural/ProceduralMaterials';
import { applyWorldSpaceBoxUVs } from '../materials/uv';

export type BuildingRenderMode = 'technical' | 'shaded' | 'realistic';

interface BoxSpecM {
  cx: number;
  cy: number;
  cz: number;
  sx: number;
  sy: number;
  sz: number;
}

export interface BuiltBuildingSceneResult {
  group: THREE.Group;
  boundsM: MetreBounds2D;
  wallHeightM: number;
  mergedPartCount: number;
}

function buildMergedBoxGeometry(
  specs: readonly BoxSpecM[],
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

  if (parts.length === 1) {
    return tracker.trackGeometry(parts[0]);
  }

  const merged = mergeGeometries(parts, false);
  for (const p of parts) {
    p.dispose();
  }
  if (!merged) return null;
  return tracker.trackGeometry(merged);
}

/**
 * Builds the Pro Floor Plan 3D scene strictly in metres (`MM_TO_M = 0.001`) using
 * `mergeGeometries` per surface bucket (`S-5`, `S-7`, `A12`) with world-space metre
 * box UVs (`S4-02`) scaled to each surface's assigned PBR material `tileSizeM`.
 */
export function buildBuildingScene(params: {
  scene: THREE.Scene;
  rooms: ProRoom[];
  floorHeightMm: number;
  isDark: boolean;
  showWalls: boolean;
  showDoors: boolean;
  mode: BuildingRenderMode;
  anisotropy: number;
  tracker: ResourceTracker;
  tier?: Exclude<ResolvedQualityTier, 'technical-only'>;
  renderMaterials?: Partial<Record<SurfaceId, PbrMaterialId>>;
  renderPaintColors?: Partial<Record<SurfaceId, string>>;
  externalMapsByMaterial?: Partial<Record<PbrMaterialId, MaterialExternalMaps>>;
}): BuiltBuildingSceneResult {
  const {
    scene,
    rooms,
    floorHeightMm,
    isDark,
    showWalls,
    showDoors,
    mode,
    anisotropy,
    tracker,
    tier = 'medium',
    renderMaterials,
    renderPaintColors,
    externalMapsByMaterial,
  } = params;

  const safeHeightMm = Math.max(2000, floorHeightMm || 3000);
  const geomData = buildFloorPlanGeometry(rooms, safeHeightMm);
  const boundsM = mmBoundsToM(
    {
      minX: geomData.minX,
      maxX: geomData.maxX,
      minY: geomData.minY,
      maxY: geomData.maxY,
    },
    4000
  );
  const wallHeightM = mmToM(safeHeightMm);

  const root = new THREE.Group();
  root.name = 'BuildingSceneMetres';

  const palette = createArchitecturalMaterials(mode, isDark, anisotropy, tracker, {
    materials: renderMaterials,
    paintColors: renderPaintColors,
    externalMapsByMaterial,
    tier,
  });

  if (mode === 'technical') {
    scene.background = new THREE.Color(isDark ? 0x060c18 : 0xf4f7fb);
  } else if (mode === 'shaded') {
    scene.background = new THREE.Color(isDark ? 0x0c1322 : 0xeef2f7);
  } else {
    scene.background = new THREE.Color(isDark ? 0x0d1526 : 0xe9f0f7);
  }

  const slabSpecs: BoxSpecM[] = [];
  const slabThicknessM = 0.1;
  for (const slab of geomData.floorSlabs) {
    const sx = mmToM(slab.x1 - slab.x0);
    const sz = mmToM(slab.y1 - slab.y0);
    if (sx < 0.01 || sz < 0.01) continue;
    slabSpecs.push({
      cx: mmToM((slab.x0 + slab.x1) * 0.5),
      cy: slabThicknessM * 0.5,
      cz: mmToM((slab.y0 + slab.y1) * 0.5),
      sx,
      sy: slabThicknessM,
      sz,
    });
  }

  const extWallSpecs: BoxSpecM[] = [];
  const intWallSpecs: BoxSpecM[] = [];
  const frameSpecs: BoxSpecM[] = [];
  const glassSpecs: BoxSpecM[] = [];

  if (showWalls) {
    for (const wall of geomData.walls) {
      const boxes = buildWall3DSegments(wall, safeHeightMm, 100, showDoors);
      for (const box of boxes) {
        const spec: BoxSpecM = {
          cx: mmToM(box.cx),
          cy: mmToM(box.cy),
          cz: mmToM(box.cz),
          sx: mmToM(box.sx),
          sy: mmToM(box.sy),
          sz: mmToM(box.sz),
        };
        if (box.kind === 'frame') {
          frameSpecs.push(spec);
        } else if (box.kind === 'glass') {
          glassSpecs.push(spec);
        } else if (wall.kind === 'exterior') {
          extWallSpecs.push(spec);
        } else {
          intWallSpecs.push(spec);
        }
      }
    }
  }

  let mergedPartCount = 0;

  const techWallEdgeMat =
    mode === 'technical'
      ? tracker.trackMaterial(
          new THREE.LineBasicMaterial({
            color: isDark ? 0x60a5fa : 0x1e293b,
            transparent: true,
            opacity: isDark ? 0.85 : 0.72,
          })
        )
      : null;
  const techSlabEdgeMat =
    mode === 'technical'
      ? tracker.trackMaterial(
          new THREE.LineBasicMaterial({
            color: isDark ? 0x3b82f6 : 0x475569,
            transparent: true,
            opacity: 0.55,
          })
        )
      : null;

  const addMergedBucket = (
    name: string,
    specs: readonly BoxSpecM[],
    tileSizeM: number,
    material: THREE.Material,
    options: {
      castShadow: boolean;
      receiveShadow: boolean;
      edgeMat?: THREE.LineBasicMaterial | null;
    }
  ) => {
    const geom = buildMergedBoxGeometry(specs, tileSizeM, tracker);
    if (!geom) return;
    const mesh = new THREE.Mesh(geom, material);
    mesh.name = name;
    mesh.castShadow = options.castShadow;
    mesh.receiveShadow = options.receiveShadow;
    root.add(mesh);
    mergedPartCount += 1;

    if (options.edgeMat) {
      const edgesGeom = tracker.trackGeometry(new THREE.EdgesGeometry(geom, 24));
      const lines = new THREE.LineSegments(edgesGeom, options.edgeMat);
      lines.name = `${name}Edges`;
      root.add(lines);
    }
  };

  if (mode !== 'technical') {
    const plinthSpan = Math.max(8, boundsM.spanMaxM * 2.4);
    const plinthGeom = tracker.trackGeometry(new THREE.PlaneGeometry(plinthSpan, plinthSpan));
    plinthGeom.rotateX(-Math.PI / 2);
    plinthGeom.translate(boundsM.centerXM, -0.002, boundsM.centerYM);
    applyWorldSpaceBoxUVs(plinthGeom, palette.tileSizesM.plinth);
    const plinth = new THREE.Mesh(plinthGeom, palette.groundPlinth);
    plinth.name = 'GroundPlinth';
    plinth.receiveShadow = true;
    root.add(plinth);
  }

  if (mode !== 'realistic') {
    const gridSizeM = Math.max(8, Math.ceil(boundsM.spanMaxM * 1.6));
    const gridDivisions = Math.max(8, gridSizeM);
    const gridHelper = new THREE.GridHelper(
      gridSizeM,
      gridDivisions,
      isDark ? 0x1e3a5f : 0x94a3b8,
      isDark ? 0x0f1f38 : 0xcbd5e1
    );
    gridHelper.position.set(boundsM.centerXM, 0.001, boundsM.centerYM);
    tracker.trackObject3D(gridHelper);
    root.add(gridHelper);
  }

  addMergedBucket(
    'MergedFloorSlabs',
    slabSpecs,
    palette.tileSizesM['floor-slab'],
    palette.floorSlab,
    {
      castShadow: false,
      receiveShadow: true,
      edgeMat: techSlabEdgeMat,
    }
  );
  addMergedBucket(
    'MergedExteriorWalls',
    extWallSpecs,
    palette.tileSizesM['exterior-wall'],
    palette.exteriorWall,
    {
      castShadow: true,
      receiveShadow: true,
      edgeMat: techWallEdgeMat,
    }
  );
  addMergedBucket(
    'MergedInteriorWalls',
    intWallSpecs,
    palette.tileSizesM['interior-wall'],
    palette.interiorWall,
    {
      castShadow: true,
      receiveShadow: true,
      edgeMat: techWallEdgeMat,
    }
  );
  addMergedBucket(
    'MergedOpeningFrames',
    frameSpecs,
    palette.tileSizesM['opening-frame'],
    palette.openingFrame,
    {
      castShadow: true,
      receiveShadow: true,
    }
  );
  addMergedBucket(
    'MergedOpeningGlass',
    glassSpecs,
    palette.tileSizesM['opening-glass'],
    palette.openingGlass,
    {
      castShadow: false,
      receiveShadow: false,
    }
  );

  scene.add(root);

  return {
    group: root,
    boundsM,
    wallHeightM,
    mergedPartCount,
  };
}
