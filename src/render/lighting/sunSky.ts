import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import type { ProSolarConfig } from '../../types/pro';
import type { ResolvedQualityTier } from '../core/QualityManager';
import type { ResourceTracker } from '../core/ResourceTracker';
import { acquireStudioEnvironment } from './StudioLighting';
import {
  computeSolarLightingMood,
  computeSolarPosition,
  resolveSolarInput,
  type SolarLightingMood,
  type SolarPosition,
} from './solar';

export interface SunSkyOptions {
  /** Center of illuminated scene on XZ plane in metres. */
  centerX: number;
  centerZ: number;
  /** Scene horizontal extent in metres used to tightly fit directional shadow frustum (`A12`). */
  spanMaxM: number;
  /** Maximum structure height in metres. */
  heightM: number;
  tier: Exclude<ResolvedQualityTier, 'technical-only'>;
  shadowsEnabled: boolean;
  shadowMapSize: 1024 | 2048;
  solarConfig?: ProSolarConfig;
}

export interface SunSkyRig {
  group: THREE.Group;
  sunLight: THREE.DirectionalLight;
  moonLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  ambientLight: THREE.AmbientLight;
  skyMesh: Sky | null;
  solar: SolarPosition;
  mood: SolarLightingMood;
  dispose: () => void;
}

/**
 * Computes metre-scaled orthographic shadow frustum bounds and bias values tuned
 * to avoid shadow acne and peter-panning across building + site bounds (`S5-02`, `A12`).
 */
export function computeFittedShadowParams(
  spanMaxM: number,
  heightM: number,
  mapSize: number
): {
  frustumHalf: number;
  near: number;
  far: number;
  bias: number;
  normalBias: number;
} {
  const safeSpan = Math.max(4, spanMaxM);
  const safeHeight = Math.max(2.5, heightM);
  const frustumHalf = Math.min(36, Math.max(4.5, safeSpan * 0.72));
  const texelSizeM = (frustumHalf * 2) / Math.max(512, mapSize);
  return {
    frustumHalf,
    near: 0.5,
    far: Math.max(30, safeSpan * 4.5 + safeHeight * 3),
    bias: -0.00035,
    // Keep normalBias proportional to world texel size so walls never detach (peter-panning)
    normalBias: Math.min(0.032, Math.max(0.008, texelSizeM * 1.15)),
  };
}

/**
 * Builds the Stage 5 physical exterior sun + sky rig (`S5-02`, `S5-03`, `A9`).
 * - Medium / High daytime, golden hour, and twilight use Three.js Preetham `Sky`.
 * - Low tier and deep Night use a lightweight background color fallback (zero extra shader pass).
 * - Night sets sun intensity to 0 and activates cool moonlight fill while building windows glow softly.
 * - All geometries, materials, lights, and shadow targets are registered in `ResourceTracker`.
 */
