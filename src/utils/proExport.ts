import { triggerTextDownload } from '../core/download';
import { sanitizeCsvCell, formatCsvRow } from '../core/csv';
import { DxfR12Writer } from '../core/dxfWriter';
import { escapeHtml, escapeXml, stripUnsafeSvgMarkup } from '../core/svgPrimitives';
import { CadLayerId, ProProjectState } from '../types/pro';
import {
  buildFloorPlanGeometry,
  buildJoinerySchedule,
  buildWallSolidSpans,
  JoineryScheduleItem,
} from './floorPlanGeometry';
import { resolveProjectFloors } from './proMetrics';
import { formatArea } from './proUnits';

export interface BoqRow {
  itemNo: string;
  desc: string;
  unit: string;
  qty: number;
  rate: number;
  amount: number;
}

export interface BoqConcreteBreakdown {
  footingsCuM: number;
  columnsCuM: number;
  plinthBeamsCuM: number;
  floorBeamsCuM: number;
  slabsCuM: number;
  stairsCuM: number;
  beamLengthM: number;
  columnHeightM: number;
  footingDepthM: number;
}

export const COLUMN_DENSITY_WARNING_SQM_PER_COL = 6.0;

export interface BoqTakeoffSummary {
  totalFloorAreaSqM: number;
  totalCarpetAreaSqM: number;
  wallLengthPerFloorM: number;
  netWallAreaSqM: number;
  wallVolumeCuM: number;
  openingAreaSqM: number;
  totalConcreteCuM: number;
  concreteBreakdown: BoqConcreteBreakdown;
  concreteHeuristics: string[];
  columnDensityWarning: string | null;
  brickCount: number;
  plasterAreaSqM: number;
  tileCount: number;
  totalSteelKg: number;
  grandTotal: number;
  rows: BoqRow[];
}

function computeGridBeamLengthM(columns: ProProjectState['columnGrid']['columns']): number {
  if (!columns || columns.length < 2) return 0;
  const xs = Array.from(new Set(columns.map((c) => Math.round(c.x)))).sort((a, b) => a - b);
  const ys = Array.from(new Set(columns.map((c) => Math.round(c.y)))).sort((a, b) => a - b);
  let totalMm = 0;

  for (const y of ys) {
    const rowCols = columns.filter((c) => Math.abs(c.y - y) < 50).sort((a, b) => a.x - b.x);
    for (let i = 0; i < rowCols.length - 1; i++) {
      totalMm += Math.max(0, rowCols[i + 1].x - rowCols[i].x);
    }
  }
  for (const x of xs) {
    const colCols = columns.filter((c) => Math.abs(c.x - x) < 50).sort((a, b) => a.y - b.y);
    for (let i = 0; i < colCols.length - 1; i++) {
      totalMm += Math.max(0, colCols[i + 1].y - colCols[i].y);
    }
  }
  return totalMm / 1000;
}

/**
 * Single source of truth for Professional BOQ & Material Takeoff calculations.
 * Derived directly from `buildFloorPlanGeometry()` (Shoelace polygon union built-up area,
 * exact clear carpet area, deduplicated exterior + shared interior wall lengths/volumes,
 * exact door/window opening deductions, isolated footings, pedestal-inclusive columns,
 * plinth & tie beams, floor slabs, and staircase waist slab heuristics).
 */
