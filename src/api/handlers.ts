import { ZodError } from 'zod';
import {
  buildViewerProjectUrl,
  encodeProjectToHash,
  generateBuildingExportPack,
  generateOrthographicSheet,
  getPresetById,
  listPresets,
  parseEngineeringQuestion,
  PRO_ESTIMATE_DISCLAIMER,
  validateAndMeasureProject,
} from '../engine';
import { ArtifactStore, createArtifactStore, StoredArtifact } from './artifactStore';
import {
  buildPublicProjectSchemaDocument,
  drawOrthographicSheetInputSchema,
  exportBuildingPackInputSchema,
  getProjectSchemaInputSchema,
  listPresetsInputSchema,
  parseEngineeringQuestionInputSchema,
  validateAndMeasureInputSchema,
} from './schemas';
import { HttpApiError } from './security';

export const DEFAULT_PUBLIC_VIEWER_URL = 'https://orthoview-3d-sepia.vercel.app';

export function resolvePublicViewerUrl(
  env: { VECTORDESK_PUBLIC_URL?: string; VERCEL_ENV?: string; NODE_ENV?: string } = process.env
): string {
  const raw = env.VECTORDESK_PUBLIC_URL?.trim();
  if (!raw) return DEFAULT_PUBLIC_VIEWER_URL;
  try {
    const parsed = new URL(raw);
    if (parsed.username || parsed.password) {
      return DEFAULT_PUBLIC_VIEWER_URL;
    }
    const isProduction = env.VERCEL_ENV === 'production' || env.NODE_ENV === 'production';
    const isLoopback =
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1' ||
      parsed.hostname === '[::1]';
    const protocolAllowed =
      parsed.protocol === 'https:' || (!isProduction && isLoopback && parsed.protocol === 'http:');
    if (!protocolAllowed) {
      return DEFAULT_PUBLIC_VIEWER_URL;
    }
    const cleanPath = parsed.pathname.replace(/\/+$/, '');
    return `${parsed.origin}${cleanPath}`;
  } catch {
    return DEFAULT_PUBLIC_VIEWER_URL;
  }
}

function buildSuggestedFixForZodPath(pathStr: string, message: string): string {
  if (pathStr.includes('numFloors') || pathStr.includes('proposedFloors')) {
    return 'Use an integer floor count between 1 and 20.';
  }
  if (pathStr.includes('plotWidthMm') || pathStr.includes('plotDepthMm')) {
    return 'Set plotWidthMm and plotDepthMm in mm between 1000 and 500000.';
  }
  if (pathStr.includes('rooms')) {
    return 'Provide 1 to 100 rooms per floor, <= 64 polygon vertices per room, and <= 400 openings total.';
  }
  if (pathStr.includes('question')) {
    return 'Provide a non-empty Engineering Graphics problem statement under 4000 characters.';
  }
  return `Fix field "${pathStr || 'body'}": ${message}`;
}

function parseOrThrow<T>(
  schema: {
    safeParse: (input: unknown) => { success: true; data: T } | { success: false; error: ZodError };
  },
  rawInput: unknown
): T {
  const parsed = schema.safeParse(rawInput ?? {});
  if (!parsed.success) {
    const diagnostics = parsed.error.issues.map((issue) => {
      const field = issue.path.join('.') || 'body';
      return {
        severity: 'error' as const,
        code: 'SCHEMA_VALIDATION_ERROR',
        field,
        message: issue.message,
        suggestedFix: buildSuggestedFixForZodPath(field, issue.message),
      };
    });
    throw new HttpApiError(400, 'VALIDATION_ERROR', 'Request payload failed validation.', {
      diagnostics,
    });
  }
  return parsed.data;
}

export function handleGetProjectSchema(rawInput: unknown) {
  const parsed = parseOrThrow(getProjectSchemaInputSchema, rawInput);
  return buildPublicProjectSchemaDocument(parsed.section);
}

