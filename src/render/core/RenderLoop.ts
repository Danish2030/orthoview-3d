import * as THREE from 'three';
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

const REL_POS_EPSILON = 1e-4;
const FORWARD_DOT_EPSILON = 1e-6;
const MAX_DAMPING_COAST_FRAMES = 28;
const MAX_DAMPING_COAST_MS = 450;

export interface Stage3RenderLoopOptions {
  container: HTMLElement;
  canvas: HTMLCanvasElement;
  controls: OrbitControls;
  camera: THREE.Camera;
  /** Performs the actual frame render (direct renderer or composer). */
  onRender: () => void;
  /** Optional per-frame hook before render; returning true requests another frame cleanly. */
  onBeforeRender?: (time: number) => boolean;
  /** Optional post-render hook receiving camera movement flag and cumulative render count. */
  onAfterRender?: (time: number, cameraMoved: boolean, renderCount: number) => void;
  /** Optional idle transition callback (`false` immediately on invalidation, `true` on settle). */
  onIdleChange?: (isIdle: boolean, renderCount: number) => void;
  /** Optional externally managed lost state reader. */
  isContextLost?: () => boolean;
}

export interface Stage3RenderLoopHandle {
  invalidate: (settleFrames?: number) => void;
  renderNow: () => void;
  getRenderCount: () => number;
  isIdle: () => boolean;
  setContextLost: (lost: boolean) => void;
  dispose: () => void;
}

/**
 * Pure scale-normalized convergence predicate (`S-4`).
 * Normalizes displacement against orbital target radius so convergence timing is
 * identical across small (`0.15 m`) Academic solids and multi-room (`25 m`) buildings.
 */
export function hasCameraConverged(
  prevPos: THREE.Vector3,
  curPos: THREE.Vector3,
  prevTarget: THREE.Vector3,
  curTarget: THREE.Vector3,
  prevForward: THREE.Vector3,
  curForward: THREE.Vector3
): boolean {
  const orbitDist = Math.max(0.05, curPos.distanceTo(curTarget));
  const relPosDelta = prevPos.distanceTo(curPos) / orbitDist;
  const relTargetDelta = prevTarget.distanceTo(curTarget) / orbitDist;
  const dot = Math.max(-1, Math.min(1, prevForward.dot(curForward)));
  const angularDelta = 1 - dot;
  return (
    relPosDelta <= REL_POS_EPSILON &&
    relTargetDelta <= REL_POS_EPSILON &&
    angularDelta <= FORWARD_DOT_EPSILON
  );
}

/**
 * Scale-normalized on-demand render loop (`S-4`).
 * Eliminates the perpetual `1e-7` OrbitControls damping tail so `0` idle frames
 * execute in the `1 s` window after control release + damping settle.
 */
