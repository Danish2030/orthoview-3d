import { ProProjectState, ProRoom } from '../types/pro';
import { buildFloorPlanGeometry, FloorPlanGeometry } from './floorPlanGeometry';

export interface FloorLevelMetrics {
  id: string;
  floorIndex: number;
  label: string;
  roomCount: number;
  grossBuiltUpSqM: number;
  grossCarpetSqM: number;
  wallFootprintSqM: number;
  exteriorWallFootprintSqM: number;
  interiorWallFootprintSqM: number;
  stairVoidSqM: number;
  liftVoidSqM: number;
  voidDeductionSqM: number;
  builtUpSqM: number;
  carpetAreaSqM: number;
  netClearFloorAreaSqM: number;
  reraCarpetAreaSqM: number;
  wallLengthM: number;
  netWallAreaSqM: number;
  netWallVolumeCuM: number;
  openingAreaSqM: number;
  geom: FloorPlanGeometry;
}

export interface UnifiedBuildingMetrics {
  numFloors: number;
  roomCount: number;
  carpetAreaPerFloorSqM: number;
  netClearFloorAreaPerFloorSqM: number;
  reraCarpetAreaPerFloorSqM: number;
  builtUpPerFloorSqM: number;
  groundFloorBuiltUpSqM: number;
  wallFootprintPerFloorSqM: number;
  exteriorWallFootprintPerFloorSqM: number;
  interiorWallFootprintPerFloorSqM: number;
  totalCarpetAreaSqM: number;
  totalNetClearFloorAreaSqM: number;
  totalReraCarpetAreaSqM: number;
  totalBuiltUpAreaSqM: number;
  totalExteriorWallFootprintSqM: number;
  totalInteriorWallFootprintSqM: number;
  totalVoidDeductionSqM: number;
  hasCustomFloorPlans: boolean;
  floorMetrics: FloorLevelMetrics[];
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
  allowableGroundCoveragePct: number;
  totalAllowableBuiltUpSqM: number;
  allowableEnvelopeFar: number;
  achievedFar: number;
  actualPlanFar: number;
  footprintFitsSetbackEnvelope: boolean;
  farCompliant: boolean;
  coverageCompliant: boolean;
  hasZeroBuildableArea: boolean;
  validationErrors: string[];
  validationWarnings: string[];
}

const finiteNumber = (val: number | null | undefined, fallback: number): number =>
  typeof val === 'number' && Number.isFinite(val) ? val : fallback;

/**
 * Resolves per-floor geometry and upper-floor stair/lift void deductions.
 * Single-plan projects without `floorPlans` compute ground geometry once across
 * all storeys with zero void deductions, preserving legacy v4.1 behavior identically.
 */
