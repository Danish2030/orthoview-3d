// @vitest-environment node
import { once } from 'node:events';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { deflateRawSync } from 'node:zlib';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import mcpHandler from '../../api/mcp';
import healthHandler from '../../api/v1/health';
import openapiHandler from '../../api/v1/openapi';
import presetsHandler from '../../api/v1/presets';
import proExportHandler from '../../api/v1/pro/export';
import proValidateHandler from '../../api/v1/pro/validate';
import {
  InlineFallbackArtifactStore,
  resolveSafeArtifactContentType,
  sanitizeFilename,
  VercelBlobArtifactStore,
} from '../../src/api/artifactStore';
import { DEFAULT_PUBLIC_VIEWER_URL, resolvePublicViewerUrl } from '../../src/api/handlers';
import {
  assertJsonContentType,
  authenticateRequest,
  buildCorsHeaders,
  extractClientIp,
  generateRequestId,
  HttpApiError,
  readBoundedJsonBody,
  resetAllRateLimiters,
  SlidingWindowRateLimiter,
  validateHostHeader,
  validateMcpOrigin,
} from '../../src/api/security';
import { sanitizeCsvCell } from '../../src/core/csv';
import { sanitizeDownloadFilename } from '../../src/core/download';
import { DxfR12Writer, sanitizeDxfText } from '../../src/core/dxfWriter';
import { MAX_JSON_DEPTH, safeJsonParse } from '../../src/core/jsonSafety';
import { buildAsciiStlFromPositions } from '../../src/core/stlPositions';
import { escapeXml, stripUnsafeSvgMarkup } from '../../src/core/svgPrimitives';
import {
  decodeProjectFromHash,
  generateBuildingExportPack,
  getPresetById,
  parseEngineeringQuestion,
  ProProjectState,
  tryDecodeProjectFromHash,
  validateAndMeasureProject,
} from '../../src/engine';
import { BODY_SIZE_LIMIT_BYTES } from '../../src/api/schemas';
import { sanitizeProProject } from '../../src/types/pro';
import { buildDiagnosticsReport } from '../../src/utils/errorReporter';

function sendRawChunkedPost(
  targetUrl: string,
  headers: Record<string, string>,
  chunks: string[]
): Promise<{ status: number; headers: http.IncomingHttpHeaders; body: string }> {
  return new Promise((resolve, reject) => {
    const parsed = new URL(targetUrl);
    const req = http.request(
      {
        hostname: parsed.hostname,
        port: Number(parsed.port),
        path: parsed.pathname,
        method: 'POST',
        headers: {
          ...headers,
          'Transfer-Encoding': 'chunked',
        },
      },
      (res) => {
        const out: Buffer[] = [];
        res.on('data', (d: Buffer) => out.push(d));
        res.on('end', () => {
          resolve({
            status: res.statusCode ?? 0,
            headers: res.headers,
            body: Buffer.concat(out).toString('utf8'),
          });
        });
      }
    );
    req.on('error', reject);
    for (const chunk of chunks) {
      req.write(chunk);
    }
    req.end();
  });
}

