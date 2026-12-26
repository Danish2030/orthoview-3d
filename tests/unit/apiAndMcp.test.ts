// @vitest-environment node
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { parse as parseCsv } from 'csv-parse/sync';
import DxfParser from 'dxf-parser';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import mcpHandler from '../../api/mcp';
import academicDrawHandler from '../../api/v1/academic/draw';
import academicParseHandler from '../../api/v1/academic/parse';
import healthHandler from '../../api/v1/health';
import openapiHandler from '../../api/v1/openapi';
import presetsHandler from '../../api/v1/presets';
import proExportHandler from '../../api/v1/pro/export';
import proValidateHandler from '../../api/v1/pro/validate';
import schemaHandler from '../../api/v1/schema';
import {
  createArtifactStore,
  InlineFallbackArtifactStore,
  VercelBlobArtifactStore,
} from '../../src/api/artifactStore';
import { INLINE_ARTIFACT_LIMIT_BYTES } from '../../src/api/schemas';
import { authenticateRequest, HttpApiError, resetAllRateLimiters } from '../../src/api/security';
import {
  decodeProjectFromHash,
  encodeProjectToHash,
  getPresetById,
  PRO_ESTIMATE_DISCLAIMER,
  ProProjectState,
  tryDecodeProjectFromHash,
  validateAndMeasureProject,
} from '../../src/engine';

function decodeDataUrlUtf8(dataUrl: string): string {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx < 0) {
    throw new Error('Expected base64 data URL');
  }
  const b64 = dataUrl.slice(commaIdx + 1);
  return Buffer.from(b64, 'base64').toString('utf8');
}

