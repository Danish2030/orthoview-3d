import * as THREE from 'three';
import type { ResolvedQualityTier } from '../core/QualityManager';
import type { ResourceTracker } from '../core/ResourceTracker';
import type { PbrMaterialId } from '../../types/pro';
import type { MaterialExternalMaps } from '../materials/procedural/ProceduralMaterials';
import {
  isSafeSameOriginPackPath,
  MAX_MATERIALS_MANIFEST_BYTES,
  parseMaterialsManifest,
  type MaterialsManifest,
} from './manifest';

export interface TextureFallbackEvent {
  materialId: PbrMaterialId | 'manifest';
  reason: string;
}

export interface TextureLoadOptions {
  baseUrl?: string;
  fetcher?: typeof fetch;
  loadTexture?: (url: string) => Promise<THREE.Texture>;
  onFallback?: (event: TextureFallbackEvent) => void;
  forceRefreshManifest?: boolean;
}

const DEFAULT_PROCEDURAL_MANIFEST: MaterialsManifest = {
  version: 1,
  proceduralOnly: true,
  totalBytes: 0,
  maxBytes: 3 * 1024 * 1024,
  cspWasmUnsafeEvalVerified: true,
  materials: [],
};

let cachedManifestPromise: Promise<MaterialsManifest> | null = null;
const reportedFallbacks = new Set<string>();

export function resetTextureManifestCacheForTests(): void {
  cachedManifestPromise = null;
  reportedFallbacks.clear();
}

function emitFallbackOnce(
  event: TextureFallbackEvent,
  onFallback?: (ev: TextureFallbackEvent) => void
): void {
  const key = `${event.materialId}:${event.reason}`;
  if (reportedFallbacks.has(key)) return;
  reportedFallbacks.add(key);
  onFallback?.(event);
}

function resolveSameOriginPackUrl(packRelativePath: string, baseUrl?: string): string {
  const cleanRel = packRelativePath.replace(/^\/+/, '');
  const rawBase = baseUrl ?? (import.meta.env?.BASE_URL || '/');
  const normBase = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
  return `${normBase}${cleanRel}`;
}

async function fetchAndValidateManifest(options?: TextureLoadOptions): Promise<MaterialsManifest> {
  const fetcher = options?.fetcher ?? (typeof fetch === 'function' ? fetch : null);
  if (!fetcher) {
    return DEFAULT_PROCEDURAL_MANIFEST;
  }

  const url = resolveSameOriginPackUrl('render-pack/materials/manifest.json', options?.baseUrl);
  try {
    const res = await fetcher(url, { credentials: 'same-origin' });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} fetching render-pack manifest`);
    }
    const text = await res.text();
    if (text.length > MAX_MATERIALS_MANIFEST_BYTES) {
      throw new Error(`Render-pack manifest exceeded ${MAX_MATERIALS_MANIFEST_BYTES} bytes`);
    }
    const parsed: unknown = JSON.parse(text);
    return parseMaterialsManifest(parsed);
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    emitFallbackOnce({ materialId: 'manifest', reason }, options?.onFallback);
    return DEFAULT_PROCEDURAL_MANIFEST;
  }
}

/**
 * Loads and validates `/render-pack/materials/manifest.json` cleanly once per session.
 * Never throws or blocks rendering; falls back to offline procedural materials on error (`S4-03`).
 */
export function loadMaterialsManifest(options?: TextureLoadOptions): Promise<MaterialsManifest> {
  if (options?.forceRefreshManifest || options?.fetcher || !cachedManifestPromise) {
    const p = fetchAndValidateManifest(options);
    if (!options?.fetcher) {
      cachedManifestPromise = p;
    }
    return p;
  }
  return cachedManifestPromise;
}

async function defaultThreeLoadTexture(url: string): Promise<THREE.Texture> {
  const loader = new THREE.TextureLoader();
  return loader.loadAsync(url);
}

/**
 * Loads tier-capped external PBR textures (`<= 512px` Low, `<= 1024px` Medium/High) for a preset
 * when declared in the manifest. Returns `null` immediately for `proceduralOnly` entries (`0 B` net I/O),
 * and gracefully falls back to `null` + non-blocking fallback notification if any download/decode fails (`S4-03`).
 */
export async function resolveExternalMaterialMaps(
  presetId: PbrMaterialId,
  tier: Exclude<ResolvedQualityTier, 'technical-only'>,
  anisotropy: number,
  tracker: ResourceTracker,
  options?: TextureLoadOptions
): Promise<MaterialExternalMaps | null> {
  const manifest = await loadMaterialsManifest(options);
  if (manifest.proceduralOnly) {
    return null;
  }

  const entry = manifest.materials.find((m) => m.id === presetId);
  if (!entry) {
    return null;
  }

  const albedoPath =
    tier === 'low'
      ? (entry.files.albedoLow ?? entry.files.albedoHigh)
      : (entry.files.albedoHigh ?? entry.files.albedoLow);
  const roughnessPath = entry.files.roughness;
  const normalPath = tier === 'low' ? undefined : entry.files.normal;

  if (!albedoPath && !roughnessPath && !normalPath) {
    return null;
  }

  const texLoaderFn = options?.loadTexture ?? defaultThreeLoadTexture;
  const acquired: THREE.Texture[] = [];

  try {
    const loadChannel = async (
      relPath: string | undefined,
      isSrgb: boolean
    ): Promise<THREE.Texture | undefined> => {
      if (!relPath) return undefined;
      if (!isSafeSameOriginPackPath(relPath)) {
        throw new Error(`Unsafe texture URL blocked: ${relPath}`);
      }
      const tex = await texLoaderFn(resolveSameOriginPackUrl(relPath, options?.baseUrl));
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(1, 1);
      tex.colorSpace = isSrgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      tex.anisotropy = Math.max(1, anisotropy);
      acquired.push(tex);
      return tex;
    };

    const [albedo, roughness, normal] = await Promise.all([
      loadChannel(albedoPath, true),
      loadChannel(roughnessPath, false),
      loadChannel(normalPath, false),
    ]);

    for (const tex of acquired) {
      tracker.trackTexture(tex);
    }

    return { albedo, roughness, normal };
  } catch (err) {
    for (const partial of acquired) {
      partial.dispose();
    }
    const reason = err instanceof Error ? err.message : String(err);
    emitFallbackOnce({ materialId: presetId, reason }, options?.onFallback);
    return null;
  }
}