describe('VectorDesk Adversarial Security Hardening Regression Suite', () => {
  let server: http.Server;
  let baseUrl = '';
  const savedEnv = { ...process.env };

  beforeAll(async () => {
    server = http.createServer(async (req, res) => {
      const pathOnly = (req.url ?? '/').split('?')[0];
      switch (pathOnly) {
        case '/api/v1/health':
          await healthHandler(req, res);
          return;
        case '/api/v1/openapi':
          await openapiHandler(req, res);
          return;
        case '/api/v1/presets':
          await presetsHandler(req, res);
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
          res.end('Not found');
      }
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterAll(async () => {
    process.env = { ...savedEnv };
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  });

  beforeEach(() => {
    resetAllRateLimiters();
    process.env = {
      ...savedEnv,
      NODE_ENV: 'test',
      VECTORDESK_API_KEYS: 'primary-key-alpha,secondary-key-beta',
      VECTORDESK_RATE_LIMIT_PER_MIN: '60',
    };
    delete process.env.VECTORDESK_ALLOW_ANON;
    delete process.env.VECTORDESK_CORS_ORIGINS;
    delete process.env.VECTORDESK_ALLOWED_ORIGINS;
    delete process.env.VECTORDESK_ALLOWED_HOSTS;
    delete process.env.VERCEL_ENV;
    delete process.env.BLOB_READ_WRITE_TOKEN;
  });

  afterEach(() => {
    process.env = { ...savedEnv };
    resetAllRateLimiters();
  });

  it('SEC-01/02/03/04: compares mismatched-length keys safely, fails closed in production, redacts errors, and sanitizes request IDs', async () => {
    // Mismatched lengths (shorter, longer, empty, UTF-8) never throw RangeError -> 401
    for (const badKey of ['a', 'x'.repeat(256), '   ']) {
      const res = await fetch(`${baseUrl}/api/v1/presets`, {
        headers: { 'x-api-key': badKey },
      });
      expect(res.status).toBe(401);
    }
    expect(() =>
      authenticateRequest(
        { 'x-api-key': '🔑-not-valid' },
        { VECTORDESK_API_KEYS: 'primary-key-alpha' }
      )
    ).toThrowError(HttpApiError);

    // Production env blocks VECTORDESK_ALLOW_ANON=1 when keys are unset -> 503
    expect(() =>
      authenticateRequest(
        {},
        { VERCEL_ENV: 'production', NODE_ENV: 'production', VECTORDESK_ALLOW_ANON: '1' }
      )
    ).toThrowError(HttpApiError);
    try {
      authenticateRequest(
        {},
        { VERCEL_ENV: 'production', NODE_ENV: 'production', VECTORDESK_ALLOW_ANON: '1' }
      );
    } catch (err) {
      const apiErr = err as HttpApiError;
      expect(apiErr.statusCode).toBe(503);
      expect(apiErr.message).not.toContain('VECTORDESK_API_KEYS');
      expect(apiErr.message).not.toContain('VECTORDESK_ALLOW_ANON');
    }

    // Whitespace/comma-only VECTORDESK_API_KEYS fails closed even with ALLOW_ANON=1 -> 503
    expect(() =>
      authenticateRequest(
        {},
        { VECTORDESK_API_KEYS: ' ,  , ', VECTORDESK_ALLOW_ANON: '1', NODE_ENV: 'development' }
      )
    ).toThrowError(HttpApiError);

    // Health omits version/secrets, and hostile x-request-id is replaced with a UUID
    const healthRes = await fetch(`${baseUrl}/api/v1/health`, {
      headers: { 'x-request-id': 'bad-id<script>' },
    });
    expect(healthRes.status).toBe(200);
    const returnedReqId = healthRes.headers.get('x-request-id') ?? '';
    expect(returnedReqId).not.toContain('bad');
    expect(returnedReqId).toMatch(/^[0-9a-f-]{36}$/i);
    expect(generateRequestId('bad\r\nid<script>')).toMatch(/^[0-9a-f-]{36}$/i);
    expect(generateRequestId('valid_req-42')).toBe('valid_req-42');
    const healthBody = (await healthRes.json()) as Record<string, unknown>;
    expect(healthBody.appVersion).toBeUndefined();
    expect(Object.keys(healthBody)).toEqual(['status', 'service', 'version']);

    // Internal 500 error in Blob adapter redacts upstream body/secrets
    const blobStore = new VercelBlobArtifactStore('secret-token-xyz', async () => {
      return new Response('Internal Blob secret stack trace token=secret-token-xyz', {
        status: 500,
      });
    });
    await expect(
      blobStore.put({
        format: 'dxf',
        bytes: '0\nEOF\n',
        filename: 'plan.dxf',
        contentType: 'application/dxf',
      })
    ).rejects.toThrow('Upstream artifact storage upload failed.');
  });

  it('SEC-05/06/07: enforces MCP Origin, Host, Content-Type, single JSON-RPC envelope, and strict CORS allowlists', async () => {
    const authHeaders = {
      Authorization: 'Bearer primary-key-alpha',
      'Content-Type': 'application/json',
    };

    // Disallowed Origins (including lookalike suffix and "null") -> 403
    for (const origin of [
      'https://evil.example',
      'https://orthoview-3d-sepia.vercel.app.evil.com',
      'null',
    ]) {
      const res = await fetch(`${baseUrl}/api/mcp`, {
        method: 'POST',
        headers: { ...authHeaders, Origin: origin },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
      });
      expect(res.status).toBe(403);
    }

    // Loopback origin rejected when production env active unless explicitly allowlisted
    expect(() =>
      validateMcpOrigin(
        { origin: 'http://localhost:3000' },
        { VERCEL_ENV: 'production', NODE_ENV: 'production' }
      )
    ).toThrowError(HttpApiError);

    // Wrong Content-Type on POST -> 415 (blocks simple-request CSRF)
    const ctRes = await fetch(`${baseUrl}/api/mcp`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer primary-key-alpha',
        'Content-Type': 'text/plain',
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
    });
    expect(ctRes.status).toBe(415);
    expect(() =>
      assertJsonContentType({ 'content-type': 'application/x-www-form-urlencoded' })
    ).toThrowError(HttpApiError);

    // JSON-RPC batch array -> 400
    const batchRes = await fetch(`${baseUrl}/api/mcp`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify([{ jsonrpc: '2.0', id: 1, method: 'tools/list' }]),
    });
    expect(batchRes.status).toBe(400);
    const batchJson = (await batchRes.json()) as { error: { code: string } };
    expect(batchJson.error.code).toBe('INVALID_JSONRPC_BATCH');

    // Malformed Host header -> 400
    expect(() => validateHostHeader({ host: 'evil.com\r\nX-Injected: 1' })).toThrowError(
      HttpApiError
    );

    // Strict CORS allowlist never reflects untrusted origin and never emits credentials header
    const blockedCors = buildCorsHeaders(
      { origin: 'https://evil.example' },
      { VECTORDESK_CORS_ORIGINS: 'https://app.vectordesk.dev' }
    );
    expect(blockedCors['Access-Control-Allow-Origin']).toBeUndefined();
    expect(blockedCors['Access-Control-Allow-Credentials']).toBeUndefined();
    expect(blockedCors.Vary).toBe('Origin');

    const allowedCors = buildCorsHeaders(
      { origin: 'https://app.vectordesk.dev' },
      { VECTORDESK_CORS_ORIGINS: 'https://app.vectordesk.dev' }
    );
    expect(allowedCors['Access-Control-Allow-Origin']).toBe('https://app.vectordesk.dev');
    expect(allowedCors['Access-Control-Allow-Credentials']).toBeUndefined();
  });

  it('SEC-08/09/10/11: enforces chunked size cap pre-parse, JSON depth <= 32, prototype-pollution immunity, extreme coords, zip bombs, ReDoS bounds, and rate limiting', async () => {
    // 1. Chunked >256 KB stream without Content-Length -> 413 pre-parse
    const bigChunk = 'x'.repeat(100 * 1024);
    const chunkedRes = await sendRawChunkedPost(
      `${baseUrl}/api/v1/pro/validate`,
      {
        Authorization: 'Bearer primary-key-alpha',
        'Content-Type': 'application/json',
      },
      ['{"data":"', bigChunk, bigChunk, bigChunk, '"}']
    );
    expect(chunkedRes.status).toBe(413);
    expect(BODY_SIZE_LIMIT_BYTES).toBe(256 * 1024);

    // 2. JSON depth > 32 -> 400 JSON_DEPTH_EXCEEDED
    let nested = '{"x":1}';
    for (let i = 0; i < MAX_JSON_DEPTH + 4; i += 1) {
      nested = `{"a":${nested}}`;
    }
    const depthRes = await fetch(`${baseUrl}/api/v1/pro/validate`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer primary-key-alpha',
        'Content-Type': 'application/json',
      },
      body: nested,
    });
    expect(depthRes.status).toBe(400);
    const depthBody = (await depthRes.json()) as { error: { code: string } };
    expect(depthBody.error.code).toBe('JSON_DEPTH_EXCEEDED');

    // 3. Prototype pollution payloads never mutate Object.prototype
    const protoPayload =
      '{"__proto__":{"polluted":"yes"},"constructor":{"prototype":{"polluted2":"yes"}},"name":"Safe"}';
    const parsedProto = safeJsonParse(protoPayload);
    expect(parsedProto.ok).toBe(true);
    if (parsedProto.ok) {
      expect(Object.prototype.hasOwnProperty.call(parsedProto.value, '__proto__')).toBe(false);
      expect(Object.prototype.hasOwnProperty.call(parsedProto.value, 'constructor')).toBe(false);
      const sanitizedProj = sanitizeProProject(parsedProto.value);
      expect((Object.prototype as Record<string, unknown>).polluted).toBeUndefined();
      expect((Object.prototype as Record<string, unknown>).polluted2).toBeUndefined();
      expect(sanitizedProj.name).toBe('Safe');
    }
    // Also verify readBoundedJsonBody strips __proto__ on pre-parsed string bodies
    const cleanBody = (await readBoundedJsonBody({
      headers: {},
      body: '{"ok":true,"__proto__":{"bad":1}}',
    } as unknown as http.IncomingMessage & { body?: unknown })) as Record<string, unknown>;
    expect(cleanBody.ok).toBe(true);
    expect(Object.prototype.hasOwnProperty.call(cleanBody, '__proto__')).toBe(false);

    // 4. Extreme geometry coordinates / non-finite / >400 total rooms rejected
    const villa = getPresetById('2bhk-villa')?.payload as ProProjectState;
    const extremeCoordRes = await fetch(`${baseUrl}/api/v1/pro/validate`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer primary-key-alpha',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        project: {
          ...villa,
          rooms: [{ ...villa.rooms[0], x: 5_000_000 }],
        },
      }),
    });
    expect(extremeCoordRes.status).toBe(400);

    // NaN / Infinity coerced safely inside sanitizeProProject & validateAndMeasureProject
    const nanProj = sanitizeProProject({
      ...villa,
      sitePlot: {
        ...villa.sitePlot,
        plotWidthMm: Number.NaN,
        plotDepthMm: Number.POSITIVE_INFINITY,
      },
      rooms: [{ ...villa.rooms[0], width: Number.POSITIVE_INFINITY, depth: Number.NaN }],
    });
    expect(Number.isFinite(nanProj.sitePlot.plotWidthMm)).toBe(true);
    expect(Number.isFinite(nanProj.sitePlot.plotDepthMm)).toBe(true);
    expect(Number.isFinite(nanProj.rooms[0].width)).toBe(true);
    expect(Number.isFinite(nanProj.rooms[0].depth)).toBe(true);
    expect(validateAndMeasureProject(nanProj).project.sitePlot.plotWidthMm).toBeGreaterThan(0);

    // 5. #project= zip bomb (> 262,144 decompressed bytes from small compressed payload) rejected
    const hugeZeros = Buffer.alloc(300_000, 0x20);
    const compressedBomb = deflateRawSync(hugeZeros);
    const bombToken = compressedBomb
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/g, '');
    await expect(decodeProjectFromHash(`#project=v1z.${bombToken}`)).rejects.toThrow(
      /exceeds .* byte limit/i
    );
    const safeTry = await tryDecodeProjectFromHash(`#project=v1z.${bombToken}`);
    expect(safeTry.ok).toBe(false);

    // 6. ReDoS guard: oversized question text completes rapidly (< 150ms)
    const t0 = performance.now();
    const evilPrompt = `${'100 '.repeat(1200)}line prism square pyramid `;
    const parsedQuestion = parseEngineeringQuestion(evilPrompt);
    const elapsedMs = performance.now() - t0;
    expect(elapsedMs).toBeLessThan(150);
    expect(parsedQuestion).toBeTruthy();

    // 7. Rate limiter: ignores spoofed XFF when x-vercel-forwarded-for is set, throttles 401 floods, bounds map size
    expect(
      extractClientIp(
        {
          'x-forwarded-for': '9.9.9.9, 8.8.8.8',
          'x-vercel-forwarded-for': '203.0.113.10',
        },
        '127.0.0.1'
      )
    ).toBe('203.0.113.10');

    const bounded = new SlidingWindowRateLimiter(60_000, 3);
    bounded.check('ip:1', 10, 1000);
    bounded.check('ip:2', 10, 1000);
    bounded.check('ip:3', 10, 1000);
    bounded.check('ip:4', 10, 1000);
    expect(bounded.size).toBeLessThanOrEqual(3);

    // Invalid-key flood reaches 429 from defaultAuthFailureLimiter
    let saw429 = false;
    for (let i = 0; i < 35; i += 1) {
      const r = await fetch(`${baseUrl}/api/v1/presets`, {
        headers: { 'x-api-key': `wrong-key-${i}` },
      });
      if (r.status === 429) {
        saw429 = true;
        expect(Number(r.headers.get('retry-after'))).toBeGreaterThanOrEqual(1);
        break;
      }
      expect(r.status).toBe(401);
    }
    expect(saw429).toBe(true);
  });

  it('SEC-12/13/15: neutralizes SVG/DXF/STL/CSV injections, traversal filenames, unsafe viewer URLs, and disallowed artifact MIMEs', async () => {
    // SVG sanitization
    const dirtySvg =
      '<svg><foreignObject><div>evil</div></foreignObject><iframe src="https://evil"></iframe><script>alert(1)</script><a xlink:href="javascript:alert(1)" href="   data:text/html;base64,PHNjcmlwdD4=">x</a><style>@import url(https://evil.css); .a{width:expression(alert(1))}</style><text onload="alert(1)">ok\x00</text></svg>';
    const cleanSvg = stripUnsafeSvgMarkup(dirtySvg);
    expect(cleanSvg).not.toMatch(
      /foreignObject|iframe|<script|onload=|javascript:|data:text\/html|@import/i
    );
    expect(cleanSvg.includes('\u0000')).toBe(false);
    expect(cleanSvg).toContain('<text>ok</text>');
    expect(escapeXml('a\x00b<c>')).toBe('ab&lt;c&gt;');

    // DXF newline/group injection + 255 char cap
    const longDxf = `${'A'.repeat(300)}\n0\nENDSEC\x07`;
    const cleanDxf = sanitizeDxfText(longDxf);
    expect(cleanDxf.length).toBeLessThanOrEqual(255);
    // eslint-disable-next-line no-control-regex
    expect(cleanDxf).not.toMatch(/[\r\n\u0000-\u001f]/);

    // STL header injection & cap
    const stl = buildAsciiStlFromPositions(
      new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]),
      `EvilSolid\nendsolid fake\n${'X'.repeat(120)}`
    );
    const firstLine = stl.split('\n')[0] ?? '';
    expect(firstLine.startsWith('solid ')).toBe(true);
    expect(firstLine.length).toBeLessThanOrEqual('solid '.length + 80);
    expect(stl.match(/^endsolid\b/gm)?.length).toBe(1);

    // CSV formula evasion with control chars + valid negative numbers intact
    expect(sanitizeCsvCell('\x00=CMD|"/C calc"!A0')).toBe('"\'=CMD|""/C calc""!A0"');
    expect(sanitizeCsvCell('\t+2+3')).toBe('"\'\t+2+3"');
    expect(sanitizeCsvCell('=1+1')).toBe('"\'=1+1"');
    expect(sanitizeCsvCell(-12.5)).toBe('-12.5');
    expect(sanitizeCsvCell(Number.NaN)).toBe('0');

    // Filename traversal & header injection blocked
    const dirtyName = '../../etc/passwd.dxf\r\nSet-Cookie: evil=1';
    const cleanDirtyName = sanitizeFilename(dirtyName, 'dxf');
    expect(cleanDirtyName).toBe('passwd.dxf');
    expect(cleanDirtyName).not.toMatch(/\.\.|[\\/]|[\r\n]/);
    expect(sanitizeFilename('.hidden/../../../file.html', 'svg')).toBe('file.svg');
    expect(sanitizeDownloadFilename('../../../../secret\r\n.csv')).toBe('secret.csv');

    // Viewer URL validation blocks javascript:, userinfo, non-HTTPS production URLs
    expect(resolvePublicViewerUrl({ VECTORDESK_PUBLIC_URL: 'javascript:alert(1)' })).toBe(
      DEFAULT_PUBLIC_VIEWER_URL
    );
    expect(resolvePublicViewerUrl({ VECTORDESK_PUBLIC_URL: 'https://user:pass@evil.com' })).toBe(
      DEFAULT_PUBLIC_VIEWER_URL
    );
    expect(
      resolvePublicViewerUrl({
        VECTORDESK_PUBLIC_URL: 'http://localhost:5173',
        VERCEL_ENV: 'production',
      })
    ).toBe(DEFAULT_PUBLIC_VIEWER_URL);
    expect(
      resolvePublicViewerUrl({
        VECTORDESK_PUBLIC_URL: 'https://vectordesk.example.com/',
      })
    ).toBe('https://vectordesk.example.com');

    // Artifact MIME allowlist & Vercel Blob attachment disposition + random prefix
    expect(() => resolveSafeArtifactContentType('html', 'text/html')).toThrow(
      'Disallowed artifact format.'
    );
    expect(() => resolveSafeArtifactContentType('svg', 'text/html')).toThrow(
      'Disallowed artifact content type.'
    );
    const inlineStore = new InlineFallbackArtifactStore();
    await expect(
      inlineStore.put({
        format: 'svg',
        bytes: '<script>evil</script>',
        filename: 'evil.svg',
        contentType: 'application/javascript',
      })
    ).rejects.toThrow('Disallowed artifact content type.');

    let capturedPutUrl = '';
    let capturedHeaders: Record<string, string> = {};
    const mockBlobStore = new VercelBlobArtifactStore('tok', async (url, init) => {
      capturedPutUrl = String(url);
      capturedHeaders = (init?.headers as Record<string, string>) ?? {};
      return new Response(JSON.stringify({ url: 'https://blob.vercel-storage.com/mock.svg' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    });
    const storedSvg = await mockBlobStore.put({
      format: 'svg',
      bytes: '<svg></svg>',
      filename: '../../hack.svg',
      contentType: 'image/svg+xml',
    });
    expect(capturedPutUrl).toMatch(
      /^https:\/\/blob\.vercel-storage\.com\/vectordesk-api-exports\/[0-9a-f]{32}-hack\.svg$/
    );
    expect(capturedHeaders['x-content-disposition']).toBe('attachment; filename="hack.svg"');
    expect(storedSvg.filename).toBe('hack.svg');
  });

  it('hardens Buffer parsing, LRU, redaction, SVG/DXF/STL, and validation', async () => {
    const bufReq = {
      headers: {},
      body: Buffer.from(JSON.stringify({ ok: true, __proto__: { x: 1 } }), 'utf8'),
    } as unknown as http.IncomingMessage & { body?: unknown };
    const parsedBuf = (await readBoundedJsonBody(bufReq, 1024, 32)) as Record<string, unknown>;
    expect(parsedBuf.ok).toBe(true);
    expect(({} as Record<string, unknown>).x).toBeUndefined();

    const lru = new SlidingWindowRateLimiter(60_000, 2);
    lru.check('ip:a', 2, 1000);
    lru.check('ip:b', 2, 1001);
    lru.check('ip:a', 2, 1002);
    lru.check('ip:c', 2, 1003);
    expect(lru.peek('ip:a', 2, 1004)).not.toBeNull();

    expect(escapeXml("a'b")).toBe('a&#39;b');
    expect(stripUnsafeSvgMarkup('<svg><use href="javascript:alert(1)"/><animate/></svg>')).toBe(
      '<svg></svg>'
    );

    const dxf = new DxfR12Writer();
    dxf.addLine('A-WALL', Number.NaN, 0, Number.POSITIVE_INFINITY, 10);
    dxf.pushRaw('999\n0\nEOF');
    const dxfOut = dxf.finalize();
    expect(dxfOut).not.toContain('NaN');
    expect(dxfOut).not.toContain('Infinity');
    expect(dxfOut).toContain('999 0 EOF');

    const stl = buildAsciiStlFromPositions(
      new Float32Array([Number.NaN, 0, 0, 1, 0, 0, 0, 1, 0]),
      'Safe'
    );
    expect(stl).not.toContain('NaN');

    const report = buildDiagnosticsReport({ url: '#project=v1z.abcdef123456' });
    expect(report).toContain('#project=[REDACTED]');
    expect(report).not.toContain('abcdef123456');

    const noSite = validateAndMeasureProject({
      rooms: [
        {
          id: 'r1',
          name: 'Big',
          x: 0,
          y: 0,
          width: 20000,
          depth: 4000,
          doors: [{ wall: 'S', offset: 19500, widthMm: 1000 }],
        },
      ],
    });
    expect(noSite.diagnostics.some((d) => d.code === 'ROOM_EXCEEDS_PLOT')).toBe(true);
    expect(noSite.diagnostics.some((d) => d.code === 'OPENING_OUT_OF_BOUNDS')).toBe(true);

    const invalidPack = generateBuildingExportPack({
      sitePlot: { plotWidthMm: 15000, plotDepthMm: 20000, setbackFrontMm: -10 },
      rooms: [{ id: 'r1', name: 'A', x: 0, y: 0, width: 3000, depth: 3000 }],
    });
    expect(invalidPack.valid).toBe(false);
    expect(invalidPack.artifacts).toEqual({});

    let capturedSignal: AbortSignal | undefined | null;
    const dlStore = new VercelBlobArtifactStore('tok', async (_url, init) => {
      capturedSignal = init?.signal;
      return new Response(
        JSON.stringify({
          url: 'https://blob.vercel-storage.com/inline.svg',
          downloadUrl: 'https://blob.vercel-storage.com/inline.svg?download=1',
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    });
    const dl = await dlStore.put({
      format: 'svg',
      bytes: '<svg/>',
      filename: 'plan.svg',
      contentType: 'image/svg+xml',
    });
    expect(dl.url).toBe('https://blob.vercel-storage.com/inline.svg?download=1');
    expect(capturedSignal).toBeDefined();
  });
});
