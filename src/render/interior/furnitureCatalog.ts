import type {
  FurnitureCatalogId,
  FurniturePlacement,
  PbrMaterialId,
  ProRoom,
  RoomCategory,
  RoomFinishOverride,
} from '../../types/pro';
import { mmToM } from '../core/units';
import { createMulberry32 } from '../scenes/siteScene';

export interface FurnitureCatalogItem {
  id: FurnitureCatalogId;
  label: string;
  category: RoomCategory;
  /** Width along local X in metres. */
  widthM: number;
  /** Depth along local Z in metres. */
  depthM: number;
  /** Height along Y in metres. */
  heightM: number;
  /** Minimum recommended room width in metres before emitting a non-blocking warning. */
  minRoomWidthM: number;
  /** Minimum recommended room depth in metres before emitting a non-blocking warning. */
  minRoomDepthM: number;
  /** Minimum wall clearance in metres when snapping against interior walls. */
  wallClearanceM: number;
  primaryMaterial: PbrMaterialId;
  accentMaterial: PbrMaterialId;
  /** Asset source classification for S6-05 pack budget tracking (0 B external). */
  assetBytes: number;
}

export interface Aabb2DM {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface FurnitureValidationResult {
  valid: boolean;
  roomTooSmall: boolean;
  collidesWithWall: boolean;
  collidesWithIds: string[];
  warnings: string[];
}

export interface SnapToWallResult {
  position: { x: number; z: number };
  rotationDeg: number;
  snappedWall: 'N' | 'S' | 'E' | 'W' | null;
}

export const FURNITURE_CATALOG: Record<FurnitureCatalogId, FurnitureCatalogItem> = {
  'bed-queen': {
    id: 'bed-queen',
    label: 'Queen Bed',
    category: 'bedroom',
    widthM: 1.65,
    depthM: 2.05,
    heightM: 0.95,
    minRoomWidthM: 2.5,
    minRoomDepthM: 2.8,
    wallClearanceM: 0.14,
    primaryMaterial: 'timber-door',
    accentMaterial: 'fabric',
    assetBytes: 0,
  },
  wardrobe: {
    id: 'wardrobe',
    label: 'Wardrobe',
    category: 'bedroom',
    widthM: 1.5,
    depthM: 0.6,
    heightM: 2.1,
    minRoomWidthM: 2.1,
    minRoomDepthM: 1.8,
    wallClearanceM: 0.12,
    primaryMaterial: 'timber-floor',
    accentMaterial: 'brushed-steel',
    assetBytes: 0,
  },
  'sofa-3seat': {
    id: 'sofa-3seat',
    label: '3-Seat Sofa',
    category: 'living',
    widthM: 2.1,
    depthM: 0.9,
    heightM: 0.84,
    minRoomWidthM: 2.7,
    minRoomDepthM: 2.2,
    wallClearanceM: 0.15,
    primaryMaterial: 'fabric',
    accentMaterial: 'timber-door',
    assetBytes: 0,
  },
  'dining-set': {
    id: 'dining-set',
    label: 'Dining Table Set',
    category: 'living',
    widthM: 1.5,
    depthM: 1.1,
    heightM: 0.78,
    minRoomWidthM: 2.6,
    minRoomDepthM: 2.3,
    wallClearanceM: 0.45,
    primaryMaterial: 'timber-door',
    accentMaterial: 'fabric',
    assetBytes: 0,
  },
  'tv-unit': {
    id: 'tv-unit',
    label: 'TV Console',
    category: 'living',
    widthM: 1.6,
    depthM: 0.45,
    heightM: 1.28,
    minRoomWidthM: 2.2,
    minRoomDepthM: 1.8,
    wallClearanceM: 0.12,
    primaryMaterial: 'timber-floor',
    accentMaterial: 'aluminium-frame',
    assetBytes: 0,
  },
  'kitchen-counter': {
    id: 'kitchen-counter',
    label: 'Kitchen Counter',
    category: 'kitchen',
    widthM: 2.1,
    depthM: 0.62,
    heightM: 0.88,
    minRoomWidthM: 2.2,
    minRoomDepthM: 1.6,
    wallClearanceM: 0.12,
    primaryMaterial: 'marble-granite',
    accentMaterial: 'brushed-steel',
    assetBytes: 0,
  },
  'wc-toilet': {
    id: 'wc-toilet',
    label: 'WC Commode',
    category: 'bath',
    widthM: 0.42,
    depthM: 0.68,
    heightM: 0.8,
    minRoomWidthM: 1.1,
    minRoomDepthM: 1.2,
    wallClearanceM: 0.12,
    primaryMaterial: 'plaster-white',
    accentMaterial: 'brushed-steel',
    assetBytes: 0,
  },
  'wash-basin': {
    id: 'wash-basin',
    label: 'Wash Basin',
    category: 'bath',
    widthM: 0.6,
    depthM: 0.46,
    heightM: 0.86,
    minRoomWidthM: 1.1,
    minRoomDepthM: 1.1,
    wallClearanceM: 0.12,
    primaryMaterial: 'plaster-white',
    accentMaterial: 'brushed-steel',
    assetBytes: 0,
  },
  'shower-enclosure': {
    id: 'shower-enclosure',
    label: 'Shower Cubicle',
    category: 'bath',
    widthM: 0.92,
    depthM: 0.92,
    heightM: 2.05,
    minRoomWidthM: 1.35,
    minRoomDepthM: 1.35,
    wallClearanceM: 0.12,
    primaryMaterial: 'glass-clear',
    accentMaterial: 'brushed-steel',
    assetBytes: 0,
  },
  'shop-counter': {
    id: 'shop-counter',
    label: 'Shop Counter & Shelf',
    category: 'shop',
    widthM: 1.85,
    depthM: 0.65,
    heightM: 1.05,
    minRoomWidthM: 2.4,
    minRoomDepthM: 2.0,
    wallClearanceM: 0.2,
    primaryMaterial: 'timber-door',
    accentMaterial: 'glass-clear',
    assetBytes: 0,
  },
};

export const FURNITURE_CATALOG_LIST: FurnitureCatalogItem[] = Object.values(FURNITURE_CATALOG);

export function getInteriorCatalogAssetBytes(): number {
  return FURNITURE_CATALOG_LIST.reduce((acc, item) => acc + item.assetBytes, 0);
}

export function inferRoomCategory(roomName: string): RoomCategory {
  const n = (roomName || '').toLowerCase();
  if (/(bed|master|guest|kids|suite)/.test(n)) return 'bedroom';
  if (/(kitchen|pantry|utility)/.test(n)) return 'kitchen';
  if (/(bath|toilet|wc|wash|powder|restroom)/.test(n)) return 'bath';
  if (/(shop|retail|showroom|store|office|clinic|reception)/.test(n)) return 'shop';
  if (/(living|hall|lounge|drawing|dining|family|foyer)/.test(n)) return 'living';
  return 'other';
}

export interface ResolvedRoomFinishes {
  category: RoomCategory;
  floor: PbrMaterialId;
  wall: PbrMaterialId;
  ceiling: PbrMaterialId;
  skirting: PbrMaterialId;
  paintHex?: string;
}

const DEFAULT_FINISHES_BY_CATEGORY: Record<
  RoomCategory,
  Omit<ResolvedRoomFinishes, 'category' | 'paintHex'>
> = {
  living: {
    floor: 'marble-granite',
    wall: 'plaster-warm',
    ceiling: 'plaster-white',
    skirting: 'timber-door',
  },
  bedroom: {
    floor: 'timber-floor',
    wall: 'plaster-warm',
    ceiling: 'plaster-white',
    skirting: 'timber-door',
  },
  kitchen: {
    floor: 'tile-porcelain',
    wall: 'plaster-white',
    ceiling: 'plaster-white',
    skirting: 'marble-granite',
  },
  bath: {
    floor: 'tile-porcelain',
    wall: 'tile-porcelain',
    ceiling: 'plaster-white',
    skirting: 'tile-porcelain',
  },
  shop: {
    floor: 'rcc-concrete',
    wall: 'plaster-white',
    ceiling: 'rcc-concrete',
    skirting: 'aluminium-frame',
  },
  other: {
    floor: 'tile-porcelain',
    wall: 'plaster-white',
    ceiling: 'plaster-white',
    skirting: 'timber-door',
  },
};

export function resolveRoomFinishes(
  room: Pick<ProRoom, 'id' | 'name'>,
  overrides?: Record<string, RoomFinishOverride>
): ResolvedRoomFinishes {
  const category = inferRoomCategory(room.name);
  const base = DEFAULT_FINISHES_BY_CATEGORY[category];
  const ov = overrides?.[room.id];
  return {
    category,
    floor: ov?.floor ?? base.floor,
    wall: ov?.wall ?? base.wall,
    ceiling: ov?.ceiling ?? base.ceiling,
    skirting: ov?.skirting ?? base.skirting,
    ...(ov?.paintHex ? { paintHex: ov.paintHex } : {}),
  };
}

export function getRotatedHalfExtentsM(
  widthM: number,
  depthM: number,
  rotationDeg: number
): { halfX: number; halfZ: number } {
  const rad = (rotationDeg * Math.PI) / 180;
  const c = Math.abs(Math.cos(rad));
  const s = Math.abs(Math.sin(rad));
  return {
    halfX: (widthM * c + depthM * s) * 0.5,
    halfZ: (widthM * s + depthM * c) * 0.5,
  };
}

export function computeFurnitureLocalAabb(placement: FurniturePlacement): Aabb2DM {
  const spec = FURNITURE_CATALOG[placement.catalogId];
  const { halfX, halfZ } = getRotatedHalfExtentsM(spec.widthM, spec.depthM, placement.rotationDeg);
  return {
    minX: placement.position.x - halfX,
    maxX: placement.position.x + halfX,
    minZ: placement.position.z - halfZ,
    maxZ: placement.position.z + halfZ,
  };
}

export function computeFurnitureWorldAabb(
  placement: FurniturePlacement,
  room: Pick<ProRoom, 'x' | 'y'>
): Aabb2DM {
  const local = computeFurnitureLocalAabb(placement);
  const ox = mmToM(room.x);
  const oz = mmToM(room.y);
  return {
    minX: ox + local.minX,
    maxX: ox + local.maxX,
    minZ: oz + local.minZ,
    maxZ: oz + local.maxZ,
  };
}

export function aabbIntersects2D(a: Aabb2DM, b: Aabb2DM, epsilon = 0.015): boolean {
  return (
    a.minX < b.maxX - epsilon &&
    a.maxX > b.minX + epsilon &&
    a.minZ < b.maxZ - epsilon &&
    a.maxZ > b.minZ + epsilon
  );
}

export function snapFurnitureToNearestWall(
  room: Pick<ProRoom, 'width' | 'depth' | 'wallExtMm' | 'wallIntMm'>,
  catalogId: FurnitureCatalogId,
  localPos: { x: number; z: number },
  rotationDeg: number,
  snapThresholdM = 0.45
): SnapToWallResult {
  const spec = FURNITURE_CATALOG[catalogId];
  const roomW = mmToM(room.width);
  const roomD = mmToM(room.depth);
  const wallInset = Math.max(
    0.08,
    mmToM(Math.max(room.wallIntMm || 115, 115)) * 0.5 + spec.wallClearanceM
  );
  const { halfX, halfZ } = getRotatedHalfExtentsM(spec.widthM, spec.depthM, rotationDeg);

  const minX = Math.min(roomW * 0.5, wallInset + halfX);
  const maxX = Math.max(roomW * 0.5, roomW - wallInset - halfX);
  const minZ = Math.min(roomD * 0.5, wallInset + halfZ);
  const maxZ = Math.max(roomD * 0.5, roomD - wallInset - halfZ);

  let x = Math.max(minX, Math.min(maxX, localPos.x));
  let z = Math.max(minZ, Math.min(maxZ, localPos.z));
  let snappedWall: SnapToWallResult['snappedWall'] = null;
  let nextRot = ((Math.round(rotationDeg) % 360) + 360) % 360;

  const dists: Array<{ wall: 'N' | 'S' | 'E' | 'W'; dist: number }> = [
    { wall: 'N', dist: Math.abs(z - minZ) },
    { wall: 'S', dist: Math.abs(maxZ - z) },
    { wall: 'W', dist: Math.abs(x - minX) },
    { wall: 'E', dist: Math.abs(maxX - x) },
  ];
  dists.sort((a, b) => a.dist - b.dist);

  if (dists[0].dist <= snapThresholdM) {
    snappedWall = dists[0].wall;
    if (snappedWall === 'N') {
      z = minZ;
      nextRot = 0;
    } else if (snappedWall === 'S') {
      z = maxZ;
      nextRot = 180;
    } else if (snappedWall === 'W') {
      x = minX;
      nextRot = 90;
    } else if (snappedWall === 'E') {
      x = maxX;
      nextRot = 270;
    }
    const r2 = getRotatedHalfExtentsM(spec.widthM, spec.depthM, nextRot);
    const minX2 = Math.min(roomW * 0.5, wallInset + r2.halfX);
    const maxX2 = Math.max(roomW * 0.5, roomW - wallInset - r2.halfX);
    const minZ2 = Math.min(roomD * 0.5, wallInset + r2.halfZ);
    const maxZ2 = Math.max(roomD * 0.5, roomD - wallInset - r2.halfZ);
    x = Math.max(minX2, Math.min(maxX2, x));
    z = Math.max(minZ2, Math.min(maxZ2, z));
  }

  return {
    position: {
      x: Math.round(x * 1000) / 1000,
      z: Math.round(z * 1000) / 1000,
    },
    rotationDeg: nextRot,
    snappedWall,
  };
}

export function validateFurniturePlacement(
  placement: FurniturePlacement,
  room: ProRoom,
  existingInRoom: readonly FurniturePlacement[]
): FurnitureValidationResult {
  const spec = FURNITURE_CATALOG[placement.catalogId];
  const roomW = mmToM(room.width);
  const roomD = mmToM(room.depth);
  const warnings: string[] = [];

  const roomTooSmall =
    (roomW < spec.minRoomWidthM && roomD < spec.minRoomWidthM) ||
    Math.min(roomW, roomD) < Math.min(spec.minRoomWidthM, spec.minRoomDepthM) ||
    Math.max(roomW, roomD) < Math.max(spec.minRoomWidthM, spec.minRoomDepthM);

  if (roomTooSmall) {
    warnings.push(
      `${room.name} (${roomW.toFixed(2)}m × ${roomD.toFixed(2)}m) is smaller than the recommended ${spec.minRoomWidthM.toFixed(1)}m × ${spec.minRoomDepthM.toFixed(1)}m minimum for ${spec.label}.`
    );
  }

  const wallClear = Math.max(0.06, mmToM(room.wallIntMm || 115) * 0.5);
  const aabb = computeFurnitureLocalAabb(placement);
  const collidesWithWall =
    aabb.minX < wallClear - 0.01 ||
    aabb.maxX > roomW - wallClear + 0.01 ||
    aabb.minZ < wallClear - 0.01 ||
    aabb.maxZ > roomD - wallClear + 0.01;

  if (collidesWithWall) {
    warnings.push(`${spec.label} intersects or extends past ${room.name}'s walls.`);
  }

  const collidesWithIds: string[] = [];
  for (const other of existingInRoom) {
    if (other.id === placement.id || other.roomId !== placement.roomId) continue;
    const otherBox = computeFurnitureLocalAabb(other);
    if (aabbIntersects2D(aabb, otherBox)) {
      collidesWithIds.push(other.id);
    }
  }
  if (collidesWithIds.length > 0) {
    warnings.push(
      `${spec.label} overlaps ${collidesWithIds.length} existing item(s) in ${room.name}.`
    );
  }

  return {
    valid: !roomTooSmall && !collidesWithWall && collidesWithIds.length === 0,
    roomTooSmall,
    collidesWithWall,
    collidesWithIds,
    warnings,
  };
}

export function generateDeterministicRoomFurniture(
  rooms: readonly ProRoom[],
  seed = 6021
): { placements: FurniturePlacement[]; warnings: string[] } {
  const rng = createMulberry32(seed);
  const placements: FurniturePlacement[] = [];
  const warnings: string[] = [];

  const desiredByCategory: Record<RoomCategory, FurnitureCatalogId[]> = {
    living: ['sofa-3seat', 'tv-unit', 'dining-set'],
    bedroom: ['bed-queen', 'wardrobe'],
    kitchen: ['kitchen-counter'],
    bath: ['wc-toilet', 'wash-basin', 'shower-enclosure'],
    shop: ['shop-counter'],
    other: [],
  };

  for (const room of rooms) {
    const cat = inferRoomCategory(room.name);
    const itemsToTry = desiredByCategory[cat];
    if (itemsToTry.length === 0) continue;

    const roomW = mmToM(room.width);
    const roomD = mmToM(room.depth);
    const roomPlaced: FurniturePlacement[] = [];

    const anchors: Array<{ x: number; z: number; rot: number }> = [
      { x: roomW * 0.5, z: 0.25, rot: 0 },
      { x: roomW * 0.5, z: roomD - 0.25, rot: 180 },
      { x: 0.25, z: roomD * 0.5, rot: 90 },
      { x: roomW - 0.25, z: roomD * 0.5, rot: 270 },
      { x: roomW * 0.28, z: 0.25, rot: 0 },
      { x: roomW * 0.72, z: roomD - 0.25, rot: 180 },
      { x: roomW * 0.5, z: roomD * 0.5, rot: rng() > 0.5 ? 0 : 90 },
    ];

    for (let idx = 0; idx < itemsToTry.length; idx += 1) {
      const catalogId = itemsToTry[idx];
      let placed = false;

      for (const anchor of anchors) {
        const snapped = snapFurnitureToNearestWall(room, catalogId, anchor, anchor.rot, 0.5);
        const candidate: FurniturePlacement = {
          id: `furn-${room.id}-${catalogId}-${idx + 1}`,
          catalogId,
          roomId: room.id,
          position: snapped.position,
          rotationDeg: snapped.rotationDeg,
        };
        const check = validateFurniturePlacement(candidate, room, roomPlaced);
        if (!check.collidesWithWall && check.collidesWithIds.length === 0 && !check.roomTooSmall) {
          roomPlaced.push(candidate);
          placements.push(candidate);
          placed = true;
          break;
        }
      }

      if (!placed && idx === 0) {
        const spec = FURNITURE_CATALOG[catalogId];
        warnings.push(
          `Skipped ${spec.label} in ${room.name} (${roomW.toFixed(1)}m × ${roomD.toFixed(1)}m) to avoid overlap.`
        );
      }
    }
  }

  return { placements, warnings };
}
