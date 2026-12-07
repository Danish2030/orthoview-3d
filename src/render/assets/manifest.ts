import type { PbrMaterialId } from '../../types/pro';
import { PBR_MATERIAL_LIBRARY } from '../materials/library';

export const MAX_MATERIALS_MANIFEST_BYTES = 256 * 1024;
export const MAX_MATERIALS_PACK_BYTES = 3 * 1024 * 1024; // <= 3.0 MB Stage 4 sub-budget

export type TextureChannelKey = 'albedoHigh' | 'albedoLow' | 'roughness' | 'normal';

export interface MaterialTextureFiles {
  albedoHigh?: string;
  albedoLow?: string;
  roughness?: string;
  normal?: string;
}

export interface MaterialManifestEntry {
  id: PbrMaterialId;
  files: MaterialTextureFiles;
  tileSizeM: number;
  colorSpace: 'srgb' | 'linear-mixed';
  bytes: number;
  hash: string;
  license: string;
}

export interface MaterialsManifest {
  version: 1;
  proceduralOnly: boolean;
  totalBytes: number;
  maxBytes: number;
  cspWasmUnsafeEvalVerified: boolean;
  materials: MaterialManifestEntry[];
}

export function isSafeSameOriginPackPath(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 240) return false;
  if (trimmed.includes('..') || trimmed.includes('\\')) return false;
  if (/^(https?:|\/\/|data:|blob:|javascript:)/i.test(trimmed)) return false;
  return /^(?:\/)?render-pack\/materials\/[a-zA-Z0-9._/-]+\.(?:webp|png|jpg|jpeg|ktx2)$/.test(
    trimmed
  );
}

function parseFilesRecord(raw: unknown): MaterialTextureFiles {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Material manifest entry "files" must be an object');
  }
  const obj = raw as Record<string, unknown>;
  const out: MaterialTextureFiles = {};
  const allowed: TextureChannelKey[] = ['albedoHigh', 'albedoLow', 'roughness', 'normal'];
  for (const key of allowed) {
    if (obj[key] === undefined) continue;
    if (!isSafeSameOriginPackPath(obj[key])) {
      throw new Error(`Invalid or unsafe texture path for "${key}"`);
    }
    out[key] = obj[key];
  }
  return out;
}

/**
 * Validates raw JSON loaded from `/render-pack/materials/manifest.json` cleanly, enforcing
 * relative same-origin URLs, finite physical scales, and the Stage 4 <= 3.0 MB budget (`S4-01`, 1.6).
 */
export function parseMaterialsManifest(raw: unknown): MaterialsManifest {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Materials manifest root must be a JSON object');
  }
  const obj = raw as Record<string, unknown>;
  if (obj.version !== 1) {
    throw new Error(`Unsupported materials manifest version: ${String(obj.version)}`);
  }

  const totalBytes = typeof obj.totalBytes === 'number' ? obj.totalBytes : Number.NaN;
  if (!Number.isFinite(totalBytes) || totalBytes < 0 || totalBytes > MAX_MATERIALS_PACK_BYTES) {
    throw new Error(
      `Materials manifest totalBytes (${String(obj.totalBytes)}) exceeds 3.0 MB budget`
    );
  }

  const rawMaterials = obj.materials;
  if (!Array.isArray(rawMaterials)) {
    throw new Error('Materials manifest "materials" must be an array');
  }

  const materials: MaterialManifestEntry[] = [];
  let sumBytes = 0;
  for (const item of rawMaterials) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new Error('Invalid material entry in manifest');
    }
    const rec = item as Record<string, unknown>;
    if (typeof rec.id !== 'string' || !(rec.id in PBR_MATERIAL_LIBRARY)) {
      throw new Error(`Unknown PBR material id in manifest: ${String(rec.id)}`);
    }
    const tileSizeM = typeof rec.tileSizeM === 'number' ? rec.tileSizeM : Number.NaN;
    if (!Number.isFinite(tileSizeM) || tileSizeM < 0.05 || tileSizeM > 20) {
      throw new Error(`Invalid tileSizeM for ${rec.id}`);
    }
    const bytes = typeof rec.bytes === 'number' ? rec.bytes : Number.NaN;
    if (!Number.isFinite(bytes) || bytes < 0 || bytes > MAX_MATERIALS_PACK_BYTES) {
      throw new Error(`Invalid bytes count for ${rec.id}`);
    }
    sumBytes += bytes;
    const files = parseFilesRecord(rec.files ?? {});
    const colorSpace = rec.colorSpace === 'srgb' ? 'srgb' : 'linear-mixed';
    const hash = typeof rec.hash === 'string' && rec.hash ? rec.hash.slice(0, 128) : 'procedural';
    const license =
      typeof rec.license === 'string' && rec.license ? rec.license.slice(0, 160) : 'VectorDesk';

    materials.push({
      id: rec.id as PbrMaterialId,
      files,
      tileSizeM,
      colorSpace,
      bytes,
      hash,
      license,
    });
  }

  if (sumBytes > MAX_MATERIALS_PACK_BYTES) {
    throw new Error(`Sum of material pack bytes (${sumBytes}) exceeds 3.0 MB ceiling`);
  }

  return {
    version: 1,
    proceduralOnly: Boolean(obj.proceduralOnly) || sumBytes === 0,
    totalBytes,
    maxBytes: MAX_MATERIALS_PACK_BYTES,
    cspWasmUnsafeEvalVerified: obj.cspWasmUnsafeEvalVerified === true,
    materials,
  };
}