export function createStage3RenderLoop(opts: Stage3RenderLoopOptions): Stage3RenderLoopHandle {
  const {
    container,
    controls,
    camera,
    onRender,
    onBeforeRender,
    onAfterRender,
    onIdleChange,
    isContextLost,
  } = opts;

  let rafId: number | null = null;
  let disposed = false;
  let lost = false;
  let isDocVisible = typeof document !== 'undefined' ? !document.hidden : true;
  let isIntersecting = true;
  let inControlsUpdate = false;
  let settleFramesRemaining = 2;
  let settleDeadlineMs = 0;
  let settledConsecutiveTicks = 0;
  let isDragging = false;
  let pendingRenderWhilePaused = false;
  let renderCount = 0;

  const prevCamPos = camera.position.clone();
  const prevTarget = controls.target.clone();
  const prevForward = new THREE.Vector3();
  const curForward = new THREE.Vector3();
  camera.getWorldDirection(prevForward);

  const canRender = () =>
    !disposed && !lost && !(isContextLost?.() ?? false) && isDocVisible && isIntersecting;

  const cancelScheduled = () => {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  };

  const schedule = () => {
    if (!canRender()) {
      pendingRenderWhilePaused = true;
      return;
    }
    if (rafId !== null) return;
    rafId = requestAnimationFrame(tick);
  };

  const renderFrame = (time: number): boolean => {
    if (disposed || lost || (isContextLost?.() ?? false)) return false;

    const wantsContinuous = onBeforeRender ? onBeforeRender(time) : false;

    prevCamPos.copy(camera.position);
    prevTarget.copy(controls.target);
    camera.getWorldDirection(prevForward);

    inControlsUpdate = true;
    controls.update();
    inControlsUpdate = false;

    camera.getWorldDirection(curForward);
    const converged = hasCameraConverged(
      prevCamPos,
      camera.position,
      prevTarget,
      controls.target,
      prevForward,
      curForward
    );

    onRender();
    renderCount += 1;

    let keepGoing: boolean;
    if (wantsContinuous || isDragging) {
      settledConsecutiveTicks = 0;
      keepGoing = true;
    } else {
      if (converged) {
        settledConsecutiveTicks += 1;
      } else {
        settledConsecutiveTicks = 0;
      }

      if (settleFramesRemaining > 0) {
        settleFramesRemaining -= 1;
      }

      if (settledConsecutiveTicks >= 2 && settleFramesRemaining === 0) {
        keepGoing = false;
      } else if (settleDeadlineMs > 0 && time >= settleDeadlineMs) {
        settleFramesRemaining = 0;
        keepGoing = false;
      } else {
        keepGoing = !converged || settleFramesRemaining > 0;
      }
    }

    onAfterRender?.(time, !converged || keepGoing, renderCount);
    if (!keepGoing) {
      onIdleChange?.(true, renderCount);
    }
    return keepGoing;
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

  const invalidate = (frames = 1) => {
    if (disposed) return;
    settledConsecutiveTicks = 0;
    settleFramesRemaining = Math.max(
      settleFramesRemaining,
      Math.min(MAX_DAMPING_COAST_FRAMES, frames)
    );
    settleDeadlineMs = performance.now() + MAX_DAMPING_COAST_MS;
    onIdleChange?.(false, renderCount);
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
    isDragging = true;
    invalidate(4);
  };

  const handleControlEnd = () => {
    isDragging = false;
    const reduced =
      typeof document !== 'undefined' && document.documentElement.dataset.motion === 'reduce';
    invalidate(reduced || !controls.enableDamping ? 1 : 12);
  };

  const handleControlChange = () => {
    if (inControlsUpdate) return;
    invalidate(isDragging ? 2 : 8);
  };

  const handleVisibilityChange = () => {
    isDocVisible = !document.hidden;
    if (isDocVisible && isIntersecting && pendingRenderWhilePaused) {
      pendingRenderWhilePaused = false;
      schedule();
    } else if (!isDocVisible) {
      cancelScheduled();
      pendingRenderWhilePaused = true;
    }
  };

  controls.addEventListener('start', handleControlStart);
  controls.addEventListener('end', handleControlEnd);
  controls.addEventListener('change', handleControlChange);
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', handleVisibilityChange);
  }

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
        } else if (!isIntersecting) {
          cancelScheduled();
          pendingRenderWhilePaused = true;
        }
      },
      { threshold: 0.01 }
    );
    intersectionObserver.observe(container);
  }

  invalidate(2);

  return {
    invalidate,
    renderNow,
    getRenderCount: () => renderCount,
    isIdle: () => rafId === null && settleFramesRemaining === 0 && !isDragging,
    setContextLost: (nextLost: boolean) => {
      lost = nextLost;
      if (nextLost) {
        cancelScheduled();
      } else {
        invalidate(2);
      }
    },
    dispose: () => {
      disposed = true;
      cancelScheduled();
      controls.removeEventListener('start', handleControlStart);
      controls.removeEventListener('end', handleControlEnd);
      controls.removeEventListener('change', handleControlChange);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
      intersectionObserver?.disconnect();
    },
  };
}
