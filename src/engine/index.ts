import { SOLID_PRESETS, type SolidPresetItem } from '../data/solidPresets';
import type {
  CompositePartSpec,
  SideViewMode,
  SolidDimensions,
  SolidRotation,
  SolidType,
  TitleBlockMeta,
  TitleBlockOptions,
  UniversalPartBlueprint,
} from '../types';
import { DEFAULT_TITLE_BLOCK_OPTIONS } from '../types';
import { DEFAULT_PRO_PROJECT, ProProjectState } from '../types/pro';
import {
  buildAutoCADDXF,
  buildAutoCADSheetSVG,
  buildSTL,
  type SheetExportParams,
} from '../utils/exportDrawingSheet';
import { JoineryScheduleItem } from '../utils/floorPlanGeometry';
import { createSolidGeometry } from '../utils/geometryGenerators';
import {
  BoqTakeoffSummary,
  buildBoqCsv,
  buildGfcSheetSvg,
  buildProProjectDxf,
  computeProjectJoinerySchedule,
} from '../utils/proExport';
import { UnifiedBuildingMetrics } from '../utils/proMetrics';
import {
  applyStarterPreset,
  PRO_STARTER_PRESETS,
  ProPresetId,
  ProPresetMeta,
} from '../utils/proPresets';
import { calculateProjectedBounds, ProjectedBounds } from '../utils/projectionMath';
import {
  parseEngineeringQuestion as parseQuestionText,
  ParsedQuestionResult,
} from '../utils/questionParser';
import { buildProProjectStl } from './buildingMesh';
import {
  buildViewerProjectUrl,
  decodeProjectFromHash,
  encodeProjectToHash,
  MAX_DECOMPRESSED_JSON_BYTES,
  MAX_ENCODED_HASH_CHARS,
  PROJECT_HASH_PREFIX,
  tryDecodeProjectFromHash,
} from './hashCodec';
import {
  EngineDiagnostic,
  PRO_ESTIMATE_DISCLAIMER,
  validateAndMeasureProject,
  ValidationAndMeasurementResult,
} from './validation';

export type {
  BoqTakeoffSummary,
  CompositePartSpec,
  EngineDiagnostic,
  JoineryScheduleItem,
  ParsedQuestionResult,
  ProPresetId,
  ProPresetMeta,
  ProProjectState,
  ProjectedBounds,
  SideViewMode,
  SolidDimensions,
  SolidPresetItem,
  SolidRotation,
  SolidType,
  TitleBlockMeta,
  TitleBlockOptions,
  UnifiedBuildingMetrics,
  UniversalPartBlueprint,
  ValidationAndMeasurementResult,
};

export {
  buildViewerProjectUrl,
  decodeProjectFromHash,
  encodeProjectToHash,
  MAX_DECOMPRESSED_JSON_BYTES,
  MAX_ENCODED_HASH_CHARS,
  PRO_ESTIMATE_DISCLAIMER,
  PROJECT_HASH_PREFIX,
  tryDecodeProjectFromHash,
  validateAndMeasureProject,
};

export type EngineStream = 'pro' | 'academic';
export type BuildingExportFormat = 'dxf' | 'svg' | 'csv' | 'stl';
export type AcademicExportFormat = 'svg' | 'dxf' | 'stl';

export interface PresetListingItem {
  id: string;
  stream: EngineStream;
  label: string;
  shortLabel?: string;
  category?: string;
  summary: string;
  payload?: ProProjectState | SolidPresetItem;
}

/**
 * Lists built-in Pro architectural starter presets and Academic solid presets.
 */
