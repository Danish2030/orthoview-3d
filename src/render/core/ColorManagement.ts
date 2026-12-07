import * as THREE from 'three';

export type ToneMappingPreset = 'aces' | 'agx' | 'none';

export const DEFAULT_TONE_MAPPING_PRESET: ToneMappingPreset = 'aces';
export const DEFAULT_EXPOSURE = 1.0;

export const TONE_MAPPING_MODES: Record<ToneMappingPreset, THREE.ToneMapping> = {
  aces: THREE.ACESFilmicToneMapping,
  agx: THREE.AgXToneMapping,
  none: THREE.NoToneMapping,
};

/**
 * Clamps tone-mapping exposure within safe perceptual hardware bounds `[0.25, 2.5]`.
 */
export function clampExposure(exposure: number): number {
  if (!Number.isFinite(exposure)) return DEFAULT_EXPOSURE;
  return Math.min(2.5, Math.max(0.25, exposure));
}

/**
 * Ensures Three.js global sRGB/linear color management is active.
 */
export function enableThreeColorManagement(): void {
  THREE.ColorManagement.enabled = true;
}

/**
 * Applies `SRGBColorSpace`, color management, and policy-compliant tone mapping (`A7`: ACES default).
 */
export function applyRendererColorManagement(
  renderer: THREE.WebGLRenderer,
  options?: {
    toneMapping?: ToneMappingPreset;
    exposure?: number;
  }
): void {
  enableThreeColorManagement();
  const preset = options?.toneMapping ?? DEFAULT_TONE_MAPPING_PRESET;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = TONE_MAPPING_MODES[preset] ?? THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = clampExposure(options?.exposure ?? DEFAULT_EXPOSURE);
}
