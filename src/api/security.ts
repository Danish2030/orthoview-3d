import { createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import { MAX_JSON_DEPTH, safeJsonParse, sanitizeParsedJsonTree } from '../core/jsonSafety';
import { BODY_SIZE_LIMIT_BYTES } from './schemas';

const PROCESS_HMAC_PEPPER = randomBytes(32);
const SAFE_REQUEST_ID_RE = /^[a-zA-Z0-9_-]{1,64}$/;

export interface ApiErrorEnvelope {
  error: {
    code: string;
    message: string;
    details?: unknown;
    requestId: string;
  };
}

export class HttpApiError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'HttpApiError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export interface ApiRuntimeEnv {
  VECTORDESK_API_KEYS?: string;
  VECTORDESK_ALLOW_ANON?: string;
  VECTORDESK_RATE_LIMIT_PER_MIN?: string;
  VECTORDESK_CORS_ORIGINS?: string;
  VECTORDESK_ALLOWED_ORIGINS?: string;
  VECTORDESK_ALLOWED_HOSTS?: string;
  VECTORDESK_PUBLIC_URL?: string;
  VERCEL_ENV?: string;
  NODE_ENV?: string;
}

export interface AuthResult {
  mode: 'api-key' | 'anonymous';
  rateLimitBucket: string;
}

export interface RateLimitHeaders {
  limit: number;
  remaining: number;
  resetEpochSec: number;
  retryAfterSec?: number;
}

function keyedHmacDigest(value: string): Buffer {
  return createHmac('sha256', PROCESS_HMAC_PEPPER).update(value, 'utf8').digest();
}

function sha256Hex(value: string): string {
  return createHmac('sha256', PROCESS_HMAC_PEPPER).update(value, 'utf8').digest('hex');
}

export function getHeaderValue(
  headers: Record<string, string | string[] | undefined>,
  name: string
): string | undefined {
  const lower = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === lower) {
      if (Array.isArray(v)) return v[0];
      return v;
    }
  }
  return undefined;
}

export function extractBearerOrApiKey(
  headers: Record<string, string | string[] | undefined>
): string | null {
  const auth = getHeaderValue(headers, 'authorization');
  if (auth) {
    const match = auth.match(/^Bearer\s+(.+)$/i);
    if (match && match[1].trim()) {
      return match[1].trim();
    }
  }
  const apiKey = getHeaderValue(headers, 'x-api-key');
  if (apiKey && apiKey.trim()) {
    return apiKey.trim();
  }
  return null;
}

/**
 * Resolves client IP safely: trusts Vercel proxy `x-vercel-forwarded-for` first,
 * then `x-real-ip`, then `req.socket.remoteAddress`, never blindly trusting leftmost XFF.
 */
export function extractClientIp(
  headers: Record<string, string | string[] | undefined>,
  socketRemoteAddress?: string
): string {
  const vercelXff = getHeaderValue(headers, 'x-vercel-forwarded-for');
  if (vercelXff) {
    const entries = vercelXff
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (entries.length > 0) return entries[entries.length - 1];
  }
  const realIp = getHeaderValue(headers, 'x-real-ip');
  if (realIp?.trim()) return realIp.trim();
  if (socketRemoteAddress?.trim()) return socketRemoteAddress.trim();
  const xff = getHeaderValue(headers, 'x-forwarded-for');
  if (xff) {
    const entries = xff
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (entries.length > 0) return entries[entries.length - 1];
  }
  return 'unknown-ip';
}

/**
 * Authenticates incoming REST or MCP calls using `VECTORDESK_API_KEYS` (HMAC-SHA256 + timingSafeEqual).
 * Fails closed whenever keys are unset in production (`VERCEL_ENV` or `NODE_ENV` = `production`).
 */
