import { z } from 'zod';
import { SolidType } from '../engine';

export const BODY_SIZE_LIMIT_BYTES = 256 * 1024;
export const INLINE_ARTIFACT_LIMIT_BYTES = 128 * 1024;

export const API_LIMITS = {
  maxBodyBytes: BODY_SIZE_LIMIT_BYTES,
  maxInlineArtifactBytes: INLINE_ARTIFACT_LIMIT_BYTES,
  minFloors: 1,
  maxFloors: 20,
  minRoomsPerFloor: 1,
  maxRoomsPerFloor: 100,
  maxOpeningsPerProject: 400,
  maxPolygonVertices: 64,
  minPlotDimensionMm: 1000,
  maxPlotDimensionMm: 500_000,
} as const;

export const SOLID_TYPE_VALUES: readonly [SolidType, ...SolidType[]] = [
  'l-block',
  'u-block',
  'hex-prism',
  'square-prism',
  'square-pyramid',
  'hex-pyramid',
  'pent-pyramid',
  'cone',
  'cone-frustum',
  'cylinder-hole',
  'counterbore',
  'v-block',
  'tri-prism',
  'machined-bracket',
  'ribbed-block',
  'slotted-cylinder-bracket',
  'stepped-t-block',
  'universal-cad',
  'custom-composite',
];

const point2DSchema = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
});

const doorSchema = z
  .object({
    id: z.string().min(1).max(64).optional(),
    wall: z.enum(['N', 'S', 'E', 'W']),
    offset: z.number().finite(),
    widthMm: z.number().finite().positive().max(10_000),
    heightMm: z.number().finite().positive().max(10_000).optional(),
    tag: z.string().max(32).optional(),
  })
  .passthrough();

const windowSchema = z
  .object({
    id: z.string().min(1).max(64).optional(),
    wall: z.enum(['N', 'S', 'E', 'W']),
    offset: z.number().finite(),
    widthMm: z.number().finite().positive().max(20_000),
    sillMm: z.number().finite().min(0).max(10_000).optional(),
    heightMm: z.number().finite().positive().max(10_000).optional(),
    tag: z.string().max(32).optional(),
  })
  .passthrough();

const roomSchema = z
  .object({
    id: z.string().min(1).max(64).optional(),
    name: z.string().min(1).max(120),
    x: z.number().finite(),
    y: z.number().finite(),
    width: z.number().finite(),
    depth: z.number().finite(),
    wallExtMm: z.number().finite().min(50).max(1000).optional(),
    wallIntMm: z.number().finite().min(50).max(1000).optional(),
    doors: z.array(doorSchema).max(API_LIMITS.maxOpeningsPerProject).optional(),
    windows: z.array(windowSchema).max(API_LIMITS.maxOpeningsPerProject).optional(),
    floorType: z.string().max(64).optional(),
    polygon: z.array(point2DSchema).min(3).max(API_LIMITS.maxPolygonVertices).optional(),
  })
  .passthrough();

const floorPlanLevelSchema = z
  .object({
    id: z.string().min(1).max(64).optional(),
    floorIndex: z.number().int().min(0).max(19).optional(),
    label: z.string().max(120).optional(),
    rooms: z
      .array(roomSchema)
      .min(API_LIMITS.minRoomsPerFloor, 'At least 1 room is required per floor plan.')
      .max(API_LIMITS.maxRoomsPerFloor, 'A single floor cannot exceed 100 rooms.'),
    stairVoidSqM: z.number().finite().min(0).max(500).optional(),
    liftVoidSqM: z.number().finite().min(0).max(500).optional(),
  })
  .passthrough();

const buildingLevelsSchema = z
  .object({
    plinthHeightMm: z.number().finite().optional(),
    floorHeightMm: z.number().finite().optional(),
    sillLevelMm: z.number().finite().optional(),
    lintelLevelMm: z.number().finite().optional(),
    slabThicknessMm: z.number().finite().optional(),
    parapetHeightMm: z.number().finite().optional(),
    numFloors: z
      .number()
      .int()
      .min(API_LIMITS.minFloors, 'buildingLevels.numFloors must be at least 1.')
      .max(API_LIMITS.maxFloors, 'buildingLevels.numFloors cannot exceed 20.')
      .optional(),
  })
  .passthrough();

const sitePlotSchema = z
  .object({
    plotWidthMm: z
      .number()
      .finite()
      .min(
        API_LIMITS.minPlotDimensionMm,
        `sitePlot.plotWidthMm must be >= ${API_LIMITS.minPlotDimensionMm} mm.`
      )
      .max(
        API_LIMITS.maxPlotDimensionMm,
        `sitePlot.plotWidthMm cannot exceed ${API_LIMITS.maxPlotDimensionMm} mm.`
      )
      .optional(),
    plotDepthMm: z
      .number()
      .finite()
      .min(
        API_LIMITS.minPlotDimensionMm,
        `sitePlot.plotDepthMm must be >= ${API_LIMITS.minPlotDimensionMm} mm.`
      )
      .max(
        API_LIMITS.maxPlotDimensionMm,
        `sitePlot.plotDepthMm cannot exceed ${API_LIMITS.maxPlotDimensionMm} mm.`
      )
      .optional(),
    roadWidthMm: z.number().finite().optional(),
    roadLocation: z.enum(['front', 'rear', 'left', 'right']).optional(),
    setbackFrontMm: z.number().finite().optional(),
    setbackRearMm: z.number().finite().optional(),
    setbackLeftMm: z.number().finite().optional(),
    setbackRightMm: z.number().finite().optional(),
    proposedFloors: z
      .number()
      .int()
      .min(API_LIMITS.minFloors, 'sitePlot.proposedFloors must be at least 1.')
      .max(API_LIMITS.maxFloors, 'sitePlot.proposedFloors cannot exceed 20.')
      .optional(),
    maxPermissibleFar: z.number().finite().optional(),
    maxGroundCoveragePct: z.number().finite().optional(),
    northAngleDeg: z.number().finite().optional(),
  })
  .passthrough();

