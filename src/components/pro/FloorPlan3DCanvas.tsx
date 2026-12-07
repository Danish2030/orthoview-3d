import React, { useEffect, useId, useRef, useState } from 'react';
import * as THREE from 'three';
import { Box, ChevronLeft, ChevronRight, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import type {
  ExteriorCameraPreset,
  PbrMaterialId,
  ProRenderConfig,
  ProRoom,
  SitePlotParams,
} from '../../types/pro';
import { useViewportKeyboard } from '../../hooks/useViewportKeyboard';
import {
  createRenderHost,
  type RenderHostHandle,
  type RenderMode,
} from '../../render/core/RenderHost';
import { ResourceTracker } from '../../render/core/ResourceTracker';
import { createStudioLighting } from '../../render/lighting/StudioLighting';
import {
  computeSolarLightingMood,
  computeSolarPosition,
  resolveSolarInput,
} from '../../render/lighting/solar';
import { createSunSkyRig } from '../../render/lighting/sunSky';
import { buildBuildingScene } from '../../render/scenes/buildingScene';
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
  onWebGLFallback?: (reason: string) => void;
  onTextureFallback?: (event: TextureFallbackEvent) => void;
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
  onWebGLFallback,
  onTextureFallback,
}) => {
  const canvas3dRef = useRef<HTMLCanvasElement | null>(null);
  const container3dRef = useRef<HTMLDivElement | null>(null);
  const hostRef = useRef<RenderHostHandle | null>(null);
  const lastBoundsKeyRef = useRef<string | null>(null);
  const homePoseRef = useRef<CameraPose | null>(null);
  const presetPosesRef = useRef<Record<ExteriorCameraPreset, CameraPose> | null>(null);
  const activeTweenRef = useRef<CameraTweenState | null>(null);

  const onFallbackRef = useRef(onWebGLFallback);
  const onTextureFallbackRef = useRef(onTextureFallback);
  useEffect(() => {
    onFallbackRef.current = onWebGLFallback;
  }, [onWebGLFallback]);
  useEffect(() => {
    onTextureFallbackRef.current = onTextureFallback;
  }, [onTextureFallback]);

  const [contextLost, setContextLost] = useState(false);
  const [fallbackReason, setFallbackReason] = useState<string | null>(null);
  const [externalMapsVersion, setExternalMapsVersion] = useState(0);
  const externalTrackerRef = useRef<ResourceTracker | null>(null);
  const externalMapsRef = useRef<Partial<Record<PbrMaterialId, MaterialExternalMaps>>>({});
  const sceneDescId = useId();

  // Mount-once RenderHost lifecycle: preserves WebGL2 context across mode & preset switches (`S3-01`, `S-6`)
  useEffect(() => {
    const canvas = canvas3dRef.current;
    const container = container3dRef.current;
    if (!canvas || !container) return;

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
        const tween = activeTweenRef.current;
        if (!tween) return false;
        const h = hostRef.current;
        if (!h) {
          activeTweenRef.current = null;
          return false;
        }
        const elapsed = Math.max(0, timeMs - tween.startMs);
        const rawT = Math.min(1, elapsed / tween.durationMs);
        // Smooth cubic ease-out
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

    // Cancel any active photo-spot camera tween immediately on user orbit/zoom interaction (`S5-04`)
    const cancelTween = () => {
      activeTweenRef.current = null;
    };
    host.controls.addEventListener('start', cancelTween);

    return () => {
      activeTweenRef.current = null;
      host.controls.removeEventListener('start', cancelTween);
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

  // Probe external render-pack manifest lazily when entering Realistic mode; resolve or fall back cleanly (`S4-03`)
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

  // Rebuild metre-scale scene geometry, physical sky/sun & site context cleanly (`S-5`, `S-7`, `A12`, `S4`, `S5`)
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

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
        if (lastBoundsKeyRef.current !== boundsKey) {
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
    externalMapsVersion,
  ]);

  // Execute cancellable photo-spot camera preset transition (`S5-04`, reduced-motion safe)
  useEffect(() => {
    if (!cameraPresetRequest) return;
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
  }, [cameraPresetRequest, reducedMotion]);

  const orbitBy = (dTheta: number, dPhi: number) => {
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

  const activeBadge = fallbackReason ? 'Technical 2D Fallback' : MODE_LABELS[mode];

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
        minus to zoom, R to reset, or use the toolbar buttons.
      </p>
      <canvas
        ref={canvas3dRef}
        aria-label="Interactive 3D extruded floor plan canvas"
        aria-describedby={sceneDescId}
        className="w-full h-full block cursor-grab active:cursor-grabbing"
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
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            aria-label="Orbit floor plan right"
            onClick={() => orbitBy(0.25, 0)}
            className="p-1 rounded-full hover:bg-current/10 cursor-pointer vd-focus-ring"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            aria-label="Zoom floor plan in"
            onClick={() => zoomBy(0.85)}
            className="p-1 rounded-full hover:bg-current/10 cursor-pointer vd-focus-ring"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            aria-label="Zoom floor plan out"
            onClick={() => zoomBy(1.18)}
            className="p-1 rounded-full hover:bg-current/10 cursor-pointer vd-focus-ring"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            aria-label="Reset floor plan camera"
            onClick={resetView}
            className="p-1 rounded-full hover:bg-current/10 cursor-pointer vd-focus-ring"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
