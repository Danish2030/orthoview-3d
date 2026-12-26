import * as THREE from 'three';
import { applyRendererColorManagement, DEFAULT_EXPOSURE } from './ColorManagement';
import { attachContextLossHandlers } from './ContextLoss';
import {
  recordWebGL2ContextCreated,
  removeRenderHostProbe,
  updateRenderHostProbe,
} from './RenderProbe';

export interface SharedAcademicSubscriber {
  onContextLost: () => void;
  onContextRestored: () => void;
}

export interface SharedBlitRenderOptions {
  targetCanvas: HTMLCanvasElement;
  scene: THREE.Scene;
  camera: THREE.Camera;
  cssWidth: number;
  cssHeight: number;
  dpr: number;
  clearColor?: THREE.ColorRepresentation;
  clearAlpha?: number;
  clippingPlanes?: THREE.Plane[];
  useShadows?: boolean;
  toneMappingExposure?: number;
}

interface SharedPoolState {
  offscreenCanvas: HTMLCanvasElement;
  renderer: THREE.WebGLRenderer;
  maxWidth: number;
  maxHeight: number;
  refCount: number;
  contextLost: boolean;
  totalRenders: number;
  subscribers: Set<SharedAcademicSubscriber>;
  detachContextHandlers: () => void;
}

let sharedPool: SharedPoolState | null = null;

function notifyAllSubscribers(lost: boolean): void {
  if (!sharedPool) return;
  for (const sub of sharedPool.subscribers) {
    if (lost) sub.onContextLost();
    else sub.onContextRestored();
  }
}

function ensurePool(): SharedPoolState | null {
  if (sharedPool) return sharedPool;
  if (typeof document === 'undefined') return null;

  const offscreenCanvas = document.createElement('canvas');
  offscreenCanvas.width = 512;
  offscreenCanvas.height = 512;

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas: offscreenCanvas,
      antialias: true,
      alpha: false,
      stencil: true,
      preserveDrawingBuffer: false,
      powerPreference: 'high-performance',
    });
  } catch {
    return null;
  }

  if (renderer.capabilities?.isWebGL2) {
    recordWebGL2ContextCreated();
  }

  applyRendererColorManagement(renderer, {
    toneMapping: 'aces',
    exposure: DEFAULT_EXPOSURE,
  });
  renderer.setPixelRatio(1);
  renderer.setSize(512, 512, false);
  renderer.localClippingEnabled = true;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const state: SharedPoolState = {
    offscreenCanvas,
    renderer,
    maxWidth: 512,
    maxHeight: 512,
    refCount: 0,
    contextLost: false,
    totalRenders: 0,
    subscribers: new Set(),
    detachContextHandlers: () => {},
  };

  state.detachContextHandlers = attachContextLossHandlers(offscreenCanvas, {
    onLost() {
      state.contextLost = true;
      publishProbe(state);
      notifyAllSubscribers(true);
    },
    onRestored() {
      state.contextLost = false;
      applyRendererColorManagement(state.renderer, {
        toneMapping: 'aces',
        exposure: DEFAULT_EXPOSURE,
      });
      state.renderer.setPixelRatio(1);
      state.renderer.setSize(state.maxWidth, state.maxHeight, false);
      state.renderer.localClippingEnabled = true;
      state.renderer.shadowMap.enabled = true;
      state.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      publishProbe(state);
      notifyAllSubscribers(false);
    },
  });

  sharedPool = state;
  publishProbe(state);
  return sharedPool;
}

function publishProbe(state: SharedPoolState): void {
  updateRenderHostProbe({
    id: 'academic-shared',
    tier: 'shared',
    mode: 'technical',
    totalRenders: state.totalRenders,
    drawCalls: state.renderer.info.render.calls,
    triangles: state.renderer.info.render.triangles,
    memoryGeometries: state.renderer.info.memory.geometries,
    memoryTextures: state.renderer.info.memory.textures,
    programs: state.renderer.info.programs?.length ?? 0,
    trackerTotal: state.refCount,
    isIdle: true,
    contextLost: state.contextLost,
  });
}

/**
 * Shared Academic Studio renderer handle (`S3-02`, `S-3`).
 * Consolidates `Viewport3D` and the 4 `ViewCanvas2D` canvases from 5 WebGL2 contexts
 * down to 1 single shared offscreen WebGLRenderer with `setViewport`/`setScissor` + 2D blit.
 */
export interface SharedAcademicRendererLease {
  readonly isAvailable: boolean;
  readonly isContextLost: () => boolean;
  renderToCanvas2D: (opts: SharedBlitRenderOptions) => boolean;
  release: () => void;
}

