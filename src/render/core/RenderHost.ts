import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { RenderQualityPref } from '../../utils/workspaceSettings';
import {
  applyRendererColorManagement,
  DEFAULT_EXPOSURE,
  DEFAULT_TONE_MAPPING_PRESET,
  type ToneMappingPreset,
} from './ColorManagement';
import { attachContextLossHandlers } from './ContextLoss';
import { probeWebGLCapabilities, resolveQualityConfig, type QualityConfig } from './QualityManager';
import { createStage3RenderLoop, type Stage3RenderLoopHandle } from './RenderLoop';
import {
  recordWebGL2ContextCreated,
  registerProbeToneMappingHandler,
  removeRenderHostProbe,
  updateRenderHostProbe,
} from './RenderProbe';
import { ResourceTracker } from './ResourceTracker';
import { disposeStudioEnvironment } from '../lighting/StudioLighting';
import { createPostPipeline, type PostPipelineHandle } from '../post/PostPipeline';

export type RenderMode = 'technical' | 'shaded' | 'realistic';

export interface RenderHostBuildContext {
  scene: THREE.Scene;
  renderer: THREE.WebGLRenderer;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  tracker: ResourceTracker;
  quality: QualityConfig;
  mode: RenderMode;
}

export interface RenderHostOptions {
  id: string;
  container: HTMLElement;
  canvas: HTMLCanvasElement;
  qualityPref: RenderQualityPref;
  mode: RenderMode;
  toneMapping?: ToneMappingPreset;
  exposure?: number;
  fov?: number;
  near?: number;
  far?: number;
  onBeforeRender?: (time: number) => boolean;
  onAfterRender?: (time: number, cameraMoved: boolean, renderCount: number) => void;
  onContextLossChange?: (lost: boolean) => void;
  onWebGLFallback?: (reason: string) => void;
}

export interface PhotoModeUpdate {
  exposure?: number;
  fov?: number;
  bokehEnabled?: boolean;
  focusDistanceM?: number;
  aperture?: number;
}

export interface RenderHostHandle {
  readonly scene: THREE.Scene;
  readonly renderer: THREE.WebGLRenderer | null;
  readonly canvas: HTMLCanvasElement;
  readonly camera: THREE.PerspectiveCamera;
  readonly controls: OrbitControls;
  readonly quality: QualityConfig;
  readonly loop: Stage3RenderLoopHandle;
  /** Runs `builder` cleanly under a fresh scene-scoped `ResourceTracker`, freeing prior assets (`S-6`). */
  rebuildScene: (builder: (ctx: RenderHostBuildContext) => void) => void;
  updateQualityAndMode: (qualityPref: RenderQualityPref, mode: RenderMode) => void;
  setToneMapping: (preset: ToneMappingPreset, exposure?: number) => void;
  setPhotoOptions: (photo: PhotoModeUpdate) => void;
  setCameraPose: (pos: [number, number, number], target: [number, number, number]) => void;
  getCameraPose: () => { pos: [number, number, number]; target: [number, number, number] };
  invalidate: (settleFrames?: number) => void;
  renderNow: () => void;
  dispose: () => void;
}

/**
 * Managed WebGL2 render host (`S3-01`, `S-4`, `S-6`, `A7`, `A8`, `A15`).
 *
 * Binds renderer lifecycle, color management, capability-probed post-processing,
 * scale-normalized idle loop, strict resource disposal, context loss handlers,
 * ResizeObserver synchronization, and `VITE_E2E` render probe telemetry.
 */
