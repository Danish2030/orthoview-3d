import type { PbrMaterialId, SurfaceId } from '../../types/pro';

export type MaterialPatternKind =
  | 'brick'
  | 'plaster'
  | 'concrete'
  | 'tile'
  | 'marble'
  | 'wood-plank'
  | 'glass'
  | 'brushed-metal'
  | 'roof-tile'
  | 'grass'
  | 'asphalt'
  | 'fabric';

export interface PbrMaterialPreset {
  id: PbrMaterialId;
  label: string;
  category:
    | 'masonry'
    | 'plaster'
    | 'concrete'
    | 'stone-tile'
    | 'timber'
    | 'glazing'
    | 'metal'
    | 'roofing'
    | 'site'
    | 'textile';
  roughness: number;
  metalness: number;
  visualReason: string;
  tileSizeM: number;
  defaultColorHex: string;
  paintable: boolean;
  isGlass?: boolean;
  opacity?: number;
  supportedSurfaces: readonly SurfaceId[];
  pattern: MaterialPatternKind;
  proceduralSeed: number;
}

export interface SurfaceDescriptor {
  id: SurfaceId;
  label: string;
  description: string;
  defaultMaterialId: PbrMaterialId;
}

export const RENDER_DEFAULT_SURFACE_MATERIALS: Record<SurfaceId, PbrMaterialId> = {
  'exterior-wall': 'plaster-warm',
  'interior-wall': 'plaster-white',
  'floor-slab': 'tile-porcelain',
  'opening-frame': 'timber-door',
  'opening-glass': 'glass-clear',
  plinth: 'rcc-concrete',
};

