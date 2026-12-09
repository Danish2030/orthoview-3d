import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Box, ChevronLeft, ChevronRight, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import type { ProProjectState } from '../../types/pro';
import { useViewportKeyboard } from '../../hooks/useViewportKeyboard';
import { applyRendererColorManagement } from '../../render/core/ColorManagement';
import { attachContextLossHandlers } from '../../render/core/ContextLoss';
import { probeWebGLCapabilities, resolveQualityConfig } from '../../render/core/QualityManager';
import { createStage3RenderLoop, type Stage3RenderLoopHandle } from '../../render/core/RenderLoop';
import {
  recordWebGL2ContextCreated,
  removeRenderHostProbe,
  updateRenderHostProbe,
} from '../../render/core/RenderProbe';
import { ResourceTracker } from '../../render/core/ResourceTracker';
import { createStudioLighting } from '../../render/lighting/StudioLighting';
import {
  buildElevationSection3DScene,
  computeElevationProjectionFrame,
  type ElevationViewMode,
} from '../../render/scenes/elevationSectionRender';
import { computeBuildingMetrics } from '../../utils/proMetrics';
import type { RenderQualityPref } from '../../utils/workspaceSettings';
import type { ViewportRenderMode } from './ViewportRenderModeControl';

export interface ElevationSection3DCanvasProps {
  project: ProProjectState;
  viewMode: ElevationViewMode;
  isDark: boolean;
  mode?: ViewportRenderMode;
  qualityPref?: RenderQualityPref;
  onWebGLFallback?: (reason: string) => void;
}

const MODE_LABELS: Record<ViewportRenderMode, string> = {
  technical: 'Technical Ortho',
  shaded: 'Shaded Ortho',
  realistic: 'Realistic Ortho',
};

const VIEW_LABELS: Record<ElevationViewMode, string> = {
  front: 'Front Elevation',
  rear: 'Rear Elevation',
  side: 'Side Elevation',
  section: 'Section A-A (Stencil Cap)',
};

/**
 * Dedicated Orthographic + Stencil-Capped WebGL2 canvas for Stage 7 (`S7-05`, `A5`, `A12`).
 * Uses `THREE.OrthographicCamera`, `{ stencil: true }`, and `renderer.localClippingEnabled = true`
 * while preserving the exact Stage 3 on-demand loop (`0` idle renders) and `ResourceTracker` disposal.
 */
