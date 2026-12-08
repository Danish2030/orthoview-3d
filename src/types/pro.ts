export const TIME_OF_DAY_PRESETS = ['day', 'golden', 'dusk', 'night'] as const;
export type TimeOfDayPreset = (typeof TIME_OF_DAY_PRESETS)[number];

export const ROOF_TYPES = ['flat', 'mono', 'gable'] as const;
export type RoofType = (typeof ROOF_TYPES)[number];

export const EXTERIOR_CAMERA_PRESETS = ['corner', 'front', 'aerial'] as const;
export type ExteriorCameraPreset = (typeof EXTERIOR_CAMERA_PRESETS)[number];

const TIME_PRESET_SET = new Set<string>(TIME_OF_DAY_PRESETS);
const ROOF_TYPE_SET = new Set<string>(ROOF_TYPES);

export function isTimeOfDayPreset(val: unknown): val is TimeOfDayPreset {
  return typeof val === 'string' && TIME_PRESET_SET.has(val);
}

export function isRoofType(val: unknown): val is RoofType {
  return typeof val === 'string' && ROOF_TYPE_SET.has(val);
}

export interface ProSolarConfig {
  /** Calendar date YYYY-MM-DD (manual entry; no unrequested geolocation). */
  dateISO?: string;
  /** Local clock minutes from midnight [0, 1439]. */
  minutes?: number;
  /** Observer latitude in degrees [-89.999, 89.999]. */
  latitude?: number;
  /** Observer longitude in degrees [-180, 180]. */
  longitude?: number;
  /** Optional quick time-of-day preset. */
  preset?: TimeOfDayPreset;
}

export interface ProExteriorConfig {
  /** Render grass plot, compound wall, gate, road, driveway, neighbours & trees in Realistic mode. */
  showSiteContext?: boolean;
  /** Roof massing style rendered in Realistic exterior mode. */
  roofType?: RoofType;
  /** Render projecting concrete window chajjas / sunshades. */
  showChajjas?: boolean;
  /** Render balcony slabs & railings on balcony/terrace rooms. */
  showBalcony?: boolean;
  /** Render simplified neighbouring building massing boxes outside the plot. */
  showNeighbours?: boolean;
  /** Neighbour building massing height in mm (clamped 3000..15000). */
  neighbourHeightMm?: number;
  /** Render mulberry32-seeded InstancedMesh trees & shrubs. */
  showTrees?: boolean;
  /** Deterministic seed for instanced tree placement. */
  treeSeed?: number;
}

export const ROOM_CATEGORIES = ['living', 'bedroom', 'kitchen', 'bath', 'shop', 'other'] as const;
export type RoomCategory = (typeof ROOM_CATEGORIES)[number];

export const FURNITURE_CATALOG_IDS = [
  'bed-queen',
  'wardrobe',
  'sofa-3seat',
  'dining-set',
  'tv-unit',
  'kitchen-counter',
  'wc-toilet',
  'wash-basin',
  'shower-enclosure',
  'shop-counter',
] as const;

export type FurnitureCatalogId = (typeof FURNITURE_CATALOG_IDS)[number];

const FURNITURE_CATALOG_SET = new Set<string>(FURNITURE_CATALOG_IDS);

export function isFurnitureCatalogId(val: unknown): val is FurnitureCatalogId {
  return typeof val === 'string' && FURNITURE_CATALOG_SET.has(val);
}

export interface RoomFinishOverride {
  floor?: PbrMaterialId;
  wall?: PbrMaterialId;
  ceiling?: PbrMaterialId;
  skirting?: PbrMaterialId;
  paintHex?: string;
}

export interface FurniturePlacement {
  id: string;
  catalogId: FurnitureCatalogId;
  roomId: string;
  /** Room-local centre offset in metres from room's top-left (minX, minY) corner. */
  position: { x: number; z: number };
  /** Rotation in degrees around Y axis (0..359). */
  rotationDeg: number;
  materialOverrides?: {
    primary?: PbrMaterialId;
    accent?: PbrMaterialId;
  };
}

export interface ProInteriorConfig {
  /** Render room-type floor/skirting/wall/ceiling finishes & detailed doors/windows in Realistic mode. */
  showInteriorFinishes?: boolean;
  /** Render room ceiling slabs & emissive luminaires (auto-enabled in walkthrough). */
  showCeiling?: boolean;
  /** Render placed furniture meshes in Realistic mode. */
  showFurniture?: boolean;
  /** Render capped (<= 4) shadowless warm interior point lights. */
  showInteriorLights?: boolean;
  /** Per-room finish overrides keyed by roomId. */
  roomFinishes?: Record<string, RoomFinishOverride>;
  /** Placed furniture & fixture items (room-local metres). */
  furniture?: FurniturePlacement[];
}

export type StairTreadMaterial = 'stone' | 'tile' | 'timber';
export type StairRailingStyle = 'steel' | 'glass';

export interface ProStaircaseRenderConfig {
  treadMaterial?: StairTreadMaterial;
  railingStyle?: StairRailingStyle;
}

export const SURFACE_IDS = [
  'exterior-wall',
  'interior-wall',
  'floor-slab',
  'opening-frame',
  'opening-glass',
  'plinth',
] as const;

export type SurfaceId = (typeof SURFACE_IDS)[number];

export const PBR_MATERIAL_IDS = [
  'brick-clay',
  'plaster-warm',
  'plaster-white',
  'rcc-concrete',
  'tile-porcelain',
  'marble-granite',
  'timber-floor',
  'timber-door',
  'glass-clear',
  'brushed-steel',
  'aluminium-frame',
  'roof-tile',
  'grass',
  'asphalt',
  'fabric',
] as const;

export type PbrMaterialId = (typeof PBR_MATERIAL_IDS)[number];

export const DEFAULT_SURFACE_MATERIALS: Record<SurfaceId, PbrMaterialId> = {
  'exterior-wall': 'plaster-warm',
  'interior-wall': 'plaster-white',
  'floor-slab': 'tile-porcelain',
  'opening-frame': 'timber-door',
  'opening-glass': 'glass-clear',
  plinth: 'rcc-concrete',
};

const SURFACE_SET = new Set<string>(SURFACE_IDS);
const MATERIAL_SET = new Set<string>(PBR_MATERIAL_IDS);

export function isSurfaceId(val: unknown): val is SurfaceId {
  return typeof val === 'string' && SURFACE_SET.has(val);
}

export function isPbrMaterialId(val: unknown): val is PbrMaterialId {
  return typeof val === 'string' && MATERIAL_SET.has(val);
}

