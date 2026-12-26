import type { IncomingMessage, ServerResponse } from 'node:http';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { ArtifactStore } from './artifactStore';
import {
  handleDrawOrthographicSheet,
  handleExportBuildingPack,
  handleGetProjectSchema,
  handleListPresets,
  handleParseEngineeringQuestion,
  handleValidateAndMeasure,
} from './handlers';
import {
  drawOrthographicSheetInputSchema,
  exportBuildingPackInputSchema,
  getProjectSchemaInputSchema,
  listPresetsInputSchema,
  parseEngineeringQuestionInputSchema,
  validateAndMeasureInputSchema,
} from './schemas';
import { HttpApiError } from './security';

function toJsonTextContent(payload: unknown, isError = false) {
  return {
    content: [{ type: 'text' as const, text: JSON.stringify(payload, null, 2) }],
    ...(isError ? { isError: true } : {}),
  };
}

function formatToolException(err: unknown) {
  if (err instanceof HttpApiError) {
    return toJsonTextContent(
      {
        error: {
          code: err.code,
          message: err.message,
          details: err.details,
        },
      },
      true
    );
  }
  return toJsonTextContent(
    {
      error: {
        code: 'INTERNAL_ERROR',
        message: err instanceof Error ? err.message : 'Unexpected tool execution error.',
      },
    },
    true
  );
}

/**
 * Creates a fresh stateless `McpServer` registering all 6 VectorDesk CAD/BIM tools.
 */
export function createVectorDeskMcpServer(storeOverride?: ArtifactStore): McpServer {
  const server = new McpServer({
    name: 'vectordesk-cad-mcp',
    version: '1.0.0',
  });

  server.registerTool(
    'get_project_schema',
    {
      title: 'Get VectorDesk Project Schema',
      description:
        'Returns JSON Schemas, supported engineering streams (pro, academic), unit rules (mm inputs, m^2/m^3 outputs), and hard payload limits.',
      inputSchema: getProjectSchemaInputSchema,
    },
    async (args) => {
      try {
        return toJsonTextContent(handleGetProjectSchema(args ?? {}));
      } catch (err) {
        return formatToolException(err);
      }
    }
  );

  server.registerTool(
    'list_presets',
    {
      title: 'List Starter Presets',
      description:
        'Lists built-in Pro floor plan templates (1bhk-compact, 2bhk-villa, 3bhk-duplex, commercial-shop) and Academic 3D solid presets, optionally including full JSON payloads.',
      inputSchema: listPresetsInputSchema,
    },
    async (args) => {
      try {
        return toJsonTextContent(handleListPresets(args ?? {}));
      } catch (err) {
        return formatToolException(err);
      }
    }
  );

  server.registerTool(
    'parse_engineering_question',
    {
      title: 'Parse Engineering Graphics Question',
      description:
        'Parses B.Tech Engineering Graphics problem text into structured solid/line/planometric dimensions, angles, confidence score, and unsupported condition warnings.',
      inputSchema: parseEngineeringQuestionInputSchema,
    },
    async (args) => {
      try {
        return toJsonTextContent(handleParseEngineeringQuestion(args ?? {}));
      } catch (err) {
        return formatToolException(err);
      }
    }
  );

  server.registerTool(
    'draw_orthographic_sheet',
    {
      title: 'Draw Academic Orthographic Sheet',
      description:
        'Generates A3 First-Angle orthographic SVG sheet, strict AutoCAD R12 DXF, optional ASCII STL, 2D projected bounding boxes, and VectorDesk Studio viewer URL.',
      inputSchema: drawOrthographicSheetInputSchema,
    },
    async (args) => {
      try {
        const res = await handleDrawOrthographicSheet(args ?? {}, storeOverride);
        return toJsonTextContent(res);
      } catch (err) {
        return formatToolException(err);
      }
    }
  );

  server.registerTool(
    'validate_and_measure',
    {
      title: 'Validate & Measure Building Plan',
      description:
        'Validates a Pro building JSON plan, computes exact area/setback/FAR/BOQ metrics, returns machine-readable suggestedFix diagnostics, and flags errors with isError=true for self-healing.',
      inputSchema: validateAndMeasureInputSchema,
    },
    async (args) => {
      try {
        const res = handleValidateAndMeasure(args ?? {});
        return toJsonTextContent(res, !res.valid);
      } catch (err) {
        return formatToolException(err);
      }
    }
  );

  server.registerTool(
    'export_building_pack',
    {
      title: 'Export Pro Building CAD/BIM Pack',
      description:
        'Validates a Pro building plan, exports DXF R12, GFC SVG sheet, BOQ CSV, and/or STL artifacts via ArtifactStore, and returns an interactive #project= 3D viewer URL plus BOQ summary and disclaimer.',
      inputSchema: exportBuildingPackInputSchema,
    },
    async (args) => {
      try {
        const res = await handleExportBuildingPack(args ?? {}, storeOverride);
        return toJsonTextContent(res);
      } catch (err) {
        return formatToolException(err);
      }
    }
  );

  return server;
}

/**
 * Handles a single stateless Streamable HTTP MCP request over Node `IncomingMessage` / `ServerResponse`.
 */
export async function handleStatelessMcpRequest(
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse,
  parsedBody?: unknown,
  storeOverride?: ArtifactStore
): Promise<void> {
  const server = createVectorDeskMcpServer(storeOverride);
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });

  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, parsedBody);
  } finally {
    await transport.close().catch(() => {});
    await server.close().catch(() => {});
  }
}