export function computeBoqTakeoff(project: ProProjectState): BoqTakeoffSummary {
  const rawFloors = project.buildingLevels.numFloors ?? 1;
  const numFloors = Math.max(1, Number.isFinite(rawFloors) ? rawFloors : 1);
  const rawFloorH = project.buildingLevels.floorHeightMm ?? 3000;
  const wallHeightMm = Math.max(2100, Number.isFinite(rawFloorH) ? rawFloorH : 3000);
  const wallHeightM = wallHeightMm / 1000;
  const rawSlab = project.buildingLevels.slabThicknessMm ?? 125;
  const slabThickM = Math.max(
    0.05,
    (Number.isFinite(rawSlab) && rawSlab > 0 ? rawSlab : 125) / 1000
  );
  const rawPlinth = project.buildingLevels.plinthHeightMm ?? 600;
  const plinthHeightM = Math.max(0, (Number.isFinite(rawPlinth) ? rawPlinth : 600) / 1000);
  const settings = project.boqSettings;

  const resolvedFloors = resolveProjectFloors(project, wallHeightMm);

  const totalFloorAreaSqM = resolvedFloors.reduce((sum, f) => sum + f.builtUpSqM, 0);
  const totalCarpetAreaSqM = resolvedFloors.reduce((sum, f) => sum + f.carpetAreaSqM, 0);
  const wallLengthPerFloorM = resolvedFloors[0]?.wallLengthM ?? 0;
  const openingAreaSqM = resolvedFloors.reduce((sum, f) => sum + f.openingAreaSqM, 0);
  const netWallAreaSqM = resolvedFloors.reduce((sum, f) => sum + f.netWallAreaSqM, 0);

  // 1. Concrete (m³): Footings + Columns (1500mm foundation pedestal + plinth + storeys) + Plinth Beams + Floor/Roof Beams (downstand) + Slabs + Stairs
  const slabsCuM = totalFloorAreaSqM * slabThickM;
  const footingDepthM = numFloors >= 2 ? 0.45 : 0.35;
  const pedestalHeightM = 1.5;
  const columnHeightM = pedestalHeightM + plinthHeightM + numFloors * (wallHeightM + slabThickM);
  let columnsCuM = 0;
  let footingsCuM = 0;
  for (const col of project.columnGrid.columns) {
    columnsCuM += (col.widthMm / 1000) * (col.depthMm / 1000) * columnHeightM;
    footingsCuM += (col.footingWidthMm / 1000) * (col.footingLengthMm / 1000) * footingDepthM;
  }

  const beamLengthM = computeGridBeamLengthM(project.columnGrid.columns);
  const beamWidthM = (project.columnGrid.beamWidthMm ?? 230) / 1000;
  const beamDepthM = (project.columnGrid.beamDepthMm ?? 380) / 1000;
  const plinthBeamsCuM = project.columnGrid.showPlinthBeam
    ? beamLengthM * beamWidthM * beamDepthM
    : 0;
  const beamDownstandM = Math.max(0, beamDepthM - slabThickM);
  const floorBeamsCuM = beamLengthM * beamWidthM * beamDownstandM * numFloors;

  const stairW = (project.staircase.flightWidthMm ?? 1200) / 1000;
  const stairWaist = (project.staircase.waistSlabMm ?? 150) / 1000;
  const stairFlights = Math.max(0, numFloors - 1);
  const stairsCuM = stairW * 4.2 * (stairWaist + 0.08) * stairFlights;

  const totalConcreteCuM =
    footingsCuM + columnsCuM + plinthBeamsCuM + floorBeamsCuM + slabsCuM + stairsCuM;

  const concreteBreakdown: BoqConcreteBreakdown = {
    footingsCuM,
    columnsCuM,
    plinthBeamsCuM,
    floorBeamsCuM,
    slabsCuM,
    stairsCuM,
    beamLengthM,
    columnHeightM,
    footingDepthM,
  };

  const concreteHeuristics: string[] = [
    `1500 mm foundation pedestal heuristic assumed below GL for every column (total height ${columnHeightM.toFixed(2)} m, synced with Column Grid view).`,
    `Flat isolated footing thickness heuristic: ${Math.round(footingDepthM * 1000)} mm uniform rectangular pad (${numFloors >= 2 ? 'multi-storey >=2F' : 'single-storey 1F'}) without soil bearing capacity (SBC) design.`,
    `Beams: Plinth beam (${Math.round(beamWidthM * 1000)}×${Math.round(beamDepthM * 1000)} mm when enabled) + ${numFloors} floor/roof tie beam level(s) using downstand web (${Math.round(beamDownstandM * 1000)} mm below slab) along ${beamLengthM.toFixed(2)} m grid spans without column-node deduction.`,
    `Staircase heuristic: ${stairFlights} internal flight(s) (numFloors - 1) at fixed 4.20 m run × flight width × (waist + 80 mm step tread average).`,
    `Secondary heuristics: Trench excavation = 1.8 × footing volume; TMT Fe500D steel = 85 kg/m³ concrete; masonry = ${settings.brickType === 'aac-block' ? '42 AAC blocks/m³' : '500 clay bricks/m³'}; flooring tiles include +10% wastage over net clear floor area.`,
  ];

  const colCount = project.columnGrid.columns.length;
  const builtUpPerColSqM =
    colCount > 0 && totalFloorAreaSqM > 0 ? totalFloorAreaSqM / colCount : Infinity;
  const colsPer100SqM = totalFloorAreaSqM > 0 ? (colCount / totalFloorAreaSqM) * 100 : 0;
  const columnDensityWarning =
    colCount > 0 && builtUpPerColSqM < COLUMN_DENSITY_WARNING_SQM_PER_COL
      ? `Warning (dense column layout): ${colCount} columns over ${totalFloorAreaSqM.toFixed(2)} m² built-up (${builtUpPerColSqM.toFixed(2)} m²/col, ${colsPer100SqM.toFixed(2)} cols/100 m²) exceeds the 1 column per ${COLUMN_DENSITY_WARNING_SQM_PER_COL.toFixed(0)} m² threshold (staggered room grids can overlap footings — review with a structural engineer).`
      : null;
  if (columnDensityWarning) {
    concreteHeuristics.push(columnDensityWarning);
  }

  // 2. Masonry: Exact per-wall net volume sum across all floors (exterior wallExtMm + shared interior wallIntMm);
  //    500 clay bricks/m³ or 42 AAC blocks/m³
  const wallVolumeCuM = resolvedFloors.reduce((sum, f) => sum + f.netWallVolumeCuM, 0);
  const isAac = settings.brickType === 'aac-block';
  const brickCount = Math.round(isAac ? wallVolumeCuM * 42 : wallVolumeCuM * 500);

  // 3. Plastering Area: Both faces of exact deduplicated net masonry walls + clear ceiling soffit (carpet area)
  const plasterAreaSqM = netWallAreaSqM * 2.0 + totalCarpetAreaSqM;

  // 4. Flooring Tiles: Clear carpet floor area (+10% estimated cutting allowance)
  const tileSideM = (settings.tileSizeMm ?? 600) / 1000;
  const singleTileArea = Math.max(0.01, tileSideM * tileSideM);
  const tileCount = Math.ceil((totalCarpetAreaSqM * 1.1) / singleTileArea);

  // 5. Reinforcement Steel (approx 85 kg/m³ of RCC)
  const totalSteelKg = Math.round(totalConcreteCuM * 85);
  const concreteRate = settings.concreteGrade === 'M25' ? 6400 : 5800;

  const rows: BoqRow[] = [
    {
      itemNo: '1.01',
      desc: 'Earthwork excavation in foundation trenches including shoring & dewatering (preliminary estimate)',
      unit: 'm³',
      qty: footingsCuM * 1.8,
      rate: 350,
      amount: footingsCuM * 1.8 * 350,
    },
    {
      itemNo: '2.01',
      desc: `Ready-mix ${settings.concreteGrade} Reinforced Cement Concrete for footings, columns, plinth/tie beams, slabs & stairs`,
      unit: 'm³',
      qty: totalConcreteCuM,
      rate: concreteRate,
      amount: totalConcreteCuM * concreteRate,
    },
    {
      itemNo: '3.01',
      desc: 'High-yield Fe500D TMT reinforcement steel bars including cutting, bending & placing (estimated quantity)',
      unit: 'kg',
      qty: totalSteelKg,
      rate: settings.steelRateKg,
      amount: totalSteelKg * settings.steelRateKg,
    },
    {
      itemNo: '4.01',
      desc: `Masonry work in cement mortar (1:6) using ${isAac ? 'AAC lightweight blocks (600×200×200mm)' : 'Class 1 clay burnt bricks'}`,
      unit: isAac ? 'Blocks' : 'Nos.',
      qty: brickCount,
      rate: isAac ? 68 : 9.5,
      amount: brickCount * (isAac ? 68 : 9.5),
    },
    {
      itemNo: '5.01',
      desc: 'Cement plastering (1:4) 15mm thick for internal, external walls & ceiling soffits',
      unit: 'm²',
      qty: plasterAreaSqM,
      rate: 220,
      amount: plasterAreaSqM * 220,
    },
    {
      itemNo: '6.01',
      desc: `Flooring tiles (${settings.tileSizeMm}×${settings.tileSizeMm}mm vitrified) laid with polymer adhesive & grouting`,
      unit: 'Tiles',
      qty: tileCount,
      rate: 180,
      amount: tileCount * 180,
    },
  ];

  const grandTotal = rows.reduce((sum, r) => sum + r.amount, 0);

  return {
    totalFloorAreaSqM,
    totalCarpetAreaSqM,
    wallLengthPerFloorM,
    netWallAreaSqM,
    wallVolumeCuM,
    openingAreaSqM,
    totalConcreteCuM,
    concreteBreakdown,
    concreteHeuristics,
    columnDensityWarning,
    brickCount,
    plasterAreaSqM,
    tileCount,
    totalSteelKg,
    grandTotal,
    rows,
  };
}