export function normalizePaintHex(val: unknown): string | undefined {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim();
  if (!/^#[0-9a-fA-F]{6}$/.test(trimmed)) return undefined;
  return trimmed.toLowerCase();
}

export type UnitSystem = 'metric' | 'imperial';

export type ProModuleId =
  | 'floor-plan'
  | 'column-grid'
  | 'staircase'
  | 'elevation-section'
  | 'mep-overlay'
  | 'site-far'
  | 'boq-schedule';

export type CadLayerId = 'A-WALL' | 'A-DOOR' | 'S-COLS' | 'E-LITE' | 'P-PIPE' | 'M-HVAC' | 'A-DIMS';

export interface CadLayerConfig {
  id: CadLayerId;
  label: string;
  color: string;
  visible: boolean;
  lineWeight: number;
}

export const DEFAULT_CAD_LAYERS: CadLayerConfig[] = [
  {
    id: 'A-WALL',
    label: 'Walls & Slabs (A-WALL)',
    color: '#38bdf8',
    visible: true,
    lineWeight: 0.5,
  },
  {
    id: 'A-DOOR',
    label: 'Doors & Windows (A-DOOR)',
    color: '#fbbf24',
    visible: true,
    lineWeight: 0.25,
  },
  {
    id: 'S-COLS',
    label: 'Columns & Footings (S-COLS)',
    color: '#ef4444',
    visible: true,
    lineWeight: 0.35,
  },
  {
    id: 'E-LITE',
    label: 'Electrical & Lighting (E-LITE)',
    color: '#eab308',
    visible: true,
    lineWeight: 0.25,
  },
  {
    id: 'P-PIPE',
    label: 'Plumbing & Drainage (P-PIPE)',
    color: '#06b6d4',
    visible: true,
    lineWeight: 0.3,
  },
  {
    id: 'M-HVAC',
    label: 'HVAC & Ducts (M-HVAC)',
    color: '#a855f7',
    visible: true,
    lineWeight: 0.3,
  },
  {
    id: 'A-DIMS',
    label: 'Dimensions & Grids (A-DIMS)',
    color: '#94a3b8',
    visible: true,
    lineWeight: 0.18,
  },
];

export interface GfcRevision {
  rev: string;
  date: string;
  description: string;
  status: 'Tender' | 'Approval' | 'GFC';
}

export interface GfcSheetMeta {
  projectTitle: string;
  clientName: string;
  architectName: string;
  contractorName: string;
  drawingNo: string;
  sheetSize: 'A1' | 'A2' | 'A3';
  scale: '1:50' | '1:100' | '1:200';
  northAngle: number;
  revisions: GfcRevision[];
}

export interface ProRoomDoor {
  id: string;
  wall: 'N' | 'S' | 'E' | 'W';
  offset: number; // mm from wall start
  widthMm: number; // e.g. 900, 1000
  tag: string; // e.g. 'D1', 'D2'
}

export interface ProRoomWindow {
  id: string;
  wall: 'N' | 'S' | 'E' | 'W';
  offset: number; // mm from wall start
  widthMm: number; // e.g. 1200, 1500
  sillMm: number; // e.g. 900
  heightMm: number; // e.g. 1200
  tag: string; // e.g. 'W1', 'W2', 'V1'
}

export interface Point2D {
  x: number; // mm
  y: number; // mm
}

export interface ProRoom {
  id: string;
  name: string;
  x: number; // mm
  y: number; // mm
  width: number; // mm (X span)
  depth: number; // mm (Y span)
  /** Optional explicit closed polygon vertices (mm) for non-rectangular rooms (e.g., L-shaped). */
  polygon?: Point2D[];
  wallExtMm: number; // e.g. 230
  wallIntMm: number; // e.g. 115
  doors: ProRoomDoor[];
  windows: ProRoomWindow[];
  floorType?: 'vitrified' | 'granite' | 'anti-skid' | 'hardwood';
}

export interface ColumnItem {
  id: string;
  gridX: string;
  gridY: string;
  x: number; // mm
  y: number; // mm
  widthMm: number; // e.g. 230
  depthMm: number; // e.g. 450
  footingType: 'isolated' | 'combined' | 'raft';
  footingWidthMm: number;
  footingLengthMm: number;
  mainBarsCount: number;
  mainBarsDiaMm: number;
  stirrupDiaMm: number;
  stirrupSpacingMm: number;
}

export interface ColumnGridConfig {
  xSpans: { label: string; spanMm: number }[];
  ySpans: { label: string; spanMm: number }[];
  columns: ColumnItem[];
  showPlinthBeam: boolean;
  beamWidthMm: number;
  beamDepthMm: number;
}

export interface StaircaseConfig {
  type: 'dog-legged' | 'l-shaped' | 'open-well';
  floorHeightMm: number;
  riserMm: number;
  treadMm: number;
  flightWidthMm: number;
  waistSlabMm: number;
  landingWidthMm: number;
  handrailHeightMm: number;
}

export interface BuildingLevels {
  plinthHeightMm: number;
  floorHeightMm: number;
  sillLevelMm: number;
  lintelLevelMm: number;
  slabThicknessMm: number;
  parapetHeightMm: number;
  numFloors: number;
}

export interface SitePlotParams {
  plotWidthMm: number;
  plotDepthMm: number;
  roadWidthMm: number;
  roadLocation: 'front' | 'rear' | 'left' | 'right';
  setbackFrontMm: number;
  setbackRearMm: number;
  setbackLeftMm: number;
  setbackRightMm: number;
  proposedFloors: number;
  maxPermissibleFar: number;
  maxGroundCoveragePct: number;
  northAngleDeg: number;
}

export interface MepNode {
  id: string;
  roomId: string;
  type: 'light' | 'switch' | 'ac' | 'tap' | 'drain' | 'ic' | 'diffuser' | 'db';
  discipline: 'electrical' | 'plumbing' | 'hvac';
  x: number;
  y: number;
  tag: string;
  specs?: string;
}

export interface BoqSettings {
  brickType: 'clay-brick' | 'aac-block';
  tileSizeMm: 600 | 800;
  concreteGrade: 'M20' | 'M25';
  steelRateKg: number;
  cementBagRate: number;
}

export interface FloorPlanLevel {
  id: string;
  /** 0-based floor index: 0 = Ground Floor (Floor 1), 1 = First Floor (Floor 2), etc. */
  floorIndex: number;
  label: string;
  rooms: ProRoom[];
  /** Stairwell cutout area (m²) deducted on upper floors (floorIndex >= 1). */
  stairVoidSqM?: number;
  /** Lift shaft cutout area (m²) deducted on upper floors (floorIndex >= 1). */
  liftVoidSqM?: number;
}

export interface ProPhotoBookmark {
  id: string;
  label: string;
  pos: [number, number, number];
  target: [number, number, number];
  fov: number;
  exposure: number;
  createdAt: string;
}

export interface ProPhotoModeConfig {
  exposure?: number;
  fov?: number;
  bokehEnabled?: boolean;
  focusDistanceM?: number;
  aperture?: number;
  bookmarks?: ProPhotoBookmark[];
}

export interface ProRenderConfig {
  materials?: Partial<Record<SurfaceId, PbrMaterialId>>;
  paintColors?: Partial<Record<SurfaceId, string>>;
  /** Optional Stage 5 solar date/time/location & preset settings. */
  time?: ProSolarConfig;
  /** Optional Stage 5 exterior roof, chajja, balcony & site context settings. */
  exterior?: ProExteriorConfig;
  /** Optional Stage 6 room finishes, furniture placements & interior lighting settings. */
  interior?: ProInteriorConfig;
  /** Optional Stage 7 staircase tread & balustrade material settings. */
  staircase?: ProStaircaseRenderConfig;
  /** Optional Stage 9 Photo Mode camera, exposure, DOF & bookmarks settings. */
  photo?: ProPhotoModeConfig;
}

export interface ProProjectState {
  id: string;
  name: string;
  unitSystem: UnitSystem;
  activeLayerIds: CadLayerId[];
  layers: CadLayerConfig[];
  /** Ground floor rooms (Floor 1); remains canonical for single-plan and legacy v4.1 projects. */
  rooms: ProRoom[];
  /** Optional per-floor plans & upper-floor stair/lift cutout voids (when customized). */
  floorPlans?: FloorPlanLevel[];
  buildingLevels: BuildingLevels;
  columnGrid: ColumnGridConfig;
  staircase: StaircaseConfig;
  sitePlot: SitePlotParams;
  mepNodes: MepNode[];
  gfcMeta: GfcSheetMeta;
  boqSettings: BoqSettings;
  /** Optional additive PBR surface material & tint assignments (Stage 4; __vdSchema remains 1 per A10). */
  render?: ProRenderConfig;
  /** Opaque, size-limited bag of unrecognized root fields preserved across round-trips. Never read or rendered by UI or exports. */
  readonly _preservedUnknown?: Record<string, unknown>;
}

export const DEFAULT_PRO_PROJECT: ProProjectState = {
  id: 'proj-default-2bhk',
  name: 'Sunrise Villa (2BHK G+1)',
  unitSystem: 'metric',
  activeLayerIds: ['A-WALL', 'A-DOOR', 'S-COLS', 'E-LITE', 'P-PIPE', 'M-HVAC', 'A-DIMS'],
  layers: DEFAULT_CAD_LAYERS,
  rooms: [
    {
      id: 'room-1',
      name: 'Sit-Out / Verandah',
      x: 0,
      y: 0,
      width: 4500,
      depth: 1800,
      wallExtMm: 230,
      wallIntMm: 115,
      doors: [{ id: 'd-so-1', wall: 'S', offset: 1600, widthMm: 1200, tag: 'D-Main' }],
      windows: [],
      floorType: 'granite',
    },
    {
      id: 'room-2',
      name: 'Living & Dining Room',
      x: 0,
      y: 1800,
      width: 4500,
      depth: 4200,
      wallExtMm: 230,
      wallIntMm: 115,
      doors: [
        { id: 'd-liv-1', wall: 'N', offset: 1800, widthMm: 1000, tag: 'D1' },
        { id: 'd-liv-2', wall: 'E', offset: 2200, widthMm: 900, tag: 'D2' },
      ],
      windows: [
        {
          id: 'w-liv-1',
          wall: 'W',
          offset: 1200,
          widthMm: 1500,
          sillMm: 900,
          heightMm: 1200,
          tag: 'W1',
        },
        {
          id: 'w-liv-2',
          wall: 'W',
          offset: 2800,
          widthMm: 1200,
          sillMm: 900,
          heightMm: 1200,
          tag: 'W2',
        },
      ],
      floorType: 'vitrified',
    },
    {
      id: 'room-3',
      name: 'Kitchen & Utility',
      x: 4500,
      y: 1800,
      width: 3200,
      depth: 3000,
      wallExtMm: 230,
      wallIntMm: 115,
      doors: [{ id: 'd-kit-1', wall: 'W', offset: 800, widthMm: 900, tag: 'D2' }],
      windows: [
        {
          id: 'w-kit-1',
          wall: 'E',
          offset: 1000,
          widthMm: 1200,
          sillMm: 1050,
          heightMm: 1000,
          tag: 'W3',
        },
      ],
      floorType: 'anti-skid',
    },
    {
      id: 'room-4',
      name: 'Master Bedroom',
      x: 0,
      y: 6000,
      width: 4000,
      depth: 3800,
      wallExtMm: 230,
      wallIntMm: 115,
      doors: [{ id: 'd-mbr-1', wall: 'S', offset: 1000, widthMm: 900, tag: 'D2' }],
      windows: [
        {
          id: 'w-mbr-1',
          wall: 'W',
          offset: 1200,
          widthMm: 1500,
          sillMm: 900,
          heightMm: 1200,
          tag: 'W1',
        },
        {
          id: 'w-mbr-2',
          wall: 'N',
          offset: 1400,
          widthMm: 1200,
          sillMm: 900,
          heightMm: 1200,
          tag: 'W2',
        },
      ],
      floorType: 'hardwood',
    },
    {
      id: 'room-5',
      name: 'Bedroom 2',
      x: 4000,
      y: 4800,
      width: 3700,
      depth: 3400,
      wallExtMm: 230,
      wallIntMm: 115,
      doors: [{ id: 'd-bed2-1', wall: 'W', offset: 800, widthMm: 900, tag: 'D2' }],
      windows: [
        {
          id: 'w-bed2-1',
          wall: 'E',
          offset: 1100,
          widthMm: 1400,
          sillMm: 900,
          heightMm: 1200,
          tag: 'W2',
        },
      ],
      floorType: 'vitrified',
    },
    {
      id: 'room-6',
      name: 'Common Toilet / Bath',
      x: 4500,
      y: 8200,
      width: 2400,
      depth: 1600,
      wallExtMm: 230,
      wallIntMm: 115,
      doors: [{ id: 'd-bth-1', wall: 'W', offset: 400, widthMm: 750, tag: 'D3' }],
      windows: [
        {
          id: 'w-bth-1',
          wall: 'N',
          offset: 800,
          widthMm: 600,
          sillMm: 1800,
          heightMm: 600,
          tag: 'V1',
        },
      ],
      floorType: 'anti-skid',
    },
  ],
  buildingLevels: {
    plinthHeightMm: 600,
    floorHeightMm: 3000,
    sillLevelMm: 900,
    lintelLevelMm: 2100,
    slabThicknessMm: 125,
    parapetHeightMm: 900,
    numFloors: 1,
  },
  columnGrid: {
    xSpans: [
      { label: 'A-B', spanMm: 4500 },
      { label: 'B-C', spanMm: 3200 },
    ],
    ySpans: [
      { label: '1-2', spanMm: 1800 },
      { label: '2-3', spanMm: 4200 },
      { label: '3-4', spanMm: 3800 },
    ],
    columns: [
      {
        id: 'c1',
        gridX: 'A',
        gridY: '1',
        x: 0,
        y: 0,
        widthMm: 230,
        depthMm: 300,
        footingType: 'isolated',
        footingWidthMm: 1000,
        footingLengthMm: 1000,
        mainBarsCount: 6,
        mainBarsDiaMm: 16,
        stirrupDiaMm: 8,
        stirrupSpacingMm: 150,
      },
      {
        id: 'c2',
        gridX: 'B',
        gridY: '1',
        x: 4500,
        y: 0,
        widthMm: 230,
        depthMm: 300,
        footingType: 'isolated',
        footingWidthMm: 1000,
        footingLengthMm: 1000,
        mainBarsCount: 6,
        mainBarsDiaMm: 16,
        stirrupDiaMm: 8,
        stirrupSpacingMm: 150,
      },
      {
        id: 'c3',
        gridX: 'A',
        gridY: '2',
        x: 0,
        y: 1800,
        widthMm: 230,
        depthMm: 300,
        footingType: 'isolated',
        footingWidthMm: 1000,
        footingLengthMm: 1000,
        mainBarsCount: 6,
        mainBarsDiaMm: 16,
        stirrupDiaMm: 8,
        stirrupSpacingMm: 150,
      },
      {
        id: 'c4',
        gridX: 'B',
        gridY: '2',
        x: 4500,
        y: 1800,
        widthMm: 230,
        depthMm: 300,
        footingType: 'isolated',
        footingWidthMm: 1150,
        footingLengthMm: 1150,
        mainBarsCount: 8,
        mainBarsDiaMm: 16,
        stirrupDiaMm: 8,
        stirrupSpacingMm: 150,
      },
      {
        id: 'c5',
        gridX: 'C',
        gridY: '2',
        x: 7700,
        y: 1800,
        widthMm: 230,
        depthMm: 300,
        footingType: 'isolated',
        footingWidthMm: 1000,
        footingLengthMm: 1000,
        mainBarsCount: 6,
        mainBarsDiaMm: 16,
        stirrupDiaMm: 8,
        stirrupSpacingMm: 150,
      },
      {
        id: 'c6',
        gridX: 'A',
        gridY: '3',
        x: 0,
        y: 6000,
        widthMm: 230,
        depthMm: 300,
        footingType: 'isolated',
        footingWidthMm: 1150,
        footingLengthMm: 1150,
        mainBarsCount: 8,
        mainBarsDiaMm: 16,
        stirrupDiaMm: 8,
        stirrupSpacingMm: 150,
      },
      {
        id: 'c7',
        gridX: 'B',
        gridY: '3',
        x: 4500,
        y: 6000,
        widthMm: 230,
        depthMm: 300,
        footingType: 'isolated',
        footingWidthMm: 1150,
        footingLengthMm: 1150,
        mainBarsCount: 8,
        mainBarsDiaMm: 16,
        stirrupDiaMm: 8,
        stirrupSpacingMm: 150,
      },
      {
        id: 'c8',
        gridX: 'C',
        gridY: '3',
        x: 7700,
        y: 6000,
        widthMm: 230,
        depthMm: 300,
        footingType: 'isolated',
        footingWidthMm: 1000,
        footingLengthMm: 1000,
        mainBarsCount: 6,
        mainBarsDiaMm: 16,
        stirrupDiaMm: 8,
        stirrupSpacingMm: 150,
      },
      {
        id: 'c9',
        gridX: 'A',
        gridY: '4',
        x: 0,
        y: 9800,
        widthMm: 230,
        depthMm: 300,
        footingType: 'isolated',
        footingWidthMm: 1000,
        footingLengthMm: 1000,
        mainBarsCount: 6,
        mainBarsDiaMm: 16,
        stirrupDiaMm: 8,
        stirrupSpacingMm: 150,
      },
      {
        id: 'c10',
        gridX: 'B',
        gridY: '4',
        x: 4500,
        y: 9800,
        widthMm: 230,
        depthMm: 300,
        footingType: 'isolated',
        footingWidthMm: 1000,
        footingLengthMm: 1000,
        mainBarsCount: 6,
        mainBarsDiaMm: 16,
        stirrupDiaMm: 8,
        stirrupSpacingMm: 150,
      },
    ],
    showPlinthBeam: true,
    beamWidthMm: 230,
    beamDepthMm: 380,
  },
  staircase: {
    type: 'dog-legged',
    floorHeightMm: 3000,
    riserMm: 150,
    treadMm: 300,
    flightWidthMm: 1000,
    waistSlabMm: 150,
    landingWidthMm: 1000,
    handrailHeightMm: 900,
  },
  sitePlot: {
    plotWidthMm: 15000,
    plotDepthMm: 20000,
    roadWidthMm: 9000,
    roadLocation: 'front',
    setbackFrontMm: 3000,
    setbackRearMm: 2000,
    setbackLeftMm: 1500,
    setbackRightMm: 1500,
    proposedFloors: 1,
    maxPermissibleFar: 2.0,
    maxGroundCoveragePct: 60,
    northAngleDeg: 0,
  },
  mepNodes: [
    {
      id: 'mep-1',
      roomId: 'room-1',
      type: 'light',
      discipline: 'electrical',
      x: 2250,
      y: 900,
      tag: 'L1',
      specs: '12W Warm Recessed LED',
    },
    {
      id: 'mep-2',
      roomId: 'room-2',
      type: 'db',
      discipline: 'electrical',
      x: 200,
      y: 2200,
      tag: 'DB-1',
      specs: '8-Way 3-Phase MCB DB',
    },
    {
      id: 'mep-3',
      roomId: 'room-2',
      type: 'light',
      discipline: 'electrical',
      x: 2250,
      y: 3900,
      tag: 'L2',
      specs: '18W Panel Light',
    },
    {
      id: 'mep-4',
      roomId: 'room-2',
      type: 'ac',
      discipline: 'electrical',
      x: 4300,
      y: 3000,
      tag: 'AC-1',
      specs: '1.5 Ton Split AC Point',
    },
    {
      id: 'mep-5',
      roomId: 'room-3',
      type: 'tap',
      discipline: 'plumbing',
      x: 6500,
      y: 2200,
      tag: 'SINK-1',
      specs: 'Kitchen Double Bowl SS Sink',
    },
    {
      id: 'mep-6',
      roomId: 'room-3',
      type: 'drain',
      discipline: 'plumbing',
      x: 6700,
      y: 2000,
      tag: 'GT-1',
      specs: '75mm Nahani Trap',
    },
    {
      id: 'mep-7',
      roomId: 'room-6',
      type: 'tap',
      discipline: 'plumbing',
      x: 5000,
      y: 8800,
      tag: 'EWC-1',
      specs: 'Wall-Hung Commode with Flush Valve',
    },
    {
      id: 'mep-8',
      roomId: 'room-6',
      type: 'drain',
      discipline: 'plumbing',
      x: 5200,
      y: 9000,
      tag: 'IC-1',
      specs: '110mm Soil Pipe to Inspection Chamber',
    },
    {
      id: 'mep-9',
      roomId: 'room-4',
      type: 'diffuser',
      discipline: 'hvac',
      x: 2000,
      y: 7900,
      tag: 'DIFF-1',
      specs: 'Linear Slot Supply Diffuser',
    },
  ],
  gfcMeta: {
    projectTitle: 'Sunrise Villa Residential Project',
    clientName: 'Er. Rajesh & Family',
    architectName: 'Studio ArchForm / VectorDesk',
    contractorName: 'BuildCon Infrastructure Ltd.',
    drawingNo: 'VD-GFC-01',
    sheetSize: 'A1',
    scale: '1:100',
    northAngle: 0,
    revisions: [
      { rev: 'R0', date: '12/10/2026', description: 'Initial Concept & Tender', status: 'Tender' },
      {
        rev: 'R1',
        date: '04/11/2026',
        description: 'Client Approval & Municipal Check',
        status: 'Approval',
      },
      {
        rev: 'R2',
        date: '25/11/2026',
        description: 'Good For Construction Release',
        status: 'GFC',
      },
    ],
  },
  boqSettings: {
    brickType: 'clay-brick',
    tileSizeMm: 600,
    concreteGrade: 'M25',
    steelRateKg: 78,
    cementBagRate: 420,
  },
};

const finiteNum = (val: unknown, fallback: number, min = -Infinity, max = Infinity): number => {
  if (val === null || val === undefined || val === '' || typeof val === 'boolean') {
    return fallback;
  }
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
};

/**
 * Generates an aligned RCC column grid & footing layout directly from active floor plan rooms.
 */
export function buildColumnGridFromRooms(
  rooms: ProRoom[],
  existing?: Partial<ColumnGridConfig>,
  numFloors = 1
): ColumnGridConfig {
  const safeRooms = rooms.length > 0 ? rooms : DEFAULT_PRO_PROJECT.rooms;
  const xsSet = new Set<number>();
  const ysSet = new Set<number>();

  for (const r of safeRooms) {
    xsSet.add(Math.round(r.x));
    xsSet.add(Math.round(r.x + r.width));
    ysSet.add(Math.round(r.y));
    ysSet.add(Math.round(r.y + r.depth));
  }

  // Collapse lines closer than 700mm to avoid redundant congested columns
  const collapseCoords = (sorted: number[]): number[] => {
    const out: number[] = [];
    for (const v of sorted) {
      if (out.length === 0 || v - out[out.length - 1] >= 700) {
        out.push(v);
      }
    }
    return out;
  };

  const xs = collapseCoords(Array.from(xsSet).sort((a, b) => a - b));
  const ys = collapseCoords(Array.from(ysSet).sort((a, b) => a - b));

  const xLabels = xs.map((_, i) => String.fromCharCode(65 + (i % 26)));
  const yLabels = ys.map((_, i) => String(i + 1));

  const xSpans: { label: string; spanMm: number }[] = [];
  for (let i = 0; i < xs.length - 1; i++) {
    xSpans.push({ label: `${xLabels[i]}-${xLabels[i + 1]}`, spanMm: xs[i + 1] - xs[i] });
  }

  const ySpans: { label: string; spanMm: number }[] = [];
  for (let i = 0; i < ys.length - 1; i++) {
    ySpans.push({ label: `${yLabels[i]}-${yLabels[i + 1]}`, spanMm: ys[i + 1] - ys[i] });
  }

  const columns: ColumnItem[] = [];
  let colIdx = 1;
  for (let yi = 0; yi < ys.length; yi++) {
    for (let xi = 0; xi < xs.length; xi++) {
      const gx = xs[xi];
      const gy = ys[yi];
      // Place columns near any room corner (within tolerance) so open overhangs aren't needlessly studded
      const touchesRoomCorner = safeRooms.some(
        (r) =>
          (Math.abs(r.x - gx) <= 750 || Math.abs(r.x + r.width - gx) <= 750) &&
          (Math.abs(r.y - gy) <= 750 || Math.abs(r.y + r.depth - gy) <= 750)
      );
      if (!touchesRoomCorner) continue;

      const isInterior = xi > 0 && xi < xs.length - 1 && yi > 0 && yi < ys.length - 1;
      const isMultiStorey = numFloors >= 2;
      const colDepthMm = isMultiStorey ? 450 : 300;
      const footSizeMm = isMultiStorey ? (isInterior ? 1650 : 1500) : isInterior ? 1150 : 1000;
      columns.push({
        id: `c${colIdx++}`,
        gridX: xLabels[xi],
        gridY: yLabels[yi],
        x: gx,
        y: gy,
        widthMm: 230,
        depthMm: colDepthMm,
        footingType: 'isolated',
        footingWidthMm: footSizeMm,
        footingLengthMm: footSizeMm,
        mainBarsCount: isInterior ? 8 : 6,
        mainBarsDiaMm: 16,
        stirrupDiaMm: 8,
        stirrupSpacingMm: 150,
      });
    }
  }

  return {
    xSpans: xSpans.length > 0 ? xSpans : DEFAULT_PRO_PROJECT.columnGrid.xSpans,
    ySpans: ySpans.length > 0 ? ySpans : DEFAULT_PRO_PROJECT.columnGrid.ySpans,
    columns: columns.length > 0 ? columns : DEFAULT_PRO_PROJECT.columnGrid.columns,
    showPlinthBeam: typeof existing?.showPlinthBeam === 'boolean' ? existing.showPlinthBeam : true,
    beamWidthMm: finiteNum(existing?.beamWidthMm, 230, 150, 450),
    beamDepthMm: finiteNum(existing?.beamDepthMm, 380, 200, 750),
  };
}

function sanitizeRoomsList(rawRooms: unknown, fallbackRooms: ProRoom[]): ProRoom[] {
  if (!Array.isArray(rawRooms) || rawRooms.length === 0) {
    return fallbackRooms;
  }
  return rawRooms.map((r, idx) => {
    const width = finiteNum(r?.width, 3600, 900, 30000);
    const depth = finiteNum(r?.depth, 3000, 900, 30000);
    const sanitizedPolygon: Point2D[] | undefined =
      Array.isArray(r?.polygon) && r.polygon.length >= 3
        ? r.polygon
            .filter(
              (pt: unknown): pt is Point2D =>
                Boolean(pt) &&
                typeof pt === 'object' &&
                Number.isFinite((pt as Point2D).x) &&
                Number.isFinite((pt as Point2D).y)
            )
            .map((pt: Point2D) => ({
              x: finiteNum(pt.x, 0, -50000, 50000),
              y: finiteNum(pt.y, 0, -50000, 50000),
            }))
        : undefined;
    const baseRoom: ProRoom = {
      ...DEFAULT_PRO_PROJECT.rooms[0],
      ...r,
      id: typeof r?.id === 'string' && r.id ? r.id : `room-recovered-${idx + 1}`,
      name: typeof r?.name === 'string' && r.name ? r.name : `Room ${idx + 1}`,
      x: finiteNum(r?.x, 0, -50000, 50000),
      y: finiteNum(r?.y, 0, -50000, 50000),
      width,
      depth,
      wallExtMm: finiteNum(r?.wallExtMm, 230, 75, 600),
      wallIntMm: finiteNum(r?.wallIntMm, 115, 75, 450),
      floorType:
        r?.floorType === 'vitrified' ||
        r?.floorType === 'granite' ||
        r?.floorType === 'anti-skid' ||
        r?.floorType === 'hardwood'
          ? r.floorType
          : 'vitrified',
      doors: Array.isArray(r?.doors)
        ? r.doors.map((d: ProRoomDoor, di: number) => ({
            id: d?.id || `d-rec-${idx}-${di}`,
            wall:
              d?.wall === 'N' || d?.wall === 'S' || d?.wall === 'E' || d?.wall === 'W'
                ? d.wall
                : 'S',
            offset: finiteNum(d?.offset, 600, 0, 25000),
            widthMm: finiteNum(d?.widthMm, 900, 600, 3000),
            tag: typeof d?.tag === 'string' && d.tag ? d.tag : `D${di + 1}`,
          }))
        : [],
      windows: Array.isArray(r?.windows)
        ? r.windows.map((w: ProRoomWindow, wi: number) => ({
            id: w?.id || `w-rec-${idx}-${wi}`,
            wall:
              w?.wall === 'N' || w?.wall === 'S' || w?.wall === 'E' || w?.wall === 'W'
                ? w.wall
                : 'N',
            offset: finiteNum(w?.offset, 600, 0, 25000),
            widthMm: finiteNum(w?.widthMm, 1200, 400, 4000),
            sillMm: finiteNum(w?.sillMm, 900, 0, 2100),
            heightMm: finiteNum(w?.heightMm, 1200, 400, 2400),
            tag: typeof w?.tag === 'string' && w.tag ? w.tag : `W${wi + 1}`,
          }))
        : [],
    };
    if (sanitizedPolygon && sanitizedPolygon.length >= 3) {
      baseRoom.polygon = sanitizedPolygon;
    } else {
      delete baseRoom.polygon;
    }
    return baseRoom;
  });
}

export const MAX_PRESERVED_UNKNOWN_BYTES = 16 * 1024;
export const MAX_PRESERVED_UNKNOWN_KEYS = 32;
export const MAX_PRESERVED_UNKNOWN_DEPTH = 4;

const FORBIDDEN_BAG_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const KNOWN_PRO_PROJECT_KEYS = new Set([
  'id',
  'name',
  'unitSystem',
  'activeLayerIds',
  'layers',
  'rooms',
  'floorPlans',
  'buildingLevels',
  'columnGrid',
  'staircase',
  'sitePlot',
  'mepNodes',
  'gfcMeta',
  'boqSettings',
  'render',
  '_preservedUnknown',
]);

function sanitizeProRenderConfig(rawRender: unknown): ProRenderConfig | undefined {
  if (!rawRender || typeof rawRender !== 'object' || Array.isArray(rawRender)) {
    return undefined;
  }
  const rec = rawRender as Record<string, unknown>;

  let cleanMaterials: Partial<Record<SurfaceId, PbrMaterialId>> | undefined;
  if (rec.materials && typeof rec.materials === 'object' && !Array.isArray(rec.materials)) {
    const rawMats = rec.materials as Record<string, unknown>;
    const matOut: Partial<Record<SurfaceId, PbrMaterialId>> = {};
    for (const surfaceId of SURFACE_IDS) {
      const candidate = rawMats[surfaceId];
      if (isPbrMaterialId(candidate)) {
        matOut[surfaceId] = candidate;
      }
    }
    if (Object.keys(matOut).length > 0) {
      cleanMaterials = matOut;
    }
  }

  let cleanPaintColors: Partial<Record<SurfaceId, string>> | undefined;
  if (rec.paintColors && typeof rec.paintColors === 'object' && !Array.isArray(rec.paintColors)) {
    const rawColors = rec.paintColors as Record<string, unknown>;
    const colorOut: Partial<Record<SurfaceId, string>> = {};
    for (const [k, v] of Object.entries(rawColors)) {
      if (!isSurfaceId(k)) continue;
      const hex = normalizePaintHex(v);
      if (hex) {
        colorOut[k] = hex;
      }
    }
    if (Object.keys(colorOut).length > 0) {
      cleanPaintColors = colorOut;
    }
  }

  let cleanTime: ProSolarConfig | undefined;
  if (rec.time && typeof rec.time === 'object' && !Array.isArray(rec.time)) {
    const rawTime = rec.time as Record<string, unknown>;
    const tOut: ProSolarConfig = {};
    if (typeof rawTime.dateISO === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawTime.dateISO.trim())) {
      tOut.dateISO = rawTime.dateISO.trim();
    }
    if (typeof rawTime.minutes === 'number' && Number.isFinite(rawTime.minutes)) {
      tOut.minutes = Math.max(0, Math.min(1439, Math.round(rawTime.minutes)));
    }
    if (typeof rawTime.latitude === 'number' && Number.isFinite(rawTime.latitude)) {
      tOut.latitude = Math.max(-89.999, Math.min(89.999, rawTime.latitude));
    }
    if (typeof rawTime.longitude === 'number' && Number.isFinite(rawTime.longitude)) {
      tOut.longitude = Math.max(-180, Math.min(180, rawTime.longitude));
    }
    if (isTimeOfDayPreset(rawTime.preset)) {
      tOut.preset = rawTime.preset;
    }
    if (Object.keys(tOut).length > 0) {
      cleanTime = tOut;
    }
  }

  let cleanExterior: ProExteriorConfig | undefined;
  if (rec.exterior && typeof rec.exterior === 'object' && !Array.isArray(rec.exterior)) {
    const rawExt = rec.exterior as Record<string, unknown>;
    const eOut: ProExteriorConfig = {};
    if (typeof rawExt.showSiteContext === 'boolean') eOut.showSiteContext = rawExt.showSiteContext;
    if (isRoofType(rawExt.roofType)) eOut.roofType = rawExt.roofType;
    if (typeof rawExt.showChajjas === 'boolean') eOut.showChajjas = rawExt.showChajjas;
    if (typeof rawExt.showBalcony === 'boolean') eOut.showBalcony = rawExt.showBalcony;
    if (typeof rawExt.showNeighbours === 'boolean') eOut.showNeighbours = rawExt.showNeighbours;
    if (typeof rawExt.neighbourHeightMm === 'number' && Number.isFinite(rawExt.neighbourHeightMm)) {
      eOut.neighbourHeightMm = Math.max(
        3000,
        Math.min(15000, Math.round(rawExt.neighbourHeightMm))
      );
    }
    if (typeof rawExt.showTrees === 'boolean') eOut.showTrees = rawExt.showTrees;
    if (typeof rawExt.treeSeed === 'number' && Number.isFinite(rawExt.treeSeed)) {
      eOut.treeSeed = Math.max(1, Math.min(999999, Math.round(rawExt.treeSeed)));
    }
    if (Object.keys(eOut).length > 0) {
      cleanExterior = eOut;
    }
  }

  let cleanInterior: ProInteriorConfig | undefined;
  if (rec.interior && typeof rec.interior === 'object' && !Array.isArray(rec.interior)) {
    const rawInt = rec.interior as Record<string, unknown>;
    const iOut: ProInteriorConfig = {};
    if (typeof rawInt.showInteriorFinishes === 'boolean') {
      iOut.showInteriorFinishes = rawInt.showInteriorFinishes;
    }
    if (typeof rawInt.showCeiling === 'boolean') {
      iOut.showCeiling = rawInt.showCeiling;
    }
    if (typeof rawInt.showFurniture === 'boolean') {
      iOut.showFurniture = rawInt.showFurniture;
    }
    if (typeof rawInt.showInteriorLights === 'boolean') {
      iOut.showInteriorLights = rawInt.showInteriorLights;
    }

    if (
      rawInt.roomFinishes &&
      typeof rawInt.roomFinishes === 'object' &&
      !Array.isArray(rawInt.roomFinishes)
    ) {
      const finOut: Record<string, RoomFinishOverride> = {};
      for (const [roomId, rawFin] of Object.entries(
        rawInt.roomFinishes as Record<string, unknown>
      )) {
        if (!roomId || typeof rawFin !== 'object' || !rawFin || Array.isArray(rawFin)) continue;
        const rf = rawFin as Record<string, unknown>;
        const cleanFin: RoomFinishOverride = {};
        if (isPbrMaterialId(rf.floor)) cleanFin.floor = rf.floor;
        if (isPbrMaterialId(rf.wall)) cleanFin.wall = rf.wall;
        if (isPbrMaterialId(rf.ceiling)) cleanFin.ceiling = rf.ceiling;
        if (isPbrMaterialId(rf.skirting)) cleanFin.skirting = rf.skirting;
        const hex = normalizePaintHex(rf.paintHex);
        if (hex) cleanFin.paintHex = hex;
        if (Object.keys(cleanFin).length > 0) {
          finOut[roomId] = cleanFin;
        }
      }
      if (Object.keys(finOut).length > 0) {
        iOut.roomFinishes = finOut;
      }
    }

    if (Array.isArray(rawInt.furniture)) {
      const furnOut: FurniturePlacement[] = [];
      const seenIds = new Set<string>();
      for (const entry of rawInt.furniture.slice(0, 120)) {
        if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
        const e = entry as Record<string, unknown>;
        if (
          typeof e.id !== 'string' ||
          !e.id.trim() ||
          seenIds.has(e.id.trim()) ||
          !isFurnitureCatalogId(e.catalogId) ||
          typeof e.roomId !== 'string' ||
          !e.roomId.trim()
        ) {
          continue;
        }
        const pos =
          e.position && typeof e.position === 'object' && !Array.isArray(e.position)
            ? (e.position as Record<string, unknown>)
            : null;
        if (!pos || typeof pos.x !== 'number' || typeof pos.z !== 'number') continue;
        if (!Number.isFinite(pos.x) || !Number.isFinite(pos.z)) continue;
        const rawRot =
          typeof e.rotationDeg === 'number' && Number.isFinite(e.rotationDeg) ? e.rotationDeg : 0;
        const normRot = ((Math.round(rawRot) % 360) + 360) % 360;

        let materialOverrides: FurniturePlacement['materialOverrides'];
        if (
          e.materialOverrides &&
          typeof e.materialOverrides === 'object' &&
          !Array.isArray(e.materialOverrides)
        ) {
          const mo = e.materialOverrides as Record<string, unknown>;
          const cleanMo: { primary?: PbrMaterialId; accent?: PbrMaterialId } = {};
          if (isPbrMaterialId(mo.primary)) cleanMo.primary = mo.primary;
          if (isPbrMaterialId(mo.accent)) cleanMo.accent = mo.accent;
          if (Object.keys(cleanMo).length > 0) {
            materialOverrides = cleanMo;
          }
        }

        const cleanId = e.id.trim();
        seenIds.add(cleanId);
        furnOut.push({
          id: cleanId,
          catalogId: e.catalogId,
          roomId: e.roomId.trim(),
          position: {
            x: Math.max(0.05, Math.min(40, Math.round(pos.x * 1000) / 1000)),
            z: Math.max(0.05, Math.min(40, Math.round(pos.z * 1000) / 1000)),
          },
          rotationDeg: normRot,
          ...(materialOverrides ? { materialOverrides } : {}),
        });
      }
      if (furnOut.length > 0) {
        iOut.furniture = furnOut;
      }
    }

    if (Object.keys(iOut).length > 0) {
      cleanInterior = iOut;
    }
  }

  let cleanStaircase: ProStaircaseRenderConfig | undefined;
  if (rec.staircase && typeof rec.staircase === 'object' && !Array.isArray(rec.staircase)) {
    const rawSt = rec.staircase as Record<string, unknown>;
    const stOut: ProStaircaseRenderConfig = {};
    if (
      rawSt.treadMaterial === 'stone' ||
      rawSt.treadMaterial === 'tile' ||
      rawSt.treadMaterial === 'timber'
    ) {
      stOut.treadMaterial = rawSt.treadMaterial;
    }
    if (rawSt.railingStyle === 'steel' || rawSt.railingStyle === 'glass') {
      stOut.railingStyle = rawSt.railingStyle;
    }
    if (Object.keys(stOut).length > 0) {
      cleanStaircase = stOut;
    }
  }

  let cleanPhoto: ProPhotoModeConfig | undefined;
  if (rec.photo && typeof rec.photo === 'object' && !Array.isArray(rec.photo)) {
    const rawPh = rec.photo as Record<string, unknown>;
    const phOut: ProPhotoModeConfig = {};
    if (typeof rawPh.exposure === 'number' && Number.isFinite(rawPh.exposure)) {
      phOut.exposure = Math.max(0.2, Math.min(2.5, Math.round(rawPh.exposure * 100) / 100));
    }
    if (typeof rawPh.fov === 'number' && Number.isFinite(rawPh.fov)) {
      phOut.fov = Math.max(18, Math.min(85, Math.round(rawPh.fov)));
    }
    if (typeof rawPh.bokehEnabled === 'boolean') {
      phOut.bokehEnabled = rawPh.bokehEnabled;
    }
    if (typeof rawPh.focusDistanceM === 'number' && Number.isFinite(rawPh.focusDistanceM)) {
      phOut.focusDistanceM = Math.max(1, Math.min(80, Math.round(rawPh.focusDistanceM * 10) / 10));
    }
    if (typeof rawPh.aperture === 'number' && Number.isFinite(rawPh.aperture)) {
      phOut.aperture = Math.max(0.0001, Math.min(0.02, rawPh.aperture));
    }
    if (Array.isArray(rawPh.bookmarks)) {
      const bms: ProPhotoBookmark[] = [];
      for (const b of rawPh.bookmarks.slice(0, 12)) {
        if (!b || typeof b !== 'object' || Array.isArray(b)) continue;
        const bm = b as Record<string, unknown>;
        if (
          typeof bm.id !== 'string' ||
          typeof bm.label !== 'string' ||
          !Array.isArray(bm.pos) ||
          bm.pos.length !== 3 ||
          !Array.isArray(bm.target) ||
          bm.target.length !== 3
        ) {
          continue;
        }
        const pos = bm.pos.map((n) => (typeof n === 'number' && Number.isFinite(n) ? n : 0)) as [
          number,
          number,
          number,
        ];
        const target = bm.target.map((n) =>
          typeof n === 'number' && Number.isFinite(n) ? n : 0
        ) as [number, number, number];
        bms.push({
          id: bm.id.slice(0, 48),
          label: bm.label.slice(0, 64),
          pos,
          target,
          fov:
            typeof bm.fov === 'number' && Number.isFinite(bm.fov)
              ? Math.max(18, Math.min(85, Math.round(bm.fov)))
              : 42,
          exposure:
            typeof bm.exposure === 'number' && Number.isFinite(bm.exposure)
              ? Math.max(0.2, Math.min(2.5, Math.round(bm.exposure * 100) / 100))
              : 1.0,
          createdAt: typeof bm.createdAt === 'string' ? bm.createdAt.slice(0, 40) : '',
        });
      }
      if (bms.length > 0) phOut.bookmarks = bms;
    }
    if (Object.keys(phOut).length > 0) {
      cleanPhoto = phOut;
    }
  }

  if (
    !cleanMaterials &&
    !cleanPaintColors &&
    !cleanTime &&
    !cleanExterior &&
    !cleanInterior &&
    !cleanStaircase &&
    !cleanPhoto
  ) {
    return undefined;
  }
  return {
    ...(cleanMaterials ? { materials: cleanMaterials } : {}),
    ...(cleanPaintColors ? { paintColors: cleanPaintColors } : {}),
    ...(cleanTime ? { time: cleanTime } : {}),
    ...(cleanExterior ? { exterior: cleanExterior } : {}),
    ...(cleanInterior ? { interior: cleanInterior } : {}),
    ...(cleanStaircase ? { staircase: cleanStaircase } : {}),
    ...(cleanPhoto ? { photo: cleanPhoto } : {}),
  };
}

