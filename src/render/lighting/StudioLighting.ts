import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { ResourceTracker } from '../core/ResourceTracker';

export type LightingRenderMode = 'technical' | 'shaded' | 'realistic';

export interface StudioLightingOptions {
  mode: LightingRenderMode;
  isDark: boolean;
  /** Center of illuminated scene on XZ plane in metres. */
  centerX: number;
  centerZ: number;
  /** Approximate horizontal extent of the scene in metres (for directional shadow frustum fit). */
  spanMaxM: number;
  /** Vertical elevation height of highest geometry in metres. */
  heightM?: number;
  shadowsEnabled: boolean;
  shadowMapSize: 1024 | 2048;
}

export interface StudioLightingRig {
  group: THREE.Group;
  keyLight: THREE.DirectionalLight;
  fillLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  ambientLight: THREE.AmbientLight;
  dispose: () => void;
}

const envMapCache = new WeakMap<THREE.WebGLRenderer, THREE.Texture>();

/**
 * Generates or reuses a cached neutral `RoomEnvironment` PMREM texture for a renderer (`S-2`).
 * Disposed automatically if `disposeEnvironmentForRenderer` is called on teardown.
 */
export function acquireStudioEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture | null {
  if (!renderer.capabilities?.isWebGL2 && typeof document === 'undefined') {
    return null;
  }
  const existing = envMapCache.get(renderer);
  if (existing) return existing;

  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const roomEnv = new RoomEnvironment();
    const rt = pmrem.fromScene(roomEnv, 0.04);
    roomEnv.dispose();
    pmrem.dispose();
    envMapCache.set(renderer, rt.texture);
    return rt.texture;
  } catch {
    return null;
  }
}

export function disposeStudioEnvironment(renderer: THREE.WebGLRenderer): void {
  const cached = envMapCache.get(renderer);
  if (cached) {
    cached.dispose();
    envMapCache.delete(renderer);
  }
}

/**
 * Constructs a calibrated daylight / neutral-studio lighting rig in metres (`S-2`, `S-7`).
 * Fits shadow orthographic frustum strictly around the active model footprint so texel
 * density remains sharp for both `0.2 m` Academic solids and `25 m` floor plans.
 */
export function createStudioLighting(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer | null,
  tracker: ResourceTracker,
  opts: StudioLightingOptions
): StudioLightingRig {
  const group = new THREE.Group();
  group.name = 'StudioLightingRig';

  const span = Math.max(0.4, opts.spanMaxM);
  const heightM = Math.max(0.25, opts.heightM ?? Math.max(3.0, span * 0.35));

  // Subtle neutral PMREM reflections for Realistic/Shaded dielectric contrast without washing out Technical
  if (renderer && opts.mode !== 'technical') {
    const envTex = acquireStudioEnvironment(renderer);
    if (envTex) {
      scene.environment = envTex;
      if ('environmentIntensity' in scene) {
        (scene as THREE.Scene & { environmentIntensity?: number }).environmentIntensity =
          opts.mode === 'realistic' ? 0.55 : 0.32;
      }
    }
  } else {
    scene.environment = null;
  }

  const ambientIntensity =
    opts.mode === 'technical'
      ? opts.isDark
        ? 0.58
        : 0.65
      : opts.mode === 'shaded'
        ? opts.isDark
          ? 0.36
          : 0.42
        : opts.isDark
          ? 0.28
          : 0.34;
  const ambientLight = new THREE.AmbientLight(0xffffff, ambientIntensity);
  group.add(ambientLight);

  const hemiSky = opts.isDark ? 0xdbe7f5 : 0xf4f8ff;
  const hemiGround = opts.isDark ? 0x1e2530 : 0xd6cfc2;
  const hemiIntensity = opts.mode === 'technical' ? 0.42 : opts.mode === 'shaded' ? 0.58 : 0.68;
  const hemiLight = new THREE.HemisphereLight(hemiSky, hemiGround, hemiIntensity);
  hemiLight.position.set(opts.centerX, heightM * 2, opts.centerZ);
  group.add(hemiLight);

  const keyIntensity = opts.mode === 'technical' ? 0.62 : opts.mode === 'shaded' ? 1.15 : 1.45;
  const keyColor = opts.mode === 'realistic' ? 0xfff8ed : 0xffffff;
  const keyLight = new THREE.DirectionalLight(keyColor, keyIntensity);
  keyLight.position.set(
    opts.centerX + span * 0.95,
    Math.max(3.0, span * 1.15 + heightM * 0.5),
    opts.centerZ + span * 0.72
  );
  keyLight.target.position.set(opts.centerX, heightM * 0.25, opts.centerZ);

  const enableShadows = opts.shadowsEnabled && opts.mode !== 'technical';
  keyLight.castShadow = enableShadows;
  if (enableShadows) {
    const frustumHalf = Math.max(0.35, span * 0.78);
    keyLight.shadow.mapSize.width = opts.shadowMapSize;
    keyLight.shadow.mapSize.height = opts.shadowMapSize;
    keyLight.shadow.camera.near = Math.max(0.05, span * 0.08);
    keyLight.shadow.camera.far = Math.max(10, span * 4.5 + heightM * 2);
    keyLight.shadow.camera.left = -frustumHalf;
    keyLight.shadow.camera.right = frustumHalf;
    keyLight.shadow.camera.top = frustumHalf;
    keyLight.shadow.camera.bottom = -frustumHalf;
    keyLight.shadow.bias = -0.0004;
    keyLight.shadow.normalBias = Math.min(0.04, Math.max(0.002, span * 0.002));
  }
  group.add(keyLight);
  group.add(keyLight.target);

  const fillLight = new THREE.DirectionalLight(0xddeaff, opts.mode === 'technical' ? 0.28 : 0.36);
  fillLight.position.set(
    opts.centerX - span * 0.85,
    Math.max(2.0, span * 0.65),
    opts.centerZ - span * 0.7
  );
  fillLight.target.position.set(opts.centerX, 0, opts.centerZ);
  group.add(fillLight);
  group.add(fillLight.target);

  scene.add(group);

  const dispose = () => {
    keyLight.shadow.map?.dispose();
    keyLight.dispose();
    fillLight.dispose();
    hemiLight.dispose();
    ambientLight.dispose();
    group.removeFromParent();
    if (renderer && scene.environment && envMapCache.get(renderer) === scene.environment) {
      scene.environment = null;
    }
  };

  tracker.trackDisposable({ dispose });

  return {
    group,
    keyLight,
    fillLight,
    hemiLight,
    ambientLight,
    dispose,
  };
}
