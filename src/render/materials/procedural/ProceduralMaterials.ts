import * as THREE from 'three';
import type { ResourceTracker } from '../../core/ResourceTracker';

export interface ArchitecturalMaterialPalette {
  exteriorWall: THREE.MeshStandardMaterial;
  interiorWall: THREE.MeshStandardMaterial;
  floorSlab: THREE.MeshStandardMaterial;
  openingFrame: THREE.MeshStandardMaterial;
  openingGlass: THREE.MeshPhysicalMaterial;
  groundPlinth: THREE.MeshStandardMaterial;
}

/**
 * Deterministic 32-bit seeded PRNG (`mulberry32`) so offline procedural textures never
 * flicker across reloads or differ across headless verification screenshots.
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

interface ProceduralMapsResult {
  albedo: THREE.CanvasTexture | null;
  roughness: THREE.CanvasTexture | null;
}

function createSeededCanvasTexture(
  size: number,
  seed: number,
  baseRgb: [number, number, number],
  variance: number,
  options: {
    gridModulo?: number;
    groutDarken?: number;
    streakHorizontal?: boolean;
    repeatX?: number;
    repeatY?: number;
    anisotropy?: number;
    isSrgb?: boolean;
  },
  tracker: ResourceTracker
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const rand = mulberry32(seed);
  const img = ctx.createImageData(size, size);
  const data = img.data;
  const grid = options.gridModulo ?? 0;
  const grout = options.groutDarken ?? 0;

  for (let y = 0; y < size; y++) {
    const rowGrain = options.streakHorizontal ? (rand() - 0.5) * variance * 0.9 : 0;
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const micro = (rand() - 0.5) * variance;
      const macro =
        Math.sin((x / size) * Math.PI * 4) * Math.cos((y / size) * Math.PI * 4) * (variance * 0.28);
      let delta = micro + macro + rowGrain;

      if (grid > 0 && (x % grid < 2 || y % grid < 2)) {
        delta -= grout;
      }

      data[idx] = Math.min(255, Math.max(0, Math.round(baseRgb[0] + delta)));
      data[idx + 1] = Math.min(255, Math.max(0, Math.round(baseRgb[1] + delta)));
      data[idx + 2] = Math.min(255, Math.max(0, Math.round(baseRgb[2] + delta)));
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(options.repeatX ?? 1, options.repeatY ?? 1);
  texture.colorSpace = options.isSrgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.anisotropy = Math.max(1, options.anisotropy ?? 2);
  texture.needsUpdate = true;

  tracker.trackTexture(texture);
  return texture;
}

function buildSurfaceMaps(
  size: number,
  seed: number,
  baseRgb: [number, number, number],
  roughnessBase: number,
  options: {
    albedoVariance: number;
    roughnessVariance: number;
    gridModulo?: number;
    groutDarken?: number;
    streakHorizontal?: boolean;
    repeatX?: number;
    repeatY?: number;
    anisotropy?: number;
  },
  tracker: ResourceTracker
): ProceduralMapsResult {
  const albedo = createSeededCanvasTexture(
    size,
    seed,
    baseRgb,
    options.albedoVariance,
    {
      gridModulo: options.gridModulo,
      groutDarken: options.groutDarken,
      streakHorizontal: options.streakHorizontal,
      repeatX: options.repeatX,
      repeatY: options.repeatY,
      anisotropy: options.anisotropy,
      isSrgb: true,
    },
    tracker
  );
  const rVal = Math.min(255, Math.max(10, Math.round(roughnessBase * 255)));
  const roughness = createSeededCanvasTexture(
    size,
    seed ^ 0x9e3779b9,
    [rVal, rVal, rVal],
    options.roughnessVariance,
    {
      gridModulo: options.gridModulo,
      groutDarken: options.groutDarken ? -options.groutDarken * 0.45 : 0,
      streakHorizontal: options.streakHorizontal,
      repeatX: options.repeatX,
      repeatY: options.repeatY,
      anisotropy: options.anisotropy,
      isSrgb: false,
    },
    tracker
  );
  return { albedo, roughness };
}

/**
 * Creates a calibrated PBR architectural material suite (`S-2`) tuned per mode:
 * - `technical`: crisp CAD clay solids paired with `EdgesGeometry` linework
 * - `shaded`: clay architectural massing with soft specular response & AO contact definition
 * - `realistic`: offline procedural seeded stucco, plaster, porcelain floor tile, timber frames & low-iron glazing
 */
export function createArchitecturalMaterials(
  mode: 'technical' | 'shaded' | 'realistic',
  isDark: boolean,
  anisotropy: number,
  tracker: ResourceTracker
): ArchitecturalMaterialPalette {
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
    };
  }

  if (mode === 'shaded') {
    const exteriorWall = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: isDark ? 0xdbe2ec : 0xf3f1ec,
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
    };
  }

  // Realistic: offline deterministic procedural CanvasTextures mapped at world-metre UV scale
  const stucco = buildSurfaceMaps(
    128,
    101,
    [238, 234, 224],
    0.84,
    { albedoVariance: 16, roughnessVariance: 22, repeatX: 0.65, repeatY: 0.65, anisotropy },
    tracker
  );
  const drywall = buildSurfaceMaps(
    128,
    202,
    [226, 223, 217],
    0.88,
    { albedoVariance: 10, roughnessVariance: 14, repeatX: 0.8, repeatY: 0.8, anisotropy },
    tracker
  );
  const floorTile = buildSurfaceMaps(
    128,
    303,
    [214, 206, 194],
    0.46,
    {
      albedoVariance: 14,
      roughnessVariance: 24,
      gridModulo: 32,
      groutDarken: 34,
      repeatX: 0.5,
      repeatY: 0.5,
      anisotropy,
    },
    tracker
  );
  const timber = buildSurfaceMaps(
    128,
    404,
    [138, 96, 66],
    0.54,
    {
      albedoVariance: 22,
      roughnessVariance: 26,
      streakHorizontal: true,
      repeatX: 1.0,
      repeatY: 1.0,
      anisotropy,
    },
    tracker
  );

  const exteriorWall = tracker.trackMaterial(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: stucco.albedo ?? undefined,
      roughnessMap: stucco.roughness ?? undefined,
      roughness: 0.86,
      metalness: 0.02,
    })
  );
  const interiorWall = tracker.trackMaterial(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: drywall.albedo ?? undefined,
      roughnessMap: drywall.roughness ?? undefined,
      roughness: 0.9,
      metalness: 0.01,
    })
  );
  const floorSlab = tracker.trackMaterial(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: floorTile.albedo ?? undefined,
      roughnessMap: floorTile.roughness ?? undefined,
      roughness: 0.55,
      metalness: 0.03,
    })
  );
  const openingFrame = tracker.trackMaterial(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: timber.albedo ?? undefined,
      roughnessMap: timber.roughness ?? undefined,
      roughness: 0.55,
      metalness: 0.08,
    })
  );
  const openingGlass = tracker.trackMaterial(
    new THREE.MeshPhysicalMaterial({
      color: 0xdcf4ff,
      transparent: true,
      opacity: 0.28,
      roughness: 0.04,
      metalness: 0.05,
      reflectivity: 0.95,
      ior: 1.52,
      depthWrite: false,
    })
  );
  const groundPlinth = tracker.trackMaterial(
    new THREE.MeshStandardMaterial({
      color: isDark ? 0x1b2332 : 0xd9d7d0,
      roughness: 0.94,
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
  };
}