function cloneBoundedJsonValue(val: unknown, depth: number): unknown {
  if (val === null) return null;
  if (typeof val === 'boolean' || typeof val === 'string') return val;
  if (typeof val === 'number') return Number.isFinite(val) ? val : undefined;
  if (depth >= MAX_PRESERVED_UNKNOWN_DEPTH) return undefined;

  if (Array.isArray(val)) {
    const out: unknown[] = [];
    for (let i = 0; i < val.length; i += 1) {
      const cleaned = cloneBoundedJsonValue(val[i], depth + 1);
      if (cleaned !== undefined) {
        out.push(cleaned);
      }
    }
    return out;
  }

  if (typeof val === 'object') {
    const src = val as Record<string, unknown>;
    const out: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
    const normalized: Record<string, unknown> = {};
    for (const key of Object.keys(src)) {
      if (FORBIDDEN_BAG_KEYS.has(key)) continue;
      const cleaned = cloneBoundedJsonValue(src[key], depth + 1);
      if (cleaned !== undefined) {
        out[key] = cleaned;
        normalized[key] = cleaned;
      }
    }
    return normalized;
  }

  return undefined;
}

function extractPreservedUnknownBag(
  rawObj: Record<string, unknown>
): Record<string, unknown> | undefined {
  const candidates: Array<[string, unknown]> = [];
  const existingBag = rawObj._preservedUnknown;
  if (existingBag && typeof existingBag === 'object' && !Array.isArray(existingBag)) {
    for (const [key, value] of Object.entries(existingBag as Record<string, unknown>)) {
      if (!FORBIDDEN_BAG_KEYS.has(key) && !KNOWN_PRO_PROJECT_KEYS.has(key)) {
        candidates.push([key, value]);
      }
    }
  }
  for (const [key, value] of Object.entries(rawObj)) {
    if (!FORBIDDEN_BAG_KEYS.has(key) && !KNOWN_PRO_PROJECT_KEYS.has(key)) {
      candidates.push([key, value]);
    }
  }
  if (candidates.length === 0) return undefined;

  const bag: Record<string, unknown> = {};
  for (const [key, rawVal] of candidates) {
    const isExisting = Object.prototype.hasOwnProperty.call(bag, key);
    if (!isExisting && Object.keys(bag).length >= MAX_PRESERVED_UNKNOWN_KEYS) continue;

    const cleaned = cloneBoundedJsonValue(rawVal, 0);
    if (cleaned === undefined) continue;

    const prevHadKey = isExisting;
    const prevValue = bag[key];
    bag[key] = cleaned;
    try {
      if (JSON.stringify(bag).length > MAX_PRESERVED_UNKNOWN_BYTES) {
        if (prevHadKey) {
          bag[key] = prevValue;
        } else {
          delete bag[key];
        }
      }
    } catch {
      if (prevHadKey) {
        bag[key] = prevValue;
      } else {
        delete bag[key];
      }
    }
  }

  return Object.keys(bag).length > 0 ? bag : undefined;
}

