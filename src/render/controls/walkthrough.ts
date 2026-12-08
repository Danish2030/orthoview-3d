import type { ProRoom } from '../../types/pro';
import {
  buildFloorPlanGeometry,
  buildWall3DSegments,
  type CanonicalWall,
} from '../../utils/floorPlanGeometry';
import { mmToM } from '../core/units';

export const WALKTHROUGH_EYE_HEIGHT_M = 1.6;
export const WALKTHROUGH_CAPSULE_RADIUS_M = 0.24;
export const WALKTHROUGH_MOVE_SPEED_MPS = 2.6;
export const WALKTHROUGH_STEP_M = 0.45;
export const WALKTHROUGH_TURN_STEP_RAD = Math.PI / 12;

export interface ColliderBox2DM {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  kind: 'pier' | 'sill';
}

export interface WalkthroughPose {
  x: number;
  y: number;
  z: number;
  yawRad: number;
  pitchRad: number;
}

export type WalkthroughStepAction =
  'forward' | 'back' | 'left' | 'right' | 'turnLeft' | 'turnRight';

export function buildWalkthroughWallColliders(
  walls: readonly CanonicalWall[],
  floorHeightMm: number
): ColliderBox2DM[] {
  const colliders: ColliderBox2DM[] = [];
  const torsoMinM = 0.2;
  const torsoMaxM = 1.85;

  for (const wall of walls) {
    const segs = buildWall3DSegments(wall, floorHeightMm, 100, false);
    for (const seg of segs) {
      if (seg.kind !== 'pier' && seg.kind !== 'sill') continue;
      const yMinM = mmToM(seg.cy - seg.sy * 0.5);
      const yMaxM = mmToM(seg.cy + seg.sy * 0.5);
      if (yMaxM <= torsoMinM || yMinM >= torsoMaxM) continue;

      const cx = mmToM(seg.cx);
      const cz = mmToM(seg.cz);
      const hx = mmToM(seg.sx) * 0.5;
      const hz = mmToM(seg.sz) * 0.5;
      colliders.push({
        minX: cx - hx,
        maxX: cx + hx,
        minZ: cz - hz,
        maxZ: cz + hz,
        kind: seg.kind,
      });
    }
  }

  return colliders;
}

export function circleIntersectsCollider(
  cx: number,
  cz: number,
  radius: number,
  box: ColliderBox2DM
): boolean {
  const closestX = Math.max(box.minX, Math.min(cx, box.maxX));
  const closestZ = Math.max(box.minZ, Math.min(cz, box.maxZ));
  const dx = cx - closestX;
  const dz = cz - closestZ;
  return dx * dx + dz * dz < radius * radius;
}

export function resolveCapsuleMovement(
  curX: number,
  curZ: number,
  targetX: number,
  targetZ: number,
  colliders: readonly ColliderBox2DM[],
  radius = WALKTHROUGH_CAPSULE_RADIUS_M
): { x: number; z: number; collided: boolean } {
  if (!Number.isFinite(targetX) || !Number.isFinite(targetZ)) {
    return { x: curX, z: curZ, collided: true };
  }

  const totalDx = targetX - curX;
  const totalDz = targetZ - curZ;
  const dist = Math.hypot(totalDx, totalDz);
  if (dist < 1e-6) {
    return { x: curX, z: curZ, collided: false };
  }

  const steps = Math.max(1, Math.ceil(dist / (radius * 0.45)));
  const stepDx = totalDx / steps;
  const stepDz = totalDz / steps;

  let x = curX;
  let z = curZ;
  let collided = false;

  const hitsAny = (px: number, pz: number) => {
    for (let i = 0; i < colliders.length; i += 1) {
      if (circleIntersectsCollider(px, pz, radius, colliders[i])) return true;
    }
    return false;
  };

  for (let s = 0; s < steps; s += 1) {
    const tryX = x + stepDx;
    if (!hitsAny(tryX, z)) {
      x = tryX;
    } else {
      collided = true;
    }

    const tryZ = z + stepDz;
    if (!hitsAny(x, tryZ)) {
      z = tryZ;
    } else {
      collided = true;
    }
  }

  return { x, z, collided };
}

export function computeWalkthroughSpawnPose(
  rooms: readonly ProRoom[],
  floorHeightMm: number,
  roomId?: string
): WalkthroughPose {
  if (rooms.length === 0) {
    return { x: 0, y: WALKTHROUGH_EYE_HEIGHT_M, z: 0, yawRad: 0, pitchRad: 0 };
  }

  const geom = buildFloorPlanGeometry([...rooms], floorHeightMm);
  const chosen =
    (roomId ? rooms.find((r) => r.id === roomId) : undefined) ??
    rooms.find((r) => /living|hall|lounge|shop/i.test(r.name)) ??
    rooms[0];

  const cx = mmToM(chosen.x + chosen.width * 0.5);
  const cz = mmToM(chosen.y + chosen.depth * 0.5);
  const planCx = mmToM((geom.minX + geom.maxX) * 0.5);
  const planCz = mmToM((geom.minY + geom.maxY) * 0.5);

  const dx = planCx - cx;
  const dz = planCz - cz;
  const yawRad = Math.hypot(dx, dz) > 0.25 ? Math.atan2(-dx, -dz) : 0;

  return {
    x: cx,
    y: WALKTHROUGH_EYE_HEIGHT_M,
    z: cz,
    yawRad,
    pitchRad: 0,
  };
}

export function getWalkthroughBasis(yawRad: number): {
  forwardX: number;
  forwardZ: number;
  rightX: number;
  rightZ: number;
} {
  const forwardX = -Math.sin(yawRad);
  const forwardZ = -Math.cos(yawRad);
  const rightX = Math.cos(yawRad);
  const rightZ = -Math.sin(yawRad);
  return { forwardX, forwardZ, rightX, rightZ };
}

export function stepWalkthroughPose(
  pose: WalkthroughPose,
  action: WalkthroughStepAction,
  colliders: readonly ColliderBox2DM[],
  stepM = WALKTHROUGH_STEP_M
): { pose: WalkthroughPose; collided: boolean } {
  if (action === 'turnLeft') {
    return {
      pose: { ...pose, yawRad: pose.yawRad + WALKTHROUGH_TURN_STEP_RAD },
      collided: false,
    };
  }
  if (action === 'turnRight') {
    return {
      pose: { ...pose, yawRad: pose.yawRad - WALKTHROUGH_TURN_STEP_RAD },
      collided: false,
    };
  }

  const { forwardX, forwardZ, rightX, rightZ } = getWalkthroughBasis(pose.yawRad);
  let dx = 0;
  let dz = 0;
  if (action === 'forward') {
    dx = forwardX * stepM;
    dz = forwardZ * stepM;
  } else if (action === 'back') {
    dx = -forwardX * stepM;
    dz = -forwardZ * stepM;
  } else if (action === 'right') {
    dx = rightX * stepM;
    dz = rightZ * stepM;
  } else if (action === 'left') {
    dx = -rightX * stepM;
    dz = -rightZ * stepM;
  }

  const resolved = resolveCapsuleMovement(pose.x, pose.z, pose.x + dx, pose.z + dz, colliders);
  return {
    pose: {
      ...pose,
      x: resolved.x,
      y: WALKTHROUGH_EYE_HEIGHT_M,
      z: resolved.z,
    },
    collided: resolved.collided,
  };
}