export function handleListPresets(rawInput: unknown) {
  const parsed = parseOrThrow(listPresetsInputSchema, rawInput);
  const presets = listPresets(parsed.stream, parsed.includePayload);
  return {
    stream: parsed.stream,
    count: presets.length,
    presets,
    exampleUsage: {
      loadPreset:
        'Call list_presets with includePayload=true or fetch /api/v1/presets?includePayload=true',
      presetIds: presets.map((p) => p.id),
    },
  };
}

export function handleGetPresetById(id: string) {
  const item = getPresetById(id);
  if (!item) {
    throw new HttpApiError(404, 'PRESET_NOT_FOUND', `No preset found with id "${id}".`);
  }
  return item;
}

export function handleParseEngineeringQuestion(rawInput: unknown) {
  const parsed = parseOrThrow(parseEngineeringQuestionInputSchema, rawInput);
  return parseEngineeringQuestion(parsed.question);
}

const ACADEMIC_ARTIFACT_META: Record<'svg' | 'dxf' | 'stl', { ext: string; contentType: string }> =
  {
    svg: { ext: 'svg', contentType: 'image/svg+xml' },
    dxf: { ext: 'dxf', contentType: 'application/dxf' },
    stl: { ext: 'stl', contentType: 'model/stl' },
  };

export async function handleDrawOrthographicSheet(
  rawInput: unknown,
  storeOverride?: ArtifactStore
) {
  const parsed = parseOrThrow(drawOrthographicSheetInputSchema, rawInput);
  const result = generateOrthographicSheet({
    solidType: parsed.solidType,
    solidName: parsed.solidName,
    dimensions: parsed.dimensions,
    rotation: parsed.rotation,
    sideViewMode: parsed.sideViewMode,
    showMiterLine: parsed.showMiterLine,
    showProjectors: parsed.showProjectors,
    titleBlockMeta: parsed.titleBlockMeta,
    formats: parsed.formats,
  });

  const store = storeOverride ?? createArtifactStore(parsed.delivery);
  const safeBase = result.solidName
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_|_$/g, '');

  const artifacts: StoredArtifact[] = [];
  const warnings: string[] = [];

  for (const fmt of Array.from(new Set(parsed.formats))) {
    const content = result.artifacts[fmt];
    if (!content) continue;
    const meta = ACADEMIC_ARTIFACT_META[fmt];
    const stored = await store.put({
      format: fmt,
      bytes: content,
      filename: `${safeBase || 'solid'}_${result.dimensions.length}x${result.dimensions.width}x${result.dimensions.height}.${meta.ext}`,
      contentType: meta.contentType,
    });
    if (stored.omittedReason) {
      warnings.push(`${fmt.toUpperCase()}: ${stored.omittedReason}`);
    }
    artifacts.push(stored);
  }

  return {
    solidType: result.solidType,
    solidName: result.solidName,
    dimensions: result.dimensions,
    rotation: result.rotation,
    sideViewMode: result.sideViewMode,
    projectedBounds: result.projectedBounds,
    artifacts,
    warnings,
    viewerUrl: `${resolvePublicViewerUrl()}/#/studio`,
  };
}

export function handleValidateAndMeasure(rawInput: unknown) {
  const parsed = parseOrThrow(validateAndMeasureInputSchema, rawInput);
  const res = validateAndMeasureProject(parsed.project);
  return {
    valid: res.valid,
    projectName: res.project.name,
    unitSystem: res.project.unitSystem,
    diagnostics: res.diagnostics,
    metrics: res.metrics,
    boqSummary: {
      totalFloorAreaSqM: res.boq.totalFloorAreaSqM,
      totalCarpetAreaSqM: res.boq.totalCarpetAreaSqM,
      totalConcreteCuM: res.boq.totalConcreteCuM,
      brickCount: res.boq.brickCount,
      plasterAreaSqM: res.boq.plasterAreaSqM,
      tileCount: res.boq.tileCount,
      totalSteelKg: res.boq.totalSteelKg,
      estimatedGrandTotalInr: res.boq.grandTotal,
      rows: res.boq.rows,
    },
    joinery: res.joinery,
    joineryScope:
      res.project.floorPlans && res.project.floorPlans.length > 0
        ? 'all-floors'
        : res.metrics.numFloors > 1
          ? 'per-floor'
          : 'all-floors',
    sanitizedProject: res.project,
    disclaimer: PRO_ESTIMATE_DISCLAIMER,
  };
}