export function authenticateRequest(
  headers: Record<string, string | string[] | undefined>,
  env: ApiRuntimeEnv = process.env,
  socketRemoteAddress?: string
): AuthResult {
  const rawKeys = env.VECTORDESK_API_KEYS ?? '';
  const configuredKeys = rawKeys
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  if (configuredKeys.length > 0) {
    const presented = extractBearerOrApiKey(headers);
    if (!presented) {
      throw new HttpApiError(401, 'UNAUTHORIZED', 'Authentication credentials are missing.');
    }

    const presentedDigest = keyedHmacDigest(presented);
    let matchedKey: string | null = null;
    for (const candidate of configuredKeys) {
      const candidateDigest = keyedHmacDigest(candidate);
      if (timingSafeEqual(presentedDigest, candidateDigest)) {
        matchedKey = candidate;
      }
    }

    if (!matchedKey) {
      throw new HttpApiError(401, 'UNAUTHORIZED', 'Authentication credentials are invalid.');
    }

    return {
      mode: 'api-key',
      rateLimitBucket: `key:${sha256Hex(matchedKey)}`,
    };
  }

  // Malformed keys string (e.g. commas/whitespace only) always fails closed
  const isProductionEnv = env.VERCEL_ENV === 'production' || env.NODE_ENV === 'production';
  if (
    rawKeys.trim().length === 0 &&
    !isProductionEnv &&
    (env.VECTORDESK_ALLOW_ANON === '1' || env.NODE_ENV === 'test')
  ) {
    return {
      mode: 'anonymous',
      rateLimitBucket: `ip:${extractClientIp(headers, socketRemoteAddress)}`,
    };
  }

  throw new HttpApiError(503, 'AUTH_NOT_CONFIGURED', 'Service authentication is not configured.');
}

export const MAX_RATE_LIMIT_BUCKETS = 10_000;

/**
 * In-memory sliding-window rate limiter per serverless instance with bounded memory eviction.
 * NOTE: For multi-instance / horizontally scaled production deployments, replace with
 * a distributed store such as Upstash Redis.
 */
export class SlidingWindowRateLimiter {
  private readonly buckets = new Map<string, number[]>();
  private readonly windowMs: number;
  private readonly maxBuckets: number;

  constructor(windowMs = 60_000, maxBuckets = MAX_RATE_LIMIT_BUCKETS) {
    this.windowMs = windowMs;
    this.maxBuckets = Math.max(1, maxBuckets);
  }

  get size(): number {
    return this.buckets.size;
  }

  private pruneAndBound(cutoff: number): void {
    for (const [key, stamps] of this.buckets.entries()) {
      const latest = stamps[stamps.length - 1] ?? 0;
      if (latest <= cutoff) {
        this.buckets.delete(key);
      }
    }
    while (this.buckets.size >= this.maxBuckets) {
      const oldestKey = this.buckets.keys().next().value;
      if (oldestKey === undefined) break;
      this.buckets.delete(oldestKey);
    }
  }

  private touch(bucketKey: string, active: number[]): void {
    // Delete-then-set keeps JS Map insertion order aligned with LRU recency.
    this.buckets.delete(bucketKey);
    this.buckets.set(bucketKey, active);
  }

  /**
   * Non-mutating check used to reject already-throttled IPs prior to expensive HMAC work.
   */
  peek(bucketKey: string, limitPerMin: number, nowMs = Date.now()): RateLimitHeaders | null {
    const safeLimit = Math.max(1, Math.min(10_000, Math.floor(limitPerMin)));
    const prev = this.buckets.get(bucketKey);
    if (!prev || prev.length === 0) return null;
    const cutoff = nowMs - this.windowMs;
    const active = prev.filter((ts) => ts > cutoff);
    if (active.length < safeLimit) return null;
    const oldestTs = active[0] ?? nowMs;
    const retryAfterMs = Math.max(1000, oldestTs + this.windowMs - nowMs);
    return {
      limit: safeLimit,
      remaining: 0,
      resetEpochSec: Math.ceil((oldestTs + this.windowMs) / 1000),
      retryAfterSec: Math.ceil(retryAfterMs / 1000),
    };
  }

