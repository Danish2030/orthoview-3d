import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type {
  FurniturePlacement,
  PbrMaterialId,
  ProInteriorConfig,
  ProRoom,
} from '../../types/pro';
import { buildFloorPlanGeometry, buildWallSolidSpans } from '../../utils/floorPlanGeometry';
import type { ResolvedQualityTier } from '../core/QualityManager';
import type { ResourceTracker } from '../core/ResourceTracker';
import { mmToM } from '../core/units';
import { FURNITURE_CATALOG, resolveRoomFinishes } from '../interior/furnitureCatalog';
import { PBR_MATERIAL_LIBRARY } from '../materials/library';
import { buildPbrMaterialForPreset } from '../materials/procedural/ProceduralMaterials';
import { applyWorldSpaceBoxUVs } from '../materials/uv';

export const MAX_INTERIOR_POINT_LIGHTS = 4;

interface OrientedBoxSpecM {
  cx: number;
  cy: number;
  cz: number;
  sx: number;
  sy: number;
  sz: number;
  rotY?: number;
}

export interface BuiltInteriorSceneResult {
  group: THREE.Group;
  pointLightCount: number;
  luminaireCount: number;
  furnitureCount: number;
  doorLeafCount: number;
  windowMullionCount: number;
  mergedMeshCount: number;
}