export function createSunSkyRig(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer | null,
  tracker: ResourceTracker,
  opts: SunSkyOptions
): SunSkyRig {
  const group = new THREE.Group();
  group.name = 'SunSkyExteriorRig';

  const solarInput = resolveSolarInput(opts.solarConfig);
  const solar = computeSolarPosition(solarInput);
  const mood = computeSolarLightingMood(solar.elevationDeg);

  // Neutral PMREM reflections scaled by time of day so glass/metals reflect cleanly at zero HDRI cost
  if (renderer) {
    const envTex = acquireStudioEnvironment(renderer);
    if (envTex) {
      scene.environment = envTex;
      if ('environmentIntensity' in scene) {
        (scene as THREE.Scene & { environmentIntensity?: number }).environmentIntensity =
          mood.envIntensity;
      }
    }
  } else {
    scene.environment = null;
  }

  const usePhysicalSky = opts.tier !== 'low' && solar.elevationDeg > -4.5;
  let skyMesh: Sky | null = null;

  if (usePhysicalSky) {
    skyMesh = new Sky();
    skyMesh.name = 'PhysicalSkyDome';
    skyMesh.scale.setScalar(320);

    const uniforms = skyMesh.material.uniforms as Record<string, { value: unknown }>;
    if (uniforms.turbidity) uniforms.turbidity.value = mood.skyTurbidity;
    if (uniforms.rayleigh) uniforms.rayleigh.value = mood.skyRayleigh;
    if (uniforms.mieCoefficient) uniforms.mieCoefficient.value = mood.skyMieCoefficient;
    if (uniforms.mieDirectionalG) uniforms.mieDirectionalG.value = mood.skyMieDirectionalG;

    // Clamp sky sun vector slightly above -0.05 so Preetham horizon never produces black bands
    const skySunVec = new THREE.Vector3(
      solar.direction.x,
      Math.max(-0.04, solar.direction.y),
      solar.direction.z
    ).normalize();
    if (uniforms.sunPosition) {
      (uniforms.sunPosition.value as THREE.Vector3).copy(skySunVec);
    }

    tracker.trackGeometry(skyMesh.geometry);
    tracker.trackMaterial(skyMesh.material);
    group.add(skyMesh);
    scene.background = new THREE.Color(mood.fallbackBackgroundHex);
  } else {
    scene.background = new THREE.Color(mood.fallbackBackgroundHex);
  }

  const ambientLight = new THREE.AmbientLight(0xffffff, mood.ambientIntensity);
  group.add(ambientLight);

  const hemiLight = new THREE.HemisphereLight(
    mood.hemiSkyHex,
    mood.hemiGroundHex,
    mood.hemiIntensity
  );
  hemiLight.position.set(opts.centerX, Math.max(12, opts.heightM * 3), opts.centerZ);
  group.add(hemiLight);

  const sunDistance = Math.max(24, opts.spanMaxM * 1.9);
  const effectiveSunY = Math.max(0.08, solar.direction.y);
  const sunLight = new THREE.DirectionalLight(mood.sunColorHex, mood.sunIntensity);
  sunLight.name = 'NoaaSunLight';
  sunLight.position.set(
    opts.centerX + solar.direction.x * sunDistance,
    effectiveSunY * sunDistance,
    opts.centerZ + solar.direction.z * sunDistance
  );
  sunLight.target.position.set(opts.centerX, opts.heightM * 0.25, opts.centerZ);

  const sunCastsShadow = opts.shadowsEnabled && mood.sunIntensity > 0.05;
  sunLight.castShadow = sunCastsShadow;
  if (sunCastsShadow) {
    const shadowParams = computeFittedShadowParams(opts.spanMaxM, opts.heightM, opts.shadowMapSize);
    sunLight.shadow.mapSize.width = opts.shadowMapSize;
    sunLight.shadow.mapSize.height = opts.shadowMapSize;
    sunLight.shadow.camera.near = shadowParams.near;
    sunLight.shadow.camera.far = shadowParams.far;
    sunLight.shadow.camera.left = -shadowParams.frustumHalf;
    sunLight.shadow.camera.right = shadowParams.frustumHalf;
    sunLight.shadow.camera.top = shadowParams.frustumHalf;
    sunLight.shadow.camera.bottom = -shadowParams.frustumHalf;
    sunLight.shadow.bias = shadowParams.bias;
    sunLight.shadow.normalBias = shadowParams.normalBias;
    sunLight.shadow.camera.updateProjectionMatrix();
  }
  group.add(sunLight);
  group.add(sunLight.target);

  // Opposite-azimuth cool moonlight / sky bounce fill
  const moonLight = new THREE.DirectionalLight(mood.moonColorHex, mood.moonIntensity);
  moonLight.name = 'NightMoonFillLight';
  moonLight.position.set(
    opts.centerX - solar.direction.x * sunDistance * 0.7 + sunDistance * 0.25,
    sunDistance * 0.65,
    opts.centerZ - solar.direction.z * sunDistance * 0.7 - sunDistance * 0.25
  );
  moonLight.target.position.set(opts.centerX, 0, opts.centerZ);
  moonLight.castShadow = false;
  group.add(moonLight);
  group.add(moonLight.target);

  scene.add(group);

  const dispose = () => {
    sunLight.shadow.map?.dispose();
    sunLight.dispose();
    moonLight.dispose();
    hemiLight.dispose();
    ambientLight.dispose();
    group.removeFromParent();
    if (renderer && scene.environment) {
      scene.environment = null;
    }
  };
  tracker.trackDisposable({ dispose });

  return {
    group,
    sunLight,
    moonLight,
    hemiLight,
    ambientLight,
    skyMesh,
    solar,
    mood,
    dispose,
  };
}