  check(bucketKey: string, limitPerMin: number, nowMs = Date.now()): RateLimitHeaders {
    const safeLimit = Math.max(1, Math.min(10_000, Math.floor(limitPerMin)));
    const cutoff = nowMs - this.windowMs;
    const hasExisting = this.buckets.has(bucketKey);
    if (!hasExisting && this.buckets.size >= this.maxBuckets) {
      this.pruneAndBound(cutoff);
    }

    const prev = this.buckets.get(bucketKey) ?? [];
    const active = prev.filter((ts) => ts > cutoff);

    if (active.length >= safeLimit) {
      this.touch(bucketKey, active);
      const oldestTs = active[0] ?? nowMs;
      const retryAfterMs = Math.max(1000, oldestTs + this.windowMs - nowMs);
      return {
        limit: safeLimit,
        remaining: 0,
        resetEpochSec: Math.ceil((oldestTs + this.windowMs) / 1000),
        retryAfterSec: Math.ceil(retryAfterMs / 1000),
      };
    }

    active.push(nowMs);
    this.touch(bucketKey, active);
    const oldestTs = active[0] ?? nowMs;
    return {
      limit: safeLimit,
      remaining: Math.max(0, safeLimit - active.length),
      resetEpochSec: Math.ceil((oldestTs + this.windowMs) / 1000),
    };
  }

  clear(): void {
    this.buckets.clear();
  }
}

export const defaultRateLimiter = new SlidingWindowRateLimiter(60_000, MAX_RATE_LIMIT_BUCKETS);
export const defaultAuthFailureLimiter = new SlidingWindowRateLimiter(
  60_000,
  MAX_RATE_LIMIT_BUCKETS
);

export function resetAllRateLimiters(): void {
  defaultRateLimiter.clear();
  defaultAuthFailureLimiter.clear();
}

export function resolveRateLimitPerMin(env: ApiRuntimeEnv = process.env): number {
  const parsed = Number(env.VECTORDESK_RATE_LIMIT_PER_MIN);
  if (Number.isFinite(parsed) && parsed >= 1) {
    return Math.min(10_000, Math.floor(parsed));
  }
  return 60;
}

function parseOriginSet(rawList: string | undefined): Set<string> {
  const out = new Set<string>();
  if (!rawList) return out;
  for (const raw of rawList.split(',')) {
    const trimmed = raw.trim();
    if (!trimmed || trimmed === '*') continue;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        out.add(parsed.origin);
      }
    } catch {
      // Ignore malformed origin config entry
    }
  }
  return out;
}

const VALID_HOST_HEADER_RE = /^(?:\[[0-9a-fA-F:]+\]|[a-zA-Z0-9.-]+)(?::\d{1,5})?$/;
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

/**
 * Validates HTTP `Host` header against syntax injection & optional `VECTORDESK_ALLOWED_HOSTS` allowlist.
 */
export function validateHostHeader(
  headers: Record<string, string | string[] | undefined>,
  env: ApiRuntimeEnv = process.env
): void {
  const rawHost = getHeaderValue(headers, 'host');
  if (rawHost === undefined) return;
  const trimmed = rawHost.trim();
  if (!trimmed || !VALID_HOST_HEADER_RE.test(trimmed)) {
    throw new HttpApiError(400, 'INVALID_HOST_HEADER', 'Malformed HTTP Host header.');
  }

  const allowedHostsRaw = env.VECTORDESK_ALLOWED_HOSTS?.trim();
  if (allowedHostsRaw) {
    const allowed = new Set(
      allowedHostsRaw
        .split(',')
        .map((h) => h.trim().toLowerCase())
        .filter(Boolean)
    );
    const bareHost = trimmed.replace(/:\d+$/, '').toLowerCase();
    if (!allowed.has(trimmed.toLowerCase()) && !allowed.has(bareHost)) {
      throw new HttpApiError(403, 'FORBIDDEN_HOST', 'Host header is not permitted.');
    }
  }
}

/**
 * Validates optional `Origin` header on `/api/mcp` against explicit allowlists to mitigate
 * cross-site requests and DNS-rebinding attacks against MCP endpoints.
 */
