import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type {
  PbrMaterialId,
  ProExteriorConfig,
  ProRoom,
  RoofType,
  SurfaceId,
} from '../../types/pro';
import { buildFloorPlanGeometry, buildWall3DSegments } from '../../utils/floorPlanGeometry';
import type { ResolvedQualityTier } from '../core/QualityManager';
import type { ResourceTracker } from '../core/ResourceTracker';
import { mmBoundsToM, mmToM, type MetreBounds2D } from '../core/units';
import { PBR_MATERIAL_LIBRARY } from '../materials/library';
import {
  buildPbrMaterialForPreset,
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
  roofPeakHeightM: number;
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
 * Builds a clean closed extruded prism geometry along Z (for gable/mono roof slopes & end walls)
 * with outward normals and world-space metre UVs (`A12`, `S5-04`).
 */
function buildExtrudedRoofShape(
  pointsXY: ReadonlyArray<[number, number]>,
  zStart: number,
  zEnd: number,
  tileSizeM: number,
  tracker: ResourceTracker
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  pointsXY.forEach(([x, y], idx) => {
    if (idx === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  });
  shape.closePath();

  const depth = Math.max(0.05, Math.abs(zEnd - zStart));
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: false,
    steps: 1,
  });
  geom.translate(0, 0, Math.min(zStart, zEnd));
  const nonIndexed = geom.index ? geom.toNonIndexed() : geom;
  if (nonIndexed !== geom) geom.dispose();
  nonIndexed.computeVertexNormals();
  applyWorldSpaceBoxUVs(nonIndexed, tileSizeM);
  return tracker.trackGeometry(nonIndexed);
}

/**
 * Builds real metre-scale roof geometry (`flat` with parapet, `mono`, or `gable`)
 * for Realistic exterior presentation (`S5-04`).
 */
function appendRoofGeometry(params: {
  root: THREE.Group;
  boundsM: MetreBounds2D;
  wallHeightM: number;
  roofType: RoofType;
  anisotropy: number;
  tier: Exclude<ResolvedQualityTier, 'technical-only'>;
  tracker: ResourceTracker;
  wallMaterial: THREE.Material;
}): { peakHeightM: number; addedParts: number } {
  const { root, boundsM, wallHeightM, roofType, anisotropy, tier, tracker, wallMaterial } = params;
  const minX = boundsM.minXM;
  const maxX = boundsM.maxXM;
  const minZ = boundsM.minYM;
  const maxZ = boundsM.maxYM;
  const width = Math.max(2, maxX - minX);
  const depth = Math.max(2, maxZ - minZ);
  const cx = (minX + maxX) * 0.5;
  const cz = (minZ + maxZ) * 0.5;

  if (roofType === 'flat') {
    const slabT = 0.16;
    const parapetH = 0.85;
    const parapetT = 0.18;
    const overhang = 0.25;
    const slabTopY = wallHeightM + slabT;
    const roofSpecs: BoxSpecM[] = [
      // Main RCC roof slab with crisp drip overhang
      {
        cx,
        cy: wallHeightM + slabT * 0.5,
        cz,
        sx: width + overhang * 2,
        sy: slabT,
        sz: depth + overhang * 2,
      },
      // 4 perimeter parapet walls
      {
        cx,
        cy: slabTopY + parapetH * 0.5,
        cz: minZ + parapetT * 0.5,
        sx: width,
        sy: parapetH,
        sz: parapetT,
      },
      {
        cx,
        cy: slabTopY + parapetH * 0.5,
        cz: maxZ - parapetT * 0.5,
        sx: width,
        sy: parapetH,
        sz: parapetT,
      },
      {
        cx: minX + parapetT * 0.5,
        cy: slabTopY + parapetH * 0.5,
        cz,
        sx: parapetT,
        sy: parapetH,
        sz: Math.max(0.2, depth - parapetT * 2),
      },
      {
        cx: maxX - parapetT * 0.5,
        cy: slabTopY + parapetH * 0.5,
        cz,
        sx: parapetT,
        sy: parapetH,
        sz: Math.max(0.2, depth - parapetT * 2),
      },
    ];
    const rccMat = buildPbrMaterialForPreset('rcc-concrete', { anisotropy, tracker, tier });
    const geom = buildMergedBoxGeometry(
      roofSpecs,
      PBR_MATERIAL_LIBRARY['rcc-concrete'].tileSizeM,
      tracker
    );
    if (!geom) return { peakHeightM: wallHeightM, addedParts: 0 };
    const mesh = new THREE.Mesh(geom, rccMat);
    mesh.name = 'MergedRoofFlatParapet';
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
    return { peakHeightM: slabTopY + parapetH, addedParts: 1 };
  }

  const tileMat = buildPbrMaterialForPreset('roof-tile', { anisotropy, tracker, tier });
  const tileSize = PBR_MATERIAL_LIBRARY['roof-tile'].tileSizeM;
  const eave = 0.45;
  const roofThick = 0.16;

  if (roofType === 'mono') {
    const rise = Math.min(2.2, Math.max(0.75, width * 0.16));
    const lowY = wallHeightM + 0.04;
    const highY = lowY + rise;
    // Mono-pitch roof sloping downward from minX (high) to maxX (low)
    const roofGeom = buildExtrudedRoofShape(
      [
        [minX - eave, highY],
        [maxX + eave, lowY],
        [maxX + eave, lowY + roofThick],
        [minX - eave, highY + roofThick],
      ],
      minZ - eave,
      maxZ + eave,
      tileSize,
      tracker
    );
    const roofMesh = new THREE.Mesh(roofGeom, tileMat);
    roofMesh.name = 'MergedRoofMonoPitch';
    roofMesh.castShadow = true;
    roofMesh.receiveShadow = true;
    root.add(roofMesh);

    // Triangular wedge infill closing the gap above the top plate
    const infillGeom = buildExtrudedRoofShape(
      [
        [minX, wallHeightM],
        [maxX, wallHeightM],
        [minX, highY],
      ],
      minZ,
      maxZ,
      PBR_MATERIAL_LIBRARY['plaster-warm'].tileSizeM,
      tracker
    );
    const infillMesh = new THREE.Mesh(infillGeom, wallMaterial);
    infillMesh.name = 'RoofMonoInfill';
    infillMesh.castShadow = true;
    infillMesh.receiveShadow = true;
    root.add(infillMesh);

    return { peakHeightM: highY + roofThick, addedParts: 2 };
  }

  // Gable roof: dual symmetrical pitched slopes with ridge running along Z (depth)
  const halfSpan = width * 0.5;
  const ridgeRise = Math.min(2.4, Math.max(0.95, halfSpan * 0.36));
  const eaveY = wallHeightM;
  const ridgeY = eaveY + ridgeRise;
  const eaveDrop = (eave / Math.max(1, halfSpan)) * ridgeRise;

  const gableRoofGeom = buildExtrudedRoofShape(
    [
      [minX - eave, eaveY - eaveDrop],
      [cx, ridgeY],
      [maxX + eave, eaveY - eaveDrop],
      [maxX + eave, eaveY - eaveDrop + roofThick],
      [cx, ridgeY + roofThick],
      [minX - eave, eaveY - eaveDrop + roofThick],
    ],
    minZ - eave,
    maxZ + eave,
    tileSize,
    tracker
  );
  const gableMesh = new THREE.Mesh(gableRoofGeom, tileMat);
  gableMesh.name = 'MergedRoofGable';
  gableMesh.castShadow = true;
  gableMesh.receiveShadow = true;
  root.add(gableMesh);

  // Triangular gable end wall infill
  const gableInfillGeom = buildExtrudedRoofShape(
    [
      [minX, wallHeightM],
      [maxX, wallHeightM],
      [cx, ridgeY],
    ],
    minZ,
    maxZ,
    PBR_MATERIAL_LIBRARY['plaster-warm'].tileSizeM,
    tracker
  );
  const gableInfillMesh = new THREE.Mesh(gableInfillGeom, wallMaterial);
  gableInfillMesh.name = 'RoofGableInfill';
  gableInfillMesh.castShadow = true;
  gableInfillMesh.receiveShadow = true;
  root.add(gableInfillMesh);

  return { peakHeightM: ridgeY + roofThick, addedParts: 2 };
}