/**
 * Aggregates joinery schedule across all floor plans when per-floor plans are
 * defined, or reads the single canonical floor plan for legacy projects.
 */
export function computeProjectJoinerySchedule(project: ProProjectState): JoineryScheduleItem[] {
  const floorH = project.buildingLevels.floorHeightMm ?? 3000;
  if (!project.floorPlans || project.floorPlans.length === 0) {
    return buildJoinerySchedule(buildFloorPlanGeometry(project.rooms ?? [], floorH));
  }

  const resolvedFloors = resolveProjectFloors(project, floorH);
  const map = new Map<string, JoineryScheduleItem>();
  for (const floor of resolvedFloors) {
    for (const item of buildJoinerySchedule(floor.geom)) {
      const existing = map.get(item.tag);
      if (existing) {
        existing.count += item.count;
      } else {
        map.set(item.tag, { ...item });
      }
    }
  }
  return Array.from(map.values());
}

/**
 * Downloads arbitrary text as a file in the browser
 */
/**
 * Generates an AutoCAD R12 (AC1009) compliant DXF string with valid group codes (10/20/11/21),
 * LTYPE + LAYER tables, active-layer filtering, door swing ARCs, and room TEXT labels.
 */
export function buildProProjectDxf(project: ProProjectState): string {
  const writer = new DxfR12Writer();
  const activeSet = new Set<CadLayerId>(project.activeLayerIds || []);
  const isLayerOn = (id: CadLayerId) => activeSet.size === 0 || activeSet.has(id);

  // Compute maxY to invert Y-axis from SVG top-down to CAD bottom-up coordinates
  let maxY = 10000;
  for (const r of project.rooms) {
    if (r.y + r.depth > maxY) maxY = r.y + r.depth;
  }
  const cadY = (y: number) => maxY - y;

  const isImperial = project.unitSystem === 'imperial';
  const unitScale = isImperial ? 1 / 25.4 : 1; // Metric: mm (1:1), Imperial: inches (mm / 25.4)
  const formatRoomDim = (mm: number) => {
    if (!isImperial) return `${(mm / 1000).toFixed(2)}m`;
    const totalInches = Math.round(mm / 25.4);
    const ft = Math.floor(totalInches / 12);
    const inches = totalInches % 12;
    return `${ft}'-${inches}"`;
  };

  writer.writeHeader({
    acadVersion: 'AC1009',
    measurement: isImperial ? 0 : 1,
    lunits: isImperial ? 4 : 2,
  });

  writer.beginTables();
  writer.writeLineTypesTable([{ name: 'CONTINUOUS', description: 'Solid line' }]);

  const layerDefs: { name: CadLayerId; color: number }[] = [
    { name: 'A-WALL', color: 4 },
    { name: 'A-DOOR', color: 2 },
    { name: 'S-COLS', color: 1 },
    { name: 'E-LITE', color: 5 },
    { name: 'P-PIPE', color: 6 },
    { name: 'M-HVAC', color: 3 },
    { name: 'A-DIMS', color: 8 },
  ];
  writer.writeLayersTable(
    layerDefs.map((l) => ({
      name: l.name,
      color: l.color,
      lineType: 'CONTINUOUS',
      isOn: isLayerOn(l.name),
    }))
  );
  writer.endTables();
  writer.beginEntities();

  const addLine = (layer: CadLayerId, x1: number, y1: number, x2: number, y2: number) => {
    if (!isLayerOn(layer)) return;
    writer.addLine(
      layer,
      x1 * unitScale,
      cadY(y1) * unitScale,
      x2 * unitScale,
      cadY(y2) * unitScale
    );
  };

  const addArc = (
    layer: CadLayerId,
    cx: number,
    cy: number,
    radius: number,
    startDeg: number,
    endDeg: number
  ) => {
    if (!isLayerOn(layer)) return;
    writer.addArc(
      layer,
      cx * unitScale,
      cadY(cy) * unitScale,
      radius * unitScale,
      startDeg,
      endDeg
    );
  };

  const addText = (layer: CadLayerId, x: number, y: number, height: number, text: string) => {
    if (!isLayerOn(layer)) return;
    writer.addText(layer, x * unitScale, cadY(y) * unitScale, height * unitScale, text);
  };

  const addRect = (layer: CadLayerId, x: number, y: number, w: number, h: number) => {
    addLine(layer, x, y, x + w, y);
    addLine(layer, x + w, y, x + w, y + h);
    addLine(layer, x + w, y + h, x, y + h);
    addLine(layer, x, y + h, x, y);
  };

  const geom = buildFloorPlanGeometry(project.rooms, project.buildingLevels.floorHeightMm || 3000);

  // 1a. Export Deduplicated Walls (A-WALL) broken cleanly around door & window openings
  for (const wall of geom.walls) {
    const solidSpans = buildWallSolidSpans(wall);
    for (const span of solidSpans) {
      if (wall.orientation === 'H') {
        addRect('A-WALL', span.start, wall.y0, span.end - span.start, wall.y1 - wall.y0);
      } else {
        addRect('A-WALL', wall.x0, span.start, wall.x1 - wall.x0, span.end - span.start);
      }
    }
  }

  // 1b. Export Canonical Doors & Windows (A-DOOR) aligned to host wall thickness
  for (const op of geom.openings) {
    if (op.kind === 'door') {
      if (op.wallSide === 'S') {
        addLine('A-DOOR', op.start, op.y1, op.start, op.y1 + op.widthMm);
        addArc('A-DOOR', op.start, op.y1, op.widthMm, 270, 360);
      } else if (op.wallSide === 'N') {
        addLine('A-DOOR', op.start, op.y0, op.start, op.y0 - op.widthMm);
        addArc('A-DOOR', op.start, op.y0, op.widthMm, 0, 90);
      } else if (op.wallSide === 'W') {
        addLine('A-DOOR', op.x1, op.start, op.x1 + op.widthMm, op.start);
        addArc('A-DOOR', op.x1, op.start, op.widthMm, 270, 360);
      } else {
        addLine('A-DOOR', op.x0, op.start, op.x0 - op.widthMm, op.start);
        addArc('A-DOOR', op.x0, op.start, op.widthMm, 180, 270);
      }
    } else {
      addRect('A-DOOR', op.x0, op.y0, op.x1 - op.x0, op.y1 - op.y0);
      if (op.orientation === 'H') {
        const midY = (op.y0 + op.y1) * 0.5;
        addLine('A-DOOR', op.x0, midY, op.x1, midY);
      } else {
        const midX = (op.x0 + op.x1) * 0.5;
        addLine('A-DOOR', midX, op.y0, midX, op.y1);
      }
    }
  }

  // 1c. Export Room Labels & Dimensions (A-DIMS)
  for (const room of project.rooms) {
    const rm = geom.roomMetricsById.get(room.id);
    const labelX = rm ? rm.centroid.x - room.width * 0.22 : room.x + room.width * 0.25;
    const labelY = rm ? rm.centroid.y : room.y + room.depth * 0.5;
    addText('A-DIMS', labelX, labelY, 160, room.name.toUpperCase());
    addText(
      'A-DIMS',
      labelX,
      labelY + 240,
      110,
      `${formatRoomDim(room.width)} x ${formatRoomDim(room.depth)}`
    );
  }

  // 2. Export Columns & Footings (S-COLS)
  for (const col of project.columnGrid.columns) {
    addRect('S-COLS', col.x - col.widthMm / 2, col.y - col.depthMm / 2, col.widthMm, col.depthMm);
    addRect(
      'S-COLS',
      col.x - col.footingWidthMm / 2,
      col.y - col.footingLengthMm / 2,
      col.footingWidthMm,
      col.footingLengthMm
    );
  }

  // 3. Export MEP Nodes (E-LITE, P-PIPE, M-HVAC)
  for (const node of project.mepNodes) {
    const layer: CadLayerId =
      node.discipline === 'electrical'
        ? 'E-LITE'
        : node.discipline === 'plumbing'
          ? 'P-PIPE'
          : 'M-HVAC';
    addLine(layer, node.x - 90, node.y, node.x + 90, node.y);
    addLine(layer, node.x, node.y - 90, node.x, node.y + 90);
    addText(layer, node.x + 110, node.y, 100, node.tag);
  }

  return writer.finalize('\r\n');
}