export const ElevationSection3DCanvas: React.FC<ElevationSection3DCanvasProps> = ({
  project,
  viewMode,
  isDark,
  mode = 'technical',
  qualityPref = 'auto',
  onWebGLFallback,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cameraRef = useRef<THREE.OrthographicCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const loopRef = useRef<Stage3RenderLoopHandle | null>(null);
  const frameRef = useRef<ReturnType<typeof computeElevationProjectionFrame> | null>(null);
  const onFallbackRef = useRef(onWebGLFallback);

  const [contextLost, setContextLost] = useState(false);
  const [fallbackReason, setFallbackReason] = useState<string | null>(null);
  const descId = useId();

  useEffect(() => {
    onFallbackRef.current = onWebGLFallback;
  }, [onWebGLFallback]);

  const metrics = useMemo(() => computeBuildingMetrics(project), [project]);
  const baseFrame = useMemo(
    () => computeElevationProjectionFrame(viewMode, metrics, 16 / 10, 1),
    [viewMode, metrics]
  );

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    let unmounted = false;
    const notifyFallback = (reason: string) => {
      queueMicrotask(() => {
        if (unmounted) return;
        setFallbackReason(reason);
        onFallbackRef.current?.(reason);
      });
    };

    const capabilities = probeWebGLCapabilities();
    const gl2 = canvas.getContext('webgl2', {
      antialias: true,
      alpha: false,
      stencil: true,
      preserveDrawingBuffer: false,
      powerPreference: 'high-performance',
    });

    if (!capabilities.webgl2Supported || !gl2) {
      notifyFallback('WebGL2 stencil context is unavailable');
      return () => {
        unmounted = true;
      };
    }

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        context: gl2,
        antialias: true,
        alpha: false,
        stencil: true,
        powerPreference: 'high-performance',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to initialize WebGL2 renderer';
      notifyFallback(msg);
      return () => {
        unmounted = true;
      };
    }

    recordWebGL2ContextCreated();
    applyRendererColorManagement(renderer);
    renderer.localClippingEnabled = true;

    const quality = resolveQualityConfig(qualityPref, capabilities);
    if (quality.technicalOnlyFallback) {
      notifyFallback(quality.fallbackReason || 'WebGL2 is unavailable');
      renderer.dispose();
      return () => {
        unmounted = true;
      };
    }
    const safeTier = quality.tier === 'technical-only' ? 'low' : quality.tier;
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    renderer.shadowMap.enabled = quality.shadowsEnabled;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setPixelRatio(Math.min(dpr, quality.dprCap));

    const rect = container.getBoundingClientRect();
    const w = Math.max(160, Math.round(rect.width) || 800);
    const h = Math.max(160, Math.round(rect.height) || 500);
    renderer.setSize(w, h, false);

    const frame = computeElevationProjectionFrame(viewMode, metrics, w / h, 1);
    frameRef.current = frame;

    const camera = new THREE.OrthographicCamera(
      frame.left,
      frame.right,
      frame.top,
      frame.bottom,
      frame.near,
      frame.far
    );
    camera.position.set(...frame.camPos);
    camera.zoom = 1;
    camera.updateProjectionMatrix();
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.1;
    controls.minZoom = 0.5;
    controls.maxZoom = 4.5;
    controls.target.set(...frame.camTarget);
    controls.update();
    controlsRef.current = controls;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(isDark ? 0x09090b : 0xf1f5f9);
    const tracker = new ResourceTracker();

    const built = buildElevationSection3DScene({
      scene,
      project,
      viewMode,
      mode,
      tier: safeTier,
      isDark,
      anisotropy: quality.textureAnisotropy,
      tracker,
    });

    createStudioLighting(scene, renderer, tracker, {
      mode,
      isDark,
      centerX: 0,
      centerZ: 0,
      spanMaxM: Math.max(6, frame.spanM + 2),
      heightM: frame.totalHeightM + 2,
      shadowsEnabled: quality.shadowsEnabled,
      shadowMapSize: quality.shadowMapSize,
    });

    const hostId = 'elevation-section-3d';
    const loop = createStage3RenderLoop({
      container,
      canvas,
      controls,
      camera,
      onRender: () => {
        renderer.clear(true, true, true);
        renderer.render(scene, camera);
      },
      onAfterRender: (_t, _moved, count) => {
        updateRenderHostProbe({
          id: hostId,
          tier: safeTier,
          mode,
          totalRenders: count,
          drawCalls: renderer.info.render.calls,
          triangles: renderer.info.render.triangles,
          memoryGeometries: renderer.info.memory.geometries,
          memoryTextures: renderer.info.memory.textures,
          programs: renderer.info.programs?.length ?? 0,
          trackerTotal: tracker.getTotalCount(),
          isIdle: false,
          contextLost: false,
        });
      },
      onIdleChange: (idle, count) => {
        updateRenderHostProbe({
          id: hostId,
          tier: safeTier,
          mode,
          totalRenders: count,
          drawCalls: renderer.info.render.calls,
          triangles: renderer.info.render.triangles,
          memoryGeometries: renderer.info.memory.geometries,
          memoryTextures: renderer.info.memory.textures,
          programs: renderer.info.programs?.length ?? 0,
          trackerTotal: tracker.getTotalCount(),
          isIdle: idle,
          contextLost: false,
        });
      },
    });
    loopRef.current = loop;

    // Preserve stencil metadata ref even in optimized builds
    void built.stencilSolidCount;

    const detachLoss = attachContextLossHandlers(canvas, {
      onLost: () => {
        setContextLost(true);
        loop.setContextLost(true);
      },
      onRestored: () => {
        setContextLost(false);
        loop.setContextLost(false);
        loop.invalidate(3);
      },
    });

    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver((entries) => {
            const entry = entries[0];
            if (!entry) return;
            const rw = Math.max(160, Math.round(entry.contentRect.width));
            const rh = Math.max(160, Math.round(entry.contentRect.height));
            const updated = computeElevationProjectionFrame(viewMode, metrics, rw / rh, 1);
            frameRef.current = updated;
            camera.left = updated.left;
            camera.right = updated.right;
            camera.top = updated.top;
            camera.bottom = updated.bottom;
            camera.updateProjectionMatrix();
            renderer.setSize(rw, rh, false);
            loop.invalidate(2);
          })
        : null;
    resizeObserver?.observe(container);

    loop.renderNow();

    return () => {
      resizeObserver?.disconnect();
      detachLoss();
      loop.dispose();
      controls.dispose();
      tracker.disposeAll();
      scene.clear();
      renderer.dispose();
      removeRenderHostProbe(hostId);
      cameraRef.current = null;
      controlsRef.current = null;
      loopRef.current = null;
    };
  }, [project, viewMode, mode, qualityPref, isDark, metrics]);

  const applyOrbitDelta = (deltaAzimuthDeg: number, deltaPitchDeg = 0) => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    const loop = loopRef.current;
    if (!cam || !ctrl || !loop) return;
    const offset = cam.position.clone().sub(ctrl.target);
    const spherical = new THREE.Spherical().setFromVector3(offset);
    spherical.theta += THREE.MathUtils.degToRad(deltaAzimuthDeg);
    spherical.phi = Math.max(
      0.1,
      Math.min(Math.PI - 0.1, spherical.phi + THREE.MathUtils.degToRad(deltaPitchDeg))
    );
    offset.setFromSpherical(spherical);
    cam.position.copy(ctrl.target).add(offset);
    ctrl.update();
    loop.invalidate(2);
  };

  const applyZoomFactor = (factor: number) => {
    const cam = cameraRef.current;
    const loop = loopRef.current;
    if (!cam || !loop) return;
    cam.zoom = Math.max(0.5, Math.min(4.5, cam.zoom * factor));
    cam.updateProjectionMatrix();
    loop.invalidate(2);
  };

  const resetCamera = () => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    const loop = loopRef.current;
    const frame = frameRef.current ?? baseFrame;
    if (!cam || !ctrl || !loop) return;
    cam.position.set(...frame.camPos);
    cam.zoom = 1;
    cam.updateProjectionMatrix();
    ctrl.target.set(...frame.camTarget);
    ctrl.update();
    loop.invalidate(3);
  };

  useViewportKeyboard(containerRef, {
    onOrbit: (yawRad, pitchRad) =>
      applyOrbitDelta(THREE.MathUtils.radToDeg(yawRad), THREE.MathUtils.radToDeg(pitchRad)),
    onZoom: (factor) => applyZoomFactor(1 / factor),
    onReset: resetCamera,
  });

  if (fallbackReason) {
    return (
      <div
        role="status"
        className="w-full h-full min-h-[280px] rounded-2xl border border-current/15 bg-current/[0.03] flex flex-col items-center justify-center p-6 text-center gap-2"
      >
        <Box className="w-8 h-8 opacity-60" aria-hidden="true" />
        <p className="text-xs font-semibold">Technical 2D Line Drawing Fallback</p>
        <p className="text-[11px] opacity-70 max-w-md">{fallbackReason}</p>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      role="region"
      tabIndex={0}
      aria-label={`Rendered ${VIEW_LABELS[viewMode]} Orthographic Viewport`}
      aria-describedby={descId}
      data-testid="elevation-3d-canvas"
      className="w-full h-full min-h-[280px] relative rounded-2xl overflow-hidden outline-none vd-focus-ring"
    >
      <p id={descId} className="sr-only">
        Orthographic 3D architectural {VIEW_LABELS[viewMode]} covering {baseFrame.spanMm} mm span by{' '}
        {metrics.totalHeightAboveGlMm} mm height. Use arrow keys to orbit, plus/minus to zoom, or R
        to snap back to orthographic alignment.
      </p>

      <canvas
        ref={canvasRef}
        aria-label={`Rendered ${VIEW_LABELS[viewMode]} Orthographic Canvas`}
        aria-describedby={descId}
        className="w-full h-full block"
      />

      {contextLost && (
        <div
          role="status"
          className="absolute inset-0 z-20 flex items-center justify-center bg-black/60 text-white text-xs font-semibold"
        >
          Restoring WebGL orthographic view…
        </div>
      )}

      <div className="pointer-events-none absolute bottom-3 left-3 z-10 px-2.5 py-1 rounded-full glass-pill text-[10px] font-bold tracking-wider uppercase opacity-80">
        {VIEW_LABELS[viewMode]} • {MODE_LABELS[mode]}
      </div>

      <div
        role="toolbar"
        aria-label="Orthographic elevation camera controls"
        className="absolute bottom-3 right-3 z-10 flex items-center gap-1 p-1 rounded-full glass-pill shadow-sm"
      >
        <button
          type="button"
          onClick={() => applyOrbitDelta(-15)}
          aria-label="Orbit view left"
          title="Orbit left (ArrowLeft)"
          className="p-1.5 rounded-full hover:bg-current/10 cursor-pointer vd-focus-ring"
        >
          <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => applyOrbitDelta(15)}
          aria-label="Orbit view right"
          title="Orbit right (ArrowRight)"
          className="p-1.5 rounded-full hover:bg-current/10 cursor-pointer vd-focus-ring"
        >
          <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => applyZoomFactor(1.18)}
          aria-label="Zoom in orthographic view"
          title="Zoom in (+)"
          className="p-1.5 rounded-full hover:bg-current/10 cursor-pointer vd-focus-ring"
        >
          <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => applyZoomFactor(0.84)}
          aria-label="Zoom out orthographic view"
          title="Zoom out (-)"
          className="p-1.5 rounded-full hover:bg-current/10 cursor-pointer vd-focus-ring"
        >
          <ZoomOut className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={resetCamera}
          aria-label="Reset orthographic alignment"
          title="Reset camera (R)"
          className="p-1.5 rounded-full hover:bg-current/10 cursor-pointer vd-focus-ring"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};