/**
 * Builds the Pro Floor Plan 3D scene strictly in metres (`MM_TO_M = 0.001`) using
 * `mergeGeometries` per surface bucket (`S-5`, `S-7`, `A12`) with world-space metre
 * box UVs (`S4-02`) scaled to each surface's assigned PBR material `tileSizeM`.
 * In Realistic mode, appends Stage 5 architectural roofs, window chajjas, balcony
 * railings, and night emissive window lighting (`S5-02`, `S5-04`).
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
  exteriorConfig?: ProExteriorConfig;
  nightEmissiveFactor?: number;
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
    exteriorConfig,
    nightEmissiveFactor = 0,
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

  // Night / Dusk warm interior window glow (`S5-02`, `A9`: capped <= 0.85 so no HDR bloom blow-out)
  if (mode === 'realistic' && nightEmissiveFactor > 0.01) {
    const glassMat = palette.openingGlass as THREE.MeshStandardMaterial;
    if ('emissive' in glassMat && glassMat.emissive) {
      glassMat.emissive.setHex(0xffc06a);
      glassMat.emissiveIntensity = Math.min(0.85, Math.max(0, nightEmissiveFactor * 0.82));
      glassMat.needsUpdate = true;
    }
  }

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
  const chajjaSpecs: BoxSpecM[] = [];

  const buildExteriorDetails = mode === 'realistic';
  const showChajjas = buildExteriorDetails && exteriorConfig?.showChajjas !== false;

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
          if (showChajjas && wall.kind === 'exterior') {
            const topY = spec.cy + spec.sy * 0.5 + 0.06;
            const proj = 0.42;
            const alongX = spec.sx >= spec.sz;
            chajjaSpecs.push({
              cx: spec.cx,
              cy: topY,
              cz: spec.cz,
              sx: alongX ? spec.sx + 0.24 : spec.sx + proj * 2,
              sy: 0.08,
              sz: alongX ? spec.sz + proj * 2 : spec.sz + 0.24,
            });
          }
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

  // Plinth: In Shaded or site-disabled Realistic mode, draw wide ground plinth;
  // when SiteContext is active in Realistic mode, render a crisp raised building plinth footing
  // so it never Z-fights with the grass plot terrain.
  const siteActive = mode === 'realistic' && exteriorConfig?.showSiteContext !== false;
  if (mode === 'shaded' || (mode === 'realistic' && !siteActive)) {
    const plinthSpan = Math.max(8, boundsM.spanMaxM * 2.4);
    const plinthGeom = tracker.trackGeometry(new THREE.PlaneGeometry(plinthSpan, plinthSpan));
    plinthGeom.rotateX(-Math.PI / 2);
    plinthGeom.translate(boundsM.centerXM, -0.002, boundsM.centerYM);
    applyWorldSpaceBoxUVs(plinthGeom, palette.tileSizesM.plinth);
    const plinth = new THREE.Mesh(plinthGeom, palette.groundPlinth);
    plinth.name = 'GroundPlinth';
    plinth.receiveShadow = true;
    root.add(plinth);
  } else if (siteActive) {
    const plinthMargin = 0.35;
    const plinthW = Math.max(2, boundsM.maxXM - boundsM.minXM + plinthMargin * 2);
    const plinthD = Math.max(2, boundsM.maxYM - boundsM.minYM + plinthMargin * 2);
    const plinthGeom = buildMergedBoxGeometry(
      [
        {
          cx: boundsM.centerXM,
          cy: 0.015,
          cz: boundsM.centerYM,
          sx: plinthW,
          sy: 0.05,
          sz: plinthD,
        },
      ],
      palette.tileSizesM.plinth,
      tracker
    );
    if (plinthGeom) {
      const plinth = new THREE.Mesh(plinthGeom, palette.groundPlinth);
      plinth.name = 'GroundPlinth';
      plinth.receiveShadow = true;
      root.add(plinth);
      mergedPartCount += 1;
    }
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

  // Stage 5 Window Chajjas (`S5-04`)
  if (chajjaSpecs.length > 0) {
    const chajjaMat = buildPbrMaterialForPreset('rcc-concrete', { anisotropy, tracker, tier });
    addMergedBucket(
      'MergedWindowChajjas',
      chajjaSpecs,
      PBR_MATERIAL_LIBRARY['rcc-concrete'].tileSizeM,
      chajjaMat,
      {
        castShadow: true,
        receiveShadow: true,
      }
    );
  }

  // Stage 5 Balcony Deck & Railings for Balcony / Verandah / Terrace / Sitout rooms (`S5-04`)
  if (buildExteriorDetails && exteriorConfig?.showBalcony !== false) {
    const balconySpecs: BoxSpecM[] = [];
    const balconyRooms = rooms.filter((r) =>
      /(balcony|verandah|veranda|terrace|sitout|porch)/i.test(r.name)
    );
    for (const br of balconyRooms) {
      const rx0 = mmToM(br.x);
      const rz0 = mmToM(br.y);
      const rw = mmToM(br.width);
      const rd = mmToM(br.depth);
      const railH = 1.05;
      // Front & side steel top handrails + mid rails + corner posts
      balconySpecs.push(
        { cx: rx0 + rw * 0.5, cy: railH, cz: rz0 + rd - 0.04, sx: rw, sy: 0.05, sz: 0.05 },
        { cx: rx0 + rw * 0.5, cy: railH * 0.55, cz: rz0 + rd - 0.04, sx: rw, sy: 0.03, sz: 0.03 },
        { cx: rx0 + 0.04, cy: railH * 0.5, cz: rz0 + rd - 0.04, sx: 0.05, sy: railH, sz: 0.05 },
        { cx: rx0 + rw - 0.04, cy: railH * 0.5, cz: rz0 + rd - 0.04, sx: 0.05, sy: railH, sz: 0.05 }
      );
    }
    if (balconySpecs.length > 0) {
      const steelMat = buildPbrMaterialForPreset('brushed-steel', { anisotropy, tracker, tier });
      addMergedBucket(
        'MergedBalconyRailings',
        balconySpecs,
        PBR_MATERIAL_LIBRARY['brushed-steel'].tileSizeM,
        steelMat,
        {
          castShadow: tier !== 'low',
          receiveShadow: true,
        }
      );
    }
  }

  // Stage 5 Roof Massing (`flat` parapet | `mono` | `gable`) in Realistic exterior mode
  let roofPeakHeightM = wallHeightM;
  if (buildExteriorDetails && showWalls) {
    const roofType: RoofType = exteriorConfig?.roofType ?? 'flat';
    const roofRes = appendRoofGeometry({
      root,
      boundsM,
      wallHeightM,
      roofType,
      anisotropy,
      tier,
      tracker,
      wallMaterial: palette.exteriorWall,
    });
    roofPeakHeightM = roofRes.peakHeightM;
    mergedPartCount += roofRes.addedParts;
  }

  scene.add(root);

  return {
    group: root,
    boundsM,
    wallHeightM,
    roofPeakHeightM,
    mergedPartCount,
  };
}
