import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Box,
  ChevronLeft,
  ChevronRight,
  Footprints,
  RotateCcw,
  RotateCw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  ExteriorCameraPreset,
  PbrMaterialId,
  ProRenderConfig,
  ProRoom,
  SitePlotParams,
} from '../../types/pro';
import { useViewportKeyboard } from '../../hooks/useViewportKeyboard';
import { buildFloorPlanGeometry } from '../../utils/floorPlanGeometry';
import {
  createRenderHost,
  type RenderHostHandle,
  type RenderMode,
} from '../../render/core/RenderHost';
import { ResourceTracker } from '../../render/core/ResourceTracker';
import {
  buildWalkthroughWallColliders,
  computeWalkthroughSpawnPose,
  getWalkthroughBasis,
  resolveCapsuleMovement,
  stepWalkthroughPose,
  WALKTHROUGH_EYE_HEIGHT_M,
  WALKTHROUGH_MOVE_SPEED_MPS,
  type ColliderBox2DM,
  type WalkthroughPose,
  type WalkthroughStepAction,
} from '../../render/controls/walkthrough';
import { createStudioLighting } from '../../render/lighting/StudioLighting';
import {
  computeSolarLightingMood,
  computeSolarPosition,
  resolveSolarInput,
} from '../../render/lighting/solar';
import { createSunSkyRig } from '../../render/lighting/sunSky';
import { buildBuildingScene } from '../../render/scenes/buildingScene';
import { buildInteriorScene } from '../../render/scenes/interiorScene';
import { buildSiteScene } from '../../render/scenes/siteScene';
import {
  loadMaterialsManifest,
  resolveExternalMaterialMaps,
  type TextureFallbackEvent,
} from '../../render/assets/textureLoader';
import {
  RENDER_DEFAULT_SURFACE_MATERIALS,
  SURFACE_DESCRIPTORS,
} from '../../render/materials/library';
import type { MaterialExternalMaps } from '../../render/materials/procedural/ProceduralMaterials';
import type { RenderQualityPref } from '../../utils/workspaceSettings';
import type { ViewportRenderMode } from './ViewportRenderModeControl';

export interface FloorPlan3DCanvasProps {
  rooms: ProRoom[];
  floorHeightMm: number;
  isDark: boolean;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  showWalls: boolean;
  showDoors?: boolean;
  isSplit: boolean;
  mode?: ViewportRenderMode;
  qualityPref?: RenderQualityPref;
  renderConfig?: ProRenderConfig;
  sitePlot?: SitePlotParams;
  reducedMotion?: boolean;
  cameraPresetRequest?: { preset: ExteriorCameraPreset; nonce: number } | null;
  walkthroughActive?: boolean;
  walkthroughRoomRequest?: { roomId?: string; nonce: number } | null;
  onWalkthroughChange?: (active: boolean) => void;
  onWebGLFallback?: (reason: string) => void;
  onTextureFallback?: (event: TextureFallbackEvent) => void;
  onHostReady?: (host: RenderHostHandle | null) => void;
}

interface CameraPose {
  pos: [number, number, number];
  target: [number, number, number];
}

interface CameraTweenState {
  startMs: number;
  durationMs: number;
  fromPos: THREE.Vector3;
  toPos: THREE.Vector3;
  fromTarget: THREE.Vector3;
  toTarget: THREE.Vector3;
}

const MODE_LABELS: Record<RenderMode, string> = {
  technical: 'Technical 3D',
  shaded: 'Shaded 3D',
  realistic: 'Realistic 3D',
};

const LOOK_EULER = new THREE.Euler(0, 0, 0, 'YXZ');

