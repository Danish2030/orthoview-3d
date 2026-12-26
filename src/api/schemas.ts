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
  maxTotalRooms: 400,
  maxOpeningsPerProject: 400,
  maxPolygonVertices: 64,
  minPlotDimensionMm: 1000,
  maxPlotDimensionMm: 500_000,
  maxCoordAbsMm: 1_000_000,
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

const coordSchema = z
  .number()
  .finite()
  .min(-API_LIMITS.maxCoordAbsMm, 'Coordinate below -1,000,000 mm limit.')
  .max(API_LIMITS.maxCoordAbsMm, 'Coordinate exceeds 1,000,000 mm limit.');

const point2DSchema = z
  .object({
    x: coordSchema,
    y: coordSchema,
  })
  .strict();

const doorSchema = z
  .object({
    id: z.string().min(1).max(64).optional(),
    wall: z.enum(['N', 'S', 'E', 'W']),
    offset: coordSchema,
    widthMm: z.number().finite().positive().max(10_000),
    heightMm: z.number().finite().positive().max(10_000).optional(),
    tag: z.string().max(32).optional(),
  })
  .strict();

const windowSchema = z
  .object({
    id: z.string().min(1).max(64).optional(),
    wall: z.enum(['N', 'S', 'E', 'W']),
    offset: coordSchema,
    widthMm: z.number().finite().positive().max(20_000),
    sillMm: z.number().finite().min(0).max(10_000).optional(),
    heightMm: z.number().finite().positive().max(10_000).optional(),
    tag: z.string().max(32).optional(),
  })
  .strict();

const roomSchema = z
  .object({
    id: z.string().min(1).max(64).optional(),
    name: z.string().min(1).max(80),
    x: coordSchema,
    y: coordSchema,
    width: z.number().finite().min(-API_LIMITS.maxCoordAbsMm).max(API_LIMITS.maxCoordAbsMm),
    depth: z.number().finite().min(-API_LIMITS.maxCoordAbsMm).max(API_LIMITS.maxCoordAbsMm),
    wallExtMm: z.number().finite().min(50).max(1000).optional(),
    wallIntMm: z.number().finite().min(50).max(1000).optional(),
    doors: z.array(doorSchema).max(API_LIMITS.maxOpeningsPerProject).optional(),
    windows: z.array(windowSchema).max(API_LIMITS.maxOpeningsPerProject).optional(),
    floorType: z.enum(['vitrified', 'granite', 'anti-skid', 'hardwood']).optional(),
    polygon: z.array(point2DSchema).min(3).max(API_LIMITS.maxPolygonVertices).optional(),
  })
  .strict();

const floorPlanLevelSchema = z
  .object({
    id: z.string().min(1).max(64).optional(),
    floorIndex: z.number().int().min(0).max(19).optional(),
    label: z.string().max(80).optional(),
    rooms: z
      .array(roomSchema)
      .min(API_LIMITS.minRoomsPerFloor, 'At least 1 room is required per floor plan.')
      .max(API_LIMITS.maxRoomsPerFloor, 'A single floor cannot exceed 100 rooms.'),
    stairVoidSqM: z.number().finite().min(0).max(500).optional(),
    liftVoidSqM: z.number().finite().min(0).max(500).optional(),
  })
  .strict();

const buildingLevelsSchema = z
  .object({
    plinthHeightMm: z.number().finite().min(-100_000).max(100_000).optional(),
    floorHeightMm: z.number().finite().min(-100_000).max(100_000).optional(),
    sillLevelMm: z.number().finite().min(-100_000).max(100_000).optional(),
    lintelLevelMm: z.number().finite().min(-100_000).max(100_000).optional(),
    slabThicknessMm: z.number().finite().min(-10_000).max(10_000).optional(),
    parapetHeightMm: z.number().finite().min(-10_000).max(10_000).optional(),
    numFloors: z
      .number()
      .int()
      .min(API_LIMITS.minFloors, 'buildingLevels.numFloors must be at least 1.')
      .max(API_LIMITS.maxFloors, 'buildingLevels.numFloors cannot exceed 20.')
      .optional(),
  })
  .strict();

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
    roadWidthMm: z.number().finite().min(0).max(100_000).optional(),
    roadLocation: z.enum(['front', 'rear', 'left', 'right']).optional(),
    setbackFrontMm: z
      .number()
      .finite()
      .min(-API_LIMITS.maxCoordAbsMm)
      .max(API_LIMITS.maxCoordAbsMm)
      .optional(),
    setbackRearMm: z
      .number()
      .finite()
      .min(-API_LIMITS.maxCoordAbsMm)
      .max(API_LIMITS.maxCoordAbsMm)
      .optional(),
    setbackLeftMm: z
      .number()
      .finite()
      .min(-API_LIMITS.maxCoordAbsMm)
      .max(API_LIMITS.maxCoordAbsMm)
      .optional(),
    setbackRightMm: z
      .number()
      .finite()
      .min(-API_LIMITS.maxCoordAbsMm)
      .max(API_LIMITS.maxCoordAbsMm)
      .optional(),
    proposedFloors: z
      .number()
      .int()
      .min(API_LIMITS.minFloors, 'sitePlot.proposedFloors must be at least 1.')
      .max(API_LIMITS.maxFloors, 'sitePlot.proposedFloors cannot exceed 20.')
      .optional(),
    maxPermissibleFar: z.number().finite().min(-100).max(100).optional(),
    maxGroundCoveragePct: z.number().finite().min(-100).max(100).optional(),
    northAngleDeg: z.number().finite().min(-360).max(360).optional(),
  })
  .strict();