export const proProjectInputSchema = z
  .object({
    id: z.string().min(1).max(120).optional(),
    name: z.string().min(1).max(200).optional(),
    unitSystem: z.enum(['metric', 'imperial']).optional(),
    rooms: z
      .array(roomSchema)
      .min(API_LIMITS.minRoomsPerFloor, 'At least 1 room is required.')
      .max(API_LIMITS.maxRoomsPerFloor, 'Ground floor rooms cannot exceed 100.')
      .optional(),
    floorPlans: z
      .array(floorPlanLevelSchema)
      .max(API_LIMITS.maxFloors, 'Custom floorPlans cannot exceed 20 storeys.')
      .optional(),
    buildingLevels: buildingLevelsSchema.optional(),
    sitePlot: sitePlotSchema.optional(),
  })
  .passthrough()
  .superRefine((project, ctx) => {
    let totalOpenings = 0;
    for (const r of project.rooms ?? []) {
      totalOpenings += (r.doors?.length ?? 0) + (r.windows?.length ?? 0);
    }
    for (const fp of project.floorPlans ?? []) {
      for (const r of fp.rooms) {
        totalOpenings += (r.doors?.length ?? 0) + (r.windows?.length ?? 0);
      }
    }
    if (totalOpenings > API_LIMITS.maxOpeningsPerProject) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['rooms'],
        message: `Total door/window openings (${totalOpenings}) exceed limit of ${API_LIMITS.maxOpeningsPerProject}.`,
      });
    }
  });

export const getProjectSchemaInputSchema = z.object({
  section: z.enum(['all', 'pro', 'academic', 'limits']).default('all'),
});

export const listPresetsInputSchema = z.object({
  stream: z.enum(['all', 'pro', 'academic']).default('all'),
  includePayload: z.boolean().default(false),
});

export const parseEngineeringQuestionInputSchema = z.object({
  question: z
    .string()
    .trim()
    .min(1, 'Question text cannot be empty.')
    .max(4000, 'Question text exceeds 4000 character limit.'),
});

const solidDimensionsSchema = z.object({
  length: z.number().finite().min(10).max(300).optional(),
  width: z.number().finite().min(10).max(300).optional(),
  height: z.number().finite().min(10).max(300).optional(),
});

const solidRotationSchema = z.object({
  x: z.number().finite().min(-360).max(360).optional(),
  y: z.number().finite().min(-360).max(360).optional(),
  z: z.number().finite().min(-360).max(360).optional(),
});

export const drawOrthographicSheetInputSchema = z.object({
  solidType: z.enum(SOLID_TYPE_VALUES).default('l-block'),
  solidName: z.string().max(120).optional(),
  dimensions: solidDimensionsSchema.optional(),
  rotation: solidRotationSchema.optional(),
  sideViewMode: z.enum(['left', 'right']).default('left'),
  formats: z
    .array(z.enum(['svg', 'dxf', 'stl']))
    .min(1)
    .max(3)
    .default(['svg', 'dxf']),
  delivery: z.enum(['auto', 'inline']).default('auto'),
  showMiterLine: z.boolean().default(true),
  showProjectors: z.boolean().default(true),
  titleBlockMeta: z
    .object({
      name: z.string().max(80).optional(),
      className: z.string().max(80).optional(),
      rollNo: z.string().max(40).optional(),
      dwgNo: z.string().max(40).optional(),
      date: z.string().max(40).optional(),
      scale: z.string().max(24).optional(),
      grade: z.string().max(24).optional(),
      valuedBy: z.string().max(80).optional(),
    })
    .optional(),
});

export const validateAndMeasureInputSchema = z.object({
  project: proProjectInputSchema,
});

export const exportBuildingPackInputSchema = z.object({
  project: proProjectInputSchema,
  formats: z
    .array(z.enum(['dxf', 'svg', 'csv', 'stl']))
    .min(1)
    .max(4)
    .default(['dxf', 'svg', 'csv']),
  delivery: z.enum(['auto', 'inline']).default('auto'),
  sheetTitle: z.string().max(120).optional(),
  issueDate: z.string().max(32).optional(),
});

export function zodToJsonSchemaSafe(schema: z.ZodType): Record<string, unknown> {
  return z.toJSONSchema(schema, { unrepresentable: 'any' }) as Record<string, unknown>;
}

export function buildPublicProjectSchemaDocument(
  section: 'all' | 'pro' | 'academic' | 'limits' = 'all'
) {
  return {
    schemaVersion: 1,
    units: {
      pro: {
        geometry: 'mm',
        metricsArea: 'm^2',
        metricsVolume: 'm^3',
        displaySystems: ['metric', 'imperial'],
      },
      academic: {
        solids: 'mm',
        angles: 'deg',
      },
    },
    streams: ['pro', 'academic'],
    limits: API_LIMITS,
    ...(section === 'all' || section === 'pro'
      ? { proProjectJsonSchema: zodToJsonSchemaSafe(proProjectInputSchema) }
      : {}),
    ...(section === 'all' || section === 'academic'
      ? {
          academicSheetJsonSchema: zodToJsonSchemaSafe(drawOrthographicSheetInputSchema),
          supportedSolidTypes: [...SOLID_TYPE_VALUES],
        }
      : {}),
  };
}