function buildMergedOrientedBoxes(
  specs: readonly OrientedBoxSpecM[],
  tileSizeM: number,
  tracker: ResourceTracker
): THREE.BufferGeometry | null {
  if (specs.length === 0) return null;
  const parts: THREE.BufferGeometry[] = [];
  for (const s of specs) {
    if (s.sx <= 1e-4 || s.sy <= 1e-4 || s.sz <= 1e-4) continue;
    const g = new THREE.BoxGeometry(s.sx, s.sy, s.sz);
    if (s.rotY) {
      g.rotateY(s.rotY);
    }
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

function pushToBucket(
  buckets: Map<string, { matId: PbrMaterialId; paintHex?: string; specs: OrientedBoxSpecM[] }>,
  matId: PbrMaterialId,
  spec: OrientedBoxSpecM,
  paintHex?: string
): void {
  const key = paintHex ? `${matId}:${paintHex}` : matId;
  let entry = buckets.get(key);
  if (!entry) {
    entry = { matId, ...(paintHex ? { paintHex } : {}), specs: [] };
    buckets.set(key, entry);
  }
  entry.specs.push(spec);
}

function appendFurnitureSpecs(
  placement: FurniturePlacement,
  room: ProRoom,
  floorTopY: number,
  buckets: Map<string, { matId: PbrMaterialId; paintHex?: string; specs: OrientedBoxSpecM[] }>
): void {
  const spec = FURNITURE_CATALOG[placement.catalogId];
  const primary = placement.materialOverrides?.primary ?? spec.primaryMaterial;
  const accent = placement.materialOverrides?.accent ?? spec.accentMaterial;

  const worldX = mmToM(room.x) + placement.position.x;
  const worldZ = mmToM(room.y) + placement.position.z;
  const rotRad = (placement.rotationDeg * Math.PI) / 180;
  const cosR = Math.cos(rotRad);
  const sinR = Math.sin(rotRad);

  const addLocalPart = (
    matId: PbrMaterialId,
    lx: number,
    lyBottom: number,
    lz: number,
    sx: number,
    sy: number,
    sz: number
  ) => {
    const rx = lx * cosR + lz * sinR;
    const rz = -lx * sinR + lz * cosR;
    pushToBucket(buckets, matId, {
      cx: worldX + rx,
      cy: floorTopY + lyBottom + sy * 0.5,
      cz: worldZ + rz,
      sx,
      sy,
      sz,
      rotY: rotRad,
    });
  };

  const w = spec.widthM;
  const d = spec.depthM;
  const h = spec.heightM;

  switch (placement.catalogId) {
    case 'bed-queen':
      addLocalPart(primary, 0, 0.0, 0, w, 0.24, d);
      addLocalPart(primary, 0, 0.24, -d * 0.5 + 0.05, w, h - 0.24, 0.09);
      addLocalPart(accent, 0, 0.24, 0.04, w - 0.08, 0.24, d - 0.14);
      addLocalPart('plaster-white', -w * 0.23, 0.48, -d * 0.34, 0.58, 0.12, 0.36);
      addLocalPart('plaster-white', w * 0.23, 0.48, -d * 0.34, 0.58, 0.12, 0.36);
      break;
    case 'wardrobe':
      addLocalPart(primary, 0, 0.0, 0, w, h, d - 0.02);
      addLocalPart(accent, -0.08, 0.9, d * 0.5, 0.03, 0.42, 0.03);
      addLocalPart(accent, 0.08, 0.9, d * 0.5, 0.03, 0.42, 0.03);
      break;
    case 'sofa-3seat':
      addLocalPart(accent, 0, 0.0, 0, w - 0.04, 0.14, d - 0.04);
      addLocalPart(primary, 0, 0.14, 0.04, w - 0.22, 0.28, d - 0.18);
      addLocalPart(primary, 0, 0.42, -d * 0.5 + 0.12, w - 0.06, h - 0.42, 0.2);
      addLocalPart(primary, -w * 0.5 + 0.09, 0.14, 0.02, 0.16, 0.46, d - 0.06);
      addLocalPart(primary, w * 0.5 - 0.09, 0.14, 0.02, 0.16, 0.46, d - 0.06);
      break;
    case 'dining-set':
      addLocalPart(primary, 0, 0.72, 0, w * 0.88, 0.06, d * 0.72);
      addLocalPart(primary, -w * 0.32, 0.0, 0, 0.08, 0.72, d * 0.52);
      addLocalPart(primary, w * 0.32, 0.0, 0, 0.08, 0.72, d * 0.52);
      for (const sx of [-w * 0.24, w * 0.24]) {
        for (const sz of [-d * 0.42, d * 0.42]) {
          addLocalPart(accent, sx, 0.0, sz, 0.42, 0.44, 0.42);
        }
      }
      break;
    case 'tv-unit':
      addLocalPart(primary, 0, 0.0, 0, w, 0.46, d);
      addLocalPart(accent, 0, 0.56, -d * 0.22, w * 0.78, 0.68, 0.05);
      addLocalPart(accent, 0, 0.46, -d * 0.22, 0.28, 0.1, 0.14);
      break;
    case 'kitchen-counter':
      addLocalPart('timber-floor', 0, 0.0, 0.02, w, 0.82, d - 0.04);
      addLocalPart(primary, 0, 0.82, 0, w, 0.06, d);
      addLocalPart(accent, w * 0.22, 0.86, 0.0, 0.58, 0.04, 0.44);
      addLocalPart('tile-porcelain', 0, 0.88, -d * 0.5 + 0.02, w, 0.48, 0.03);
      break;
    case 'wc-toilet':
      addLocalPart(primary, 0, 0.32, -d * 0.5 + 0.1, w, 0.48, 0.18);
      addLocalPart(primary, 0, 0.0, 0.06, w * 0.86, 0.41, d - 0.2);
      addLocalPart(accent, 0, 0.8, -d * 0.5 + 0.1, 0.12, 0.02, 0.06);
      break;
    case 'wash-basin':
      addLocalPart(primary, 0, 0.0, 0, 0.22, 0.72, 0.22);
      addLocalPart(primary, 0, 0.72, 0, w, 0.14, d);
      addLocalPart(accent, 0, 0.86, -d * 0.3, 0.04, 0.12, 0.08);
      addLocalPart('glass-clear', 0, 1.05, -d * 0.5 + 0.02, w * 0.9, 0.68, 0.03);
      break;
    case 'shower-enclosure':
      addLocalPart('tile-porcelain', 0, 0.0, 0, w, 0.08, d);
      addLocalPart(primary, w * 0.5 - 0.015, 0.08, 0, 0.025, h - 0.08, d);
      addLocalPart(primary, 0, 0.08, d * 0.5 - 0.015, w, h - 0.08, 0.025);
      addLocalPart(accent, -w * 0.35, 1.0, -d * 0.5 + 0.06, 0.05, 0.9, 0.05);
      break;
    case 'shop-counter':
      addLocalPart(primary, 0, 0.0, 0.08, w, 0.88, d * 0.76);
      addLocalPart(accent, 0, 0.88, 0.08, w - 0.06, 0.18, d * 0.72);
      break;
  }
}

export function buildInteriorScene(params: {
  scene: THREE.Scene;
  rooms: ProRoom[];
  floorHeightMm: number;
  tier: Exclude<ResolvedQualityTier, 'technical-only'>;
  anisotropy: number;
  tracker: ResourceTracker;
  interiorConfig?: ProInteriorConfig;
  walkthroughActive?: boolean;
  nightEmissiveFactor?: number;
  showDoors?: boolean;
}): BuiltInteriorSceneResult {
  const {
    scene,
    rooms,
    floorHeightMm,
    tier,
    anisotropy,
    tracker,
    interiorConfig,
    walkthroughActive = false,
    nightEmissiveFactor = 0,
    showDoors = true,
  } = params;

  const root = new THREE.Group();
  root.name = 'InteriorRealismSceneMetres';

  const safeHeightMm = Math.max(2000, floorHeightMm || 3000);
  const wallHeightM = mmToM(safeHeightMm);
  const floorTopY = 0.1;
  const geomData = buildFloorPlanGeometry(rooms, safeHeightMm);

  const buckets = new Map<
    string,
    { matId: PbrMaterialId; paintHex?: string; specs: OrientedBoxSpecM[] }
  >();

  const showFinishes = interiorConfig?.showInteriorFinishes !== false;
  const showCeiling = walkthroughActive || interiorConfig?.showCeiling === true;
  const showFurniture = interiorConfig?.showFurniture !== false;
  const showInteriorLights = interiorConfig?.showInteriorLights !== false;

  const roomById = new Map<string, ProRoom>();
  for (const r of rooms) roomById.set(r.id, r);

  if (showFinishes) {
    for (const slab of geomData.floorSlabs) {
      const room = roomById.get(slab.roomId);
      if (!room) continue;
      const fin = resolveRoomFinishes(room, interiorConfig?.roomFinishes);
      const sx = mmToM(slab.x1 - slab.x0);
      const sz = mmToM(slab.y1 - slab.y0);
      if (sx < 0.05 || sz < 0.05) continue;
      const cx = mmToM((slab.x0 + slab.x1) * 0.5);
      const cz = mmToM((slab.y0 + slab.y1) * 0.5);

      pushToBucket(buckets, fin.floor, {
        cx,
        cy: floorTopY + 0.004,
        cz,
        sx: Math.max(0.05, sx - 0.01),
        sy: 0.008,
        sz: Math.max(0.05, sz - 0.01),
      });

      if (showCeiling) {
        pushToBucket(buckets, fin.ceiling, {
          cx,
          cy: floorTopY + wallHeightM - 0.025,
          cz,
          sx,
          sy: 0.05,
          sz,
        });
      }
    }

    const skirtingH = 0.1;
    const skirtingT = 0.018;
    for (const wall of geomData.walls) {
      const solidSpans = buildWallSolidSpans(wall);
      const primaryRoom = wall.roomIds.length > 0 ? roomById.get(wall.roomIds[0]) : undefined;
      const fin = primaryRoom
        ? resolveRoomFinishes(primaryRoom, interiorConfig?.roomFinishes)
        : null;
      const skirtMat: PbrMaterialId = fin?.skirting ?? 'timber-door';

      for (const span of solidSpans) {
        const lenM = mmToM(span.end - span.start);
        if (lenM < 0.12) continue;
        const midM = mmToM((span.start + span.end) * 0.5);
        const halfT = mmToM(wall.thicknessMm) * 0.5;
        const offsets =
          wall.kind === 'interior'
            ? [-(halfT + skirtingT * 0.5), halfT + skirtingT * 0.5]
            : [wall.inwardNormal * (halfT + skirtingT * 0.5)];

        for (const off of offsets) {
          if (Math.abs(off) < 1e-4) continue;
          if (wall.orientation === 'H') {
            const wallCenterZ = mmToM((wall.y0 + wall.y1) * 0.5);
            pushToBucket(buckets, skirtMat, {
              cx: midM,
              cy: floorTopY + skirtingH * 0.5 + 0.004,
              cz: wallCenterZ + off,
              sx: lenM,
              sy: skirtingH,
              sz: skirtingT,
            });
          } else {
            const wallCenterX = mmToM((wall.x0 + wall.x1) * 0.5);
            pushToBucket(buckets, skirtMat, {
              cx: wallCenterX + off,
              cy: floorTopY + skirtingH * 0.5 + 0.004,
              cz: midM,
              sx: skirtingT,
              sy: skirtingH,
              sz: lenM,
            });
          }
        }
      }
    }
  }

  let doorLeafCount = 0;
  let windowMullionCount = 0;
  if (showFinishes && showDoors) {
    for (const wall of geomData.walls) {
      const wallCenterCross =
        wall.orientation === 'H'
          ? mmToM((wall.y0 + wall.y1) * 0.5)
          : mmToM((wall.x0 + wall.x1) * 0.5);

      for (const op of wall.openings) {
        const startM = mmToM(op.start);
        const endM = mmToM(op.end);
        const openW = endM - startM;
        if (openW < 0.25) continue;

        const sillM =
          op.kind === 'door' ? 0 : mmToM(Math.max(0, Math.min(op.sillMm, safeHeightMm - 300)));
        const headM = mmToM(
          Math.max(sillM * 1000 + 200, Math.min(sillM * 1000 + op.heightMm, safeHeightMm))
        );
        const openH = Math.max(0.2, headM - sillM);
        const jambW = Math.min(0.042, openW * 0.12);

        if (op.kind === 'door') {
          const leafW = Math.max(0.2, openW - jambW * 2 - 0.01);
          const leafH = Math.max(0.5, openH - jambW - 0.01);
          const leafT = 0.04;
          const swingRad = walkthroughActive ? (78 * Math.PI) / 180 : (28 * Math.PI) / 180;
          const dirSign = wall.inwardNormal === 0 ? 1 : wall.inwardNormal;

          const hingeAlong = startM + jambW + 0.005;
          const leafCenterOffsetAlong = leafW * 0.5 * Math.cos(swingRad);
          const leafCenterOffsetCross = dirSign * (leafW * 0.5) * Math.sin(swingRad);

          const handleOffsetAlong = leafW * 0.86 * Math.cos(swingRad);
          const handleOffsetCross = dirSign * (leafW * 0.86) * Math.sin(swingRad);

          if (wall.orientation === 'H') {
            pushToBucket(buckets, 'timber-door', {
              cx: hingeAlong + leafCenterOffsetAlong,
              cy: floorTopY + leafH * 0.5,
              cz: wallCenterCross + leafCenterOffsetCross,
              sx: leafW,
              sy: leafH,
              sz: leafT,
              rotY: -dirSign * swingRad,
            });
            pushToBucket(buckets, 'brushed-steel', {
              cx: hingeAlong + handleOffsetAlong,
              cy: floorTopY + Math.min(1.02, leafH * 0.48),
              cz: wallCenterCross + handleOffsetCross,
              sx: 0.12,
              sy: 0.04,
              sz: 0.1,
              rotY: -dirSign * swingRad,
            });
          } else {
            pushToBucket(buckets, 'timber-door', {
              cx: wallCenterCross + leafCenterOffsetCross,
              cy: floorTopY + leafH * 0.5,
              cz: hingeAlong + leafCenterOffsetAlong,
              sx: leafT,
              sy: leafH,
              sz: leafW,
              rotY: dirSign * swingRad,
            });
            pushToBucket(buckets, 'brushed-steel', {
              cx: wallCenterCross + handleOffsetCross,
              cy: floorTopY + Math.min(1.02, leafH * 0.48),
              cz: hingeAlong + handleOffsetAlong,
              sx: 0.1,
              sy: 0.04,
              sz: 0.12,
              rotY: dirSign * swingRad,
            });
          }
          doorLeafCount += 1;
        } else {
          const midAlong = (startM + endM) * 0.5;
          const midY = floorTopY + sillM + openH * 0.5;
          const mullionBar = 0.032;
          if (wall.orientation === 'H') {
            pushToBucket(buckets, 'aluminium-frame', {
              cx: midAlong,
              cy: midY,
              cz: wallCenterCross,
              sx: mullionBar,
              sy: Math.max(0.15, openH - jambW * 2),
              sz: mullionBar,
            });
            if (openH > 0.9) {
              pushToBucket(buckets, 'aluminium-frame', {
                cx: midAlong,
                cy: midY,
                cz: wallCenterCross,
                sx: Math.max(0.15, openW - jambW * 2),
                sy: mullionBar,
                sz: mullionBar,
              });
            }
          } else {
            pushToBucket(buckets, 'aluminium-frame', {
              cx: wallCenterCross,
              cy: midY,
              cz: midAlong,
              sx: mullionBar,
              sy: Math.max(0.15, openH - jambW * 2),
              sz: mullionBar,
            });
            if (openH > 0.9) {
              pushToBucket(buckets, 'aluminium-frame', {
                cx: wallCenterCross,
                cy: midY,
                cz: midAlong,
                sx: mullionBar,
                sy: mullionBar,
                sz: Math.max(0.15, openW - jambW * 2),
              });
            }
          }
          windowMullionCount += 1;
        }
      }
    }
  }

  let furnitureCount = 0;
  if (showFurniture && interiorConfig?.furniture && interiorConfig.furniture.length > 0) {
    for (const item of interiorConfig.furniture) {
      const hostRoom = roomById.get(item.roomId);
      if (!hostRoom) continue;
      appendFurnitureSpecs(item, hostRoom, floorTopY + 0.008, buckets);
      furnitureCount += 1;
    }
  }

  let mergedMeshCount = 0;
  for (const [key, bucket] of buckets.entries()) {
    const mat = buildPbrMaterialForPreset(bucket.matId, {
      anisotropy,
      tracker,
      tier,
      paintHex: bucket.paintHex,
    });
    const geom = buildMergedOrientedBoxes(
      bucket.specs,
      PBR_MATERIAL_LIBRARY[bucket.matId].tileSizeM,
      tracker
    );
    if (!geom) continue;
    const mesh = new THREE.Mesh(geom, mat);
    mesh.name = `MergedInterior_${key}`;
    mesh.castShadow = tier !== 'low' && bucket.matId !== 'glass-clear';
    mesh.receiveShadow = true;
    root.add(mesh);
    mergedMeshCount += 1;
  }

  let pointLightCount = 0;
  let luminaireCount = 0;

  if (showInteriorLights && rooms.length > 0) {
    const sortedRooms = [...rooms].sort((a, b) => b.width * b.depth - a.width * a.depth);
    const maxLights = tier === 'low' ? 2 : MAX_INTERIOR_POINT_LIGHTS;
    const litRooms = sortedRooms.slice(0, maxLights);

    const fixtureSpecs: OrientedBoxSpecM[] = [];
    const luminaireY = floorTopY + wallHeightM - 0.07;

    const lightIntensity =
      walkthroughActive || nightEmissiveFactor > 0.25 ? 1.65 + nightEmissiveFactor * 1.15 : 0.75;

    for (const r of litRooms) {
      const cx = mmToM(r.x + r.width * 0.5);
      const cz = mmToM(r.y + r.depth * 0.5);
      const reachM = Math.max(4.5, Math.min(10.0, mmToM(Math.max(r.width, r.depth)) * 1.55));

      const pLight = new THREE.PointLight(0xffe7c4, lightIntensity, reachM, 1.8);
      pLight.name = `InteriorPointLight_${r.id}`;
      pLight.position.set(cx, luminaireY - 0.14, cz);
      pLight.castShadow = false;
      root.add(pLight);
      tracker.trackDisposable({ dispose: () => pLight.dispose() });
      pointLightCount += 1;

      if (showCeiling) {
        fixtureSpecs.push({
          cx,
          cy: luminaireY,
          cz,
          sx: 0.36,
          sy: 0.04,
          sz: 0.36,
        });
        luminaireCount += 1;
      }
    }

    if (fixtureSpecs.length > 0) {
      const lumMat = tracker.trackMaterial(
        new THREE.MeshStandardMaterial({
          color: 0xfff8eb,
          emissive: new THREE.Color(0xffe1ad),
          emissiveIntensity: Math.min(0.85, 0.55 + nightEmissiveFactor * 0.28),
          roughness: 0.25,
          metalness: 0.05,
        })
      );
      const lumGeom = buildMergedOrientedBoxes(fixtureSpecs, 0.5, tracker);
      if (lumGeom) {
        const lumMesh = new THREE.Mesh(lumGeom, lumMat);
        lumMesh.name = 'MergedInteriorLuminaires';
        root.add(lumMesh);
        mergedMeshCount += 1;
      }
    }
  }

  scene.add(root);

  return {
    group: root,
    pointLightCount,
    luminaireCount,
    furnitureCount,
    doorLeafCount,
    windowMullionCount,
    mergedMeshCount,
  };
}
