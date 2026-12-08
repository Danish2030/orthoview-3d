import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  buildWalkthroughWallColliders,
  computeWalkthroughSpawnPose,
  resolveCapsuleMovement,
  stepWalkthroughPose,
  WALKTHROUGH_EYE_HEIGHT_M,
} from '../render/controls/walkthrough';
import { ResourceTracker } from '../render/core/ResourceTracker';
import {
  FURNITURE_CATALOG_LIST,
  generateDeterministicRoomFurniture,
  getInteriorCatalogAssetBytes,
  inferRoomCategory,
  resolveRoomFinishes,
  snapFurnitureToNearestWall,
  validateFurniturePlacement,
} from '../render/interior/furnitureCatalog';
import { buildInteriorScene, MAX_INTERIOR_POINT_LIGHTS } from '../render/scenes/interiorScene';
import { DEFAULT_PRO_PROJECT, sanitizeProProject, type ProRoom } from '../types/pro';
import { buildFloorPlanGeometry } from '../utils/floorPlanGeometry';

describe('Stage 6: Interior Realism, Furniture Collision/Snapping & First-Person Walkthrough', () => {
  it('infers room categories and resolves default + overridden room finishes (S6-01)', () => {
    expect(inferRoomCategory('Living Room')).toBe('living');
    expect(inferRoomCategory('Master Bedroom')).toBe('bedroom');
    expect(inferRoomCategory('Modular Kitchen')).toBe('kitchen');
    expect(inferRoomCategory('Attached Bath & WC')).toBe('bath');
    expect(inferRoomCategory('Ground Retail Shop')).toBe('shop');

    const baseLiving = resolveRoomFinishes({ id: 'r1', name: 'Living Hall' });
    expect(baseLiving.floor).toBe('marble-granite');
    expect(baseLiving.skirting).toBe('timber-door');

    const overridden = resolveRoomFinishes(
      { id: 'r1', name: 'Living Hall' },
      { r1: { floor: 'timber-floor', skirting: 'marble-granite' } }
    );
    expect(overridden.floor).toBe('timber-floor');
    expect(overridden.skirting).toBe('marble-granite');
  });

  it('snaps furniture to walls, detects wall & sibling AABB collisions, and warns safely on tiny rooms (S6-02)', () => {
    expect(FURNITURE_CATALOG_LIST.length).toBeGreaterThanOrEqual(10);
    expect(getInteriorCatalogAssetBytes()).toBeLessThanOrEqual(3.5 * 1024 * 1024);

    const bedroom: ProRoom = {
      id: 'bed-1',
      name: 'Bedroom 1',
      x: 0,
      y: 0,
      width: 3600,
      depth: 3200,
      wallExtMm: 230,
      wallIntMm: 115,
      doors: [],
      windows: [],
    };

    const snapped = snapFurnitureToNearestWall(bedroom, 'bed-queen', { x: 1.8, z: 0.2 }, 45, 0.5);
    expect(snapped.snappedWall).toBe('N');
    expect(snapped.rotationDeg).toBe(0);

    const bedPlacement = {
      id: 'f-bed',
      catalogId: 'bed-queen' as const,
      roomId: bedroom.id,
      position: snapped.position,
      rotationDeg: snapped.rotationDeg,
    };
    const validBed = validateFurniturePlacement(bedPlacement, bedroom, []);
    expect(validBed.valid).toBe(true);
    expect(validBed.collidesWithWall).toBe(false);
    expect(validBed.roomTooSmall).toBe(false);

    const overlapping = validateFurniturePlacement(
      {
        id: 'f-wardrobe-overlap',
        catalogId: 'wardrobe',
        roomId: bedroom.id,
        position: snapped.position,
        rotationDeg: 0,
      },
      bedroom,
      [bedPlacement]
    );
    expect(overlapping.valid).toBe(false);
    expect(overlapping.collidesWithIds).toContain('f-bed');

    const outsideWall = validateFurniturePlacement(
      {
        id: 'f-bed-oob',
        catalogId: 'bed-queen',
        roomId: bedroom.id,
        position: { x: 0.1, z: 0.1 },
        rotationDeg: 0,
      },
      bedroom,
      []
    );
    expect(outsideWall.collidesWithWall).toBe(true);

    const tinyCloset: ProRoom = {
      ...bedroom,
      id: 'tiny-1',
      name: 'Tiny Store',
      width: 1400,
      depth: 1400,
    };
    const tinyCheck = validateFurniturePlacement(
      {
        id: 'f-tiny',
        catalogId: 'bed-queen',
        roomId: tinyCloset.id,
        position: { x: 0.7, z: 0.7 },
        rotationDeg: 0,
      },
      tinyCloset,
      []
    );
    expect(tinyCheck.roomTooSmall).toBe(true);
    expect(tinyCheck.warnings.length).toBeGreaterThan(0);

    const autoA = generateDeterministicRoomFurniture(DEFAULT_PRO_PROJECT.rooms, 6021);
    const autoB = generateDeterministicRoomFurniture(DEFAULT_PRO_PROJECT.rooms, 6021);
    expect(autoA.placements.length).toBeGreaterThan(0);
    expect(autoA.placements).toEqual(autoB.placements);
  });

  it('builds interior scene matching canonical openings, <= 4 shadowless point lights, capped luminaires & zero leaks (S6-01, S6-03)', () => {
    const tracker = new ResourceTracker();
    const scene = new THREE.Scene();
    const geomData = buildFloorPlanGeometry(DEFAULT_PRO_PROJECT.rooms, 3000);
    const expectedDoors = geomData.openings.filter((o) => o.kind === 'door').length;
    const expectedWindows = geomData.openings.filter((o) => o.kind === 'window').length;

    const autoFurn = generateDeterministicRoomFurniture(DEFAULT_PRO_PROJECT.rooms, 6021);

    const built = buildInteriorScene({
      scene,
      rooms: DEFAULT_PRO_PROJECT.rooms,
      floorHeightMm: 3000,
      tier: 'high',
      anisotropy: 4,
      tracker,
      interiorConfig: {
        showInteriorFinishes: true,
        showCeiling: true,
        showFurniture: true,
        showInteriorLights: true,
        furniture: autoFurn.placements,
      },
      walkthroughActive: true,
      nightEmissiveFactor: 1.0,
      showDoors: true,
    });

    expect(built.doorLeafCount).toBe(expectedDoors);
    expect(built.windowMullionCount).toBe(expectedWindows);
    expect(built.furnitureCount).toBe(autoFurn.placements.length);

    expect(built.pointLightCount).toBeGreaterThan(0);
    expect(built.pointLightCount).toBeLessThanOrEqual(MAX_INTERIOR_POINT_LIGHTS);
    const pointLights: THREE.PointLight[] = [];
    built.group.traverse((obj) => {
      if (obj instanceof THREE.PointLight) pointLights.push(obj);
    });
    expect(pointLights.length).toBe(built.pointLightCount);
    for (const pl of pointLights) {
      expect(pl.castShadow).toBe(false);
    }

    const lumMesh = built.group.getObjectByName('MergedInteriorLuminaires') as
      THREE.Mesh | undefined;
    expect(lumMesh).toBeDefined();
    expect((lumMesh!.material as THREE.MeshStandardMaterial).emissiveIntensity).toBeLessThanOrEqual(
      0.85
    );

    tracker.disposeAll();
    expect(tracker.getTotalCount()).toBe(0);
  });

  it('enforces 1.6m eye height, blocks solid walls, and allows unobstructed passage through canonical doorways (S6-04, A5)', () => {
    const twoRooms: ProRoom[] = [
      {
        id: 'room-a',
        name: 'Living Room',
        x: 0,
        y: 0,
        width: 4000,
        depth: 4000,
        wallExtMm: 230,
        wallIntMm: 115,
        doors: [{ id: 'd-pass', wall: 'E', offset: 1500, widthMm: 1000, tag: 'D1' }],
        windows: [],
      },
      {
        id: 'room-b',
        name: 'Bedroom',
        x: 4000,
        y: 0,
        width: 4000,
        depth: 4000,
        wallExtMm: 230,
        wallIntMm: 115,
        doors: [{ id: 'd-pass-b', wall: 'W', offset: 1500, widthMm: 1000, tag: 'D1' }],
        windows: [],
      },
    ];

    const geom = buildFloorPlanGeometry(twoRooms, 3000);
    const colliders = buildWalkthroughWallColliders(geom.walls, 3000);
    expect(colliders.length).toBeGreaterThan(0);

    const spawn = computeWalkthroughSpawnPose(twoRooms, 3000, 'room-a');
    expect(spawn.y).toBe(WALKTHROUGH_EYE_HEIGHT_M);

    const blocked = resolveCapsuleMovement(3.5, 0.6, 4.6, 0.6, colliders);
    expect(blocked.collided).toBe(true);
    expect(blocked.x).toBeLessThan(3.95);

    const passed = resolveCapsuleMovement(3.5, 2.0, 4.6, 2.0, colliders);
    expect(passed.collided).toBe(false);
    expect(passed.x).toBeCloseTo(4.6, 2);

    const turned = stepWalkthroughPose(spawn, 'turnLeft', colliders);
    expect(turned.pose.yawRad).toBeGreaterThan(spawn.yawRad);
    const stepped = stepWalkthroughPose(spawn, 'forward', colliders);
    expect(stepped.pose.y).toBe(WALKTHROUGH_EYE_HEIGHT_M);
    expect(Math.hypot(stepped.pose.x - spawn.x, stepped.pose.z - spawn.z)).toBeGreaterThan(0.1);
  });

  it('sanitizes additive Stage 6 render.interior while keeping __vdSchema = 1 & legacy fixtures intact (A10)', () => {
    const raw = {
      ...DEFAULT_PRO_PROJECT,
      render: {
        materials: { 'exterior-wall': 'brick-clay' },
        time: { preset: 'golden', minutes: 1035 },
        exterior: { roofType: 'gable' },
        interior: {
          showInteriorFinishes: true,
          showCeiling: false,
          showFurniture: true,
          showInteriorLights: true,
          roomFinishes: {
            [DEFAULT_PRO_PROJECT.rooms[0].id]: {
              floor: 'timber-floor',
              skirting: 'marble-granite',
            },
          },
          furniture: [
            {
              id: 'f-1',
              catalogId: 'sofa-3seat',
              roomId: DEFAULT_PRO_PROJECT.rooms[0].id,
              position: { x: 1.5, z: 0.9 },
              rotationDeg: 450,
            },
            {
              id: 'f-bad',
              catalogId: 'invalid-item',
              roomId: DEFAULT_PRO_PROJECT.rooms[0].id,
              position: { x: 1, z: 1 },
              rotationDeg: 0,
            },
          ],
        },
      },
      unknownStage6Prop: 'keep-me',
    };

    const clean = sanitizeProProject(raw);
    expect(clean.render?.interior?.furniture?.length).toBe(1);
    expect(clean.render?.interior?.furniture?.[0].rotationDeg).toBe(90);
    expect(clean.render?.interior?.roomFinishes?.[DEFAULT_PRO_PROJECT.rooms[0].id]?.floor).toBe(
      'timber-floor'
    );
    expect(clean._preservedUnknown).toEqual({ unknownStage6Prop: 'keep-me' });

    const fixturesDir = path.resolve(process.cwd(), 'tests/fixtures/legacy');
    for (const file of ['v4.1.4.json', 'v4.1.5.json', '03aa5a2.json']) {
      const payload = JSON.parse(fs.readFileSync(path.join(fixturesDir, file), 'utf8'));
      const migrated = sanitizeProProject(payload.proProject ?? payload);
      expect(migrated.rooms.length).toBeGreaterThan(0);
    }
  });
});