export function resolveProjectFloors(
  project: ProProjectState,
  overrideWallHeightMm?: number
): FloorLevelMetrics[] {
  const levels = project.buildingLevels;
  const rawNumFloors = levels.numFloors ?? 1;
  const numFloors = Math.max(1, Math.round(finiteNumber(rawNumFloors, 1)));
  const rawFloorH = overrideWallHeightMm ?? levels.floorHeightMm ?? 3000;
  const floorH = Math.max(2000, finiteNumber(rawFloorH, 3000));

  const fallbackRooms: ProRoom[] = project.rooms ?? [];
  const customLevels = project.floorPlans;

  if (!customLevels || customLevels.length === 0) {
    const geom = buildFloorPlanGeometry(fallbackRooms, floorH);
    const reraCarpetAreaSqM = geom.carpetAreaSqM + geom.interiorWallFootprintAreaSqM;
    return Array.from({ length: numFloors }, (_, floorIndex) => ({
      id: `floor-${floorIndex}`,
      floorIndex,
      label: floorIndex === 0 ? 'Ground Floor' : `Floor ${floorIndex + 1}`,
      roomCount: fallbackRooms.length,
      grossBuiltUpSqM: geom.builtUpAreaSqM,
      grossCarpetSqM: geom.carpetAreaSqM,
      wallFootprintSqM: geom.wallFootprintAreaSqM,
      exteriorWallFootprintSqM: geom.exteriorWallFootprintAreaSqM,
      interiorWallFootprintSqM: geom.interiorWallFootprintAreaSqM,
      stairVoidSqM: 0,
      liftVoidSqM: 0,
      voidDeductionSqM: 0,
      builtUpSqM: geom.builtUpAreaSqM,
      carpetAreaSqM: geom.carpetAreaSqM,
      netClearFloorAreaSqM: geom.carpetAreaSqM,
      reraCarpetAreaSqM,
      wallLengthM: geom.totalWallLengthM,
      netWallAreaSqM: geom.netWallAreaSqM,
      netWallVolumeCuM: geom.netWallVolumeCuM,
      openingAreaSqM: geom.openingAreaSqM,
      geom,
    }));
  }

  let cachedFallbackGeom: FloorPlanGeometry | null = null;
  const getFallbackGeom = () => {
    if (!cachedFallbackGeom) {
      cachedFallbackGeom = buildFloorPlanGeometry(fallbackRooms, floorH);
    }
    return cachedFallbackGeom;
  };

  const results: FloorLevelMetrics[] = [];
  for (let floorIndex = 0; floorIndex < numFloors; floorIndex++) {
    const explicit = customLevels.find((f) => f.floorIndex === floorIndex);
    const floorRooms =
      explicit?.rooms && explicit.rooms.length > 0 ? explicit.rooms : fallbackRooms;
    const geom =
      explicit?.rooms && explicit.rooms.length > 0
        ? buildFloorPlanGeometry(floorRooms, floorH)
        : getFallbackGeom();

    // Stairwell & lift cutout deductions apply strictly to upper floors (floorIndex >= 1)
    const stairVoidSqM =
      floorIndex >= 1 ? Math.max(0, finiteNumber(explicit?.stairVoidSqM ?? 0, 0)) : 0;
    const liftVoidSqM =
      floorIndex >= 1 ? Math.max(0, finiteNumber(explicit?.liftVoidSqM ?? 0, 0)) : 0;
    const rawVoidSqM = stairVoidSqM + liftVoidSqM;
    const voidDeductionSqM = Math.min(geom.builtUpAreaSqM, rawVoidSqM);

    const voidFromClear = Math.min(geom.carpetAreaSqM, voidDeductionSqM);
    const carpetAreaSqM = Math.max(0, geom.carpetAreaSqM - voidFromClear);
    const netClearFloorAreaSqM = carpetAreaSqM;

    const remVoidAfterClear = Math.max(0, voidDeductionSqM - voidFromClear);
    const voidFromIntWall = Math.min(geom.interiorWallFootprintAreaSqM, remVoidAfterClear);
    const interiorWallFootprintSqM = Math.max(
      0,
      geom.interiorWallFootprintAreaSqM - voidFromIntWall
    );

    const remVoidAfterInt = Math.max(0, remVoidAfterClear - voidFromIntWall);
    const voidFromExtWall = Math.min(geom.exteriorWallFootprintAreaSqM, remVoidAfterInt);
    const exteriorWallFootprintSqM = Math.max(
      0,
      geom.exteriorWallFootprintAreaSqM - voidFromExtWall
    );

    const wallFootprintSqM = interiorWallFootprintSqM + exteriorWallFootprintSqM;
    const builtUpSqM = Math.max(0, geom.builtUpAreaSqM - voidDeductionSqM);
    const reraCarpetAreaSqM = netClearFloorAreaSqM + interiorWallFootprintSqM;

    results.push({
      id: explicit?.id || `floor-${floorIndex}`,
      floorIndex,
      label: explicit?.label || (floorIndex === 0 ? 'Ground Floor' : `Floor ${floorIndex + 1}`),
      roomCount: floorRooms.length,
      grossBuiltUpSqM: geom.builtUpAreaSqM,
      grossCarpetSqM: geom.carpetAreaSqM,
      wallFootprintSqM,
      exteriorWallFootprintSqM,
      interiorWallFootprintSqM,
      stairVoidSqM,
      liftVoidSqM,
      voidDeductionSqM,
      builtUpSqM,
      carpetAreaSqM,
      netClearFloorAreaSqM,
      reraCarpetAreaSqM,
      wallLengthM: geom.totalWallLengthM,
      netWallAreaSqM: geom.netWallAreaSqM,
      netWallVolumeCuM: geom.netWallVolumeCuM,
      openingAreaSqM: geom.openingAreaSqM,
      geom,
    });
  }
  return results;
}

