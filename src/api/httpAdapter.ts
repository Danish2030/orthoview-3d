import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  ApiRuntimeEnv,
  assertJsonContentType,
  authenticateRequest,
  buildCorsHeaders,
  buildErrorEnvelope,
  buildRateLimitHeaderMap,
  defaultAuthFailureLimiter,
  defaultRateLimiter,
  extractClientIp,
  generateRequestId,
  getHeaderValue,
  HttpApiError,
  readBoundedJsonBody,
  resolveRateLimitPerMin,
  SlidingWindowRateLimiter,
  validateHostHeader,
  validateMcpOrigin,
} from './security';

export interface HttpHandlerContext {
  requestId: string;
  body: unknown;
  query: URLSearchParams;
  req: IncomingMessage & { body?: unknown };
  res: ServerResponse;
}

export interface DispatchOptions {
  methods: readonly ('GET' | 'POST' | 'DELETE')[];
  publicEndpoint?: boolean;
  enforceMcpOrigin?: boolean;
  cacheControl?: string;
  env?: ApiRuntimeEnv;
  rateLimiter?: SlidingWindowRateLimiter;
  rawHandler?: (ctx: HttpHandlerContext) => Promise<void> | void;
  jsonHandler?: (ctx: HttpHandlerContext) => Promise<unknown> | unknown;
}

function applyHeaders(res: ServerResponse, map: Record<string, string>): void {
  for (const [k, v] of Object.entries(map)) {
    res.setHeader(k, v);
  }
}

export function writeJson(res: ServerResponse, statusCode: number, payload: unknown): void {
  if (res.writableEnded) return;
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

export function parseRequestUrl(req: IncomingMessage): URLSearchParams {
  const rawUrl = req.url ?? '/';
  const qIdx = rawUrl.indexOf('?');
  return new URLSearchParams(qIdx >= 0 ? rawUrl.slice(qIdx + 1) : '');
}

/**
 * Shared Node `(req, res)` dispatcher for all Vercel `/api/**` functions enforcing
 * CORS, method allowlists, `X-Request-Id`, auth (`VECTORDESK_API_KEYS`), sliding-window
 * rate limits, `256 KB` payload limits (`413`), and structured JSON error envelopes.
 */
export async function dispatchApiRequest(
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse,
  options: DispatchOptions
): Promise<void> {
  const env = options.env ?? process.env;
  const requestId = generateRequestId(getHeaderValue(req.headers, 'x-request-id')?.trim());
  const corsHeaders = buildCorsHeaders(req.headers, env, options.methods);

  applyHeaders(res, {
    ...corsHeaders,
    'X-Request-Id': requestId,
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
    'Cache-Control': 'no-store',
  });

  const method = (req.method ?? 'GET').toUpperCase();
  if (method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (!options.methods.includes(method as 'GET' | 'POST' | 'DELETE')) {
    res.setHeader('Allow', [...options.methods, 'OPTIONS'].join(', '));
    writeJson(
      res,
      405,
      buildErrorEnvelope(
        'METHOD_NOT_ALLOWED',
        `HTTP method ${method} is not allowed for this endpoint.`,
        requestId
      )
    );
    return;
  }

  try {
    validateHostHeader(req.headers, env);
    if (options.enforceMcpOrigin) {
      validateMcpOrigin(req.headers, env);
    }

    if (!options.publicEndpoint) {
      const clientIp = extractClientIp(req.headers, req.socket?.remoteAddress);
      const limiter = options.rateLimiter ?? defaultRateLimiter;
      const limitPerMin = resolveRateLimitPerMin(env);
      const authFailLimit = Math.max(5, Math.min(20, limitPerMin));
      const preFailRl = defaultAuthFailureLimiter.peek(`authfail:${clientIp}`, authFailLimit);
      if (preFailRl?.retryAfterSec !== undefined) {
        applyHeaders(res, buildRateLimitHeaderMap(preFailRl));
        throw new HttpApiError(
          429,
          'RATE_LIMITED',
          `Too many failed authentication attempts. Retry after ${preFailRl.retryAfterSec}s.`,
          { retryAfterSec: preFailRl.retryAfterSec, limit: preFailRl.limit }
        );
      }

      let auth;
      try {
        auth = authenticateRequest(req.headers, env, req.socket?.remoteAddress);
      } catch (err) {
        if (err instanceof HttpApiError && err.statusCode === 401) {
          const failRl = defaultAuthFailureLimiter.check(`authfail:${clientIp}`, authFailLimit);
          if (failRl.retryAfterSec !== undefined) {
            applyHeaders(res, buildRateLimitHeaderMap(failRl));
            throw new HttpApiError(
              429,
              'RATE_LIMITED',
              `Too many failed authentication attempts. Retry after ${failRl.retryAfterSec}s.`,
              { retryAfterSec: failRl.retryAfterSec, limit: failRl.limit }
            );
          }
        }
        throw err;
      }

      const rl = limiter.check(auth.rateLimitBucket, limitPerMin);
      applyHeaders(res, buildRateLimitHeaderMap(rl));

      if (rl.retryAfterSec !== undefined) {
        throw new HttpApiError(
          429,
          'RATE_LIMITED',
          `Rate limit of ${rl.limit} requests/min exceeded. Retry after ${rl.retryAfterSec}s.`,
          { retryAfterSec: rl.retryAfterSec, limit: rl.limit }
        );
      }
    }

    let body: unknown;
    if (method === 'POST') {
      assertJsonContentType(req.headers);
      body = await readBoundedJsonBody(req);
    }
    const query = parseRequestUrl(req);
    const ctx: HttpHandlerContext = { requestId, body, query, req, res };

    if (options.rawHandler) {
      await options.rawHandler(ctx);
      return;
    }

    if (options.jsonHandler) {
      const payload = await options.jsonHandler(ctx);
      if (options.cacheControl) {
        res.setHeader('Cache-Control', options.cacheControl);
      }
      writeJson(res, 200, payload);
      return;
    }

    writeJson(res, 200, { ok: true });
  } catch (err) {
    if (err instanceof HttpApiError) {
      writeJson(
        res,
        err.statusCode,
        buildErrorEnvelope(err.code, err.message, requestId, err.details)
      );
      return;
    }
    writeJson(
      res,
      500,
      buildErrorEnvelope('INTERNAL_ERROR', 'An unexpected internal error occurred.', requestId)
    );
  }
}