export function exportProjectAsDxf(project: ProProjectState): void {
  const isImperial = project.unitSystem === 'imperial';
  const dxfContent = buildProProjectDxf(project);
  const safeName = project.name.toLowerCase().replace(/[^a-z0-9_-]/g, '_');
  triggerTextDownload(
    dxfContent,
    `${safeName}_vector_cad_${isImperial ? 'imperial' : 'metric'}.dxf`,
    'application/dxf'
  );
}

/**
 * Generates an auto-fitted fallback schematic SVG of the active project's Floor Plan
 * (used when exporting from ProDashboard or a non-SVG 3D/table tab).
 */
function buildFallbackPlanInnerSvg(project: ProProjectState): { viewBox: string; body: string } {
  const geom = buildFloorPlanGeometry(project.rooms, project.buildingLevels.floorHeightMm || 3000);
  const { minX, minY, maxX, maxY } = geom;

  const pad = 900;
  const vb = `${minX - pad} ${minY - pad} ${maxX - minX + pad * 2} ${maxY - minY + pad * 2}`;

  const floorPolysSvg = geom.roomMetrics
    .map((rm) => {
      const pts = rm.polygon.map((p) => `${p.x},${p.y}`).join(' ');
      return `<polygon points="${pts}" fill="#f8fafc" stroke="none" />`;
    })
    .join('');

  const wallsSvg = geom.walls
    .map((wall) =>
      buildWallSolidSpans(wall)
        .map((span) => {
          const x = wall.orientation === 'H' ? span.start : wall.x0;
          const y = wall.orientation === 'H' ? wall.y0 : span.start;
          const w = wall.orientation === 'H' ? span.end - span.start : wall.x1 - wall.x0;
          const h = wall.orientation === 'H' ? wall.y1 - wall.y0 : span.end - span.start;
          const fill = wall.kind === 'exterior' ? '#cbd5e1' : '#e2e8f0';
          return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" stroke="#0f172a" stroke-width="35" />`;
        })
        .join('')
    )
    .join('');

  const openingsSvg = geom.openings
    .map((op) => {
      if (op.kind === 'window') {
        const w = op.x1 - op.x0;
        const h = op.y1 - op.y0;
        const line =
          op.orientation === 'H'
            ? `<line x1="${op.x0}" y1="${(op.y0 + op.y1) / 2}" x2="${op.x1}" y2="${(op.y0 + op.y1) / 2}" stroke="#0284c7" stroke-width="30" />`
            : `<line x1="${(op.x0 + op.x1) / 2}" y1="${op.y0}" x2="${(op.x0 + op.x1) / 2}" y2="${op.y1}" stroke="#0284c7" stroke-width="30" />`;
        return `<rect x="${op.x0}" y="${op.y0}" width="${w}" height="${h}" fill="#e0f2fe" stroke="#0284c7" stroke-width="22" />${line}`;
      }
      let arcPath = '';
      if (op.wallSide === 'S') {
        arcPath = `M ${op.start} ${op.y1} L ${op.start} ${op.y1 + op.widthMm} A ${op.widthMm} ${op.widthMm} 0 0 0 ${op.end} ${op.y1}`;
      } else if (op.wallSide === 'N') {
        arcPath = `M ${op.start} ${op.y0} L ${op.start} ${op.y0 - op.widthMm} A ${op.widthMm} ${op.widthMm} 0 0 1 ${op.end} ${op.y0}`;
      } else if (op.wallSide === 'W') {
        arcPath = `M ${op.x1} ${op.start} L ${op.x1 + op.widthMm} ${op.start} A ${op.widthMm} ${op.widthMm} 0 0 0 ${op.x1} ${op.end}`;
      } else {
        arcPath = `M ${op.x0} ${op.start} L ${op.x0 - op.widthMm} ${op.start} A ${op.widthMm} ${op.widthMm} 0 0 1 ${op.x0} ${op.end}`;
      }
      return `<path d="${arcPath}" fill="none" stroke="#d97706" stroke-width="24" stroke-dasharray="35 25" />`;
    })
    .join('');

  const labelsSvg = project.rooms
    .map((r) => {
      const rm = geom.roomMetricsById.get(r.id);
      const cx = rm ? rm.centroid.x : r.x + r.width / 2;
      const cy = rm ? rm.centroid.y : r.y + r.depth / 2;
      const carpetTxt = rm
        ? formatArea(rm.carpetAreaSqM, project.unitSystem)
        : `${(r.width / 1000).toFixed(2)}m × ${(r.depth / 1000).toFixed(2)}m`;
      return `
        <text x="${cx}" y="${cy - 40}" text-anchor="middle" font-size="210" font-weight="700" fill="#0f172a">${escapeXml(r.name)}</text>
        <text x="${cx}" y="${cy + 200}" text-anchor="middle" font-size="160" fill="#475569">${carpetTxt}</text>
      `;
    })
    .join('');

  return { viewBox: vb, body: `${floorPolysSvg}${wallsSvg}${openingsSvg}${labelsSvg}` };
}