export function createRenderHost(opts: RenderHostOptions): RenderHostHandle {
  const {
    id,
    container,
    canvas,
    qualityPref,
    mode: initialMode,
    toneMapping = DEFAULT_TONE_MAPPING_PRESET,
    exposure = DEFAULT_EXPOSURE,
    fov = 45,
    near = 0.05,
    far = 500,
    onBeforeRender,
    onAfterRender,
    onContextLossChange,
    onWebGLFallback,
  } = opts;

  let currentMode: RenderMode = initialMode;
  let currentQualityPref: RenderQualityPref = qualityPref;
  let disposed = false;

  const initW = Math.max(1, Math.round(container.clientWidth || 640));
  const initH = Math.max(1, Math.round(container.clientHeight || 420));

  const caps = probeWebGLCapabilities();
  let quality = resolveQualityConfig(qualityPref, caps);

  let renderer: THREE.WebGLRenderer | null = null;
  if (!quality.technicalOnlyFallback) {
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: quality.antialiasDirect,
        alpha: false,
        powerPreference: 'high-performance',
      });
      const actualCaps = probeWebGLCapabilities(renderer);
      if (!actualCaps.webgl2Supported) {
        renderer.dispose();
        renderer = null;
        quality = resolveQualityConfig(qualityPref, actualCaps);
      } else {
        recordWebGL2ContextCreated();
        quality = resolveQualityConfig(qualityPref, actualCaps);
      }
    } catch {
      renderer = null;
      quality = resolveQualityConfig(qualityPref, {
        ...caps,
        webgl2Supported: false,
      });
    }
  }

  if (!renderer || quality.technicalOnlyFallback) {
    onWebGLFallback?.(
      quality.fallbackReason ??
        'WebGL2 is unavailable on this browser or GPU; using 2D Technical view.'
    );
  }

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(fov, initW / initH, near, far);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;

  const sceneTracker = new ResourceTracker();
  let pipeline: PostPipelineHandle | null = null;
  let bokehEnabled = false;
  let bokehFocusM = 12;
  let bokehAperture = 0.0025;
  let currentExposure = exposure;

  const getPixelRatio = () =>
    Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, quality.dprCap);

  const configureRenderer = () => {
    if (!renderer) return;
    const dpr = getPixelRatio();
    applyRendererColorManagement(renderer, { toneMapping, exposure: currentExposure });
    renderer.setPixelRatio(dpr);
    const w = Math.max(1, Math.round(container.clientWidth || initW));
    const h = Math.max(1, Math.round(container.clientHeight || initH));
    renderer.setSize(w, h, false);
    renderer.shadowMap.enabled = quality.shadowsEnabled && currentMode !== 'technical';
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  };

  const rebuildPipeline = () => {
    if (pipeline) {
      pipeline.dispose();
      pipeline = null;
    }
    if (!renderer) return;
    const w = Math.max(1, Math.round(container.clientWidth || initW));
    const h = Math.max(1, Math.round(container.clientHeight || initH));
    pipeline = createPostPipeline({
      renderer,
      scene,
      camera,
      width: w,
      height: h,
      pixelRatio: getPixelRatio(),
      quality,
      mode: currentMode,
      bokeh: {
        enabled: bokehEnabled,
        focus: bokehFocusM,
        aperture: bokehAperture,
      },
    });
  };

  configureRenderer();
  rebuildPipeline();

  let contextLost = false;

  const publishProbe = (renderCount: number, isIdle: boolean) => {
    updateRenderHostProbe({
      id,
      tier: quality.tier,
      mode: currentMode,
      totalRenders: renderCount,
      drawCalls: renderer?.info.render.calls ?? 0,
      triangles: renderer?.info.render.triangles ?? 0,
      memoryGeometries: renderer?.info.memory.geometries ?? 0,
      memoryTextures: renderer?.info.memory.textures ?? 0,
      programs: renderer?.info.programs?.length ?? 0,
      trackerTotal: sceneTracker.getTotalCount(),
      isIdle,
      contextLost,
    });
  };

  const loop = createStage3RenderLoop({
    container,
    canvas,
    controls,
    camera,
    onBeforeRender,
    onRender() {
      if (!renderer || contextLost || disposed) return;
      if (pipeline) {
        pipeline.render();
      } else {
        renderer.render(scene, camera);
      }
    },
    onAfterRender(time, cameraMoved, renderCount) {
      publishProbe(renderCount, loop.isIdle());
      onAfterRender?.(time, cameraMoved, renderCount);
    },
    onIdleChange(isIdle, renderCount) {
      publishProbe(renderCount, isIdle);
    },
    isContextLost: () => contextLost,
  });

  const detachContextHandlers = renderer
    ? attachContextLossHandlers(canvas, {
        onLost() {
          contextLost = true;
          loop.setContextLost(true);
          onContextLossChange?.(true);
          publishProbe(loop.getRenderCount(), true);
        },
        onRestored() {
          contextLost = false;
          loop.setContextLost(false);
          configureRenderer();
          rebuildPipeline();
          onContextLossChange?.(false);
          loop.invalidate(2);
        },
      })
    : () => {};

  let lastWidth = initW;
  let lastHeight = initH;
  let resizeObserver: ResizeObserver | null = null;
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => {
      if (disposed) return;
      const w = Math.max(1, Math.round(container.clientWidth));
      const h = Math.max(1, Math.round(container.clientHeight));
      if (w < 2 || h < 2 || (w === lastWidth && h === lastHeight)) return;
      lastWidth = w;
      lastHeight = h;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      if (renderer) {
        const dpr = getPixelRatio();
        renderer.setPixelRatio(dpr);
        renderer.setSize(w, h, false);
        pipeline?.setSize(w, h, dpr);
      }
      loop.invalidate(2);
    });
    resizeObserver.observe(container);
  }

  registerProbeToneMappingHandler(id, (preset) => {
    if (!renderer || disposed) return;
    applyRendererColorManagement(renderer, {
      toneMapping: preset,
      exposure: renderer.toneMappingExposure,
    });
    loop.renderNow();
  });

  publishProbe(0, loop.isIdle());

  return {
    scene,
    renderer,
    canvas,
    camera,
    controls,
    get quality() {
      return quality;
    },
    loop,
    rebuildScene(builder) {
      if (disposed) return;
      sceneTracker.disposeAll();
      scene.clear();
      if (!renderer) {
        publishProbe(loop.getRenderCount(), true);
        return;
      }
      builder({
        scene,
        renderer,
        camera,
        controls,
        tracker: sceneTracker,
        quality,
        mode: currentMode,
      });
      // Scope directional depth material per scene build (`S-6`): avoids three@0.160.0 WebGLShadowMap's
      // shared `_depthMaterial` singleton retaining a stale `.map` uniform across textured->untextured switches.
      let sharedDepthMat: THREE.MeshDepthMaterial | null = null;
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh && obj.castShadow && !obj.customDepthMaterial) {
          if (!sharedDepthMat) {
            sharedDepthMat = sceneTracker.trackMaterial(
              new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking })
            );
          }
          obj.customDepthMaterial = sharedDepthMat;
        }
      });
      loop.invalidate(2);
    },
    updateQualityAndMode(nextQualityPref, nextMode) {
      if (disposed) return;
      currentQualityPref = nextQualityPref;
      currentMode = nextMode;
      const latestCaps = probeWebGLCapabilities(renderer);
      quality = resolveQualityConfig(currentQualityPref, latestCaps);
      if (renderer) {
        configureRenderer();
        rebuildPipeline();
      }
      loop.invalidate(2);
    },
    setToneMapping(preset, nextExposure) {
      if (!renderer || disposed) return;
      if (nextExposure !== undefined) currentExposure = nextExposure;
      applyRendererColorManagement(renderer, {
        toneMapping: preset,
        exposure: currentExposure,
      });
      loop.invalidate(1);
    },
    setPhotoOptions(photo) {
      if (disposed) return;
      let needsPipelineRebuild = false;
      if (photo.exposure !== undefined) {
        currentExposure = Math.max(0.2, Math.min(2.5, photo.exposure));
        if (renderer) {
          renderer.toneMappingExposure = currentExposure;
        }
      }
      if (photo.fov !== undefined) {
        const clampedFov = Math.max(18, Math.min(85, photo.fov));
        if (Math.abs(camera.fov - clampedFov) > 0.05) {
          camera.fov = clampedFov;
          camera.updateProjectionMatrix();
        }
      }
      if (photo.focusDistanceM !== undefined) {
        bokehFocusM = Math.max(1, Math.min(80, photo.focusDistanceM));
      }
      if (photo.aperture !== undefined) {
        bokehAperture = Math.max(0.0001, Math.min(0.02, photo.aperture));
      }
      if (photo.bokehEnabled !== undefined && photo.bokehEnabled !== bokehEnabled) {
        bokehEnabled = photo.bokehEnabled;
        needsPipelineRebuild = true;
      }
      if (needsPipelineRebuild) {
        rebuildPipeline();
      } else {
        pipeline?.setBokehParams(bokehFocusM, bokehAperture);
      }
      loop.invalidate(2);
    },
    setCameraPose(pos, target) {
      if (disposed) return;
      camera.position.set(pos[0], pos[1], pos[2]);
      controls.target.set(target[0], target[1], target[2]);
      camera.updateProjectionMatrix();
      controls.update();
      loop.invalidate(2);
    },
    getCameraPose() {
      return {
        pos: [
          Number(camera.position.x.toFixed(3)),
          Number(camera.position.y.toFixed(3)),
          Number(camera.position.z.toFixed(3)),
        ],
        target: [
          Number(controls.target.x.toFixed(3)),
          Number(controls.target.y.toFixed(3)),
          Number(controls.target.z.toFixed(3)),
        ],
      };
    },
    invalidate(settleFrames = 2) {
      loop.invalidate(settleFrames);
    },
    renderNow() {
      loop.renderNow();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      resizeObserver?.disconnect();
      detachContextHandlers();
      loop.dispose();
      pipeline?.dispose();
      pipeline = null;
      sceneTracker.disposeAll();
      scene.clear();
      controls.dispose();
      if (renderer) {
        disposeStudioEnvironment(renderer);
        renderer.dispose();
      }
      registerProbeToneMappingHandler(id, null);
      removeRenderHostProbe(id);
    },
  };
}