const cadLayerSchema = z
  .object({
    id: z.enum(['A-WALL', 'A-DOOR', 'S-COLS', 'E-LITE', 'P-PIPE', 'M-HVAC', 'A-DIMS']),
    label: z.string().max(80),
    color: z
      .string()
      .regex(
        /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/,
        'Layer color must be a valid hex code.'
      ),
    visible: z.boolean(),
    lineWeight: z.number().finite().min(0.01).max(10),
  })
  .strict();

const columnItemSchema = z
  .object({
    id: z.string().max(64),
    gridX: z.string().max(16),
    gridY: z.string().max(16),
    x: coordSchema,
    y: coordSchema,
    widthMm: z.number().finite().positive().max(10_000),
    depthMm: z.number().finite().positive().max(10_000),
    footingType: z.enum(['isolated', 'combined', 'raft']),
    footingWidthMm: z.number().finite().positive().max(20_000),
    footingLengthMm: z.number().finite().positive().max(20_000),
    mainBarsCount: z.number().finite().min(1).max(64),
    mainBarsDiaMm: z.number().finite().min(6).max(64),
    stirrupDiaMm: z.number().finite().min(4).max(32),
    stirrupSpacingMm: z.number().finite().min(25).max(1000),
  })
  .strict();

const spanItemSchema = z
  .object({
    label: z.string().max(32),
    spanMm: z.number().finite().positive().max(100_000),
  })
  .strict();

const columnGridSchema = z
  .object({
    xSpans: z.array(spanItemSchema).max(64),
    ySpans: z.array(spanItemSchema).max(64),
    columns: z.array(columnItemSchema).max(500),
    showPlinthBeam: z.boolean(),
    beamWidthMm: z.number().finite().positive().max(2000),
    beamDepthMm: z.number().finite().positive().max(2000),
  })
  .strict();

const staircaseSchema = z
  .object({
    type: z.enum(['dog-legged', 'l-shaped', 'open-well']),
    floorHeightMm: z.number().finite().positive().max(20_000),
    riserMm: z.number().finite().positive().max(500),
    treadMm: z.number().finite().positive().max(1000),
    flightWidthMm: z.number().finite().positive().max(10_000),
    waistSlabMm: z.number().finite().positive().max(1000),
    landingWidthMm: z.number().finite().positive().max(10_000),
    handrailHeightMm: z.number().finite().positive().max(3000),
  })
  .strict();

const mepNodeSchema = z
  .object({
    id: z.string().max(64),
    roomId: z.string().max(64),
    type: z.enum(['light', 'switch', 'ac', 'tap', 'drain', 'ic', 'diffuser', 'db']),
    discipline: z.enum(['electrical', 'plumbing', 'hvac']),
    x: coordSchema,
    y: coordSchema,
    tag: z.string().max(32),
    specs: z.string().max(1000).optional(),
  })
  .strict();

const gfcMetaSchema = z
  .object({
    projectTitle: z.string().max(120),
    clientName: z.string().max(120),
    architectName: z.string().max(120),
    contractorName: z.string().max(120),
    drawingNo: z.string().max(64),
    sheetSize: z.enum(['A1', 'A2', 'A3']),
    scale: z.enum(['1:50', '1:100', '1:200']),
    northAngle: z.number().finite().min(-360).max(360),
    revisions: z
      .array(
        z
          .object({
            rev: z.string().max(16),
            date: z.string().max(32),
            description: z.string().max(1000),
            status: z.enum(['Tender', 'Approval', 'GFC']),
          })
          .strict()
      )
      .max(20),
  })
  .strict();

