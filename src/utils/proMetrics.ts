import { ProProjectState } from '../types/pro';
import { buildFloorPlanGeometry } from './floorPlanGeometry';

export interface UnifiedBuildingMetrics {
  numFloors: number;
  roomCount: number;
  carpetAreaPerFloorSqM: number;
  builtUpPerFloorSqM: number;
  wallFootprintPerFloorSqM: number;
  plinthEnvelopeSqM: number;
  totalCarpetAreaSqM: number;
  totalBuiltUpAreaSqM: number;
  overlappingAreaRemovedSqM: number;
  totalWallLengthPerFloorM: number;
  exteriorWallLengthPerFloorM: number;
  interiorWallLengthPerFloorM: number;
  grossWallAreaPerFloorSqM: number;
  openingAreaPerFloorSqM: number;
  netWallAreaPerFloorSqM: number;
  netWallVolumePerFloorCuM: number;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  totalWidthMm: number;
  totalDepthMm: number;
  totalHeightAboveGlMm: number;
  columnHeightM: number;
  plotAreaSqM: number;
  buildableWidthMm: number;
  buildableDepthMm: number;
  buildableFootprintSqM: number;
  groundCoveragePct: number;
  totalAllowableBuiltUpSqM: number;
  achievedFar: number;
  actualPlanFar: number;
  farCompliant: boolean;
  coverageCompliant: boolean;
  hasZeroBuildableArea: boolean;
}

/**
 * Single source of truth for architectural, elevation, site, and KPI metrics across
 * ProDashboard, FloorPlanStudio, ElevationSectionStudio, SitePlanFarStudio, and BoqScheduleStudio.
 *
 * Area Formulas (documented in `docs/geometry-formulas.md`):
 * - Built-Up Area (per floor) = Shoelace area of exact rectilinear polygon union of all rooms
 *   (overlapping regions counted once; L-shaped/non-rectangular polygons handled accurately).
 * - Wall Footprint Area (per floor) = Sum of pairwise-disjoint canonical exterior & shared interior wall footprints.
 * - Carpet Area (per floor) = Built-Up Area - Wall Footprint Area (sum of clear interior room areas).
 * - Actual Plan FAR = (Built-Up Area per floor * proposedFloors) / Plot Area.
 */
export function computeBuildingMetrics(project: ProProjectState): UnifiedBuildingMetrics {
  const numFloors = Math.max(1, Math.round(project.buildingLevels.numFloors || 1));
  const rooms = project.rooms || [];
  const floorH = Math.max(2000, project.buildingLevels.floorHeightMm || 3000);

  const geom = buildFloorPlanGeometry(rooms, floorH);

  const carpetAreaPerFloorSqM = geom.carpetAreaSqM;
  const builtUpPerFloorSqM = geom.builtUpAreaSqM;
  const wallFootprintPerFloorSqM = geom.wallFootprintAreaSqM;
  const plinthEnvelopeSqM = builtUpPerFloorSqM;

  const minx = geom.minX;
  const miny = geom.minY;
  const maxx = geom.maxX;
  const maxy = geom.maxY;

  const totalWidthMm = Math.max(1000, maxx - minx);
  const totalDepthMm = Math.max(1000, maxy - miny);

  const totalCarpetAreaSqM = carpetAreaPerFloorSqM * numFloors;
  const totalBuiltUpAreaSqM = builtUpPerFloorSqM * numFloors;

  const plinth = Math.max(0, project.buildingLevels.plinthHeightMm || 600);
  const slabT = Math.max(100, project.buildingLevels.slabThicknessMm || 125);
  const parapet = Math.max(0, project.buildingLevels.parapetHeightMm || 900);
  const totalHeightAboveGlMm = plinth + numFloors * (floorH + slabT) + parapet;

  // Column full vertical length: 1500mm foundation pedestal + plinth + floor clear height + slab per floor
  const columnHeightM = (1500 + plinth + numFloors * (floorH + slabT)) / 1000;

  const site = project.sitePlot;
  const pW = Math.max(0, site.plotWidthMm || 0);
  const pD = Math.max(0, site.plotDepthMm || 0);
  const plotAreaSqM = (pW * pD) / 1000000;

  const buildableWidthMm = Math.max(0, pW - (site.setbackLeftMm || 0) - (site.setbackRightMm || 0));
  const buildableDepthMm = Math.max(0, pD - (site.setbackFrontMm || 0) - (site.setbackRearMm || 0));
  const buildableFootprintSqM = (buildableWidthMm * buildableDepthMm) / 1000000;

  const proposedFloors = Math.max(1, Math.round(site.proposedFloors || numFloors));
  const groundCoveragePct = plotAreaSqM > 0 ? (buildableFootprintSqM / plotAreaSqM) * 100 : 0;
  const totalAllowableBuiltUpSqM = buildableFootprintSqM * proposedFloors;
  const achievedFar = plotAreaSqM > 0 ? totalAllowableBuiltUpSqM / plotAreaSqM : 0;
  const actualPlanFar = plotAreaSqM > 0 ? (builtUpPerFloorSqM * proposedFloors) / plotAreaSqM : 0;

  const farCompliant = achievedFar <= (site.maxPermissibleFar || 2.0) + 1e-6;
  const coverageCompliant = groundCoveragePct <= (site.maxGroundCoveragePct || 60) + 1e-6;

  return {
    numFloors,
    roomCount: rooms.length,
    carpetAreaPerFloorSqM,
    builtUpPerFloorSqM,
    wallFootprintPerFloorSqM,
    plinthEnvelopeSqM,
    totalCarpetAreaSqM,
    totalBuiltUpAreaSqM,
    overlappingAreaRemovedSqM: geom.overlappingAreaRemovedSqM,
    totalWallLengthPerFloorM: geom.totalWallLengthM,
    exteriorWallLengthPerFloorM: geom.exteriorWallLengthM,
    interiorWallLengthPerFloorM: geom.interiorWallLengthM,
    grossWallAreaPerFloorSqM: geom.grossWallAreaSqM,
    openingAreaPerFloorSqM: geom.openingAreaSqM,
    netWallAreaPerFloorSqM: geom.netWallAreaSqM,
    netWallVolumePerFloorCuM: geom.netWallVolumeCuM,
    minX: minx,
    minY: miny,
    maxX: maxx,
    maxY: maxy,
    totalWidthMm,
    totalDepthMm,
    totalHeightAboveGlMm,
    columnHeightM,
    plotAreaSqM,
    buildableWidthMm,
    buildableDepthMm,
    buildableFootprintSqM,
    groundCoveragePct,
    totalAllowableBuiltUpSqM,
    achievedFar,
    actualPlanFar,
    farCompliant,
    coverageCompliant,
    hasZeroBuildableArea: buildableWidthMm <= 0 || buildableDepthMm <= 0,
  };
}