export function sanitizeProProject(raw: unknown): ProProjectState {
  if (!raw || typeof raw !== 'object') {
    return DEFAULT_PRO_PROJECT;
  }
  const obj = raw as Partial<ProProjectState> & Record<string, unknown>;
  const preservedUnknown = extractPreservedUnknownBag(obj);
  const render = sanitizeProRenderConfig(obj.render);
  const unitSystem: UnitSystem = obj.unitSystem === 'imperial' ? 'imperial' : 'metric';
  const validLayerIds = new Set<CadLayerId>(DEFAULT_CAD_LAYERS.map((l) => l.id));

  const layers =
    Array.isArray(obj.layers) && obj.layers.length > 0
      ? DEFAULT_CAD_LAYERS.map((def) => {
          const found = obj.layers?.find((l) => l && l.id === def.id);
          return found ? { ...def, ...found } : def;
        })
      : DEFAULT_CAD_LAYERS;

  const activeLayerIds = Array.isArray(obj.activeLayerIds)
    ? obj.activeLayerIds.filter((id): id is CadLayerId => validLayerIds.has(id))
    : DEFAULT_PRO_PROJECT.activeLayerIds;

  const rooms = sanitizeRoomsList(obj.rooms, DEFAULT_PRO_PROJECT.rooms);

  const floorPlans: FloorPlanLevel[] | undefined =
    Array.isArray(obj.floorPlans) && obj.floorPlans.length > 0
      ? obj.floorPlans.map((lvl, idx) => {
          const floorIndex = Math.round(finiteNum(lvl?.floorIndex ?? idx, idx, 0, 19));
          const levelRooms = sanitizeRoomsList(lvl?.rooms, rooms);
          const stairVoidSqM =
            lvl?.stairVoidSqM !== undefined ? finiteNum(lvl.stairVoidSqM, 0, 0, 500) : undefined;
          const liftVoidSqM =
            lvl?.liftVoidSqM !== undefined ? finiteNum(lvl.liftVoidSqM, 0, 0, 500) : undefined;
          return {
            id: typeof lvl?.id === 'string' && lvl.id ? lvl.id : `floor-${floorIndex}`,
            floorIndex,
            label:
              typeof lvl?.label === 'string' && lvl.label
                ? lvl.label
                : floorIndex === 0
                  ? 'Ground Floor'
                  : `Floor ${floorIndex + 1}`,
            rooms: levelRooms,
            ...(stairVoidSqM !== undefined ? { stairVoidSqM } : {}),
            ...(liftVoidSqM !== undefined ? { liftVoidSqM } : {}),
          };
        })
      : undefined;

  const mepNodes: MepNode[] = Array.isArray(obj.mepNodes)
    ? obj.mepNodes.map((n, ni) => ({
        id: typeof n?.id === 'string' && n.id ? n.id : `mep-rec-${ni + 1}`,
        roomId: typeof n?.roomId === 'string' && n.roomId ? n.roomId : rooms[0].id,
        type: n?.type || 'light',
        discipline:
          n?.discipline === 'plumbing' || n?.discipline === 'hvac' ? n.discipline : 'electrical',
        x: finiteNum(n?.x, rooms[0].x + 1000, -50000, 50000),
        y: finiteNum(n?.y, rooms[0].y + 1000, -50000, 50000),
        tag: typeof n?.tag === 'string' && n.tag ? n.tag : `MEP-${ni + 1}`,
        specs: typeof n?.specs === 'string' ? n.specs : undefined,
      }))
    : DEFAULT_PRO_PROJECT.mepNodes;

  const rawCols = obj.columnGrid && typeof obj.columnGrid === 'object' ? obj.columnGrid : undefined;
  const sanitizedCols: ColumnItem[] =
    Array.isArray(rawCols?.columns) && rawCols.columns.length > 0
      ? rawCols.columns.map((c, ci) => ({
          id: typeof c?.id === 'string' && c.id ? c.id : `c${ci + 1}`,
          gridX: typeof c?.gridX === 'string' && c.gridX ? c.gridX : 'A',
          gridY: typeof c?.gridY === 'string' && c.gridY ? c.gridY : '1',
          x: finiteNum(c?.x, 0, -50000, 50000),
          y: finiteNum(c?.y, 0, -50000, 50000),
          widthMm: finiteNum(c?.widthMm, 230, 150, 1200),
          depthMm: finiteNum(c?.depthMm, 450, 150, 1500),
          footingType:
            c?.footingType === 'combined' || c?.footingType === 'raft' ? c.footingType : 'isolated',
          footingWidthMm: finiteNum(c?.footingWidthMm, 1500, 600, 6000),
          footingLengthMm: finiteNum(c?.footingLengthMm, 1500, 600, 6000),
          mainBarsCount: Math.round(finiteNum(c?.mainBarsCount, 6, 4, 16)),
          mainBarsDiaMm: finiteNum(c?.mainBarsDiaMm, 16, 10, 32),
          stirrupDiaMm: finiteNum(c?.stirrupDiaMm, 8, 6, 16),
          stirrupSpacingMm: finiteNum(c?.stirrupSpacingMm, 150, 75, 450),
        }))
      : DEFAULT_PRO_PROJECT.columnGrid.columns;

  const columnGrid: ColumnGridConfig = {
    xSpans:
      Array.isArray(rawCols?.xSpans) && rawCols.xSpans.length > 0
        ? rawCols.xSpans.map((s, si) => ({
            label: typeof s?.label === 'string' && s.label ? s.label : `X${si + 1}`,
            spanMm: finiteNum(s?.spanMm, 3500, 500, 20000),
          }))
        : DEFAULT_PRO_PROJECT.columnGrid.xSpans,
    ySpans:
      Array.isArray(rawCols?.ySpans) && rawCols.ySpans.length > 0
        ? rawCols.ySpans.map((s, si) => ({
            label: typeof s?.label === 'string' && s.label ? s.label : `Y${si + 1}`,
            spanMm: finiteNum(s?.spanMm, 3500, 500, 20000),
          }))
        : DEFAULT_PRO_PROJECT.columnGrid.ySpans,
    columns: sanitizedCols,
    showPlinthBeam: typeof rawCols?.showPlinthBeam === 'boolean' ? rawCols.showPlinthBeam : true,
    beamWidthMm: finiteNum(rawCols?.beamWidthMm, 230, 150, 450),
    beamDepthMm: finiteNum(rawCols?.beamDepthMm, 380, 200, 750),
  };

  const rawLevels =
    obj.buildingLevels && typeof obj.buildingLevels === 'object' ? obj.buildingLevels : undefined;
  const buildingLevels: BuildingLevels = {
    plinthHeightMm: finiteNum(
      rawLevels?.plinthHeightMm ?? DEFAULT_PRO_PROJECT.buildingLevels.plinthHeightMm,
      DEFAULT_PRO_PROJECT.buildingLevels.plinthHeightMm,
      0,
      2400
    ),
    floorHeightMm: finiteNum(
      rawLevels?.floorHeightMm ?? DEFAULT_PRO_PROJECT.buildingLevels.floorHeightMm,
      DEFAULT_PRO_PROJECT.buildingLevels.floorHeightMm,
      2200,
      6000
    ),
    sillLevelMm: finiteNum(
      rawLevels?.sillLevelMm ?? DEFAULT_PRO_PROJECT.buildingLevels.sillLevelMm,
      DEFAULT_PRO_PROJECT.buildingLevels.sillLevelMm,
      0,
      2000
    ),
    lintelLevelMm: finiteNum(
      rawLevels?.lintelLevelMm ?? DEFAULT_PRO_PROJECT.buildingLevels.lintelLevelMm,
      DEFAULT_PRO_PROJECT.buildingLevels.lintelLevelMm,
      1800,
      3000
    ),
    slabThicknessMm: finiteNum(
      rawLevels?.slabThicknessMm ?? DEFAULT_PRO_PROJECT.buildingLevels.slabThicknessMm,
      DEFAULT_PRO_PROJECT.buildingLevels.slabThicknessMm,
      100,
      400
    ),
    parapetHeightMm: finiteNum(
      rawLevels?.parapetHeightMm ?? DEFAULT_PRO_PROJECT.buildingLevels.parapetHeightMm,
      DEFAULT_PRO_PROJECT.buildingLevels.parapetHeightMm,
      0,
      1800
    ),
    numFloors: Math.round(
      finiteNum(
        rawLevels?.numFloors ?? DEFAULT_PRO_PROJECT.buildingLevels.numFloors,
        DEFAULT_PRO_PROJECT.buildingLevels.numFloors,
        1,
        12
      )
    ),
  };

  const rawStair = obj.staircase && typeof obj.staircase === 'object' ? obj.staircase : undefined;
  const staircase: StaircaseConfig = {
    type:
      rawStair?.type === 'l-shaped' || rawStair?.type === 'open-well'
        ? rawStair.type
        : 'dog-legged',
    floorHeightMm: finiteNum(
      rawStair?.floorHeightMm,
      DEFAULT_PRO_PROJECT.staircase.floorHeightMm,
      2000,
      6000
    ),
    riserMm: finiteNum(rawStair?.riserMm, DEFAULT_PRO_PROJECT.staircase.riserMm, 100, 220),
    treadMm: finiteNum(rawStair?.treadMm, DEFAULT_PRO_PROJECT.staircase.treadMm, 200, 400),
    flightWidthMm: finiteNum(
      rawStair?.flightWidthMm,
      DEFAULT_PRO_PROJECT.staircase.flightWidthMm,
      600,
      2500
    ),
    waistSlabMm: finiteNum(
      rawStair?.waistSlabMm,
      DEFAULT_PRO_PROJECT.staircase.waistSlabMm,
      100,
      350
    ),
    landingWidthMm: finiteNum(
      rawStair?.landingWidthMm,
      DEFAULT_PRO_PROJECT.staircase.landingWidthMm,
      600,
      2500
    ),
    handrailHeightMm: finiteNum(
      rawStair?.handrailHeightMm,
      DEFAULT_PRO_PROJECT.staircase.handrailHeightMm,
      750,
      1200
    ),
  };

  const rawSite = obj.sitePlot && typeof obj.sitePlot === 'object' ? obj.sitePlot : undefined;
  const sitePlot: SitePlotParams = {
    plotWidthMm: finiteNum(
      rawSite?.plotWidthMm ?? DEFAULT_PRO_PROJECT.sitePlot.plotWidthMm,
      DEFAULT_PRO_PROJECT.sitePlot.plotWidthMm,
      4000,
      100000
    ),
    plotDepthMm: finiteNum(
      rawSite?.plotDepthMm ?? DEFAULT_PRO_PROJECT.sitePlot.plotDepthMm,
      DEFAULT_PRO_PROJECT.sitePlot.plotDepthMm,
      4000,
      100000
    ),
    roadWidthMm: finiteNum(
      rawSite?.roadWidthMm ?? DEFAULT_PRO_PROJECT.sitePlot.roadWidthMm,
      DEFAULT_PRO_PROJECT.sitePlot.roadWidthMm,
      2400,
      40000
    ),
    roadLocation:
      rawSite?.roadLocation === 'rear' ||
      rawSite?.roadLocation === 'left' ||
      rawSite?.roadLocation === 'right'
        ? rawSite.roadLocation
        : 'front',
    setbackFrontMm: finiteNum(
      rawSite?.setbackFrontMm ?? DEFAULT_PRO_PROJECT.sitePlot.setbackFrontMm,
      DEFAULT_PRO_PROJECT.sitePlot.setbackFrontMm,
      0,
      20000
    ),
    setbackRearMm: finiteNum(
      rawSite?.setbackRearMm ?? DEFAULT_PRO_PROJECT.sitePlot.setbackRearMm,
      DEFAULT_PRO_PROJECT.sitePlot.setbackRearMm,
      0,
      20000
    ),
    setbackLeftMm: finiteNum(
      rawSite?.setbackLeftMm ?? DEFAULT_PRO_PROJECT.sitePlot.setbackLeftMm,
      DEFAULT_PRO_PROJECT.sitePlot.setbackLeftMm,
      0,
      20000
    ),
    setbackRightMm: finiteNum(
      rawSite?.setbackRightMm ?? DEFAULT_PRO_PROJECT.sitePlot.setbackRightMm,
      DEFAULT_PRO_PROJECT.sitePlot.setbackRightMm,
      0,
      20000
    ),
    proposedFloors: Math.round(
      finiteNum(
        rawSite?.proposedFloors ?? buildingLevels.numFloors,
        buildingLevels.numFloors,
        1,
        20
      )
    ),
    maxPermissibleFar: finiteNum(
      rawSite?.maxPermissibleFar ?? DEFAULT_PRO_PROJECT.sitePlot.maxPermissibleFar,
      DEFAULT_PRO_PROJECT.sitePlot.maxPermissibleFar,
      0.2,
      10
    ),
    maxGroundCoveragePct: finiteNum(
      rawSite?.maxGroundCoveragePct ?? DEFAULT_PRO_PROJECT.sitePlot.maxGroundCoveragePct,
      DEFAULT_PRO_PROJECT.sitePlot.maxGroundCoveragePct,
      1,
      100
    ),
    northAngleDeg: finiteNum(rawSite?.northAngleDeg ?? 0, 0, -360, 360),
  };

  const rawBoq =
    obj.boqSettings && typeof obj.boqSettings === 'object' ? obj.boqSettings : undefined;
  const boqSettings: BoqSettings = {
    brickType: rawBoq?.brickType === 'aac-block' ? 'aac-block' : 'clay-brick',
    tileSizeMm: rawBoq?.tileSizeMm === 800 ? 800 : 600,
    concreteGrade: rawBoq?.concreteGrade === 'M20' ? 'M20' : 'M25',
    steelRateKg: finiteNum(
      rawBoq?.steelRateKg,
      DEFAULT_PRO_PROJECT.boqSettings.steelRateKg,
      10,
      500
    ),
    cementBagRate: finiteNum(
      rawBoq?.cementBagRate,
      DEFAULT_PRO_PROJECT.boqSettings.cementBagRate,
      50,
      2000
    ),
  };

  const rawGfc = obj.gfcMeta && typeof obj.gfcMeta === 'object' ? obj.gfcMeta : undefined;
  const gfcMeta: GfcSheetMeta = {
    ...DEFAULT_PRO_PROJECT.gfcMeta,
    ...rawGfc,
    northAngle: finiteNum(rawGfc?.northAngle, 0, -360, 360),
    revisions:
      Array.isArray(rawGfc?.revisions) && rawGfc.revisions.length > 0
        ? rawGfc.revisions
        : DEFAULT_PRO_PROJECT.gfcMeta.revisions,
  };

  return {
    id: typeof obj.id === 'string' && obj.id ? obj.id : DEFAULT_PRO_PROJECT.id,
    name: typeof obj.name === 'string' && obj.name ? obj.name : DEFAULT_PRO_PROJECT.name,
    unitSystem,
    activeLayerIds,
    layers,
    rooms,
    ...(floorPlans ? { floorPlans } : {}),
    buildingLevels,
    columnGrid,
    staircase,
    sitePlot,
    mepNodes,
    gfcMeta,
    boqSettings,
    ...(render ? { render } : {}),
    ...(preservedUnknown ? { _preservedUnknown: preservedUnknown } : {}),
  };
}
