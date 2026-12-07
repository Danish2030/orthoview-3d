import * as THREE from 'three';
import type { ResourceTracker } from '../../core/ResourceTracker';
import type { ResolvedQualityTier } from '../../core/QualityManager';
import type { PbrMaterialId, SurfaceId } from '../../../types/pro';
import {
  normalizeRenderPaintHex,
  PBR_MATERIAL_LIBRARY,
  RENDER_DEFAULT_SURFACE_MATERIALS,
  resolveSurfaceMaterialId,
  type MaterialPatternKind,
} from '../library';

export interface ArchitecturalMaterialPalette {
  exteriorWall: THREE.Material;
  interiorWall: THREE.Material;
  floorSlab: THREE.Material;
  openingFrame: THREE.Material;
  openingGlass: THREE.Material;
  groundPlinth: THREE.Material;
  tileSizesM: Record<SurfaceId, number>;
  resolvedIds: Record<SurfaceId, PbrMaterialId>;
}

export interface MaterialExternalMaps {
  albedo?: THREE.Texture;
  roughness?: THREE.Texture;
  normal?: THREE.Texture;
}

export interface ProceduralBuildOptions {
  materials?: Partial<Record<SurfaceId, PbrMaterialId>>;
  paintColors?: Partial<Record<SurfaceId, string>>;
  externalMapsByMaterial?: Partial<Record<PbrMaterialId, MaterialExternalMaps>>;
  tier?: Exclude<ResolvedQualityTier, 'technical-only'>;
}

/**
 * Deterministic 32-bit seeded PRNG (`mulberry32`) so offline procedural textures never
 * flicker across reloads or differ across headless verification screenshots (`A11`).
 */
function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const num = Number.parseInt(clean, 16);
  if (!Number.isFinite(num)) return [220, 220, 215];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function clampByte(n: number): number {
  return Math.min(255, Math.max(0, Math.round(n)));
}