/**
 * Captures the live active Pro studio SVG from the DOM (if present) and normalizes it
 * for print/light-background GFC output, or falls back to the auto-fitted Floor Plan schematic.
 */
function resolveGfcDrawingViewport(
  project: ProProjectState,
  innerSvgOrModule?: string,
  frameW = 360,
  frameH = 185
): string {
  // 1. Try explicit raw SVG markup if provided
  if (innerSvgOrModule && innerSvgOrModule.trim().startsWith('<')) {
    return `<svg x="26" y="16" width="${frameW}" height="${frameH}" preserveAspectRatio="xMidYMid meet">${stripUnsafeSvgMarkup(innerSvgOrModule)}</svg>`;
  }

  // 2. Try capturing the active Pro studio SVG from the DOM
  if (typeof document !== 'undefined') {
    const liveSvg = document.querySelector('#pro-active-stage svg') as SVGSVGElement | null;
    if (liveSvg) {
      const vb = liveSvg.getAttribute('viewBox') || '0 0 1000 800';
      const clone = liveSvg.cloneNode(true) as SVGSVGElement;
      // Ensure dark-mode currentColor resolves to crisp dark ink on white GFC paper
      const serializedInner = clone.innerHTML
        .replace(/currentColor/g, '#0f172a')
        .replace(/var\(--accent-hex\)/g, '#0284c7')
        .replace(/var\(--accent-soft\)/g, 'rgba(2,132,199,0.12)');
      return `<svg x="26" y="16" width="${frameW}" height="${frameH}" viewBox="${vb}" preserveAspectRatio="xMidYMid meet">${serializedInner}</svg>`;
    }
  }

  // 3. Fallback: auto-fitted architectural floor plan schematic
  const fallback = buildFallbackPlanInnerSvg(project);
  return `<svg x="26" y="16" width="${frameW}" height="${frameH}" viewBox="${fallback.viewBox}" preserveAspectRatio="xMidYMid meet">${fallback.body}</svg>`;
}

