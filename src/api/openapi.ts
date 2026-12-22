import {
  drawOrthographicSheetInputSchema,
  exportBuildingPackInputSchema,
  parseEngineeringQuestionInputSchema,
  proProjectInputSchema,
  validateAndMeasureInputSchema,
  zodToJsonSchemaSafe,
} from './schemas';
import { resolvePublicViewerUrl } from './handlers';

export function buildOpenApiSpec(serverUrl = resolvePublicViewerUrl()): Record<string, unknown> {
  const errorEnvelopeRef = { $ref: '#/components/schemas/ApiErrorEnvelope' };
  const jsonErrorResponse = (description: string) => ({
    description,
    content: {
      'application/json': {
        schema: errorEnvelopeRef,
      },
    },
  });

  const securedSecurity = [{ bearerAuth: [] }, { apiKeyAuth: [] }];

  return {
    openapi: '3.1.0',
    info: {
      title: 'VectorDesk Headless CAD, BIM & Engineering Graphics API',
      version: '1.0.0',
      description:
        'Deterministic Node.js CAD/BIM calculation, DXF R12 / A3 SVG / BOQ CSV / ASCII STL export, B.Tech Engineering Graphics solver, shareable #project= viewer links, and stateless Streamable HTTP MCP server.',
      license: {
        name: 'MIT',
      },
    },
    servers: [
      {
        url: serverUrl,
        description: 'VectorDesk Public Host',
      },
    ],
    security: securedSecurity,
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          description: 'Supply API key via Authorization: Bearer <key>',
        },
        apiKeyAuth: {
          type: 'apiKey',
          in: 'header',
          name: 'X-API-Key',
          description: 'Supply API key via X-API-Key header',
        },
      },
      schemas: {
        ProProjectState: zodToJsonSchemaSafe(proProjectInputSchema),
        ParseEngineeringQuestionRequest: zodToJsonSchemaSafe(parseEngineeringQuestionInputSchema),
        DrawOrthographicSheetRequest: zodToJsonSchemaSafe(drawOrthographicSheetInputSchema),
        ValidateAndMeasureRequest: zodToJsonSchemaSafe(validateAndMeasureInputSchema),
        ExportBuildingPackRequest: zodToJsonSchemaSafe(exportBuildingPackInputSchema),
        ApiErrorEnvelope: {
          type: 'object',
          required: ['error'],
          properties: {
            error: {
              type: 'object',
              required: ['code', 'message', 'requestId'],
              properties: {
                code: { type: 'string' },
                message: { type: 'string' },
                details: { type: 'object', additionalProperties: true },
                requestId: { type: 'string' },
              },
            },
          },
        },
      },
    },
    paths: {
      '/api/v1/health': {
        get: {
          summary: 'Health check',
          security: [],
          responses: {
            '200': {
              description:
                'Service operational status, storage mode, and auth configuration state.',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    required: ['status', 'version', 'storageMode', 'authConfigured'],
                    properties: {
                      status: { type: 'string', enum: ['ok'] },
                      version: { type: 'string' },
                      storageMode: { type: 'string', enum: ['vercel-blob', 'inline-fallback'] },
                      authConfigured: { type: 'boolean' },
                    },
                  },
                },
              },
            },
          },
        },
      },
      '/api/v1/openapi': {
        get: {
          summary: 'OpenAPI 3.1 specification',
          security: [],
          responses: {
            '200': {
              description: 'OpenAPI 3.1.0 JSON document.',
              content: {
                'application/json': {
                  schema: { type: 'object' },
                },
              },
            },
          },
        },
      },
      '/api/v1/schema': {
        get: {
          summary: 'Get VectorDesk project schema, units, and hard payload limits',
          parameters: [
            {
              in: 'query',
              name: 'section',
              required: false,
              schema: { type: 'string', enum: ['all', 'pro', 'academic', 'limits'] },
            },
          ],
          responses: {
            '200': { description: 'JSON schema and limits returned.' },
            '401': jsonErrorResponse('Unauthorized'),
            '429': jsonErrorResponse('Rate limit exceeded'),
            '503': jsonErrorResponse('Authentication not configured'),
          },
        },
        post: {
          summary: 'Get VectorDesk project schema, units, and hard payload limits',
          requestBody: {
            required: false,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    section: { type: 'string', enum: ['all', 'pro', 'academic', 'limits'] },
                  },
                },
              },
            },
          },
          responses: {
            '200': { description: 'JSON schema and limits returned.' },
            '400': jsonErrorResponse('Invalid request'),
            '401': jsonErrorResponse('Unauthorized'),
            '413': jsonErrorResponse('Payload exceeds 256 KB'),
            '429': jsonErrorResponse('Rate limit exceeded'),
          },
        },
      },
      '/api/v1/presets': {
        get: {
          summary: 'List built-in Pro and Academic presets',
          parameters: [
            {
              in: 'query',
              name: 'stream',
              required: false,
              schema: { type: 'string', enum: ['all', 'pro', 'academic'], default: 'all' },
            },
            {
              in: 'query',
              name: 'includePayload',
              required: false,
              schema: { type: 'boolean', default: false },
            },
            {
              in: 'query',
              name: 'id',
              required: false,
              schema: { type: 'string' },
            },
          ],
          responses: {
            '200': { description: 'Preset catalog returned.' },
            '401': jsonErrorResponse('Unauthorized'),
            '404': jsonErrorResponse('Preset ID not found'),
            '429': jsonErrorResponse('Rate limit exceeded'),
          },
        },
      },
      '/api/v1/academic/parse': {
        post: {
          summary: 'Parse a B.Tech Engineering Graphics problem statement',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/ParseEngineeringQuestionRequest' },
              },
            },
          },
          responses: {
            '200': { description: 'Parsed parameters, confidence, and unsupported notes.' },
            '400': jsonErrorResponse('Invalid input'),
            '401': jsonErrorResponse('Unauthorized'),
            '413': jsonErrorResponse('Payload exceeds 256 KB'),
            '429': jsonErrorResponse('Rate limit exceeded'),
          },
        },
      },
      '/api/v1/academic/draw': {
        post: {
          summary: 'Generate A3 First-Angle orthographic SVG, AutoCAD R12 DXF, and/or STL',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/DrawOrthographicSheetRequest' },
              },
            },
          },
          responses: {
            '200': { description: 'Artifact links, projected 2D bounds, and viewer link.' },
            '400': jsonErrorResponse('Invalid input'),
            '401': jsonErrorResponse('Unauthorized'),
            '413': jsonErrorResponse('Payload exceeds 256 KB'),
            '429': jsonErrorResponse('Rate limit exceeded'),
          },
        },
      },
      '/api/v1/pro/validate': {
        post: {
          summary:
            'Validate and measure a Pro building project (metrics, FAR, setbacks, BOQ, suggestedFix diagnostics)',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/ValidateAndMeasureRequest' },
              },
            },
          },
          responses: {
            '200': {
              description:
                'Validation diagnostics, building metrics, BOQ summary, and mandatory professional-verification disclaimer.',
            },
            '400': jsonErrorResponse('Schema or abuse cap violation'),
            '401': jsonErrorResponse('Unauthorized'),
            '413': jsonErrorResponse('Payload exceeds 256 KB'),
            '429': jsonErrorResponse('Rate limit exceeded'),
          },
        },
      },
      '/api/v1/pro/export': {
        post: {
          summary:
            'Export Pro CAD/BIM pack (DXF, SVG, CSV, STL) + interactive #project= viewer URL',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/ExportBuildingPackRequest' },
              },
            },
          },
          responses: {
            '200': {
              description:
                'Artifact links, BOQ summary JSON, #project= viewer URL, and mandatory disclaimer.',
            },
            '400': jsonErrorResponse('Schema or abuse cap violation'),
            '401': jsonErrorResponse('Unauthorized'),
            '413': jsonErrorResponse('Payload exceeds 256 KB'),
            '422': jsonErrorResponse(
              'Engineering validation errors (see error.details.diagnostics[].suggestedFix)'
            ),
            '429': jsonErrorResponse('Rate limit exceeded'),
          },
        },
      },
      '/api/mcp': {
        post: {
          summary:
            'Stateless Streamable HTTP MCP endpoint exposing 6 VectorDesk tools (requires Accept: application/json, text/event-stream)',
          responses: {
            '200': { description: 'JSON-RPC MCP response.' },
            '401': jsonErrorResponse('Unauthorized'),
            '406': {
              description:
                'Client Accept header must include application/json and text/event-stream.',
            },
            '413': jsonErrorResponse('Payload exceeds 256 KB'),
            '429': jsonErrorResponse('Rate limit exceeded'),
          },
        },
      },
    },
  };
}