const PRO_ARTIFACT_META: Record<
  'dxf' | 'svg' | 'csv' | 'stl',
  { ext: string; contentType: string }
> = {
  dxf: { ext: 'dxf', contentType: 'application/dxf' },
  svg: { ext: 'svg', contentType: 'image/svg+xml' },
  csv: { ext: 'csv', contentType: 'text/csv;charset=utf-8' },
  stl: { ext: 'stl', contentType: 'model/stl' },
};

export async function handleExportBuildingPack(rawInput: unknown, storeOverride?: ArtifactStore) {
  const parsed = parseOrThrow(exportBuildingPackInputSchema, rawInput);
  const pack = generateBuildingExportPack(parsed.project, {
    formats: parsed.formats,
    sheetTitle: parsed.sheetTitle,
    issueDate: parsed.issueDate,
  });

  if (!pack.valid) {
    throw new HttpApiError(
      422,
      'INVALID_PROJECT_PLAN',
      'Project failed engineering validation checks. Review diagnostics[].suggestedFix and resubmit.',
      {
        diagnostics: pack.diagnostics,
        disclaimer: pack.disclaimer,
      }
    );
  }

  const store = storeOverride ?? createArtifactStore(parsed.delivery);
  const safeBase = pack.project.name
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_|_$/g, '');

  const artifacts: StoredArtifact[] = [];
  const warnings: string[] = [];

  for (const fmt of Array.from(new Set(parsed.formats))) {
    const content = pack.artifacts[fmt];
    if (!content) continue;
    const meta = PRO_ARTIFACT_META[fmt];
    const stored = await store.put({
      format: fmt,
      bytes: content,
      filename: `${safeBase || 'vectordesk_project'}.${meta.ext}`,
      contentType: meta.contentType,
    });
    if (stored.omittedReason) {
      warnings.push(`${fmt.toUpperCase()}: ${stored.omittedReason}`);
    }
    artifacts.push(stored);
  }

  let projectHash: string | undefined;
  let viewerUrl = `${resolvePublicViewerUrl()}/#/pro`;
  try {
    projectHash = await encodeProjectToHash(pack.project);
    viewerUrl = buildViewerProjectUrl(resolvePublicViewerUrl(), projectHash);
  } catch (err) {
    warnings.push(
      err instanceof Error ? err.message : 'Unable to encode shareable #project= link.'
    );
  }

  return {
    valid: true,
    projectName: pack.project.name,
    unitSystem: pack.project.unitSystem,
    metrics: pack.metrics,
    boqSummary: {
      totalFloorAreaSqM: pack.boq.totalFloorAreaSqM,
      totalCarpetAreaSqM: pack.boq.totalCarpetAreaSqM,
      totalConcreteCuM: pack.boq.totalConcreteCuM,
      brickCount: pack.boq.brickCount,
      plasterAreaSqM: pack.boq.plasterAreaSqM,
      tileCount: pack.boq.tileCount,
      totalSteelKg: pack.boq.totalSteelKg,
      estimatedGrandTotalInr: pack.boq.grandTotal,
      rows: pack.boq.rows,
    },
    joinery: pack.joinery,
    joineryScope:
      pack.project.floorPlans && pack.project.floorPlans.length > 0
        ? 'all-floors'
        : pack.metrics.numFloors > 1
          ? 'per-floor'
          : 'all-floors',
    artifacts,
    diagnostics: pack.diagnostics,
    warnings,
    viewerUrl,
    ...(projectHash ? { projectHash } : {}),
    disclaimer: PRO_ESTIMATE_DISCLAIMER,
  };
}