export function listPresets(
  stream: EngineStream | 'all' = 'all',
  includePayload = false
): PresetListingItem[] {
  const items: PresetListingItem[] = [];

  if (stream === 'all' || stream === 'pro') {
    for (const meta of PRO_STARTER_PRESETS) {
      items.push({
        id: meta.id,
        stream: 'pro',
        label: meta.label,
        shortLabel: meta.shortLabel,
        summary: `${meta.label} (${meta.areaHint})`,
        ...(includePayload ? { payload: applyStarterPreset(DEFAULT_PRO_PROJECT, meta.id) } : {}),
      });
    }
  }

  if (stream === 'all' || stream === 'academic') {
    for (const solid of SOLID_PRESETS) {
      items.push({
        id: solid.id,
        stream: 'academic',
        label: solid.name,
        category: solid.category,
        summary: solid.description,
        ...(includePayload ? { payload: solid } : {}),
      });
    }
  }

  return items;
}

/**
 * Retrieves a single Pro or Academic preset by exact ID.
 */
export function getPresetById(id: string): PresetListingItem | null {
  const proMeta = PRO_STARTER_PRESETS.find((p) => p.id === id);
  if (proMeta) {
    return {
      id: proMeta.id,
      stream: 'pro',
      label: proMeta.label,
      shortLabel: proMeta.shortLabel,
      summary: `${proMeta.label} (${proMeta.areaHint})`,
      payload: applyStarterPreset(DEFAULT_PRO_PROJECT, proMeta.id),
    };
  }

  const academic = SOLID_PRESETS.find((s) => s.id === id);
  if (academic) {
    return {
      id: academic.id,
      stream: 'academic',
      label: academic.name,
      category: academic.category,
      summary: academic.description,
      payload: academic,
    };
  }

  return null;
}

/**
 * Parses a B.Tech Engineering Graphics problem statement into structured solid,
 * straight-line, or planometric parameters plus confidence and unsupported warnings.
 */
export function parseEngineeringQuestion(questionText: string): ParsedQuestionResult {
  return parseQuestionText(questionText);
}

export interface GenerateOrthographicSheetInput {
  solidType?: SolidType;
  solidName?: string;
  dimensions?: Partial<SolidDimensions>;
  rotation?: Partial<SolidRotation>;
  sideViewMode?: SideViewMode;
  titleBlockMeta?: Partial<TitleBlockMeta>;
  titleBlockOptions?: TitleBlockOptions;
  compositeSpec?: CompositePartSpec;
  universalBlueprint?: UniversalPartBlueprint;
  showMiterLine?: boolean;
  showProjectors?: boolean;
  formats?: AcademicExportFormat[];
}

export interface GenerateOrthographicSheetResult {
  solidType: SolidType;
  solidName: string;
  dimensions: SolidDimensions;
  rotation: SolidRotation;
  sideViewMode: SideViewMode;
  projectedBounds: ProjectedBounds;
  artifacts: {
    svg?: string;
    dxf?: string;
    stl?: string;
  };
}

/**
 * Generates Academic A3 First-Angle Orthographic SVG, strict AutoCAD R12 DXF,
 * optional ASCII STL, and projected 2D dimensions JSON completely headlessly in Node.
 */