function createProceduralChannelTexture(
  size: number,
  seed: number,
  pattern: MaterialPatternKind,
  baseRgb: [number, number, number],
  roughnessByte: number,
  isAlbedo: boolean,
  anisotropy: number,
  tracker: ResourceTracker
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const rand = mulberry32(isAlbedo ? seed : seed ^ 0x9e3779b9);
  const img = ctx.createImageData(size, size);
  const data = img.data;

  for (let y = 0; y < size; y++) {
    const ny = y / size;
    const rowJitter = rand() - 0.5;
    for (let x = 0; x < size; x++) {
      const nx = x / size;
      const idx = (y * size + x) * 4;
      const micro = rand() - 0.5;
      const smoothWave = Math.sin(nx * Math.PI * 4) * Math.cos(ny * Math.PI * 4);

      let dr = 0;
      let dg = 0;
      let db = 0;
      let roughShift = 0;

      if (pattern === 'brick') {
        const courseCount = 8;
        const brickCountX = 4;
        const rowIdx = Math.floor(ny * courseCount);
        const courseV = (ny * courseCount) % 1;
        const colCoord = (nx * brickCountX + (rowIdx % 2 === 1 ? 0.5 : 0)) % brickCountX;
        const colIdx = Math.floor(colCoord);
        const brickU = colCoord % 1;
        const isMortar = courseV < 0.14 || brickU < 0.06;

        if (isMortar) {
          if (isAlbedo) {
            // Pale lime mortar lines contrasting against terracotta/clay bricks
            data[idx] = clampByte(206 + micro * 16);
            data[idx + 1] = clampByte(198 + micro * 16);
            data[idx + 2] = clampByte(184 + micro * 16);
            data[idx + 3] = 255;
            continue;
          }
          roughShift = 28;
        } else {
          const brickHash = Math.sin((rowIdx * 17 + colIdx * 31) * 12.9898) * 43758.5453;
          const brickTone = (brickHash - Math.floor(brickHash) - 0.5) * 26;
          dr = brickTone + micro * 18;
          dg = brickTone * 0.7 + micro * 14;
          db = brickTone * 0.5 + micro * 12;
          roughShift = micro * 20;
        }
      } else if (pattern === 'tile') {
        const gridStep = Math.max(16, Math.round(size / 4));
        const isGrout = x % gridStep < 2 || y % gridStep < 2;
        if (isGrout) {
          dr = -34 + micro * 8;
          dg = -34 + micro * 8;
          db = -32 + micro * 8;
          roughShift = 95;
        } else {
          const tileDelta = micro * 10 + smoothWave * 4;
          dr = tileDelta;
          dg = tileDelta;
          db = tileDelta;
          roughShift = micro * 18;
        }
      } else if (pattern === 'marble') {
        const vein = Math.abs(Math.sin((nx * 3.1 + ny * 1.9 + smoothWave * 0.45) * Math.PI * 2));
        const veinSharp = Math.pow(1 - vein, 5) * -36;
        const noise = micro * 10;
        dr = veinSharp + noise;
        dg = veinSharp * 0.95 + noise;
        db = veinSharp * 0.85 + noise;
        roughShift = Math.pow(1 - vein, 3) * 26 + micro * 14;
      } else if (pattern === 'wood-plank') {
        const plankCols = Math.max(16, Math.round(size / 4));
        const plankSeam = y % plankCols < 2;
        const grain = Math.sin(ny * 42 + nx * 3 + smoothWave * 1.6) * 11 + rowJitter * 10;
        if (plankSeam) {
          dr = -42;
          dg = -38;
          db = -32;
          roughShift = 48;
        } else {
          dr = grain + micro * 10;
          dg = grain * 0.82 + micro * 8;
          db = grain * 0.6 + micro * 6;
          roughShift = micro * 22 + grain * 0.6;
        }
      } else if (pattern === 'concrete') {
        const formJoint = y % Math.max(16, Math.round(size / 4)) < 2;
        const patch = smoothWave * 9 + micro * 18;
        dr = formJoint ? -26 : patch;
        dg = formJoint ? -26 : patch;
        db = formJoint ? -24 : patch;
        roughShift = formJoint ? 32 : micro * 24;
      } else if (pattern === 'roof-tile') {
        const ridgeWave = Math.sin(nx * Math.PI * 10);
        const courseBand = (ny * 4) % 1 < 0.08 ? -32 : 0;
        dr = ridgeWave * 22 + courseBand + micro * 14;
        dg = ridgeWave * 16 + courseBand + micro * 10;
        db = ridgeWave * 12 + courseBand + micro * 8;
        roughShift = -ridgeWave * 12 + micro * 18;
      } else if (pattern === 'brushed-metal') {
        const streak = rowJitter * 18 + micro * 7;
        dr = streak;
        dg = streak;
        db = streak;
        roughShift = rowJitter * 24 + micro * 12;
      } else if (pattern === 'grass') {
        const tuft = smoothWave * 14 + micro * 28;
        dr = tuft * 0.7;
        dg = tuft * 1.15;
        db = tuft * 0.5;
        roughShift = micro * 18;
      } else if (pattern === 'asphalt') {
        const grit = (rand() > 0.88 ? 28 : 0) + micro * 28;
        dr = grit;
        dg = grit;
        db = grit;
        roughShift = micro * 26;
      } else if (pattern === 'fabric') {
        const warp = ((x >> 1) & 1) === 0 ? 7 : -7;
        const weft = ((y >> 1) & 1) === 0 ? 7 : -7;
        const weave = warp + weft + micro * 8;
        dr = weave;
        dg = weave;
        db = weave;
        roughShift = Math.abs(warp - weft) + micro * 12;
      } else {
        // 'plaster' / 'glass' diffuse micro grain
        const fine = smoothWave * 5 + micro * 14;
        dr = fine;
        dg = fine;
        db = fine;
        roughShift = micro * 18;
      }

      if (isAlbedo) {
        data[idx] = clampByte(baseRgb[0] + dr);
        data[idx + 1] = clampByte(baseRgb[1] + dg);
        data[idx + 2] = clampByte(baseRgb[2] + db);
      } else {
        const r = clampByte(roughnessByte + roughShift);
        data[idx] = r;
        data[idx + 1] = r;
        data[idx + 2] = r;
      }
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1, 1); // World-space UVs in `uv.ts` already divide by `tileSizeM`
  texture.colorSpace = isAlbedo ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.anisotropy = Math.max(1, anisotropy);
  texture.needsUpdate = true;
  tracker.trackTexture(texture);
  return texture;
}

export interface ProceduralPresetTextures {
  albedo: THREE.CanvasTexture | null;
  roughness: THREE.CanvasTexture | null;
}

/**
 * Generates seeded deterministic offline albedo (`SRGBColorSpace`) + roughness (`NoColorSpace`)
 * CanvasTextures for any material in the 15-preset PBR library (`S4-03`, `0 B` external downloads).
 */
export function generateProceduralTexturesForPreset(
  presetId: PbrMaterialId,
  options: {
    size?: number;
    anisotropy?: number;
    paintHex?: string;
    tracker: ResourceTracker;
  }
): ProceduralPresetTextures {
  const preset = PBR_MATERIAL_LIBRARY[presetId];
  const size = options.size ?? 128;
  const anisotropy = Math.max(1, options.anisotropy ?? 2);

  if (preset.isGlass) {
    return { albedo: null, roughness: null };
  }

  const effectiveHex =
    preset.paintable && normalizeRenderPaintHex(options.paintHex)
      ? normalizeRenderPaintHex(options.paintHex)!
      : preset.defaultColorHex;
  const baseRgb = parseHexRgb(effectiveHex);
  const rByte = clampByte(preset.roughness * 255);

  const albedo = createProceduralChannelTexture(
    size,
    preset.proceduralSeed,
    preset.pattern,
    baseRgb,
    rByte,
    true,
    anisotropy,
    options.tracker
  );

  const roughness = createProceduralChannelTexture(
    size,
    preset.proceduralSeed,
    preset.pattern,
    baseRgb,
    rByte,
    false,
    anisotropy,
    options.tracker
  );

  return { albedo, roughness };
}

/**
 * Builds a tracked Three.js PBR material for the given `PbrMaterialId` preset,
 * prioritizing pre-loaded external CC0 textures if available and falling back
 * deterministically to procedural CanvasTextures with zero black frames (`S4-03`).
 */
export function buildPbrMaterialForPreset(
  presetId: PbrMaterialId,
  options: {
    tier: Exclude<ResolvedQualityTier, 'technical-only'>;
    anisotropy: number;
    paintHex?: string;
    externalMaps?: MaterialExternalMaps;
    tracker: ResourceTracker;
  }
): THREE.Material {
  const preset = PBR_MATERIAL_LIBRARY[presetId];
  const { tier, anisotropy, paintHex, externalMaps, tracker } = options;

  if (preset.isGlass) {
    if (tier === 'low') {
      // Section 3.3: Never put physical transmission on Low tier
      return tracker.trackMaterial(
        new THREE.MeshStandardMaterial({
          color: 0xbae6fd,
          transparent: true,
          opacity: preset.opacity ?? 0.42,
          roughness: preset.roughness,
          metalness: preset.metalness,
          depthWrite: false,
        })
      );
    }
    return tracker.trackMaterial(
      new THREE.MeshPhysicalMaterial({
        color: 0xdcf4ff,
        transparent: true,
        opacity: tier === 'high' ? 0.52 : (preset.opacity ?? 0.36),
        roughness: preset.roughness,
        metalness: preset.metalness,
        reflectivity: 0.94,
        ior: 1.52,
        ...(tier === 'high' ? { transmission: 0.42, thickness: 0.04 } : {}),
        depthWrite: false,
      })
    );
  }

  const validTint = preset.paintable ? normalizeRenderPaintHex(paintHex) : undefined;
  const texSize = tier === 'high' ? 256 : 128;

  const hasExternalAlbedo = Boolean(externalMaps?.albedo);
  const proc =
    externalMaps?.albedo && externalMaps?.roughness
      ? null
      : generateProceduralTexturesForPreset(presetId, {
          size: texSize,
          anisotropy,
          paintHex: validTint,
          tracker,
        });

  const albedoMap = externalMaps?.albedo ?? proc?.albedo ?? undefined;
  const roughnessMap = externalMaps?.roughness ?? proc?.roughness ?? undefined;

  if (albedoMap) {
    albedoMap.colorSpace = THREE.SRGBColorSpace;
    albedoMap.anisotropy = Math.max(1, anisotropy);
  }
  if (roughnessMap) {
    roughnessMap.colorSpace = THREE.NoColorSpace;
    roughnessMap.anisotropy = Math.max(1, anisotropy);
  }
  if (externalMaps?.normal) {
    externalMaps.normal.colorSpace = THREE.NoColorSpace;
    externalMaps.normal.anisotropy = Math.max(1, anisotropy);
  }

  // If external albedo loaded OR no CanvasTexture in node/jsdom, multiply via color tint cleanly
  const materialColor =
    hasExternalAlbedo && validTint
      ? new THREE.Color(validTint)
      : albedoMap
        ? new THREE.Color(0xffffff)
        : new THREE.Color(validTint ?? preset.defaultColorHex);

  return tracker.trackMaterial(
    new THREE.MeshStandardMaterial({
      color: materialColor,
      ...(albedoMap ? { map: albedoMap } : {}),
      ...(roughnessMap ? { roughnessMap } : {}),
      ...(externalMaps?.normal ? { normalMap: externalMaps.normal } : {}),
      roughness: roughnessMap ? 1.0 : preset.roughness,
      metalness: preset.metalness,
    })
  );
}

/**
 * Creates calibrated architectural materials per mode + user material assignments (`S3`, `S4`):
 * - `technical`: crisp CAD clay solids paired with `EdgesGeometry` linework
 * - `shaded`: matte neutral clay studio massing without surface grain
 * - `realistic`: full Stage 4 15-preset PBR library + world-metre tile scales + procedural fallbacks
 */
export function createArchitecturalMaterials(
  mode: 'technical' | 'shaded' | 'realistic',
  isDark: boolean,
  anisotropy: number,
  tracker: ResourceTracker,
  options?: ProceduralBuildOptions
): ArchitecturalMaterialPalette {
  const resolvedIds: Record<SurfaceId, PbrMaterialId> = {
    'exterior-wall': resolveSurfaceMaterialId('exterior-wall', options?.materials),
    'interior-wall': resolveSurfaceMaterialId('interior-wall', options?.materials),
    'floor-slab': resolveSurfaceMaterialId('floor-slab', options?.materials),
    'opening-frame': resolveSurfaceMaterialId('opening-frame', options?.materials),
    'opening-glass': resolveSurfaceMaterialId('opening-glass', options?.materials),
    plinth: resolveSurfaceMaterialId('plinth', options?.materials),
  };

  const tileSizesM: Record<SurfaceId, number> = {
    'exterior-wall': PBR_MATERIAL_LIBRARY[resolvedIds['exterior-wall']].tileSizeM,
    'interior-wall': PBR_MATERIAL_LIBRARY[resolvedIds['interior-wall']].tileSizeM,
    'floor-slab': PBR_MATERIAL_LIBRARY[resolvedIds['floor-slab']].tileSizeM,
    'opening-frame': PBR_MATERIAL_LIBRARY[resolvedIds['opening-frame']].tileSizeM,
    'opening-glass': PBR_MATERIAL_LIBRARY[resolvedIds['opening-glass']].tileSizeM,
    plinth: PBR_MATERIAL_LIBRARY[resolvedIds.plinth].tileSizeM,
  };

  if (mode === 'technical') {
    const exteriorWall = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: isDark ? 0x93a8c8 : 0xd5deeb,
        roughness: 0.72,
        metalness: 0.04,
      })
    );
    const interiorWall = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: isDark ? 0x7084a4 : 0xc0cde0,
        roughness: 0.78,
        metalness: 0.03,
      })
    );
    const floorSlab = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: isDark ? 0x162238 : 0xe9eef6,
        roughness: 0.88,
        metalness: 0.04,
      })
    );
    const openingFrame = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: isDark ? 0x3b4963 : 0x5c687c,
        roughness: 0.45,
        metalness: 0.35,
      })
    );
    const openingGlass = tracker.trackMaterial(
      new THREE.MeshPhysicalMaterial({
        color: 0x7dd3fc,
        transparent: true,
        opacity: 0.32,
        roughness: 0.08,
        metalness: 0.05,
        depthWrite: false,
      })
    );
    const groundPlinth = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: isDark ? 0x0b1220 : 0xf1f5f9,
        roughness: 0.96,
        metalness: 0.0,
      })
    );

    return {
      exteriorWall,
      interiorWall,
      floorSlab,
      openingFrame,
      openingGlass,
      groundPlinth,
      tileSizesM,
      resolvedIds: { ...RENDER_DEFAULT_SURFACE_MATERIALS },
    };
  }

  if (mode === 'shaded') {
    const extTint = normalizeRenderPaintHex(options?.paintColors?.['exterior-wall']);
    const exteriorWall = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: extTint ? new THREE.Color(extTint) : isDark ? 0xdbe2ec : 0xf3f1ec,
        roughness: 0.68,
        metalness: 0.02,
      })
    );
    const interiorWall = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: isDark ? 0xc2cbd9 : 0xe4e0d8,
        roughness: 0.75,
        metalness: 0.01,
      })
    );
    const floorSlab = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: isDark ? 0x334155 : 0xd6d2c9,
        roughness: 0.58,
        metalness: 0.03,
      })
    );
    const openingFrame = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: isDark ? 0x3f4756 : 0x4b3f36,
        roughness: 0.42,
        metalness: 0.25,
      })
    );
    const openingGlass = tracker.trackMaterial(
      new THREE.MeshPhysicalMaterial({
        color: 0xbae6fd,
        transparent: true,
        opacity: 0.36,
        roughness: 0.06,
        metalness: 0.02,
        reflectivity: 0.9,
        ior: 1.5,
        depthWrite: false,
      })
    );
    const groundPlinth = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: isDark ? 0x161f2e : 0xe8e4dc,
        roughness: 0.92,
        metalness: 0.0,
      })
    );

    return {
      exteriorWall,
      interiorWall,
      floorSlab,
      openingFrame,
      openingGlass,
      groundPlinth,
      tileSizesM,
      resolvedIds,
    };
  }

  const tier = options?.tier ?? 'medium';
  const extMaps = options?.externalMapsByMaterial;

  const exteriorWall = buildPbrMaterialForPreset(resolvedIds['exterior-wall'], {
    tier,
    anisotropy,
    paintHex: options?.paintColors?.['exterior-wall'],
    externalMaps: extMaps?.[resolvedIds['exterior-wall']],
    tracker,
  });

  const interiorWall = buildPbrMaterialForPreset(resolvedIds['interior-wall'], {
    tier,
    anisotropy,
    paintHex: options?.paintColors?.['interior-wall'],
    externalMaps: extMaps?.[resolvedIds['interior-wall']],
    tracker,
  });

  const floorSlab = buildPbrMaterialForPreset(resolvedIds['floor-slab'], {
    tier,
    anisotropy,
    paintHex: options?.paintColors?.['floor-slab'],
    externalMaps: extMaps?.[resolvedIds['floor-slab']],
    tracker,
  });

  const openingFrame = buildPbrMaterialForPreset(resolvedIds['opening-frame'], {
    tier,
    anisotropy,
    externalMaps: extMaps?.[resolvedIds['opening-frame']],
    tracker,
  });

  const openingGlass = buildPbrMaterialForPreset(resolvedIds['opening-glass'], {
    tier,
    anisotropy,
    externalMaps: extMaps?.[resolvedIds['opening-glass']],
    tracker,
  });

  const groundPlinth = buildPbrMaterialForPreset(resolvedIds.plinth, {
    tier,
    anisotropy,
    paintHex: options?.paintColors?.plinth,
    externalMaps: extMaps?.[resolvedIds.plinth],
    tracker,
  });

  return {
    exteriorWall,
    interiorWall,
    floorSlab,
    openingFrame,
    openingGlass,
    groundPlinth,
    tileSizesM,
    resolvedIds,
  };
}