/**
 * Single source of truth for architectural, elevation, site, and KPI metrics across
 * ProDashboard, FloorPlanStudio, ElevationSectionStudio, SitePlanFarStudio, and BoqScheduleStudio.
 *
 * Area Formulas (documented in `docs/geometry-formulas.md`):
 * - Built-Up Area (per floor) = Shoelace area of exact rectilinear polygon union of all rooms
 *   (overlapping regions counted once; L-shaped/non-rectangular polygons handled accurately).
 * - Wall Footprint Area (per floor) = Exterior Wall Footprint + Interior Partition Wall Footprint.
 * - Net Clear Floor Area (per floor) = Built-Up Area - Total Wall Footprint Area - Void Deductions.
 * - RERA-Style Carpet Area (per floor, estimate for non-apartment buildings) =
 *   Net Clear Floor Area + Interior Partition Wall Footprint (= Built-Up Area - Exterior Wall Footprint).
 * - Drawn Ground Coverage % = (Ground-Floor Built-Up Footprint / Plot Area) * 100.
 * - Drawn FAR = actualPlanFar = Total Drawn Built-Up Area (all floors minus upper voids) / Plot Area.
 * - Allowable Envelope FAR = (Buildable Setback Envelope Area * proposedFloors) / Plot Area.
 */