/**
 * Builds a professional GFC (Good For Construction) architectural sheet SVG with Title Block,
 * Revision Table, Rotatable North Arrow, Scale Bar, and Zone Margins.
 */
export function buildGfcSheetSvg(
  project: ProProjectState,
  innerSvgOrModule: string,
  sheetTitle: string,
  issueDate?: string
): string {
  const gfc = project.gfcMeta;
  const isA1 = gfc.sheetSize === 'A1';
  const width = isA1 ? 841 : gfc.sheetSize === 'A2' ? 594 : 420;
  const height = isA1 ? 594 : gfc.sheetSize === 'A2' ? 420 : 297;

  const tbWidth = 230;
  const tbHeight = 68;
  const tbX = width - 15 - tbWidth;
  const tbY = height - 15 - tbHeight;

  // Drawing window cleanly avoids border, North arrow, scale bar, and Title Block
  const drawFrameW = width - 72;
  const drawFrameH = height - tbHeight - 40;
  const drawingViewport = resolveGfcDrawingViewport(
    project,
    innerSvgOrModule,
    drawFrameW,
    drawFrameH
  );
  const safeNorthAngle = Number.isFinite(gfc.northAngle) ? gfc.northAngle : 0;
  const latestRevObj = gfc.revisions[gfc.revisions.length - 1];
  const safeStatus = escapeXml(latestRevObj?.status || 'GFC');
  const safeRev = escapeXml(latestRevObj?.rev || 'R2');
  const safeSheetSize = escapeXml(gfc.sheetSize);
  const safeIssueDate = escapeXml(issueDate ?? new Date().toLocaleDateString('en-GB'));

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}mm" height="${height}mm" style="background:#ffffff; font-family:'Inter', system-ui, sans-serif;">
  <style>
    .cad-border { stroke: #0f172a; stroke-width: 0.7; fill: none; }
    .cad-thin { stroke: #334155; stroke-width: 0.25; fill: none; }
    .cad-txt-lg { font-size: 3.2px; font-weight: 700; fill: #0f172a; }
    .cad-txt-md { font-size: 2.2px; font-weight: 600; fill: #1e293b; }
    .cad-txt-sm { font-size: 1.7px; font-weight: 500; fill: #475569; }
    .cad-txt-label { font-size: 1.4px; font-weight: 600; fill: #64748b; text-transform: uppercase; }
  </style>

  <!-- Outer Sheet Margin & Cut Lines -->
  <rect x="5" y="5" width="${width - 10}" height="${height - 10}" class="cad-thin" stroke-dasharray="2 2" />

  <!-- Architectural Drawing Border (20mm Left Binding, 10mm others) -->
  <rect x="20" y="10" width="${width - 30}" height="${height - 20}" class="cad-border" stroke-width="0.9" />
  <rect x="22" y="12" width="${width - 34}" height="${height - 24}" class="cad-thin" />

  <!-- Sheet Zone Reference Header -->
  <g class="cad-txt-label" opacity="0.7">
    <text x="${width / 2}" y="8.5" text-anchor="middle">VECTORDESK PRO • ${safeSheetSize} ARCHITECTURAL SHEET</text>
  </g>

  <!-- Auto-Fitted Main Drawing Window -->
  ${drawingViewport}

  <!-- Architectural North Arrow Symbol (Rotatable) -->
  <g transform="translate(${width - 28}, 28) rotate(${safeNorthAngle})">
    <circle cx="0" cy="0" r="7.5" fill="#ffffff" stroke="#0f172a" stroke-width="0.35" />
    <polygon points="0,-6.5 2.8,4.5 0,2.5 -2.8,4.5" fill="#0f172a" />
    <text x="0" y="-8.5" text-anchor="middle" font-size="2.4px" font-weight="bold" fill="#0f172a">N</text>
  </g>

  <!-- Graphic Scale Bar -->
  <g transform="translate(28, ${height - 24})">
    <rect x="0" y="0" width="10" height="2" fill="#0f172a" />
    <rect x="10" y="0" width="10" height="2" fill="#ffffff" stroke="#0f172a" stroke-width="0.25" />
    <rect x="20" y="0" width="10" height="2" fill="#0f172a" />
    <rect x="30" y="0" width="20" height="2" fill="#ffffff" stroke="#0f172a" stroke-width="0.25" />
    <text x="0" y="4.5" class="cad-txt-sm">0</text>
    <text x="10" y="4.5" class="cad-txt-sm">1m</text>
    <text x="20" y="4.5" class="cad-txt-sm">2m</text>
    <text x="30" y="4.5" class="cad-txt-sm">3m</text>
    <text x="50" y="4.5" class="cad-txt-sm">5m</text>
    <text x="0" y="-1.5" class="cad-txt-label">GRAPHIC SCALE (${escapeXml(gfc.scale)})</text>
  </g>

  <!-- Architectural GFC Standard Title Block -->
  <g transform="translate(${tbX}, ${tbY})">
    <rect x="0" y="0" width="${tbWidth}" height="${tbHeight}" fill="#ffffff" stroke="#0f172a" stroke-width="0.6" />
    <rect x="0" y="0" width="${tbWidth}" height="13" fill="#0f172a" />
    <text x="6" y="8.5" font-size="3.8px" font-weight="800" fill="#ffffff" letter-spacing="0.4">VECTORDESK • PRO CAD STUDIO</text>
    <text x="${tbWidth - 6}" y="8.5" font-size="2.1px" font-weight="600" fill="#38bdf8" text-anchor="end">GOOD FOR CONSTRUCTION (GFC)</text>

    <line x1="0" y1="26" x2="${tbWidth}" y2="26" class="cad-thin" />
    <g transform="translate(6, 18)">
      <text x="0" y="0" class="cad-txt-label">PROJECT TITLE</text>
      <text x="0" y="5" class="cad-txt-md">${escapeXml(gfc.projectTitle)}</text>
    </g>

    <line x1="115" y1="26" x2="115" y2="49" class="cad-thin" />
    <line x1="0" y1="49" x2="${tbWidth}" y2="49" class="cad-thin" />

    <g transform="translate(6, 32)">
      <text x="0" y="0" class="cad-txt-label">CLIENT / DEVELOPER</text>
      <text x="0" y="4.5" class="cad-txt-md">${escapeXml(gfc.clientName)}</text>
      <text x="0" y="9" class="cad-txt-sm">Status: ${safeStatus} Release</text>
    </g>

    <g transform="translate(121, 32)">
      <text x="0" y="0" class="cad-txt-label">ARCHITECT &amp; STRUCTURAL</text>
      <text x="0" y="4.5" class="cad-txt-md">${escapeXml(gfc.architectName)}</text>
      <text x="0" y="9" class="cad-txt-sm">${escapeXml(gfc.contractorName)}</text>
    </g>

    <g transform="translate(6, 55)">
      <text x="0" y="0" class="cad-txt-label">SHEET: <tspan font-weight="700" fill="#0f172a">${escapeXml(sheetTitle)}</tspan></text>
      <text x="0" y="6.5" class="cad-txt-sm">DWG: <tspan font-weight="700">${escapeXml(gfc.drawingNo)}</tspan> • REV: <tspan font-weight="700" fill="#ef4444">${safeRev}</tspan> • SCALE ${escapeXml(gfc.scale)} • ${safeSheetSize}</text>
    </g>

    <g transform="translate(${tbWidth - 52}, 55)">
      <text x="0" y="0" class="cad-txt-label">DATE OF ISSUE</text>
      <text x="0" y="5.5" class="cad-txt-md">${safeIssueDate}</text>
    </g>
  </g>
</svg>`;
}

/**
 * Downloads active GFC SVG Sheet directly
 */
export function exportGfcSvgSheetFile(
  project: ProProjectState,
  innerSvgOrModule?: string,
  title?: string
): void {
  const sheetTitle =
    title ||
    (innerSvgOrModule && !innerSvgOrModule.trim().startsWith('<')
      ? innerSvgOrModule.toUpperCase().replace(/-/g, ' ')
      : 'GFC WORKING DRAWING');
  const fullSvg = buildGfcSheetSvg(project, innerSvgOrModule || '', sheetTitle);
  const safeName = sheetTitle.toLowerCase().replace(/[^a-z0-9_-]/g, '_');
  triggerTextDownload(fullSvg, `${safeName}_gfc_sheet.svg`, 'image/svg+xml');
}

/**
 * Builds CSV spreadsheet content for BOQ & Joinery schedules.
 */
export function buildBoqCsv(
  project: ProProjectState,
  boqRows?: BoqRow[],
  dateLabel?: string
): string {
  const lines: string[] = [];
  const takeoff = computeBoqTakeoff(project);
  const rows = boqRows && boqRows.length > 0 ? boqRows : takeoff.rows;

  lines.push(formatCsvRow(['VECTORDESK PROFESSIONAL BILL OF QUANTITIES (BOQ)']));
  lines.push(formatCsvRow(['Project:', project.gfcMeta.projectTitle]));
  lines.push(formatCsvRow(['Client:', project.gfcMeta.clientName]));
  lines.push(formatCsvRow(['Floors:', String(project.buildingLevels.numFloors ?? 1)]));
  lines.push(formatCsvRow(['Date:', dateLabel ?? new Date().toLocaleDateString('en-GB')]));
  lines.push(
    formatCsvRow([
      'Status:',
      project.gfcMeta.revisions[project.gfcMeta.revisions.length - 1]?.status || 'GFC',
    ])
  );
  lines.push('');

  lines.push(
    formatCsvRow(['Item No', 'Description', 'Unit', 'Quantity', 'Rate (INR)', 'Amount (INR)'])
  );
  let grandTotal = 0;
  for (const row of rows) {
    lines.push(
      `${sanitizeCsvCell(row.itemNo)},${sanitizeCsvCell(row.desc)},${sanitizeCsvCell(row.unit)},${row.qty.toFixed(2)},${row.rate},${row.amount.toFixed(2)}`
    );
    grandTotal += row.amount;
  }
  lines.push(`"","ESTIMATED GRAND TOTAL (EXCL. TAX)","","","",${grandTotal.toFixed(2)}`);
  lines.push('');

  const cb = takeoff.concreteBreakdown;
  lines.push(formatCsvRow(['CONCRETE ELEMENT BREAKDOWN (HEURISTIC ESTIMATE)']));
  lines.push(formatCsvRow(['Element', 'Volume (m3)', 'Notes']));
  lines.push(
    formatCsvRow([
      'Isolated Footings',
      cb.footingsCuM.toFixed(2),
      `Flat pad depth ${Math.round(cb.footingDepthM * 1000)} mm`,
    ])
  );
  lines.push(
    formatCsvRow([
      'RCC Columns (incl. 1500 mm pedestal)',
      cb.columnsCuM.toFixed(2),
      `Column height ${cb.columnHeightM.toFixed(2)} m`,
    ])
  );
  lines.push(
    formatCsvRow([
      'Plinth Beams',
      cb.plinthBeamsCuM.toFixed(2),
      `Grid span ${cb.beamLengthM.toFixed(2)} m`,
    ])
  );
  lines.push(
    formatCsvRow([
      'Floor / Roof Tie Beams (downstand)',
      cb.floorBeamsCuM.toFixed(2),
      'Web depth below slab thickness across floors',
    ])
  );
  lines.push(
    formatCsvRow(['RCC Slabs', cb.slabsCuM.toFixed(2), 'Built-up union minus upper voids'])
  );
  lines.push(
    formatCsvRow([
      'Staircase Flight(s)',
      cb.stairsCuM.toFixed(2),
      'max(0, floors - 1) internal flights',
    ])
  );
  lines.push('');

  lines.push(formatCsvRow(['ESTIMATION ASSUMPTIONS & HEURISTICS']));
  for (const note of takeoff.concreteHeuristics) {
    lines.push(formatCsvRow([note]));
  }
  lines.push('');

  lines.push(formatCsvRow(['DOOR & WINDOW JOINERY SCHEDULE']));
  lines.push(
    formatCsvRow([
      'Tag',
      'Opening Type',
      'Width (mm)',
      'Height (mm)',
      'Sill (mm)',
      'Quantity',
      'Specification',
    ])
  );

  const joinery = computeProjectJoinerySchedule(project);

  for (const item of joinery) {
    if (item.kind === 'door') {
      lines.push(
        formatCsvRow([
          item.tag,
          'Flush Door / Hardwood',
          item.widthMm,
          item.heightMm,
          0,
          item.count,
          'Teak wood frame with 35mm flush shutter',
        ])
      );
    } else {
      lines.push(
        formatCsvRow([
          item.tag,
          item.isVentilator ? 'Louvered Ventilator' : 'Glazed Window',
          item.widthMm,
          item.heightMm,
          item.sillMm,
          item.count,
          item.isVentilator
            ? 'Frosted glass louvers with exhaust provision'
            : 'UPVC 2-track sliding window with 5mm toughened glass',
        ])
      );
    }
  }

  return lines.join('\n');
}

export function exportBoqAsCsv(project: ProProjectState, boqRows?: BoqRow[]): void {
  const csvContent = buildBoqCsv(project, boqRows);
  const safeName = project.name.toLowerCase().replace(/[^a-z0-9_-]/g, '_');
  triggerTextDownload(csvContent, `${safeName}_boq_schedule.csv`, 'text/csv;charset=utf-8;');
}

/**
 * Builds the print-ready HTML document for GFC architectural sheets with escaped
 * title metadata and stripped script payloads.
 */
export function buildGfcPrintHtml(
  svgString: string,
  pageSize: string,
  title = 'VectorDesk — GFC Sheet Print'
): string {
  const safePageSize = /^[A-Za-z0-9\s.-]+$/.test(pageSize) ? pageSize : 'A3 landscape';
  const safeTitle = escapeHtml(title);
  const safeSvg = stripUnsafeSvgMarkup(svgString);
  return `
    <!DOCTYPE html>
    <html>
      <head>
        <title>${safeTitle}</title>
        <style>
          @page { size: ${safePageSize}; margin: 0; }
          * { box-sizing: border-box; }
          html, body { margin: 0; padding: 0; width: 100%; height: 100%; background: #ffffff; display: flex; justify-content: center; align-items: center; overflow: hidden; }
          svg { width: 100%; height: 100%; max-width: 100vw; max-height: 100vh; display: block; }
        </style>
      </head>
      <body>
        ${safeSvg}
      </body>
    </html>
  `;
}

/**
 * Triggers print-ready GFC Sheet (.PDF via browser print) with exact page sizing & zero clipping
 */
export function printGfcSheet(
  svgOrProject: string | ProProjectState,
  innerSvgOrModule?: string,
  title?: string
): void {
  let svgString = typeof svgOrProject === 'string' ? svgOrProject : '';
  let pageSize = 'A3 landscape';
  let docTitle = 'VectorDesk — GFC Sheet Print';

  if (typeof svgOrProject !== 'string') {
    const sheetTitle =
      title ||
      (innerSvgOrModule && !innerSvgOrModule.trim().startsWith('<')
        ? innerSvgOrModule.toUpperCase().replace(/-/g, ' ')
        : 'GFC PRINT SHEET');
    pageSize = `${svgOrProject.gfcMeta.sheetSize} landscape`;
    docTitle = `${svgOrProject.gfcMeta.projectTitle} — ${sheetTitle}`;
    svgString = buildGfcSheetSvg(svgOrProject, innerSvgOrModule || '', sheetTitle);
  } else if (title) {
    docTitle = title;
  }

  const printWindow = window.open('', '_blank');
  if (!printWindow) return;

  printWindow.document.write(buildGfcPrintHtml(svgString, pageSize, docTitle));
  printWindow.document.close();
  printWindow.focus();
  setTimeout(() => {
    printWindow.print();
  }, 300);
}