export function validateMcpOrigin(
  headers: Record<string, string | string[] | undefined>,
  env: ApiRuntimeEnv = process.env
): void {
  const rawOrigin = getHeaderValue(headers, 'origin');
  if (rawOrigin === undefined) return;
  const trimmed = rawOrigin.trim();
  if (!trimmed || trimmed.toLowerCase() === 'null') {
    throw new HttpApiError(403, 'ORIGIN_NOT_ALLOWED', 'Null or empty Origin is not permitted.');
  }

  let parsedOrigin: URL;
  try {
    parsedOrigin = new URL(trimmed);
  } catch {
    throw new HttpApiError(403, 'ORIGIN_NOT_ALLOWED', 'Malformed Origin header.');
  }

  if (parsedOrigin.protocol !== 'https:' && parsedOrigin.protocol !== 'http:') {
    throw new HttpApiError(403, 'ORIGIN_NOT_ALLOWED', 'Origin scheme is not permitted.');
  }

  const allowed = new Set<string>([
    ...parseOriginSet(env.VECTORDESK_ALLOWED_ORIGINS),
    ...parseOriginSet(env.VECTORDESK_CORS_ORIGINS),
    ...parseOriginSet(env.VECTORDESK_PUBLIC_URL || 'https://orthoview-3d-sepia.vercel.app'),
  ]);

  if (allowed.has(parsedOrigin.origin)) {
    return;
  }

  const isProductionEnv = env.VERCEL_ENV === 'production' || env.NODE_ENV === 'production';
  if (!isProductionEnv && LOOPBACK_HOSTS.has(parsedOrigin.hostname.toLowerCase())) {
    return;
  }

  throw new HttpApiError(403, 'ORIGIN_NOT_ALLOWED', 'Origin is not allowed for MCP requests.');
}

/**
 * Enforces `Content-Type: application/json` on `POST` requests to block simple-request CSRF.
 */
export function assertJsonContentType(
  headers: Record<string, string | string[] | undefined>
): void {
  const rawCt = getHeaderValue(headers, 'content-type') ?? '';
  const mediaType = rawCt.split(';')[0]?.trim().toLowerCase() ?? '';
  if (mediaType !== 'application/json') {
    throw new HttpApiError(
      415,
      'UNSUPPORTED_MEDIA_TYPE',
      'POST requests must use Content-Type: application/json.'
    );
  }
}

export function buildCorsHeaders(
  headers: Record<string, string | string[] | undefined>,
  env: ApiRuntimeEnv = process.env,
  allowedMethods: readonly string[] = ['GET', 'POST', 'OPTIONS']
): Record<string, string> {
  const configured = (env.VECTORDESK_CORS_ORIGINS ?? '*').trim();
  const methodHeader = Array.from(new Set([...allowedMethods, 'OPTIONS'])).join(', ');

  let allowOriginHeader: string | null = null;
  let varyOrigin = false;

  if (!configured || configured === '*') {
    allowOriginHeader = '*';
  } else {
    const allowedSet = parseOriginSet(configured);
    const requestOrigin = getHeaderValue(headers, 'origin')?.trim();
    varyOrigin = true;
    if (requestOrigin) {
      try {
        const normalized = new URL(requestOrigin).origin;
        if (allowedSet.has(normalized)) {
          allowOriginHeader = normalized;
        }
      } catch {
        // Unparseable Origin never reflected
      }
    }
  }

  return {
    ...(allowOriginHeader ? { 'Access-Control-Allow-Origin': allowOriginHeader } : {}),
    ...(varyOrigin ? { Vary: 'Origin' } : {}),
    'Access-Control-Allow-Methods': methodHeader,
    'Access-Control-Allow-Headers':
      'Content-Type, Authorization, X-API-Key, Mcp-Session-Id, Accept',
    'Access-Control-Expose-Headers':
      'X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Reset, Retry-After, X-Request-Id, Mcp-Session-Id',
  };
}

export function buildRateLimitHeaderMap(rl: RateLimitHeaders): Record<string, string> {
  return {
    'X-RateLimit-Limit': String(rl.limit),
    'X-RateLimit-Remaining': String(rl.remaining),
    'X-RateLimit-Reset': String(rl.resetEpochSec),
    ...(rl.retryAfterSec !== undefined ? { 'Retry-After': String(rl.retryAfterSec) } : {}),
  };
}

export function buildErrorEnvelope(
  code: string,
  message: string,
  requestId: string,
  details?: unknown
): ApiErrorEnvelope {
  return {
    error: {
      code,
      message,
      ...(details !== undefined ? { details } : {}),
      requestId,
    },
  };
}

export function generateRequestId(candidate?: string): string {
  if (candidate && SAFE_REQUEST_ID_RE.test(candidate)) {
    return candidate;
  }
  return randomUUID();
}

/**
 * Reads and parses a JSON request body safely with an explicit `256 KB` payload byte cap (`413`),
 * JSON recursion depth cap (`<= 32` -> `400`), and recursive prototype-pollution key removal.
 */
