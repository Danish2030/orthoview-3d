import * as THREE from 'three';
import type { RenderQualityPref } from '../../utils/workspaceSettings';

export type ResolvedQualityTier = 'low' | 'medium' | 'high' | 'technical-only';

export interface WebGLCapabilitiesProbe {
  webgl2Supported: boolean;
  supportsFloatColorBuffer: boolean;
  maxTextureSize: number;
  isMobileViewport: boolean;
  deviceMemoryGb: number | null;
  hardwareConcurrency: number | null;
}

export interface QualityConfig {
  tier: ResolvedQualityTier;
  dprCap: number;
  /** Direct hardware MSAA (true on direct-to-screen Low tier only per `A8`). */
  antialiasDirect: boolean;
  /** Enables EffectComposer post pipeline on Medium/High tiers. */
  useComposer: boolean;
  /** Screen-space SMAA inside EffectComposer (`A8`). */
  useSmaa: boolean;
  /** Ground-truth AO (`SafeGTAOPass`, `High` tier only in Stage 3 per `S-6`). */
  useGtao: boolean;
  /** HDR Bloom (`threshold > 1.0`) — strictly off in daylight Stage 3 scenes (`A9`). */
  useBloom: boolean;
  shadowsEnabled: boolean;
  shadowMapSize: 1024 | 2048;
  renderTargetType: THREE.TextureDataType;
  textureAnisotropy: number;
  technicalOnlyFallback: boolean;
  fallbackReason?: string;
}

/**
 * Safely probes browser WebGL2, float FBO extension (`EXT_color_buffer_float`), and device hardware (`A15`).
 */
export function probeWebGLCapabilities(
  rendererOrGl?: THREE.WebGLRenderer | WebGL2RenderingContext | null
): WebGLCapabilitiesProbe {
  const isMobileViewport = typeof window !== 'undefined' ? window.innerWidth <= 768 : false;
  const nav =
    typeof navigator !== 'undefined' ? (navigator as Navigator & { deviceMemory?: number }) : null;
  const deviceMemoryGb =
    nav && typeof nav.deviceMemory === 'number' && Number.isFinite(nav.deviceMemory)
      ? nav.deviceMemory
      : null;
  const hardwareConcurrency =
    nav && typeof nav.hardwareConcurrency === 'number' && Number.isFinite(nav.hardwareConcurrency)
      ? nav.hardwareConcurrency
      : null;

  let gl: WebGL2RenderingContext | WebGLRenderingContext | null = null;
  let webgl2Supported = false;

  try {
    if (rendererOrGl) {
      if ('capabilities' in rendererOrGl) {
        webgl2Supported = Boolean(rendererOrGl.capabilities?.isWebGL2);
        gl = rendererOrGl.getContext();
      } else {
        gl = rendererOrGl;
        webgl2Supported =
          typeof WebGL2RenderingContext !== 'undefined' &&
          rendererOrGl instanceof WebGL2RenderingContext;
      }
    } else if (typeof document !== 'undefined') {
      const testCanvas = document.createElement('canvas');
      const testGl = testCanvas.getContext('webgl2');
      if (testGl) {
        gl = testGl;
        webgl2Supported = true;
      }
    }
  } catch {
    webgl2Supported = false;
    gl = null;
  }

  let supportsFloatColorBuffer = false;
  let maxTextureSize = 2048;

  if (gl && webgl2Supported) {
    try {
      supportsFloatColorBuffer = Boolean(gl.getExtension('EXT_color_buffer_float'));
      const rawMax = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
      if (typeof rawMax === 'number' && Number.isFinite(rawMax) && rawMax > 0) {
        maxTextureSize = rawMax;
      }
    } catch {
      supportsFloatColorBuffer = false;
    }
  }

  return {
    webgl2Supported,
    supportsFloatColorBuffer,
    maxTextureSize,
    isMobileViewport,
    deviceMemoryGb,
    hardwareConcurrency,
  };
}

/**
 * Pure deterministic tier resolver mapping user preference + hardware capabilities
 * into concrete renderer settings (`A8`, `A9`, `A15`).
 */
export function resolveQualityConfig(
  pref: RenderQualityPref,
  caps: WebGLCapabilitiesProbe
): QualityConfig {
  if (!caps.webgl2Supported) {
    return {
      tier: 'technical-only',
      dprCap: 1,
      antialiasDirect: false,
      useComposer: false,
      useSmaa: false,
      useGtao: false,
      useBloom: false,
      shadowsEnabled: false,
      shadowMapSize: 1024,
      renderTargetType: THREE.UnsignedByteType,
      textureAnisotropy: 1,
      technicalOnlyFallback: true,
      fallbackReason: 'WebGL2 is unavailable on this browser or GPU; using 2D Technical view.',
    };
  }

  let resolvedTier: 'low' | 'medium' | 'high';
  if (pref === 'auto') {
    const isConstrainedDevice =
      caps.isMobileViewport ||
      (caps.deviceMemoryGb !== null && caps.deviceMemoryGb <= 4) ||
      (caps.hardwareConcurrency !== null && caps.hardwareConcurrency <= 4);

    if (isConstrainedDevice) {
      resolvedTier = 'low';
    } else if (
      (caps.hardwareConcurrency === null || caps.hardwareConcurrency >= 8) &&
      caps.maxTextureSize >= 4096 &&
      caps.supportsFloatColorBuffer
    ) {
      resolvedTier = 'high';
    } else {
      resolvedTier = 'medium';
    }
  } else {
    resolvedTier = pref;
  }

  const targetType = caps.supportsFloatColorBuffer ? THREE.HalfFloatType : THREE.UnsignedByteType;

  if (resolvedTier === 'low') {
    return {
      tier: 'low',
      dprCap: 1.25,
      antialiasDirect: true, // MSAA on direct-to-screen Low tier (`A8`)
      useComposer: false,
      useSmaa: false,
      useGtao: false,
      useBloom: false,
      shadowsEnabled: true,
      shadowMapSize: 1024,
      renderTargetType: THREE.UnsignedByteType,
      textureAnisotropy: 2,
      technicalOnlyFallback: false,
    };
  }

  if (resolvedTier === 'medium') {
    return {
      tier: 'medium',
      dprCap: 1.5,
      antialiasDirect: false, // `SMAAPass` inside EffectComposer (`A8`)
      useComposer: true,
      useSmaa: true,
      useGtao: false,
      useBloom: false,
      shadowsEnabled: true,
      shadowMapSize: 1024,
      renderTargetType: targetType,
      textureAnisotropy: 4,
      technicalOnlyFallback: false,
    };
  }

  return {
    tier: 'high',
    dprCap: 2,
    antialiasDirect: false, // `SMAAPass` inside EffectComposer (`A8`)
    useComposer: true,
    useSmaa: true,
    useGtao: caps.supportsFloatColorBuffer,
    useBloom: false, // `A9`: HDR threshold > 1.0 enabled only when emissive fixtures/screenshots verify zero wall glow
    shadowsEnabled: true,
    shadowMapSize: 2048,
    renderTargetType: targetType,
    textureAnisotropy: 8,
    technicalOnlyFallback: false,
  };
}