export function computeBuildingMetrics(project: ProProjectState): UnifiedBuildingMetrics {
  const validationErrors: string[] = [];
  const validationWarnings: string[] = [];

  const levels = project.buildingLevels;
  const rawNumFloors = levels.numFloors ?? 1;
  if (!Number.isFinite(rawNumFloors) || rawNumFloors < 1) {
    validationErrors.push('Number of floors must be at least 1.');
  }
  const numFloors = Math.max(1, Math.round(finiteNumber(rawNumFloors, 1)));

  const rawFloorH = levels.floorHeightMm ?? 3000;
  if (!Number.isFinite(rawFloorH) || rawFloorH <= 0) {
    validationErrors.push('Floor-to-ceiling clear height must be greater than 0 mm.');
  } else if (rawFloorH < 2100) {
    validationWarnings.push(
      'Floor-to-ceiling clear height below 2100 mm may violate habitable headroom rules.'
    );
  }
  const floorH = Math.max(2000, finiteNumber(rawFloorH, 3000));

  const floorMetrics = resolveProjectFloors(project, floorH);
  const groundFloor = floorMetrics[0];
  const geom = groundFloor.geom;
  const rooms = project.rooms ?? [];

  const carpetAreaPerFloorSqM = groundFloor.carpetAreaSqM;
  const netClearFloorAreaPerFloorSqM = groundFloor.netClearFloorAreaSqM;
  const reraCarpetAreaPerFloorSqM = groundFloor.reraCarpetAreaSqM;
  const builtUpPerFloorSqM = groundFloor.builtUpSqM;
  const groundFloorBuiltUpSqM = groundFloor.builtUpSqM;
  const wallFootprintPerFloorSqM = groundFloor.wallFootprintSqM;
  const exteriorWallFootprintPerFloorSqM = groundFloor.exteriorWallFootprintSqM;
  const interiorWallFootprintPerFloorSqM = groundFloor.interiorWallFootprintSqM;

  let minx = geom.minX;
  let miny = geom.minY;
  let maxx = geom.maxX;
  let maxy = geom.maxY;
  let anyFloorHasRooms = rooms.length > 0;
  for (const fm of floorMetrics) {
    if (fm.roomCount > 0) {
      anyFloorHasRooms = true;
      minx = Math.min(minx, fm.geom.minX);
      miny = Math.min(miny, fm.geom.minY);
      maxx = Math.max(maxx, fm.geom.maxX);
      maxy = Math.max(maxy, fm.geom.maxY);
    }
    if (fm.floorIndex >= 1 && fm.stairVoidSqM + fm.liftVoidSqM > fm.grossCarpetSqM) {
      validationWarnings.push(
        `${fm.label} stair/lift void exceeds clear interior floor area; net floor area clamped to 0.`
      );
    }
  }

  const drawnSpanW = anyFloorHasRooms ? Math.max(0, maxx - minx) : 0;
  const drawnSpanD = anyFloorHasRooms ? Math.max(0, maxy - miny) : 0;
  const totalWidthMm = Math.max(1000, maxx - minx);
  const totalDepthMm = Math.max(1000, maxy - miny);

  const totalCarpetAreaSqM = floorMetrics.reduce((sum, f) => sum + f.carpetAreaSqM, 0);
  const totalNetClearFloorAreaSqM = totalCarpetAreaSqM;
  const totalReraCarpetAreaSqM = floorMetrics.reduce((sum, f) => sum + f.reraCarpetAreaSqM, 0);
  const totalExteriorWallFootprintSqM = floorMetrics.reduce(
    (sum, f) => sum + f.exteriorWallFootprintSqM,
    0
  );
  const totalInteriorWallFootprintSqM = floorMetrics.reduce(
    (sum, f) => sum + f.interiorWallFootprintSqM,
    0
  );
  const totalBuiltUpAreaSqM = floorMetrics.reduce((sum, f) => sum + f.builtUpSqM, 0);
  const totalVoidDeductionSqM = floorMetrics.reduce((sum, f) => sum + f.voidDeductionSqM, 0);
  const hasCustomFloorPlans = Boolean(project.floorPlans && project.floorPlans.length > 0);

  const rawPlinth = levels.plinthHeightMm ?? 600;
  if (!Number.isFinite(rawPlinth) || rawPlinth < 0) {
    validationErrors.push('Plinth height cannot be negative.');
  }
  const plinth = Math.max(0, finiteNumber(rawPlinth, 600));

  const rawSlab = levels.slabThicknessMm ?? 125;
  if (!Number.isFinite(rawSlab) || rawSlab <= 0) {
    validationErrors.push('Roof slab thickness must be greater than 0 mm.');
  } else if (rawSlab < 100) {
    validationWarnings.push('Roof slab thickness below 100 mm is thinner than typical RCC slabs.');
  }
  const slabT = Number.isFinite(rawSlab) && rawSlab > 0 ? rawSlab : 125;

  const rawParapet = levels.parapetHeightMm ?? 900;
  if (!Number.isFinite(rawParapet) || rawParapet < 0) {
    validationErrors.push('Parapet height cannot be negative.');
  }
  const parapet = Math.max(0, finiteNumber(rawParapet, 900));

  const totalHeightAboveGlMm = plinth + numFloors * (floorH + slabT) + parapet;

  // Column full vertical length: 1500mm foundation pedestal + plinth + floor clear height + slab per floor
  const columnHeightM = (1500 + plinth + numFloors * (floorH + slabT)) / 1000;

  const site = project.sitePlot;
  const rawPlotW = site.plotWidthMm ?? 0;
  const rawPlotD = site.plotDepthMm ?? 0;
  if (!Number.isFinite(rawPlotW) || rawPlotW <= 0) {
    validationErrors.push('Plot width must be greater than 0 mm.');
  }
  if (!Number.isFinite(rawPlotD) || rawPlotD <= 0) {
    validationErrors.push('Plot depth must be greater than 0 mm.');
  }
  const pW = Math.max(0, finiteNumber(rawPlotW, 0));
  const pD = Math.max(0, finiteNumber(rawPlotD, 0));
  const plotAreaSqM = (pW * pD) / 1000000;

  const rawSetbackF = site.setbackFrontMm ?? 0;
  const rawSetbackR = site.setbackRearMm ?? 0;
  const rawSetbackL = site.setbackLeftMm ?? 0;
  const rawSetbackRi = site.setbackRightMm ?? 0;
  if (
    !Number.isFinite(rawSetbackF) ||
    rawSetbackF < 0 ||
    !Number.isFinite(rawSetbackR) ||
    rawSetbackR < 0 ||
    !Number.isFinite(rawSetbackL) ||
    rawSetbackL < 0 ||
    !Number.isFinite(rawSetbackRi) ||
    rawSetbackRi < 0
  ) {
    validationErrors.push('Plot setbacks cannot be negative.');
  }
  const sFront = Math.max(0, finiteNumber(rawSetbackF, 0));
  const sRear = Math.max(0, finiteNumber(rawSetbackR, 0));
  const sLeft = Math.max(0, finiteNumber(rawSetbackL, 0));
  const sRight = Math.max(0, finiteNumber(rawSetbackRi, 0));

  const buildableWidthMm = Math.max(0, pW - sLeft - sRight);
  const buildableDepthMm = Math.max(0, pD - sFront - sRear);
  const buildableFootprintSqM = (buildableWidthMm * buildableDepthMm) / 1000000;

  const rawProposedFloors = site.proposedFloors ?? numFloors;
  if (!Number.isFinite(rawProposedFloors) || rawProposedFloors < 1) {
    validationErrors.push('Proposed storeys must be at least 1.');
  }
  const proposedFloors = Math.max(1, Math.round(finiteNumber(rawProposedFloors, numFloors)));

  const rawMaxFar = site.maxPermissibleFar ?? 2.0;
  if (!Number.isFinite(rawMaxFar) || rawMaxFar <= 0) {
    validationErrors.push('Max permissible FAR must be greater than 0.');
  }
  const maxPermissibleFar = Number.isFinite(rawMaxFar) && rawMaxFar > 0 ? rawMaxFar : 0;

  const rawMaxCov = site.maxGroundCoveragePct ?? 60;
  if (!Number.isFinite(rawMaxCov) || rawMaxCov <= 0 || rawMaxCov > 100) {
    validationErrors.push('Max ground coverage (%) must be greater than 0 and at most 100%.');
  }
  const maxGroundCoveragePct =
    Number.isFinite(rawMaxCov) && rawMaxCov > 0 && rawMaxCov <= 100 ? rawMaxCov : 0;

  const allowableGroundCoveragePct =
    plotAreaSqM > 0 ? (buildableFootprintSqM / plotAreaSqM) * 100 : 0;
  const totalAllowableBuiltUpSqM = buildableFootprintSqM * proposedFloors;
  const allowableEnvelopeFar = plotAreaSqM > 0 ? totalAllowableBuiltUpSqM / plotAreaSqM : 0;

  // Drawn building compliance uses actual floor-plan polygon metrics, never the setback box
  const groundCoveragePct = plotAreaSqM > 0 ? (groundFloorBuiltUpSqM / plotAreaSqM) * 100 : 0;
  const achievedFar = plotAreaSqM > 0 ? totalBuiltUpAreaSqM / plotAreaSqM : 0;
  const actualPlanFar = achievedFar;

  const hasZeroBuildableArea = buildableWidthMm <= 0 || buildableDepthMm <= 0;
  if (pW > 0 && pD > 0 && hasZeroBuildableArea) {
    validationErrors.push('Combined setbacks leave zero buildable plot envelope.');
  }
  const footprintFitsSetbackEnvelope =
    !hasZeroBuildableArea &&
    drawnSpanW <= buildableWidthMm + 1e-6 &&
    drawnSpanD <= buildableDepthMm + 1e-6;
  if (!hasZeroBuildableArea && !footprintFitsSetbackEnvelope) {
    validationWarnings.push('Drawn building footprint exceeds buildable setback envelope.');
  }

  const farCompliant =
    !hasZeroBuildableArea &&
    maxPermissibleFar > 0 &&
    plotAreaSqM > 0 &&
    achievedFar <= maxPermissibleFar + 1e-6;
  const coverageCompliant =
    !hasZeroBuildableArea &&
    maxGroundCoveragePct > 0 &&
    plotAreaSqM > 0 &&
    groundCoveragePct <= maxGroundCoveragePct + 1e-6;

  return {
    numFloors,
    roomCount: groundFloor.roomCount,
    carpetAreaPerFloorSqM,
    netClearFloorAreaPerFloorSqM,
    reraCarpetAreaPerFloorSqM,
    builtUpPerFloorSqM,
    groundFloorBuiltUpSqM,
    wallFootprintPerFloorSqM,
    exteriorWallFootprintPerFloorSqM,
    interiorWallFootprintPerFloorSqM,
    totalCarpetAreaSqM,
    totalNetClearFloorAreaSqM,
    totalReraCarpetAreaSqM,
    totalBuiltUpAreaSqM,
    totalExteriorWallFootprintSqM,
    totalInteriorWallFootprintSqM,
    totalVoidDeductionSqM,
    hasCustomFloorPlans,
    floorMetrics,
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
    allowableGroundCoveragePct,
    totalAllowableBuiltUpSqM,
    allowableEnvelopeFar,
    achievedFar,
    actualPlanFar,
    footprintFitsSetbackEnvelope,
    farCompliant,
    coverageCompliant,
    hasZeroBuildableArea,
    validationErrors,
    validationWarnings,
  };
}