export async function readBoundedJsonBody(
  req: IncomingMessage & { body?: unknown; rawBody?: Buffer | string },
  maxBytes = BODY_SIZE_LIMIT_BYTES,
  maxDepth = MAX_JSON_DEPTH
): Promise<unknown> {
  const rawLengthHeader = getHeaderValue(req.headers, 'content-length');
  if (rawLengthHeader) {
    const contentLength = Number(rawLengthHeader);
    if (Number.isFinite(contentLength) && contentLength > maxBytes) {
      throw new HttpApiError(
        413,
        'PAYLOAD_TOO_LARGE',
        `Request body (${contentLength} B) exceeds maximum allowed limit of ${maxBytes} bytes.`
      );
    }
  }

  if (req.body !== undefined) {
    if (Buffer.isBuffer(req.body)) {
      if (req.body.byteLength > maxBytes) {
        throw new HttpApiError(
          413,
          'PAYLOAD_TOO_LARGE',
          `Request body (${req.body.byteLength} B) exceeds maximum allowed limit of ${maxBytes} bytes.`
        );
      }
      const text = req.body.toString('utf8').trim();
      if (!text) return {};
      const parsed = safeJsonParse(text, maxDepth);
      if (!parsed.ok) {
        if (parsed.reason === 'depth') {
          throw new HttpApiError(
            400,
            'JSON_DEPTH_EXCEEDED',
            `JSON nesting exceeds maximum allowed depth of ${maxDepth}.`
          );
        }
        throw new HttpApiError(400, 'INVALID_JSON', 'Request body is not valid JSON.');
      }
      return parsed.value;
    }
    if (typeof req.body === 'string') {
      const len = Buffer.byteLength(req.body, 'utf8');
      if (len > maxBytes) {
        throw new HttpApiError(
          413,
          'PAYLOAD_TOO_LARGE',
          `Request body (${len} B) exceeds maximum allowed limit of ${maxBytes} bytes.`
        );
      }
      if (!req.body.trim()) return {};
      const parsed = safeJsonParse(req.body, maxDepth);
      if (!parsed.ok) {
        if (parsed.reason === 'depth') {
          throw new HttpApiError(
            400,
            'JSON_DEPTH_EXCEEDED',
            `JSON nesting exceeds maximum allowed depth of ${maxDepth}.`
          );
        }
        throw new HttpApiError(400, 'INVALID_JSON', 'Request body is not valid JSON.');
      }
      return parsed.value;
    }
    const clean = sanitizeParsedJsonTree(req.body, maxDepth, 0);
    if (!clean.ok) {
      throw new HttpApiError(
        400,
        'JSON_DEPTH_EXCEEDED',
        `JSON nesting exceeds maximum allowed depth of ${maxDepth}.`
      );
    }
    let serialized: string | undefined;
    try {
      serialized = JSON.stringify(clean.value);
    } catch {
      throw new HttpApiError(400, 'INVALID_JSON', 'Request body is not valid JSON.');
    }
    const serializedBytes = Buffer.byteLength(serialized ?? '', 'utf8');
    if (serializedBytes > maxBytes) {
      throw new HttpApiError(
        413,
        'PAYLOAD_TOO_LARGE',
        `Request body (${serializedBytes} B) exceeds maximum allowed limit of ${maxBytes} bytes.`
      );
    }
    return clean.value;
  }

  const chunks: Buffer[] = [];
  let totalBytes = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += buf.byteLength;
    if (totalBytes > maxBytes) {
      throw new HttpApiError(
        413,
        'PAYLOAD_TOO_LARGE',
        `Request body exceeds maximum allowed limit of ${maxBytes} bytes.`
      );
    }
    chunks.push(buf);
  }

  if (chunks.length === 0) return {};
  const text = Buffer.concat(chunks).toString('utf8').trim();
  if (!text) return {};
  const parsed = safeJsonParse(text, maxDepth);
  if (!parsed.ok) {
    if (parsed.reason === 'depth') {
      throw new HttpApiError(
        400,
        'JSON_DEPTH_EXCEEDED',
        `JSON nesting exceeds maximum allowed depth of ${maxDepth}.`
      );
    }
    throw new HttpApiError(400, 'INVALID_JSON', 'Request body is not valid JSON.');
  }
  return parsed.value;
}
