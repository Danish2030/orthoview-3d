import * as THREE from 'three';
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

/**
 * Recursively disposes Three.js geometries, materials, and helper resources inside a Scene or Group.
 * Pass `skipGeometries` to protect shared caller-owned BufferGeometry instances (e.g. solid geometry props).
 */
export function disposeObject3D(
  root: THREE.Object3D,
  skipGeometries?: ReadonlySet<THREE.BufferGeometry>
): void {
  root.traverse((obj) => {
    const helper = obj as THREE.Object3D & {
      geometry?: THREE.BufferGeometry;
      material?: THREE.Material | THREE.Material[];
      dispose?: () => void;
    };

    if (helper.geometry && (!skipGeometries || !skipGeometries.has(helper.geometry))) {
      helper.geometry.dispose();
    }

    if (helper.material) {
      if (Array.isArray(helper.material)) {
        helper.material.forEach(disposeMaterial);
      } else {
        disposeMaterial(helper.material);
      }
    }

    // Helpers like ArrowHelper / GridHelper / AxesHelper in newer Three.js expose .dispose()
    if (obj !== root && typeof helper.dispose === 'function' && !(obj as THREE.Mesh).isMesh) {
      helper.dispose();
    }
  });
}

function disposeMaterial(mat: THREE.Material): void {
  const withMaps = mat as THREE.MeshStandardMaterial;
  const maps = [
    withMaps.map,
    withMaps.alphaMap,
    withMaps.aoMap,
    withMaps.bumpMap,
    withMaps.emissiveMap,
    withMaps.envMap,
    withMaps.lightMap,
    withMaps.metalnessMap,
    withMaps.normalMap,
    withMaps.roughnessMap,
  ];
  for (const tex of maps) {
    tex?.dispose();
  }
  mat.dispose();
}

export interface OnDemandLoopOptions {
  container: HTMLElement;
  canvas: HTMLCanvasElement;
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.Camera;
  controls: OrbitControls;
  /** Optional per-frame callback executed before render; return true to keep requesting frames. */
  onBeforeRender?: (time: number) => boolean;
  /** Optional post-render hook (e.g. syncing ViewCube matrix when camera moved). */
  onAfterRender?: (time: number, cameraMoved: boolean) => void;
  /** Optional WebGL context loss/restore callback. */
  onContextChange?: (lost: boolean) => void;
}

export interface OnDemandLoopHandle {
  /** Schedule a rendered frame (safe to call redundantly; coalesces to one rAF). */
  invalidate: (settleFrames?: number) => void;
  /** Render synchronously (e.g. immediately after resize) and stop if idle. */
  renderNow: () => void;
  /** Clean up all listeners, observer, and pending animation frames. */
  dispose: () => void;
}

/**
 * Coordinates render-on-demand WebGL frames with OrbitControls damping,
 * ResizeObserver, document visibility, IntersectionObserver viewport visibility,
 * and WebGL context loss handling. Eliminates idle GPU 60fps loops.
 */
export function createOnDemandLoop(opts: OnDemandLoopOptions): OnDemandLoopHandle {
  const {
    container,
    canvas,
    renderer,
    scene,
    camera,
    controls,
    onBeforeRender,
    onAfterRender,
    onContextChange,
  } = opts;

  let rafId: number | null = null;
  let disposed = false;
  let contextLost = false;
  let isDocVisible = typeof document !== 'undefined' ? !document.hidden : true;
  let isIntersecting = true;
  let inControlsUpdate = false;
  let settleFramesRemaining = 2; // Initial settle render
  let pendingRenderWhilePaused = false;

  const prevCamPos = camera.position.clone();
  const prevTarget = controls.target.clone();

  const canRender = () => !disposed && !contextLost && isDocVisible && isIntersecting;

  const schedule = () => {
    if (!canRender()) {
      pendingRenderWhilePaused = true;
      return;
    }
    if (rafId !== null) return;
    rafId = requestAnimationFrame(tick);
  };

  const renderFrame = (time: number): boolean => {
    if (disposed || contextLost) return false;

    const wantsContinuous = onBeforeRender ? onBeforeRender(time) : false;

    prevCamPos.copy(camera.position);
    prevTarget.copy(controls.target);

    inControlsUpdate = true;
    controls.update();
    inControlsUpdate = false;

    const cameraMoved =
      prevCamPos.distanceToSquared(camera.position) > 1e-7 ||
      prevTarget.distanceToSquared(controls.target) > 1e-7;

    renderer.render(scene, camera);
    onAfterRender?.(time, cameraMoved || settleFramesRemaining > 0);

    if (settleFramesRemaining > 0) {
      settleFramesRemaining -= 1;
    }

    return Boolean(wantsContinuous || cameraMoved || settleFramesRemaining > 0);
  };

  const tick = (time: number) => {
    rafId = null;
    if (!canRender()) {
      pendingRenderWhilePaused = true;
      return;
    }
    const keepGoing = renderFrame(time);
    if (keepGoing) {
      schedule();
    }
  };

  const invalidate = (settleFrames = 1) => {
    if (disposed) return;
    settleFramesRemaining = Math.max(settleFramesRemaining, settleFrames);
    schedule();
  };

  const renderNow = () => {
    if (!canRender()) {
      pendingRenderWhilePaused = true;
      return;
    }
    renderFrame(performance.now());
  };

  const handleControlStart = () => {
    invalidate(30);
  };

  const handleControlEnd = () => {
    invalidate(45);
  };

  const handleControlChange = () => {
    if (inControlsUpdate) return;
    invalidate(45);
  };

  const handleVisibilityChange = () => {
    isDocVisible = !document.hidden;
    if (isDocVisible && isIntersecting && pendingRenderWhilePaused) {
      pendingRenderWhilePaused = false;
      schedule();
    } else if (!isDocVisible && rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
      pendingRenderWhilePaused = true;
    }
  };

  const handleContextLost = (e: Event) => {
    e.preventDefault();
    contextLost = true;
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    onContextChange?.(true);
  };

  const handleContextRestored = () => {
    contextLost = false;
    onContextChange?.(false);
    invalidate(2);
  };

  controls.addEventListener('start', handleControlStart);
  controls.addEventListener('end', handleControlEnd);
  controls.addEventListener('change', handleControlChange);
  document.addEventListener('visibilitychange', handleVisibilityChange);
  canvas.addEventListener('webglcontextlost', handleContextLost, false);
  canvas.addEventListener('webglcontextrestored', handleContextRestored, false);

  let intersectionObserver: IntersectionObserver | null = null;
  if (typeof IntersectionObserver !== 'undefined') {
    intersectionObserver = new IntersectionObserver(
      (entries) => {
        const entry = entries[entries.length - 1];
        if (!entry) return;
        isIntersecting = entry.isIntersecting;
        if (isIntersecting && isDocVisible) {
          if (pendingRenderWhilePaused) {
            pendingRenderWhilePaused = false;
            schedule();
          }
        } else if (!isIntersecting && rafId !== null) {
          cancelAnimationFrame(rafId);
          rafId = null;
          pendingRenderWhilePaused = true;
        }
      },
      { threshold: 0.01 }
    );
    intersectionObserver.observe(container);
  }

  // Trigger initial render
  schedule();

  return {
    invalidate,
    renderNow,
    dispose: () => {
      disposed = true;
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      controls.removeEventListener('start', handleControlStart);
      controls.removeEventListener('end', handleControlEnd);
      controls.removeEventListener('change', handleControlChange);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);
      intersectionObserver?.disconnect();
    },
  };
}