export function generateOrthographicSheet(
  input: GenerateOrthographicSheetInput
): GenerateOrthographicSheetResult {
  const solidType: SolidType = input.solidType ?? 'l-block';
  const preset = SOLID_PRESETS.find((s) => s.id === solidType);
  const baseDims = preset?.defaultDimensions ?? { length: 60, width: 40, height: 50 };
  const dimensions: SolidDimensions = {
    length:
      typeof input.dimensions?.length === 'number' && Number.isFinite(input.dimensions.length)
        ? Math.max(10, Math.min(300, input.dimensions.length))
        : baseDims.length,
    width:
      typeof input.dimensions?.width === 'number' && Number.isFinite(input.dimensions.width)
        ? Math.max(10, Math.min(300, input.dimensions.width))
        : baseDims.width,
    height:
      typeof input.dimensions?.height === 'number' && Number.isFinite(input.dimensions.height)
        ? Math.max(10, Math.min(300, input.dimensions.height))
        : baseDims.height,
  };
  const rotation: SolidRotation = {
    x:
      typeof input.rotation?.x === 'number' && Number.isFinite(input.rotation.x)
        ? input.rotation.x
        : 0,
    y:
      typeof input.rotation?.y === 'number' && Number.isFinite(input.rotation.y)
        ? input.rotation.y
        : 0,
    z:
      typeof input.rotation?.z === 'number' && Number.isFinite(input.rotation.z)
        ? input.rotation.z
        : 0,
  };
  const sideViewMode: SideViewMode = input.sideViewMode === 'right' ? 'right' : 'left';
  const solidName = input.solidName || preset?.name || 'Custom Solid';
  const formats: AcademicExportFormat[] =
    input.formats && input.formats.length > 0 ? input.formats : ['svg', 'dxf'];

  const geometry = createSolidGeometry(
    solidType,
    dimensions,
    input.compositeSpec,
    input.universalBlueprint
  );

  try {
    const projectedBounds = calculateProjectedBounds(geometry, rotation);
    const defaultMeta: TitleBlockMeta = {
      name: 'VectorDesk API',
      className: 'B.Tech Engineering Graphics',
      rollNo: '01',
      dwgNo: 'VD-01',
      date: '',
      scale: '1:1',
      grade: '',
      valuedBy: '',
    };
    const params: SheetExportParams = {
      geometry,
      solidName,
      dimensions,
      rotation,
      sideViewMode,
      titleBlockMeta: {
        ...defaultMeta,
        ...input.titleBlockMeta,
      },
      titleBlockOptions: input.titleBlockOptions ?? DEFAULT_TITLE_BLOCK_OPTIONS,
      showMiterLine: input.showMiterLine ?? true,
      showProjectors: input.showProjectors ?? true,
    };

    const artifacts: GenerateOrthographicSheetResult['artifacts'] = {};
    if (formats.includes('svg')) {
      artifacts.svg = buildAutoCADSheetSVG(params);
    }
    if (formats.includes('dxf')) {
      artifacts.dxf = buildAutoCADDXF(params);
    }
    if (formats.includes('stl')) {
      artifacts.stl = buildSTL(geometry, solidName);
    }

    return {
      solidType,
      solidName,
      dimensions,
      rotation,
      sideViewMode,
      projectedBounds,
      artifacts,
    };
  } finally {
    geometry.dispose();
  }
}

export interface BuildingExportPackOptions {
  formats?: BuildingExportFormat[];
  sheetTitle?: string;
  issueDate?: string;
}

export interface BuildingExportPackResult {
  valid: boolean;
  project: ProProjectState;
  metrics: UnifiedBuildingMetrics;
  boq: BoqTakeoffSummary;
  joinery: JoineryScheduleItem[];
  diagnostics: EngineDiagnostic[];
  artifacts: {
    dxf?: string;
    svg?: string;
    csv?: string;
    stl?: string;
  };
  disclaimer: string;
}

/**
 * Validates and measures a Pro building project and generates requested CAD/BIM export artifacts
 * (`dxf`, `svg`, `csv`, `stl`) alongside BOQ summary and mandatory disclaimer.
 */
export function generateBuildingExportPack(
  rawProject: unknown,
  options: BuildingExportPackOptions = {}
): BuildingExportPackResult {
  const checked = validateAndMeasureProject(rawProject);
  if (!checked.valid) {
    return {
      ...checked,
      artifacts: {},
    };
  }
  const formats: BuildingExportFormat[] =
    options.formats && options.formats.length > 0 ? options.formats : ['dxf', 'svg', 'csv'];

  const artifacts: BuildingExportPackResult['artifacts'] = {};
  if (formats.includes('dxf')) {
    artifacts.dxf = buildProProjectDxf(checked.project);
  }
  if (formats.includes('svg')) {
    artifacts.svg = buildGfcSheetSvg(
      checked.project,
      '',
      options.sheetTitle ?? 'FLOOR PLAN',
      options.issueDate
    );
  }
  if (formats.includes('csv')) {
    artifacts.csv = buildBoqCsv(checked.project, checked.boq.rows, options.issueDate);
  }
  if (formats.includes('stl')) {
    artifacts.stl = buildProProjectStl(checked.project);
  }

  return {
    ...checked,
    artifacts,
  };
}

export { computeProjectJoinerySchedule };