describe('VectorDesk REST API v1, Auth/Limits & Stateless MCP Server', () => {
  let server: http.Server;
  let baseUrl = '';

  const savedEnv = { ...process.env };

  beforeAll(async () => {
    server = http.createServer(async (req, res) => {
      const pathOnly = (req.url ?? '/').split('?')[0];
      try {
        switch (pathOnly) {
          case '/api/v1/health':
            await healthHandler(req, res);
            return;
          case '/api/v1/openapi':
            await openapiHandler(req, res);
            return;
          case '/api/v1/schema':
            await schemaHandler(req, res);
            return;
          case '/api/v1/presets':
            await presetsHandler(req, res);
            return;
          case '/api/v1/academic/parse':
            await academicParseHandler(req, res);
            return;
          case '/api/v1/academic/draw':
            await academicDrawHandler(req, res);
            return;
          case '/api/v1/pro/validate':
            await proValidateHandler(req, res);
            return;
          case '/api/v1/pro/export':
            await proExportHandler(req, res);
            return;
          case '/api/mcp':
            await mcpHandler(req, res);
            return;
          default:
            res.statusCode = 404;
            res.end(JSON.stringify({ error: { code: 'NOT_FOUND', message: 'Route not found' } }));
        }
      } catch (err) {
        if (!res.writableEnded) {
          res.statusCode = 500;
          res.end(err instanceof Error ? err.message : 'Server error');
        }
      }
    });

    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        const addr = server.address() as AddressInfo;
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
    });
  });

  beforeEach(() => {
    resetAllRateLimiters();
    process.env.VECTORDESK_API_KEYS = 'test-secret-key-1,test-secret-key-2';
    delete process.env.VECTORDESK_ALLOW_ANON;
    delete process.env.VECTORDESK_RATE_LIMIT_PER_MIN;
    delete process.env.BLOB_READ_WRITE_TOKEN;
    delete process.env.VECTORDESK_PUBLIC_URL;
  });

  afterEach(() => {
    process.env = { ...savedEnv };
    resetAllRateLimiters();
  });

  it('enforces API key auth (401/200), fail-closed production mode (503), and local anon opt-in', async () => {
    // Public health check requires no auth
    const healthRes = await fetch(`${baseUrl}/api/v1/health`);
    expect(healthRes.status).toBe(200);
    const healthJson = (await healthRes.json()) as {
      status: string;
      service: string;
      version: string;
      storageMode?: string;
      authConfigured?: boolean;
    };
    expect(healthJson.status).toBe('ok');
    expect(healthJson.service).toBe('vectordesk-cad-api');
    expect(healthJson.storageMode).toBeUndefined();
    expect(healthJson.authConfigured).toBeUndefined();

    // Missing API key -> 401
    const unauthRes = await fetch(`${baseUrl}/api/v1/schema`);
    expect(unauthRes.status).toBe(401);
    const unauthBody = (await unauthRes.json()) as { error: { code: string; requestId: string } };
    expect(unauthBody.error.code).toBe('UNAUTHORIZED');
    expect(unauthBody.error.requestId).toBeTruthy();

    // Wrong API key -> 401
    const badRes = await fetch(`${baseUrl}/api/v1/schema`, {
      headers: { Authorization: 'Bearer wrong-key' },
    });
    expect(badRes.status).toBe(401);

    // Valid Bearer & X-API-Key -> 200
    const okBearer = await fetch(`${baseUrl}/api/v1/schema`, {
      headers: { Authorization: 'Bearer test-secret-key-1' },
    });
    expect(okBearer.status).toBe(200);

    const okHeader = await fetch(`${baseUrl}/api/v1/schema`, {
      headers: { 'x-api-key': 'test-secret-key-2' },
    });
    expect(okHeader.status).toBe(200);

    // Fail closed 503 when production has no keys & no VECTORDESK_ALLOW_ANON
    expect(() => authenticateRequest({}, { NODE_ENV: 'production' })).toThrowError(HttpApiError);
    try {
      authenticateRequest({}, { NODE_ENV: 'production' });
    } catch (err) {
      expect((err as HttpApiError).statusCode).toBe(503);
    }

    // Anonymous allowed when VECTORDESK_ALLOW_ANON=1
    delete process.env.VECTORDESK_API_KEYS;
    process.env.VECTORDESK_ALLOW_ANON = '1';
    const anonRes = await fetch(`${baseUrl}/api/v1/presets`);
    expect(anonRes.status).toBe(200);
  });

  it('enforces sliding-window rate limits with 429 and Retry-After headers', async () => {
    process.env.VECTORDESK_RATE_LIMIT_PER_MIN = '2';
    const headers = { 'x-api-key': 'test-secret-key-1' };

    const r1 = await fetch(`${baseUrl}/api/v1/presets`, { headers });
    expect(r1.status).toBe(200);
    expect(r1.headers.get('x-ratelimit-limit')).toBe('2');
    expect(r1.headers.get('x-ratelimit-remaining')).toBe('1');

    const r2 = await fetch(`${baseUrl}/api/v1/presets`, { headers });
    expect(r2.status).toBe(200);
    expect(r2.headers.get('x-ratelimit-remaining')).toBe('0');

    const r3 = await fetch(`${baseUrl}/api/v1/presets`, { headers });
    expect(r3.status).toBe(429);
    expect(Number(r3.headers.get('retry-after'))).toBeGreaterThanOrEqual(1);
    const body = (await r3.json()) as { error: { code: string } };
    expect(body.error.code).toBe('RATE_LIMITED');
  });

  it('enforces 256 KB body cap (413) and Zod domain caps (>20 floors, >100 rooms, >64 polygon vertices)', async () => {
    const authHeaders = {
      Authorization: 'Bearer test-secret-key-1',
      'Content-Type': 'application/json',
    };
    const villa = getPresetById('2bhk-villa')?.payload as ProProjectState;

    // > 256 KB body -> 413
    const hugeBody = JSON.stringify({ project: { ...villa, name: 'X'.repeat(270 * 1024) } });
    const res413 = await fetch(`${baseUrl}/api/v1/pro/validate`, {
      method: 'POST',
      headers: authHeaders,
      body: hugeBody,
    });
    expect(res413.status).toBe(413);

    // > 20 floors -> 400
    const resFloors = await fetch(`${baseUrl}/api/v1/pro/validate`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        project: {
          ...villa,
          buildingLevels: { ...villa.buildingLevels, numFloors: 21 },
        },
      }),
    });
    expect(resFloors.status).toBe(400);

    // > 100 rooms -> 400
    const tooManyRooms = Array.from({ length: 101 }, (_, idx) => ({
      ...villa.rooms[0],
      id: `r-${idx}`,
      name: `Room ${idx}`,
    }));
    const resRooms = await fetch(`${baseUrl}/api/v1/pro/validate`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        project: {
          ...villa,
          rooms: tooManyRooms,
        },
      }),
    });
    expect(resRooms.status).toBe(400);

    // > 64 polygon vertices -> 400
    const bigPoly = Array.from({ length: 65 }, (_, i) => ({ x: i * 10, y: 0 }));
    const resPoly = await fetch(`${baseUrl}/api/v1/pro/validate`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        project: {
          ...villa,
          rooms: [{ ...villa.rooms[0], polygon: bigPoly }],
        },
      }),
    });
    expect(resPoly.status).toBe(400);
  });

  it('serves OpenAPI 3.1.0, Academic endpoints, Pro validate/export, and ArtifactStore modes', async () => {
    const authHeaders = {
      Authorization: 'Bearer test-secret-key-1',
      'Content-Type': 'application/json',
    };

    // OpenAPI 3.1.0 check
    const openapiRes = await fetch(`${baseUrl}/api/v1/openapi`);
    expect(openapiRes.status).toBe(200);
    const spec = (await openapiRes.json()) as {
      openapi: string;
      paths: Record<string, unknown>;
    };
    expect(spec.openapi).toBe('3.1.0');
    expect(Object.keys(spec.paths)).toEqual(
      expect.arrayContaining([
        '/api/v1/health',
        '/api/v1/schema',
        '/api/v1/presets',
        '/api/v1/academic/parse',
        '/api/v1/academic/draw',
        '/api/v1/pro/validate',
        '/api/v1/pro/export',
        '/api/mcp',
      ])
    );

    // Presets listing + single ID
    const presetRes = await fetch(`${baseUrl}/api/v1/presets?stream=pro&includePayload=true`, {
      headers: { Authorization: 'Bearer test-secret-key-1' },
    });
    expect(presetRes.status).toBe(200);
    const presetList = (await presetRes.json()) as {
      count: number;
      presets: Array<{ id: string }>;
    };
    expect(presetList.count).toBe(4);

    // Academic parse
    const parseRes = await fetch(`${baseUrl}/api/v1/academic/parse`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        question:
          'A hexagonal pyramid of base 50mm and height 60mm rests on a corner inclined 45 degrees to HP and 40 degrees to VP.',
      }),
    });
    expect(parseRes.status).toBe(200);
    const parsedJson = (await parseRes.json()) as { solidType: string };
    expect(parsedJson.solidType).toBe('hex-pyramid');

    // Academic draw
    const drawRes = await fetch(`${baseUrl}/api/v1/academic/draw`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        solidType: 'l-block',
        formats: ['svg', 'dxf'],
      }),
    });
    expect(drawRes.status).toBe(200);
    const drawn = (await drawRes.json()) as {
      artifacts: Array<{ format: string; url?: string; storageMode: string }>;
    };
    expect(drawn.artifacts).toHaveLength(2);
    const acadDxf = drawn.artifacts.find((a) => a.format === 'dxf');
    expect(acadDxf?.url).toBeTruthy();
    expect(decodeDataUrlUtf8(acadDxf!.url!)).toContain('$ACADVER\n1\nAC1009');

    // ArtifactStore inline fallback size cap (> 128 KB omitted cleanly)
    const inlineStore = new InlineFallbackArtifactStore(INLINE_ARTIFACT_LIMIT_BYTES);
    const omitted = await inlineStore.put({
      format: 'stl',
      bytes: 'A'.repeat(INLINE_ARTIFACT_LIMIT_BYTES + 100),
      filename: 'huge.stl',
      contentType: 'model/stl',
    });
    expect(omitted.url).toBeUndefined();
    expect(omitted.omittedReason).toContain('exceeds inline fallback cap');

    // VercelBlobArtifactStore with custom fetch
    let capturedUrl = '';
    const blobStore = new VercelBlobArtifactStore('mock-rw-token', async (input) => {
      capturedUrl = String(input);
      return new Response(
        JSON.stringify({ url: 'https://example.public.blob.vercel-storage.com/test.dxf' }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    });
    const uploaded = await blobStore.put({
      format: 'dxf',
      bytes: '0\nEOF',
      filename: 'plan.dxf',
      contentType: 'application/dxf',
    });
    expect(capturedUrl).toContain('blob.vercel-storage.com/vectordesk-api-exports/');
    expect(uploaded.storageMode).toBe('vercel-blob');
    expect(uploaded.url).toContain('vercel-storage.com/test.dxf');
    expect(createArtifactStore('auto', { BLOB_READ_WRITE_TOKEN: 'tok' }).mode).toBe('vercel-blob');
  });

  it('supports self-healing workflow from invalid plan suggestedFix to valid export pack', async () => {
    const authHeaders = {
      Authorization: 'Bearer test-secret-key-1',
      'Content-Type': 'application/json',
    };
    const villa = getPresetById('2bhk-villa')?.payload as ProProjectState;

    const brokenProject: ProProjectState = {
      ...villa,
      sitePlot: {
        ...villa.sitePlot,
        setbackFrontMm: -400,
      },
      rooms: [
        {
          ...villa.rooms[0],
          width: 24000,
        },
        ...villa.rooms.slice(1),
      ],
    };

    // 1. Submit invalid plan to /api/v1/pro/validate -> receive suggestedFix
    const valRes = await fetch(`${baseUrl}/api/v1/pro/validate`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ project: brokenProject }),
    });
    expect(valRes.status).toBe(200);
    const valJson = (await valRes.json()) as {
      valid: boolean;
      diagnostics: Array<{ severity: string; code: string; field: string; suggestedFix?: string }>;
      disclaimer: string;
    };
    expect(valJson.valid).toBe(false);
    expect(valJson.disclaimer).toBe(PRO_ESTIMATE_DISCLAIMER);
    expect(valJson.diagnostics.some((d) => d.code === 'NEGATIVE_SETBACK' && d.suggestedFix)).toBe(
      true
    );
    expect(valJson.diagnostics.some((d) => d.code === 'ROOM_EXCEEDS_PLOT' && d.suggestedFix)).toBe(
      true
    );

    // Export blocks broken plan with 422 + diagnostics
    const blockedExport = await fetch(`${baseUrl}/api/v1/pro/export`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ project: brokenProject }),
    });
    expect(blockedExport.status).toBe(422);

    // 2. Apply fixes guided by diagnostics and resubmit
    const fixedProject: ProProjectState = {
      ...brokenProject,
      sitePlot: {
        ...brokenProject.sitePlot,
        setbackFrontMm: 3000,
      },
      rooms: [
        {
          ...brokenProject.rooms[0],
          width: 4500,
        },
        ...brokenProject.rooms.slice(1),
      ],
    };

    const revalRes = await fetch(`${baseUrl}/api/v1/pro/validate`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ project: fixedProject }),
    });
    expect(revalRes.status).toBe(200);
    const revalJson = (await revalRes.json()) as { valid: boolean; disclaimer: string };
    expect(revalJson.valid).toBe(true);
    expect(revalJson.disclaimer).toBe(PRO_ESTIMATE_DISCLAIMER);

    // 3. Export pack succeeds with viewerUrl, DXF, SVG, CSV
    const exportRes = await fetch(`${baseUrl}/api/v1/pro/export`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        project: fixedProject,
        formats: ['dxf', 'svg', 'csv'],
        issueDate: '22/12/2026',
      }),
    });
    expect(exportRes.status).toBe(200);
    const exportJson = (await exportRes.json()) as {
      valid: boolean;
      viewerUrl: string;
      projectHash: string;
      disclaimer: string;
      artifacts: Array<{ format: string; url?: string }>;
    };
    expect(exportJson.valid).toBe(true);
    expect(exportJson.disclaimer).toBe(PRO_ESTIMATE_DISCLAIMER);
    expect(exportJson.viewerUrl.startsWith('https://orthoview-3d-sepia.vercel.app/#project=')).toBe(
      true
    );

    const dxfUrl = exportJson.artifacts.find((a) => a.format === 'dxf')?.url;
    const csvUrl = exportJson.artifacts.find((a) => a.format === 'csv')?.url;
    expect(dxfUrl).toBeTruthy();
    expect(csvUrl).toBeTruthy();

    const dxfText = decodeDataUrlUtf8(dxfUrl!);
    const parser = new DxfParser();
    const parsedDxf = parser.parseSync(dxfText);
    expect(parsedDxf?.entities.length).toBeGreaterThan(5);

    const csvText = decodeDataUrlUtf8(csvUrl!);
    const csvRows = parseCsv(csvText, { relax_column_count: true }) as string[][];
    expect(csvRows[0][0]).toContain('VECTORDESK');
  });

  it('handles stateless MCP initialize, tools/list (6 tools), and tools/call over HTTP', async () => {
    const mcpHeaders = {
      Authorization: 'Bearer test-secret-key-1',
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
    };

    // Unauthenticated MCP call rejected -> 401
    const unauthMcp = await fetch(`${baseUrl}/api/mcp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
    });
    expect(unauthMcp.status).toBe(401);

    // 1. Initialize
    const initRes = await fetch(`${baseUrl}/api/mcp`, {
      method: 'POST',
      headers: mcpHeaders,
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: {
          protocolVersion: '2025-03-26',
          capabilities: {},
          clientInfo: { name: 'vitest-mcp-client', version: '1.0.0' },
        },
      }),
    });
    expect(initRes.status).toBe(200);
    const initJson = (await initRes.json()) as {
      result: { serverInfo: { name: string } };
    };
    expect(initJson.result.serverInfo.name).toBe('vectordesk-cad-mcp');

    // 2. tools/list -> assert all 6 tools registered
    const listRes = await fetch(`${baseUrl}/api/mcp`, {
      method: 'POST',
      headers: mcpHeaders,
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 2,
        method: 'tools/list',
      }),
    });
    expect(listRes.status).toBe(200);
    const listJson = (await listRes.json()) as {
      result: { tools: Array<{ name: string }> };
    };
    const toolNames = listJson.result.tools.map((t) => t.name);
    expect(toolNames).toEqual([
      'get_project_schema',
      'list_presets',
      'parse_engineering_question',
      'draw_orthographic_sheet',
      'validate_and_measure',
      'export_building_pack',
    ]);

    // 3. tools/call -> validate_and_measure (invalid returns isError: true with suggestedFix)
    const villa = getPresetById('2bhk-villa')?.payload as ProProjectState;
    const badCallRes = await fetch(`${baseUrl}/api/mcp`, {
      method: 'POST',
      headers: mcpHeaders,
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 3,
        method: 'tools/call',
        params: {
          name: 'validate_and_measure',
          arguments: {
            project: {
              ...villa,
              sitePlot: { ...villa.sitePlot, setbackRearMm: -200 },
            },
          },
        },
      }),
    });
    expect(badCallRes.status).toBe(200);
    const badCallJson = (await badCallRes.json()) as {
      result: { isError?: boolean; content: Array<{ text: string }> };
    };
    expect(badCallJson.result.isError).toBe(true);
    const badPayload = JSON.parse(badCallJson.result.content[0].text) as {
      diagnostics: Array<{ suggestedFix?: string }>;
    };
    expect(badPayload.diagnostics[0].suggestedFix).toBeTruthy();

    // 4. tools/call -> export_building_pack on valid 2BHK
    const exportCallRes = await fetch(`${baseUrl}/api/mcp`, {
      method: 'POST',
      headers: mcpHeaders,
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 4,
        method: 'tools/call',
        params: {
          name: 'export_building_pack',
          arguments: {
            project: villa,
            formats: ['dxf'],
            issueDate: '22/12/2026',
          },
        },
      }),
    });
    expect(exportCallRes.status).toBe(200);
    const exportCallJson = (await exportCallRes.json()) as {
      result: { isError?: boolean; content: Array<{ text: string }> };
    };
    expect(exportCallJson.result.isError).toBeFalsy();
    const mcpExport = JSON.parse(exportCallJson.result.content[0].text) as {
      viewerUrl: string;
      disclaimer: string;
      artifacts: Array<{ format: string; url?: string }>;
    };
    expect(mcpExport.viewerUrl).toContain('#project=');
    expect(mcpExport.disclaimer).toBe(PRO_ESTIMATE_DISCLAIMER);
    const mcpDxf = decodeDataUrlUtf8(mcpExport.artifacts[0].url!);
    const parsedMcpDxf = new DxfParser().parseSync(mcpDxf);
    expect(parsedMcpDxf?.entities.length).toBeGreaterThan(5);
  });

  it('round-trips 2BHK Villa through #project= hash codec with exact metrics parity', async () => {
    const villa = getPresetById('2bhk-villa')?.payload as ProProjectState;
    const before = validateAndMeasureProject(villa);
    const hash = await encodeProjectToHash(villa);
    const decoded = await decodeProjectFromHash(hash);
    const after = validateAndMeasureProject(decoded);

    expect(after.metrics.totalBuiltUpAreaSqM).toBe(before.metrics.totalBuiltUpAreaSqM);
    expect(after.metrics.achievedFar).toBe(before.metrics.achievedFar);
    expect(after.boq.grandTotal).toBe(before.boq.grandTotal);

    const wrongVersion = await tryDecodeProjectFromHash('#project=v99.eyJhIjoxfQ');
    expect(wrongVersion.ok).toBe(false);
  });
});