export function acquireSharedAcademicRenderer(
  subscriber: SharedAcademicSubscriber
): SharedAcademicRendererLease {
  const pool = ensurePool();
  if (!pool) {
    return {
      isAvailable: false,
      isContextLost: () => true,
      renderToCanvas2D: () => false,
      release: () => {},
    };
  }

  pool.refCount += 1;
  pool.subscribers.add(subscriber);
  let released = false;

  return {
    isAvailable: true,
    isContextLost: () => sharedPool?.contextLost ?? false,
    renderToCanvas2D(opts) {
      if (released || !sharedPool || sharedPool.contextLost) return false;

      const {
        targetCanvas,
        scene,
        camera,
        cssWidth,
        cssHeight,
        dpr,
        clearColor,
        clearAlpha = 1,
        clippingPlanes,
        useShadows = true,
        toneMappingExposure = DEFAULT_EXPOSURE,
      } = opts;

      const safeDpr = Math.max(1, Math.min(dpr || 1, 2));
      const devW = Math.max(1, Math.round(cssWidth * safeDpr));
      const devH = Math.max(1, Math.round(cssHeight * safeDpr));

      if (targetCanvas.width !== devW) targetCanvas.width = devW;
      if (targetCanvas.height !== devH) targetCanvas.height = devH;

      const ctx2d = targetCanvas.getContext('2d');
      if (!ctx2d) return false;

      const maxDim = Math.min(4096, sharedPool.renderer.capabilities.maxTextureSize || 4096);
      const clampedW = Math.min(maxDim, devW);
      const clampedH = Math.min(maxDim, devH);

      if (clampedW > sharedPool.maxWidth || clampedH > sharedPool.maxHeight) {
        sharedPool.maxWidth = Math.max(sharedPool.maxWidth, clampedW);
        sharedPool.maxHeight = Math.max(sharedPool.maxHeight, clampedH);
        sharedPool.renderer.setPixelRatio(1);
        sharedPool.renderer.setSize(sharedPool.maxWidth, sharedPool.maxHeight, false);
      }

      const r = sharedPool.renderer;
      r.toneMappingExposure = toneMappingExposure;
      r.shadowMap.enabled = useShadows;
      r.clippingPlanes = clippingPlanes ?? [];

      if (clearColor !== undefined) {
        r.setClearColor(clearColor, clearAlpha);
      }

      const bufW = sharedPool.offscreenCanvas.width;
      const bufH = sharedPool.offscreenCanvas.height;
      const viewW = Math.min(bufW, clampedW);
      const viewH = Math.min(bufH, clampedH);

      r.setScissorTest(true);
      r.setViewport(0, 0, viewW, viewH);
      r.setScissor(0, 0, viewW, viewH);
      r.clear(true, true, true);
      r.render(scene, camera);
      r.setScissorTest(false);

      // Copy bottom-left WebGL viewport region onto top-left 2D display canvas
      const srcY = Math.max(0, bufH - viewH);
      ctx2d.clearRect(0, 0, targetCanvas.width, targetCanvas.height);
      ctx2d.drawImage(
        sharedPool.offscreenCanvas,
        0,
        srcY,
        viewW,
        viewH,
        0,
        0,
        targetCanvas.width,
        targetCanvas.height
      );

      sharedPool.totalRenders += 1;
      publishProbe(sharedPool);
      return true;
    },
    release() {
      if (released || !sharedPool) return;
      released = true;
      sharedPool.subscribers.delete(subscriber);
      sharedPool.refCount = Math.max(0, sharedPool.refCount - 1);
      if (sharedPool.refCount === 0) {
        sharedPool.detachContextHandlers();
        sharedPool.renderer.dispose();
        sharedPool = null;
        removeRenderHostProbe('academic-shared');
      } else {
        publishProbe(sharedPool);
      }
    },
  };
}

/**
 * Exposes read-only diagnostics on the active Academic shared renderer for unit tests / telemetry.
 */
export function getSharedAcademicRendererDebugState(): {
  active: boolean;
  refCount: number;
  contextLost: boolean;
  totalRenders: number;
} {
  if (!sharedPool) {
    return { active: false, refCount: 0, contextLost: false, totalRenders: 0 };
  }
  return {
    active: true,
    refCount: sharedPool.refCount,
    contextLost: sharedPool.contextLost,
    totalRenders: sharedPool.totalRenders,
  };
}

/**
 * Triggers synthetic `webglcontextlost` / `webglcontextrestored` on the shared offscreen
 * canvas for automated or E2E diagnostics when running `WEBGL_lose_context`.
 */
export function simulateSharedAcademicContextLoss(restoreAfterMs?: number): boolean {
  if (!sharedPool) return false;
  const gl = sharedPool.renderer.getContext();
  const ext = gl?.getExtension('WEBGL_lose_context') as {
    loseContext: () => void;
    restoreContext: () => void;
  } | null;
  if (!ext) return false;
  ext.loseContext();
  if (typeof restoreAfterMs === 'number' && restoreAfterMs >= 0) {
    setTimeout(() => {
      ext.restoreContext();
    }, restoreAfterMs);
  }
  return true;
}