const boqSettingsSchema = z
  .object({
    brickType: z.enum(['clay-brick', 'aac-block']),
    tileSizeMm: z.union([z.literal(600), z.literal(800)]),
    concreteGrade: z.enum(['M20', 'M25']),
    steelRateKg: z.number().finite().positive().max(10_000),
    cementBagRate: z.number().finite().positive().max(50_000),
  })
  .strict();

export const proProjectInputSchema = z
  .object({
    id: z.string().min(1).max(80).optional(),
    name: z.string().min(1).max(120).optional(),
    unitSystem: z.enum(['metric', 'imperial']).optional(),
    activeLayerIds: z
      .array(z.enum(['A-WALL', 'A-DOOR', 'S-COLS', 'E-LITE', 'P-PIPE', 'M-HVAC', 'A-DIMS']))
      .max(16)
      .optional(),
    layers: z.array(cadLayerSchema).max(16).optional(),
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
    columnGrid: columnGridSchema.optional(),
    staircase: staircaseSchema.optional(),
    sitePlot: sitePlotSchema.optional(),
    mepNodes: z.array(mepNodeSchema).max(500).optional(),
    gfcMeta: gfcMetaSchema.optional(),
    boqSettings: boqSettingsSchema.optional(),
    render: z.record(z.string().max(64), z.unknown()).optional(),
    _preservedUnknown: z.record(z.string().max(64), z.unknown()).optional(),
  })
  .strict()
  .superRefine((project, ctx) => {
    let totalOpenings = 0;
    let totalRooms = project.rooms?.length ?? 0;
    for (const r of project.rooms ?? []) {
      totalOpenings += (r.doors?.length ?? 0) + (r.windows?.length ?? 0);
    }
    for (const fp of project.floorPlans ?? []) {
      totalRooms += fp.rooms.length;
      for (const r of fp.rooms) {
        totalOpenings += (r.doors?.length ?? 0) + (r.windows?.length ?? 0);
      }
    }
    if (totalRooms > API_LIMITS.maxTotalRooms) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['floorPlans'],
        message: `Total rooms across all floors (${totalRooms}) exceed limit of ${API_LIMITS.maxTotalRooms}.`,
      });
    }
    if (totalOpenings > API_LIMITS.maxOpeningsPerProject) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['rooms'],
        message: `Total door/window openings (${totalOpenings}) exceed limit of ${API_LIMITS.maxOpeningsPerProject}.`,
      });
    }
  });

export const getProjectSchemaInputSchema = z
  .object({
    section: z.enum(['all', 'pro', 'academic', 'limits']).default('all'),
  })
  .strict();

export const listPresetsInputSchema = z
  .object({
    stream: z.enum(['all', 'pro', 'academic']).default('all'),
    includePayload: z.boolean().default(false),
  })
  .strict();

export const parseEngineeringQuestionInputSchema = z
  .object({
    question: z
      .string()
      .trim()
      .min(1, 'Question text cannot be empty.')
      .max(4000, 'Question text exceeds 4000 character limit.'),
  })
  .strict();

const solidDimensionsSchema = z
  .object({
    length: z.number().finite().min(10).max(300).optional(),
    width: z.number().finite().min(10).max(300).optional(),
    height: z.number().finite().min(10).max(300).optional(),
  })
  .strict();

const solidRotationSchema = z
  .object({
    x: z.number().finite().min(-360).max(360).optional(),
    y: z.number().finite().min(-360).max(360).optional(),
    z: z.number().finite().min(-360).max(360).optional(),
  })
  .strict();

export const drawOrthographicSheetInputSchema = z
  .object({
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
      .strict()
      .optional(),
  })
  .strict();

export const validateAndMeasureInputSchema = z
  .object({
    project: proProjectInputSchema,
  })
  .strict();

export const exportBuildingPackInputSchema = z
  .object({
    project: proProjectInputSchema,
    formats: z
      .array(z.enum(['dxf', 'svg', 'csv', 'stl']))
      .min(1)
      .max(4)
      .default(['dxf', 'svg', 'csv']),
    delivery: z.enum(['auto', 'inline']).default('auto'),
    sheetTitle: z.string().max(120).optional(),
    issueDate: z.string().max(32).optional(),
  })
  .strict();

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