export function normalizeRenderPaintHex(val: unknown): string | undefined {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim();
  if (!/^#[0-9a-fA-F]{6}$/.test(trimmed)) return undefined;
  return trimmed.toLowerCase();
}

export const SURFACE_DESCRIPTORS: readonly SurfaceDescriptor[] = [
  {
    id: 'exterior-wall',
    label: 'Exterior Walls',
    description: 'Outer envelope masonry, render, or cladding',
    defaultMaterialId: RENDER_DEFAULT_SURFACE_MATERIALS['exterior-wall'],
  },
  {
    id: 'interior-wall',
    label: 'Interior Partitions',
    description: 'Internal room partition plaster & paint finishes',
    defaultMaterialId: RENDER_DEFAULT_SURFACE_MATERIALS['interior-wall'],
  },
  {
    id: 'floor-slab',
    label: 'Floor Slabs',
    description: 'Primary room flooring & slab finish',
    defaultMaterialId: RENDER_DEFAULT_SURFACE_MATERIALS['floor-slab'],
  },
  {
    id: 'opening-frame',
    label: 'Frames & Doors',
    description: 'Window mullions, door frames & joinery',
    defaultMaterialId: RENDER_DEFAULT_SURFACE_MATERIALS['opening-frame'],
  },
  {
    id: 'opening-glass',
    label: 'Glazing',
    description: 'Window & skylight architectural glass',
    defaultMaterialId: RENDER_DEFAULT_SURFACE_MATERIALS['opening-glass'],
  },
  {
    id: 'plinth',
    label: 'Plinth & Apron',
    description: 'Ground apron, plinth masonry, or site paving',
    defaultMaterialId: RENDER_DEFAULT_SURFACE_MATERIALS.plinth,
  },
];

export const PAINT_SWATCH_PRESETS: ReadonlyArray<{ hex: string; name: string }> = [
  { hex: '#f4f2ec', name: 'Chalk White' },
  { hex: '#ebe2d3', name: 'Warm Sand' },
  { hex: '#d8cbb8', name: 'Limestone Putty' },
  { hex: '#c87d55', name: 'Terracotta Clay' },
  { hex: '#9db19f', name: 'Sage Chalk' },
  { hex: '#7b92a6', name: 'Slate Mist' },
  { hex: '#525866', name: 'Graphite Wash' },
];

export const PBR_MATERIAL_LIBRARY: Record<PbrMaterialId, PbrMaterialPreset> = {
  'brick-clay': {
    id: 'brick-clay',
    label: 'Kiln Clay Brick',
    category: 'masonry',
    roughness: 0.86,
    metalness: 0.0,
    visualReason:
      'High diffuse roughness (0.86) and staggered lime mortar joints keep exterior masonry crisp without plastic sheen under directional sun.',
    tileSizeM: 0.6,
    defaultColorHex: '#b45a44',
    paintable: false,
    supportedSurfaces: ['exterior-wall', 'interior-wall', 'plinth'],
    pattern: 'brick',
    proceduralSeed: 0x4b7c21,
  },
  'plaster-warm': {
    id: 'plaster-warm',
    label: 'Warm Sand Plaster',
    category: 'plaster',
    roughness: 0.82,
    metalness: 0.0,
    visualReason:
      'Sand-float cement/lime render at roughness 0.82 softens sky reflections and accepts architectural paint tint cleanly.',
    tileSizeM: 1.2,
    defaultColorHex: '#ece4d7',
    paintable: true,
    supportedSurfaces: ['exterior-wall', 'interior-wall', 'plinth'],
    pattern: 'plaster',
    proceduralSeed: 0x517cc1,
  },
  'plaster-white': {
    id: 'plaster-white',
    label: 'Mineral Paint Finish',
    category: 'plaster',
    roughness: 0.78,
    metalness: 0.0,
    visualReason:
      'Eggshell interior/exterior emulsion (roughness 0.78) lifts partition contrast without blowing highlights under ACES tone mapping.',
    tileSizeM: 1.0,
    defaultColorHex: '#f4f1ea',
    paintable: true,
    supportedSurfaces: ['exterior-wall', 'interior-wall'],
    pattern: 'plaster',
    proceduralSeed: 0x77b931,
  },
  'rcc-concrete': {
    id: 'rcc-concrete',
    label: 'Board-Formed Concrete',
    category: 'concrete',
    roughness: 0.88,
    metalness: 0.0,
    visualReason:
      'Matte cast-in-situ RCC (0.88) reads as structural concrete with faint shuttering seams for plinths, slabs, and modernist walls.',
    tileSizeM: 1.5,
    defaultColorHex: '#9aa0a6',
    paintable: false,
    supportedSurfaces: ['exterior-wall', 'interior-wall', 'floor-slab', 'plinth'],
    pattern: 'concrete',
    proceduralSeed: 0x33a1e9,
  },
  'tile-porcelain': {
    id: 'tile-porcelain',
    label: 'Vitrified Porcelain Tile',
    category: 'stone-tile',
    roughness: 0.34,
    metalness: 0.02,
    visualReason:
      'Satin-glazed 600mm porcelain tiles (roughness 0.34) catch soft interior bounce while high-roughness grout joints define module scale.',
    tileSizeM: 0.6,
    defaultColorHex: '#ddd6c8',
    paintable: false,
    supportedSurfaces: ['floor-slab'],
    pattern: 'tile',
    proceduralSeed: 0x19d4a2,
  },
  'marble-granite': {
    id: 'marble-granite',
    label: 'Honed Granite / Marble',
    category: 'stone-tile',
    roughness: 0.28,
    metalness: 0.02,
    visualReason:
      'Honed natural stone (0.28 roughness) balances specular legibility against calm mineral veining for verandahs and lobbies.',
    tileSizeM: 0.8,
    defaultColorHex: '#cfc9be',
    paintable: false,
    supportedSurfaces: ['floor-slab', 'plinth'],
    pattern: 'marble',
    proceduralSeed: 0x62f18b,
  },
  'timber-floor': {
    id: 'timber-floor',
    label: 'Seasoned Oak Plank',
    category: 'timber',
    roughness: 0.52,
    metalness: 0.0,
    visualReason:
      'Matte polyurethane timber finish (roughness 0.52) reveals warm longitudinal grain and plank joints without mirror glare.',
    tileSizeM: 0.9,
    defaultColorHex: '#b88958',
    paintable: false,
    supportedSurfaces: ['floor-slab'],
    pattern: 'wood-plank',
    proceduralSeed: 0x89c41f,
  },
  'timber-door': {
    id: 'timber-door',
    label: 'Teak Joinery Timber',
    category: 'timber',
    roughness: 0.56,
    metalness: 0.0,
    visualReason:
      'Oiled architectural hardwood (0.56 roughness) differentiates window/door mullions crisply against mineral walls.',
    tileSizeM: 0.5,
    defaultColorHex: '#7e522f',
    paintable: false,
    supportedSurfaces: ['opening-frame', 'exterior-wall'],
    pattern: 'wood-plank',
    proceduralSeed: 0x55a8b3,
  },
  'glass-clear': {
    id: 'glass-clear',
    label: 'Float Window Glass',
    category: 'glazing',
    roughness: 0.07,
    metalness: 0.08,
    opacity: 0.42,
    isGlass: true,
    visualReason:
      'Low roughness (0.07) yields crisp sky Fresnel highlights; Low tier uses transparent standard glass, Medium/High use Physical IOR/transmission.',
    tileSizeM: 1.0,
    defaultColorHex: '#8ab8d8',
    paintable: false,
    supportedSurfaces: ['opening-glass'],
    pattern: 'glass',
    proceduralSeed: 0x1029f1,
  },
  'brushed-steel': {
    id: 'brushed-steel',
    label: 'Brushed Stainless Steel',
    category: 'metal',
    roughness: 0.32,
    metalness: 0.88,
    visualReason:
      'High metalness (0.88) and satin roughness (0.32) produce authentic linear metallic highlights from the studio PMREM.',
    tileSizeM: 0.4,
    defaultColorHex: '#b8c0c8',
    paintable: false,
    supportedSurfaces: ['opening-frame', 'plinth'],
    pattern: 'brushed-metal',
    proceduralSeed: 0xc0ffee,
  },
  'aluminium-frame': {
    id: 'aluminium-frame',
    label: 'Anodized Aluminium',
    category: 'metal',
    roughness: 0.38,
    metalness: 0.82,
    visualReason:
      'Dark anodized fenestration metal (metalness 0.82, roughness 0.38) gives sharp architectural contrast around glazing.',
    tileSizeM: 0.4,
    defaultColorHex: '#333b46',
    paintable: false,
    supportedSurfaces: ['opening-frame'],
    pattern: 'brushed-metal',
    proceduralSeed: 0x2084d2,
  },
  'roof-tile': {
    id: 'roof-tile',
    label: 'Terracotta Roof Tile',
    category: 'roofing',
    roughness: 0.76,
    metalness: 0.0,
    visualReason:
      'Kiln-fired clay ribbing at roughness 0.76 provides strong sunlit ridge shadow contrast without synthetic gloss.',
    tileSizeM: 0.5,
    defaultColorHex: '#a5523b',
    paintable: false,
    supportedSurfaces: ['exterior-wall', 'plinth'],
    pattern: 'roof-tile',
    proceduralSeed: 0xa44e11,
  },
  grass: {
    id: 'grass',
    label: 'Site Lawn Turf',
    category: 'site',
    roughness: 0.92,
    metalness: 0.0,
    visualReason:
      'Very diffuse foliage scatter (roughness 0.92) anchors the building plinth onto natural site terrain.',
    tileSizeM: 2.0,
    defaultColorHex: '#5c7c48',
    paintable: false,
    supportedSurfaces: ['plinth'],
    pattern: 'grass',
    proceduralSeed: 0x3b8f24,
  },
  asphalt: {
    id: 'asphalt',
    label: 'Aggregate Asphalt',
    category: 'site',
    roughness: 0.9,
    metalness: 0.0,
    visualReason:
      'Coarse matte bitumen aggregate (roughness 0.90) delivers grounded dark foreground paving under soft shadows.',
    tileSizeM: 1.8,
    defaultColorHex: '#3a3f46',
    paintable: false,
    supportedSurfaces: ['plinth'],
    pattern: 'asphalt',
    proceduralSeed: 0x11479c,
  },
  fabric: {
    id: 'fabric',
    label: 'Acoustic Linen Weave',
    category: 'textile',
    roughness: 0.94,
    metalness: 0.0,
    visualReason:
      'Maximum diffuse yarn weave (roughness 0.94) simulates soft interior acoustic panels or upholstered partitions.',
    tileSizeM: 0.35,
    defaultColorHex: '#c8bfb0',
    paintable: true,
    supportedSurfaces: ['interior-wall', 'floor-slab'],
    pattern: 'fabric',
    proceduralSeed: 0x91e52a,
  },
};

export function getMaterialsForSurface(surfaceId: SurfaceId): PbrMaterialPreset[] {
  return Object.values(PBR_MATERIAL_LIBRARY).filter((preset) =>
    preset.supportedSurfaces.includes(surfaceId)
  );
}

export function resolveSurfaceMaterialId(
  surfaceId: SurfaceId,
  overrides?: Partial<Record<SurfaceId, PbrMaterialId>>
): PbrMaterialId {
  const candidate = overrides?.[surfaceId];
  if (candidate && candidate in PBR_MATERIAL_LIBRARY) {
    return candidate;
  }
  return RENDER_DEFAULT_SURFACE_MATERIALS[surfaceId];
}