export const FloorPlan3DCanvas: React.FC<FloorPlan3DCanvasProps> = ({
  rooms,
  floorHeightMm,
  isDark,
  minX,
  maxX,
  minY,
  maxY,
  showWalls,
  showDoors = true,
  isSplit,
  mode = 'technical',
  qualityPref = 'auto',
  renderConfig,
  sitePlot,
  reducedMotion = false,
  cameraPresetRequest = null,
  walkthroughActive = false,
  walkthroughRoomRequest = null,
  onWalkthroughChange,
  onWebGLFallback,
  onTextureFallback,
  onHostReady,
}) => {
  const canvas3dRef = useRef<HTMLCanvasElement | null>(null);
  const container3dRef = useRef<HTMLDivElement | null>(null);
  const hostRef = useRef<RenderHostHandle | null>(null);
  const lastBoundsKeyRef = useRef<string | null>(null);
  const homePoseRef = useRef<CameraPose | null>(null);
  const presetPosesRef = useRef<Record<ExteriorCameraPreset, CameraPose> | null>(null);
  const activeTweenRef = useRef<CameraTweenState | null>(null);

  const walkthroughActiveRef = useRef(walkthroughActive);
  const photoFovRef = useRef<number>(renderConfig?.photo?.fov ?? 40);
  const walkthroughPoseRef = useRef<WalkthroughPose>({
    x: 0,
    y: WALKTHROUGH_EYE_HEIGHT_M,
    z: 0,
    yawRad: 0,
    pitchRad: 0,
  });
  const wallCollidersRef = useRef<ColliderBox2DM[]>([]);
  const pressedKeysRef = useRef<Set<string>>(new Set());
  const lastWalkFrameMsRef = useRef<number>(0);
  const touchLookRef = useRef<{ x: number; y: number } | null>(null);

  const [pointerLocked, setPointerLocked] = useState(false);
  const [walkPoseReadout, setWalkPoseReadout] = useState<{ x: number; z: number; yawDeg: number }>({
    x: 0,
    z: 0,
    yawDeg: 0,
  });

  const onFallbackRef = useRef(onWebGLFallback);
  const onTextureFallbackRef = useRef(onTextureFallback);
  const onWalkthroughChangeRef = useRef(onWalkthroughChange);
  const onHostReadyRef = useRef(onHostReady);
  useEffect(() => {
    onFallbackRef.current = onWebGLFallback;
  }, [onWebGLFallback]);
  useEffect(() => {
    onTextureFallbackRef.current = onTextureFallback;
  }, [onTextureFallback]);
  useEffect(() => {
    onWalkthroughChangeRef.current = onWalkthroughChange;
  }, [onWalkthroughChange]);
  useEffect(() => {
    onHostReadyRef.current = onHostReady;
  }, [onHostReady]);
  useEffect(() => {
    walkthroughActiveRef.current = walkthroughActive;
  }, [walkthroughActive]);

  const [contextLost, setContextLost] = useState(false);
  const [fallbackReason, setFallbackReason] = useState<string | null>(null);
  const [externalMapsVersion, setExternalMapsVersion] = useState(0);
  const externalTrackerRef = useRef<ResourceTracker | null>(null);
  const externalMapsRef = useRef<Partial<Record<PbrMaterialId, MaterialExternalMaps>>>({});
  const sceneDescId = useId();

  const syncCameraToWalkthroughPose = useCallback((pose: WalkthroughPose) => {
    const host = hostRef.current;
    if (!host) return;
    host.camera.position.set(pose.x, WALKTHROUGH_EYE_HEIGHT_M, pose.z);
    LOOK_EULER.set(pose.pitchRad, pose.yawRad, 0, 'YXZ');
    host.camera.quaternion.setFromEuler(LOOK_EULER);
    const { forwardX, forwardZ } = getWalkthroughBasis(pose.yawRad);
    host.controls.target.set(
      pose.x + forwardX * 2,
      WALKTHROUGH_EYE_HEIGHT_M + Math.sin(pose.pitchRad) * 2,
      pose.z + forwardZ * 2
    );
    host.invalidate(2);
  }, []);

  const applyWalkthroughPoseToCamera = useCallback(
    (pose: WalkthroughPose, updateHud = true) => {
      syncCameraToWalkthroughPose(pose);
      if (updateHud) {
        const deg = ((Math.round((pose.yawRad * 180) / Math.PI) % 360) + 360) % 360;
        setWalkPoseReadout({
          x: Math.round(pose.x * 100) / 100,
          z: Math.round(pose.z * 100) / 100,
          yawDeg: deg,
        });
      }
    },
    [syncCameraToWalkthroughPose]
  );

  useEffect(() => {
    const canvas = canvas3dRef.current;
    const container = container3dRef.current;
    if (!canvas || !container) return;
    const pressedKeys = pressedKeysRef.current;

    const host = createRenderHost({
      id: 'floorplan-3d',
      container,
      canvas,
      qualityPref,
      mode,
      fov: 40,
      near: 0.05,
      far: 600,
      onBeforeRender: (timeMs) => {
        if (walkthroughActiveRef.current) {
          const keys = pressedKeysRef.current;
          if (keys.size === 0) {
            lastWalkFrameMsRef.current = 0;
            return false;
          }
          const dtSec =
            lastWalkFrameMsRef.current > 0
              ? Math.min(0.05, Math.max(0.008, (timeMs - lastWalkFrameMsRef.current) / 1000))
              : 0.016;
          lastWalkFrameMsRef.current = timeMs;

          const pose = walkthroughPoseRef.current;
          let yaw = pose.yawRad;
          if (keys.has('KeyQ')) yaw += 1.65 * dtSec;
          if (keys.has('KeyE')) yaw -= 1.65 * dtSec;

          const { forwardX, forwardZ, rightX, rightZ } = getWalkthroughBasis(yaw);
          let moveForward = 0;
          let moveRight = 0;
          if (keys.has('KeyW') || keys.has('ArrowUp')) moveForward += 1;
          if (keys.has('KeyS') || keys.has('ArrowDown')) moveForward -= 1;
          if (keys.has('KeyD') || keys.has('ArrowRight')) moveRight += 1;
          if (keys.has('KeyA') || keys.has('ArrowLeft')) moveRight -= 1;

          const mag = Math.hypot(moveForward, moveRight);
          let nextX = pose.x;
          let nextZ = pose.z;
          if (mag > 1e-4) {
            const scale = (WALKTHROUGH_MOVE_SPEED_MPS * dtSec) / mag;
            const dx = (forwardX * moveForward + rightX * moveRight) * scale;
            const dz = (forwardZ * moveForward + rightZ * moveRight) * scale;
            const resolved = resolveCapsuleMovement(
              pose.x,
              pose.z,
              pose.x + dx,
              pose.z + dz,
              wallCollidersRef.current
            );
            nextX = resolved.x;
            nextZ = resolved.z;
          }

          const nextPose: WalkthroughPose = {
            ...pose,
            x: nextX,
            y: WALKTHROUGH_EYE_HEIGHT_M,
            z: nextZ,
            yawRad: yaw,
          };
          walkthroughPoseRef.current = nextPose;
          const h = hostRef.current;
          if (h) {
            h.camera.position.set(nextPose.x, WALKTHROUGH_EYE_HEIGHT_M, nextPose.z);
            LOOK_EULER.set(nextPose.pitchRad, nextPose.yawRad, 0, 'YXZ');
            h.camera.quaternion.setFromEuler(LOOK_EULER);
          }
          return true;
        }

        const tween = activeTweenRef.current;
        if (!tween) return false;
        const h = hostRef.current;
        if (!h) {
          activeTweenRef.current = null;
          return false;
        }
        const elapsed = Math.max(0, timeMs - tween.startMs);
        const rawT = Math.min(1, elapsed / tween.durationMs);
        const eased = 1 - Math.pow(1 - rawT, 3);
        h.camera.position.lerpVectors(tween.fromPos, tween.toPos, eased);
        h.controls.target.lerpVectors(tween.fromTarget, tween.toTarget, eased);
        h.camera.lookAt(h.controls.target);
        h.controls.update();
        if (rawT >= 1) {
          activeTweenRef.current = null;
          return false;
        }
        return true;
      },
      onContextLossChange: setContextLost,
      onWebGLFallback: (reason) => {
        setFallbackReason(reason);
        onFallbackRef.current?.(reason);
      },
    });
    hostRef.current = host;
    onHostReadyRef.current?.(host);

    const cancelTween = () => {
      activeTweenRef.current = null;
    };
    host.controls.addEventListener('start', cancelTween);

    return () => {
      activeTweenRef.current = null;
      pressedKeys.clear();
      host.controls.removeEventListener('start', cancelTween);
      onHostReadyRef.current?.(null);
      hostRef.current = null;
      lastBoundsKeyRef.current = null;
      externalTrackerRef.current?.disposeAll();
      externalTrackerRef.current = null;
      externalMapsRef.current = {};
      host.dispose();
    };
    // Initial host options only; subsequent updates flow through updateQualityAndMode + rebuildScene.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (mode !== 'realistic') return;
    let cancelled = false;
    const extTracker = new ResourceTracker();

    const loadExternalIfPresent = async () => {
      const manifest = await loadMaterialsManifest({
        onFallback: (event) => {
          if (!cancelled) onTextureFallbackRef.current?.(event);
        },
      });
      if (cancelled || manifest.proceduralOnly) {
        extTracker.disposeAll();
        return;
      }

      const activeIds = new Set<PbrMaterialId>();
      for (const sDesc of SURFACE_DESCRIPTORS) {
        activeIds.add(
          renderConfig?.materials?.[sDesc.id] ?? RENDER_DEFAULT_SURFACE_MATERIALS[sDesc.id]
        );
      }

      const tier = qualityPref === 'low' ? 'low' : qualityPref === 'high' ? 'high' : 'medium';
      const loadedEntries = await Promise.all(
        [...activeIds].map(async (matId) => {
          const maps = await resolveExternalMaterialMaps(matId, tier, 4, extTracker, {
            onFallback: (event) => {
              if (!cancelled) onTextureFallbackRef.current?.(event);
            },
          });
          return [matId, maps] as const;
        })
      );

      if (cancelled) {
        extTracker.disposeAll();
        return;
      }

      const nextMap: Partial<Record<PbrMaterialId, MaterialExternalMaps>> = {};
      let hasAny = false;
      for (const [id, maps] of loadedEntries) {
        if (maps) {
          nextMap[id] = maps;
          hasAny = true;
        }
      }

      if (hasAny) {
        externalTrackerRef.current?.disposeAll();
        externalTrackerRef.current = extTracker;
        externalMapsRef.current = nextMap;
        setExternalMapsVersion((v) => v + 1);
      } else {
        extTracker.disposeAll();
      }
    };

    loadExternalIfPresent().catch(() => {
      extTracker.disposeAll();
    });

    return () => {
      cancelled = true;
    };
  }, [mode, qualityPref, renderConfig?.materials]);

  // Reapply active Photo Mode tuning (`S9-05`) cleanly without rebuilding scene
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const ph = renderConfig?.photo;
    const fov = ph?.fov ?? 40;
    photoFovRef.current = fov;
    host.setPhotoOptions({
      exposure: ph?.exposure ?? 1.0,
      ...(walkthroughActive ? {} : { fov }),
      bokehEnabled: Boolean(ph?.bokehEnabled),
      focusDistanceM: ph?.focusDistanceM ?? 12,
      aperture: ph?.aperture ?? 0.0025,
    });
  }, [renderConfig?.photo, walkthroughActive, mode, qualityPref]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const geomData = buildFloorPlanGeometry(rooms, floorHeightMm);
    wallCollidersRef.current = buildWalkthroughWallColliders(geomData.walls, floorHeightMm);

    host.updateQualityAndMode(qualityPref, mode);
    host.rebuildScene(
      ({ scene, renderer, camera, controls, tracker, quality, mode: activeMode }) => {
        const resolvedTier = quality.tier === 'technical-only' ? 'low' : quality.tier;
        const solarResolved = resolveSolarInput(renderConfig?.time);
        const solarPos = computeSolarPosition(solarResolved);
        const solarMood = computeSolarLightingMood(solarPos.elevationDeg);

        const built = buildBuildingScene({
          scene,
          rooms,
          floorHeightMm,
          isDark,
          showWalls,
          showDoors,
          mode: activeMode,
          anisotropy: quality.textureAnisotropy,
          tier: resolvedTier,
          renderMaterials: renderConfig?.materials,
          renderPaintColors: renderConfig?.paintColors,
          externalMapsByMaterial: externalMapsRef.current,
          exteriorConfig: renderConfig?.exterior,
          nightEmissiveFactor: activeMode === 'realistic' ? solarMood.nightEmissiveFactor : 0,
          tracker,
        });

        let lightingSpanM = built.boundsM.spanMaxM;

        if (activeMode === 'realistic') {
          if (renderConfig?.exterior?.showSiteContext !== false) {
            const siteBuilt = buildSiteScene({
              scene,
              boundsM: built.boundsM,
              sitePlot,
              tier: resolvedTier,
              anisotropy: quality.textureAnisotropy,
              tracker,
              exteriorConfig: renderConfig?.exterior,
              reducedMotion,
            });
            lightingSpanM = Math.max(lightingSpanM, siteBuilt.layout.siteSpanMaxM);
          }

          buildInteriorScene({
            scene,
            rooms,
            floorHeightMm,
            tier: resolvedTier,
            anisotropy: quality.textureAnisotropy,
            tracker,
            interiorConfig: renderConfig?.interior,
            walkthroughActive,
            nightEmissiveFactor: solarMood.nightEmissiveFactor,
            showDoors,
          });

          createSunSkyRig(scene, renderer, tracker, {
            centerX: built.boundsM.centerXM,
            centerZ: built.boundsM.centerYM,
            spanMaxM: lightingSpanM,
            heightM: built.roofPeakHeightM,
            tier: resolvedTier,
            shadowsEnabled: quality.shadowsEnabled,
            shadowMapSize: quality.shadowMapSize,
            solarConfig: renderConfig?.time,
          });
        } else {
          createStudioLighting(scene, renderer, tracker, {
            mode: activeMode,
            isDark,
            centerX: built.boundsM.centerXM,
            centerZ: built.boundsM.centerYM,
            spanMaxM: built.boundsM.spanMaxM,
            heightM: built.wallHeightM,
            shadowsEnabled: quality.shadowsEnabled,
            shadowMapSize: quality.shadowMapSize,
          });
        }

        const cx = built.boundsM.centerXM;
        const cz = built.boundsM.centerYM;
        const span = built.boundsM.spanMaxM;
        const targetY = Math.max(0.4, built.wallHeightM * 0.35);

        const cornerPose: CameraPose = {
          pos: [cx + span * 0.95, span * 1.05, cz + span * 1.25],
          target: [cx, targetY, cz],
        };
        const frontPose: CameraPose = {
          pos: [cx, Math.max(2.4, built.roofPeakHeightM * 0.85), cz + Math.max(12, span * 1.65)],
          target: [cx, Math.max(1.2, built.wallHeightM * 0.52), cz],
        };
        const aerialPose: CameraPose = {
          pos: [cx + span * 1.15, Math.max(14, span * 1.75), cz + span * 1.35],
          target: [cx, 0.4, cz],
        };

        homePoseRef.current = cornerPose;
        presetPosesRef.current = {
          corner: cornerPose,
          front: frontPose,
          aerial: aerialPose,
        };

        controls.minDistance = Math.max(0.8, span * 0.12);
        controls.maxDistance = Math.max(45, lightingSpanM * 3.8);

        const boundsKey = `${minX}:${maxX}:${minY}:${maxY}`;
        if (!walkthroughActive && lastBoundsKeyRef.current !== boundsKey) {
          lastBoundsKeyRef.current = boundsKey;
          activeTweenRef.current = null;
          camera.position.set(...cornerPose.pos);
          controls.target.set(...cornerPose.target);
          camera.lookAt(controls.target);
          controls.update();
        }
      }
    );
  }, [
    rooms,
    floorHeightMm,
    isDark,
    minX,
    maxX,
    minY,
    maxY,
    showWalls,
    showDoors,
    mode,
    qualityPref,
    renderConfig,
    sitePlot,
    reducedMotion,
    walkthroughActive,
    externalMapsVersion,
  ]);

  // Reapply active Photo Mode tuning (`S9-05`) cleanly without rebuilding scene
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const ph = renderConfig?.photo;
    const fov = ph?.fov ?? 40;
    photoFovRef.current = fov;
    host.setPhotoOptions({
      exposure: ph?.exposure ?? 1.0,
      ...(walkthroughActive ? {} : { fov }),
      bokehEnabled: Boolean(ph?.bokehEnabled),
      focusDistanceM: ph?.focusDistanceM ?? 12,
      aperture: ph?.aperture ?? 0.0025,
    });
  }, [renderConfig?.photo, walkthroughActive, mode, qualityPref]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    if (walkthroughActive) {
      activeTweenRef.current = null;
      host.controls.enabled = false;
      host.camera.fov = 62;
      host.camera.updateProjectionMatrix();
      const spawn = computeWalkthroughSpawnPose(
        rooms,
        floorHeightMm,
        walkthroughRoomRequest?.roomId
      );
      walkthroughPoseRef.current = spawn;
      syncCameraToWalkthroughPose(spawn);
      const deg = ((Math.round((spawn.yawRad * 180) / Math.PI) % 360) + 360) % 360;
      const timerId = window.setTimeout(() => {
        setWalkPoseReadout({
          x: Math.round(spawn.x * 100) / 100,
          z: Math.round(spawn.z * 100) / 100,
          yawDeg: deg,
        });
      }, 0);
      return () => window.clearTimeout(timerId);
    } else {
      pressedKeysRef.current.clear();
      if (typeof document !== 'undefined' && document.pointerLockElement === canvas3dRef.current) {
        document.exitPointerLock?.();
      }
      const timerId = window.setTimeout(() => setPointerLocked(false), 0);
      host.controls.enabled = true;
      host.camera.fov = photoFovRef.current;
      host.camera.updateProjectionMatrix();
      const home = homePoseRef.current;
      if (home) {
        host.camera.position.set(...home.pos);
        host.controls.target.set(...home.target);
        host.camera.lookAt(host.controls.target);
        host.controls.update();
      }
      host.invalidate(2);
      return () => window.clearTimeout(timerId);
    }
  }, [
    walkthroughActive,
    walkthroughRoomRequest,
    rooms,
    floorHeightMm,
    syncCameraToWalkthroughPose,
  ]);

  useEffect(() => {
    if (!walkthroughActive) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === 'Escape') {
        if (document.pointerLockElement) {
          document.exitPointerLock?.();
        } else {
          onWalkthroughChangeRef.current?.(false);
        }
        return;
      }

      if (
        [
          'KeyW',
          'KeyA',
          'KeyS',
          'KeyD',
          'KeyQ',
          'KeyE',
          'ArrowUp',
          'ArrowDown',
          'ArrowLeft',
          'ArrowRight',
        ].includes(e.code)
      ) {
        e.preventDefault();
        if (reducedMotion) {
          const action: WalkthroughStepAction | null =
            e.code === 'KeyW' || e.code === 'ArrowUp'
              ? 'forward'
              : e.code === 'KeyS' || e.code === 'ArrowDown'
                ? 'back'
                : e.code === 'KeyA' || e.code === 'ArrowLeft'
                  ? 'left'
                  : e.code === 'KeyD' || e.code === 'ArrowRight'
                    ? 'right'
                    : e.code === 'KeyQ'
                      ? 'turnLeft'
                      : 'turnRight';
          if (action) {
            const next = stepWalkthroughPose(
              walkthroughPoseRef.current,
              action,
              wallCollidersRef.current
            );
            walkthroughPoseRef.current = next.pose;
            applyWalkthroughPoseToCamera(next.pose, true);
          }
          return;
        }
        pressedKeysRef.current.add(e.code);
        hostRef.current?.invalidate(2);
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (pressedKeysRef.current.delete(e.code)) {
        const p = walkthroughPoseRef.current;
        const deg = ((Math.round((p.yawRad * 180) / Math.PI) % 360) + 360) % 360;
        setWalkPoseReadout({
          x: Math.round(p.x * 100) / 100,
          z: Math.round(p.z * 100) / 100,
          yawDeg: deg,
        });
      }
    };

    const handlePointerLockChange = () => {
      setPointerLocked(document.pointerLockElement === canvas3dRef.current);
    };

    const handleMouseMove = (e: MouseEvent) => {
      if (document.pointerLockElement !== canvas3dRef.current) return;
      const pose = walkthroughPoseRef.current;
      const sensitivity = 0.0024;
      const nextPose: WalkthroughPose = {
        ...pose,
        yawRad: pose.yawRad - e.movementX * sensitivity,
        pitchRad: Math.max(-1.1, Math.min(1.1, pose.pitchRad - e.movementY * sensitivity)),
      };
      walkthroughPoseRef.current = nextPose;
      applyWalkthroughPoseToCamera(nextPose, false);
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    document.addEventListener('pointerlockchange', handlePointerLockChange);
    document.addEventListener('mousemove', handleMouseMove);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      document.removeEventListener('pointerlockchange', handlePointerLockChange);
      document.removeEventListener('mousemove', handleMouseMove);
    };
  }, [walkthroughActive, reducedMotion, applyWalkthroughPoseToCamera]);

  useEffect(() => {
    if (!cameraPresetRequest || walkthroughActive) return;
    const host = hostRef.current;
    const poses = presetPosesRef.current;
    if (!host || !poses) return;
    const dest = poses[cameraPresetRequest.preset];
    if (!dest) return;

    if (reducedMotion) {
      activeTweenRef.current = null;
      host.camera.position.set(...dest.pos);
      host.controls.target.set(...dest.target);
      host.camera.lookAt(host.controls.target);
      host.controls.update();
      host.invalidate(2);
      return;
    }

    activeTweenRef.current = {
      startMs: typeof performance !== 'undefined' ? performance.now() : Date.now(),
      durationMs: 420,
      fromPos: host.camera.position.clone(),
      toPos: new THREE.Vector3(...dest.pos),
      fromTarget: host.controls.target.clone(),
      toTarget: new THREE.Vector3(...dest.target),
    };
    host.invalidate(2);
  }, [cameraPresetRequest, reducedMotion, walkthroughActive]);

  const handleWalkStep = (action: WalkthroughStepAction) => {
    const next = stepWalkthroughPose(walkthroughPoseRef.current, action, wallCollidersRef.current);
    walkthroughPoseRef.current = next.pose;
    applyWalkthroughPoseToCamera(next.pose, true);
  };

  const handleJumpToRoom = (roomId: string) => {
    const spawn = computeWalkthroughSpawnPose(rooms, floorHeightMm, roomId);
    walkthroughPoseRef.current = spawn;
    applyWalkthroughPoseToCamera(spawn, true);
  };

  const orbitBy = (dTheta: number, dPhi: number) => {
    if (walkthroughActive) {
      handleWalkStep(dTheta < 0 ? 'turnLeft' : 'turnRight');
      return;
    }
    activeTweenRef.current = null;
    const host = hostRef.current;
    if (!host) return;
    const { camera, controls } = host;
    const offset = camera.position.clone().sub(controls.target);
    const sph = new THREE.Spherical().setFromVector3(offset);
    sph.theta += dTheta;
    sph.phi = Math.max(0.2, Math.min(Math.PI * 0.48, sph.phi + dPhi));
    offset.setFromSpherical(sph);
    camera.position.copy(controls.target).add(offset);
    camera.lookAt(controls.target);
    controls.update();
    host.invalidate(2);
  };

  const zoomBy = (factor: number) => {
    if (walkthroughActive) {
      handleWalkStep(factor < 1 ? 'forward' : 'back');
      return;
    }
    activeTweenRef.current = null;
    const host = hostRef.current;
    if (!host) return;
    const { camera, controls } = host;
    const offset = camera.position.clone().sub(controls.target);
    const minD = controls.minDistance || 0.8;
    const maxD = controls.maxDistance || 80;
    const nextDist = Math.max(minD, Math.min(maxD, offset.length() * factor));
    offset.setLength(nextDist);
    camera.position.copy(controls.target).add(offset);
    controls.update();
    host.invalidate(2);
  };

  const resetView = () => {
    if (walkthroughActive) {
      const spawn = computeWalkthroughSpawnPose(rooms, floorHeightMm);
      walkthroughPoseRef.current = spawn;
      applyWalkthroughPoseToCamera(spawn, true);
      return;
    }
    activeTweenRef.current = null;
    const host = hostRef.current;
    const home = homePoseRef.current;
    if (!host || !home) return;
    const { camera, controls } = host;
    camera.position.set(...home.pos);
    controls.target.set(...home.target);
    camera.lookAt(controls.target);
    controls.update();
    host.invalidate(2);
  };

  useViewportKeyboard(container3dRef, {
    onOrbit: orbitBy,
    onZoom: zoomBy,
    onReset: resetView,
  });

  const activeBadge = fallbackReason
    ? 'Technical 2D Fallback'
    : walkthroughActive
      ? 'Walkthrough · 1.6m'
      : MODE_LABELS[mode];

  return (
    <div
      ref={container3dRef}
      role="region"
      aria-label="Interactive 3D floor plan viewport"
      tabIndex={0}
      className={`relative min-h-0 overflow-hidden vd-focus-ring ${
        isSplit ? 'w-full lg:w-1/2 h-1/2 lg:h-full' : 'w-full h-full'
      }`}
    >
      <p id={sceneDescId} className="sr-only">
        Interactive 3D extruded floor plan in {MODE_LABELS[mode]} mode with {rooms.length} rooms and{' '}
        {floorHeightMm} mm ceiling height. Focus the viewport and press Arrow keys to orbit, plus or
        minus to zoom, R to reset, or enter First-Person Walkthrough mode.
      </p>
      <canvas
        ref={canvas3dRef}
        aria-label="Interactive 3D extruded floor plan canvas"
        aria-describedby={sceneDescId}
        onClick={() => {
          if (walkthroughActive && canvas3dRef.current?.requestPointerLock && !pointerLocked) {
            try {
              canvas3dRef.current.requestPointerLock();
            } catch {
              // Pointer lock unavailable; on-screen stepper remains active
            }
          }
        }}
        onTouchStart={(e) => {
          if (!walkthroughActive || e.touches.length !== 1) return;
          touchLookRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        }}
        onTouchMove={(e) => {
          if (!walkthroughActive || !touchLookRef.current || e.touches.length !== 1) return;
          const t = e.touches[0];
          const dx = t.clientX - touchLookRef.current.x;
          const dy = t.clientY - touchLookRef.current.y;
          touchLookRef.current = { x: t.clientX, y: t.clientY };
          const pose = walkthroughPoseRef.current;
          const nextPose: WalkthroughPose = {
            ...pose,
            yawRad: pose.yawRad - dx * 0.005,
            pitchRad: Math.max(-1.05, Math.min(1.05, pose.pitchRad - dy * 0.004)),
          };
          walkthroughPoseRef.current = nextPose;
          applyWalkthroughPoseToCamera(nextPose, false);
        }}
        onTouchEnd={() => {
          touchLookRef.current = null;
        }}
        className={`w-full h-full block ${
          walkthroughActive ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'
        }`}
      />
      {fallbackReason && (
        <div
          role="status"
          data-testid="webgl-fallback-notice"
          className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[var(--surface-canvas)]/95 text-[var(--ink-primary)] text-xs px-6 text-center gap-2"
        >
          <span className="font-semibold">2D Technical Fallback Active</span>
          <span className="text-[var(--ink-muted)] max-w-sm">{fallbackReason}</span>
        </div>
      )}
      {contextLost && !fallbackReason && (
        <div
          role="alert"
          className="absolute inset-0 z-20 flex items-center justify-center bg-black/70 text-white text-xs px-4 text-center"
        >
          3D WebGL context paused by browser — resize or reload to restore.
        </div>
      )}
      <div className="absolute top-3 right-3 z-10 flex items-center gap-1.5">
        <div className="px-3 py-1.5 rounded-full glass-pill text-[11px] flex items-center gap-2">
          <Box className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{activeBadge}</span>
        </div>
        {onWalkthroughChange && !fallbackReason && (
          <button
            type="button"
            data-testid="viewport-walkthrough-toggle"
            aria-pressed={walkthroughActive}
            aria-label={
              walkthroughActive ? 'Orbit: exit walkthrough' : 'Walk: enter first-person walkthrough'
            }
            onClick={() => onWalkthroughChange(!walkthroughActive)}
            className={`px-2.5 py-1.5 rounded-full text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer vd-focus-ring ${
              walkthroughActive
                ? 'bg-[var(--accent-hex)] text-[var(--accent-on)]'
                : 'glass-pill hover:opacity-100'
            }`}
          >
            <Footprints className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{walkthroughActive ? 'Orbit' : 'Walk'}</span>
          </button>
        )}
        <div
          role="toolbar"
          aria-label="Floor plan 3D camera controls"
          className="flex items-center gap-0.5 p-1 rounded-full glass-pill"
        >
          <button
            type="button"
            aria-label="Orbit floor plan left"
            onClick={() => orbitBy(-0.25, 0)}
            className="p-1 rounded-full hover:bg-current/10 cursor-pointer vd-focus-ring"
          >
            <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Orbit floor plan right"
            onClick={() => orbitBy(0.25, 0)}
            className="p-1 rounded-full hover:bg-current/10 cursor-pointer vd-focus-ring"
          >
            <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Zoom floor plan in"
            onClick={() => zoomBy(0.85)}
            className="p-1 rounded-full hover:bg-current/10 cursor-pointer vd-focus-ring"
          >
            <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Zoom floor plan out"
            onClick={() => zoomBy(1.18)}
            className="p-1 rounded-full hover:bg-current/10 cursor-pointer vd-focus-ring"
          >
            <ZoomOut className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Reset floor plan camera"
            onClick={resetView}
            className="p-1 rounded-full hover:bg-current/10 cursor-pointer vd-focus-ring"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {walkthroughActive && !fallbackReason && (
        <div
          data-testid="walkthrough-hud"
          className="absolute bottom-3 left-3 right-3 z-10 flex flex-wrap items-end justify-between gap-2 pointer-events-none"
        >
          <div className="pointer-events-auto p-2 rounded-2xl glass-card flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-3 text-[10px] font-cad-mono px-1">
              <span data-testid="walkthrough-pose-readout">
                X {walkPoseReadout.x.toFixed(2)}m · Z {walkPoseReadout.z.toFixed(2)}m ·{' '}
                {walkPoseReadout.yawDeg}°
              </span>
              <span className="opacity-85">{pointerLocked ? 'Locked (Esc)' : 'Click to Look'}</span>
            </div>
            <div
              role="group"
              aria-label="Walkthrough movement and look stepper"
              className="grid grid-cols-3 gap-1"
            >
              <button
                type="button"
                aria-label="Turn walkthrough camera left"
                data-testid="walk-turn-left"
                onClick={() => handleWalkStep('turnLeft')}
                className="min-w-[44px] min-h-[44px] rounded-xl glass-pill flex items-center justify-center cursor-pointer vd-focus-ring"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Step walkthrough forward"
                data-testid="walk-step-forward"
                onClick={() => handleWalkStep('forward')}
                className="min-w-[44px] min-h-[44px] rounded-xl glass-pill flex items-center justify-center cursor-pointer vd-focus-ring"
              >
                <ArrowUp className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Turn walkthrough camera right"
                data-testid="walk-turn-right"
                onClick={() => handleWalkStep('turnRight')}
                className="min-w-[44px] min-h-[44px] rounded-xl glass-pill flex items-center justify-center cursor-pointer vd-focus-ring"
              >
                <RotateCw className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Strafe walkthrough left"
                data-testid="walk-step-left"
                onClick={() => handleWalkStep('left')}
                className="min-w-[44px] min-h-[44px] rounded-xl glass-pill flex items-center justify-center cursor-pointer vd-focus-ring"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Step walkthrough backward"
                data-testid="walk-step-back"
                onClick={() => handleWalkStep('back')}
                className="min-w-[44px] min-h-[44px] rounded-xl glass-pill flex items-center justify-center cursor-pointer vd-focus-ring"
              >
                <ArrowDown className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Strafe walkthrough right"
                data-testid="walk-step-right"
                onClick={() => handleWalkStep('right')}
                className="min-w-[44px] min-h-[44px] rounded-xl glass-pill flex items-center justify-center cursor-pointer vd-focus-ring"
              >
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="pointer-events-auto p-2 rounded-2xl glass-card flex flex-wrap items-center gap-1 max-w-xs">
            {rooms.slice(0, 6).map((r) => (
              <button
                key={r.id}
                type="button"
                data-testid={`walk-jump-${r.id}`}
                onClick={() => handleJumpToRoom(r.id)}
                className="px-2.5 min-h-[36px] rounded-lg glass-pill text-[10px] font-semibold cursor-pointer vd-focus-ring"
              >
                {r.name}
              </button>
            ))}
            <button
              type="button"
              data-testid="walk-exit-btn"
              aria-label="Exit walkthrough mode"
              onClick={() => onWalkthroughChange?.(false)}
              className="px-2.5 min-h-[36px] rounded-lg bg-red-700 hover:bg-red-600 text-white text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer vd-focus-ring"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Exit</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
