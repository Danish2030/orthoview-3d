# VectorDesk REST API (v1) & MCP Server Security Guide

This document describes the production security architecture, required environment variables, request/input bounds, and deployment hardening rules for VectorDesk's serverless API (`api/v1/*`) and stateless Streamable HTTP MCP server (`api/mcp`).

---

## 1. Environment Variables & Fail-Closed Production Rules

| Variable                        | Required in Prod | Default                                  | Security Behavior                                                                                                                                                                                                                                               |
| ------------------------------- | ---------------- | ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `VECTORDESK_API_KEYS`           | **Yes**          | Unset                                    | Comma-separated API keys verified with per-process HMAC-SHA256 + `crypto.timingSafeEqual` (immune to key-length timing side channels). Malformed/whitespace-only values fail closed (`503`).                                                                    |
| `VECTORDESK_ALLOW_ANON`         | **Blocked**      | Unset                                    | Only honored in non-production (`VERCEL_ENV !== 'production'` and `NODE_ENV !== 'production'`). Always blocked with `503 AUTH_NOT_CONFIGURED` in production when keys are unset.                                                                                |
| `BLOB_READ_WRITE_TOKEN`         | Recommended      | Unset                                    | When set, CAD exports upload to hardcoded `https://blob.vercel-storage.com/vectordesk-api-exports/<32-hex>-<safeName>` with `x-content-disposition: attachment`. When unset, `InlineFallbackArtifactStore` serves base64 data URLs strictly capped at `128 KB`. |
| `VECTORDESK_RATE_LIMIT_PER_MIN` | No               | `60`                                     | Sliding-window cap per hashed API key (or client IP in local anon mode), bounded to `10,000` buckets to prevent memory exhaustion. Separate per-IP limiter throttles repeated `401` brute-force attempts (`429`).                                               |
| `VECTORDESK_CORS_ORIGINS`       | Recommended      | `*`                                      | Explicit comma-separated HTTPS origin allowlist (never combined with `Access-Control-Allow-Credentials`). Unmatched origins never receive reflected `Access-Control-Allow-Origin`.                                                                              |
| `VECTORDESK_ALLOWED_ORIGINS`    | Recommended      | `VECTORDESK_PUBLIC_URL` + CORS allowlist | Validated against `Origin` on `/api/mcp` requests (`403 ORIGIN_NOT_ALLOWED`). Non-prod permits loopback (`localhost`, `127.0.0.1`, `[::1]`) only outside production.                                                                                            |
| `VECTORDESK_ALLOWED_HOSTS`      | Optional         | Syntax-validated `Host`                  | Optional explicit `Host` allowlist (`403 FORBIDDEN_HOST`). Invalid `Host` header syntax always returns `400`.                                                                                                                                                   |
| `VECTORDESK_PUBLIC_URL`         | Optional         | `https://orthoview-3d-sepia.vercel.app`  | Must be valid `https://` (or loopback `http://` outside prod) with zero embedded userinfo (`user:pass`). Invalid values fall back safely to the default URL.                                                                                                    |

---

## 2. Authentication, Client IP & Error Redaction

- **Protected Routes:** All routes under `/api/v1/*` and `/api/mcp` enforce `authenticateRequest` across all HTTP methods except `OPTIONS` preflight, `/api/v1/health`, and `/api/v1/openapi`.
- **Health Endpoint:** `/api/v1/health` returns only `{ status, service, version, storageMode, authConfigured }` with zero secrets, env var names, key counts, or runtime versions.
- **Spoof-Safe IP Extraction:** `extractClientIp` prioritizes `x-vercel-forwarded-for`, then `x-real-ip`, then `req.socket.remoteAddress`, never blindly trusting leftmost client-spoofed `X-Forwarded-For`.
- **Error Envelopes & Redaction:** Every failure returns `{ error: { code, message, requestId } }`. Unhandled `500` errors return a generic message without stack traces, filesystem paths, env var names, or upstream Vercel Blob HTTP bodies. Client `X-Request-Id` headers are accepted only if matching `^[a-zA-Z0-9_-]{1,64}$`; otherwise a fresh UUID is generated.

---

## 3. MCP Protocol & Cross-Origin Protections (`/api/mcp`)

- **Origin & Host Guards:** Cross-origin browser attempts from non-allowlisted origins or `Origin: null` fail with `403`.
- **Simple-Request CSRF Defense:** All `POST` calls on `/api/mcp` (and JSON REST routes) require `Content-Type: application/json`, rejecting `text/plain` and `application/x-www-form-urlencoded` with `415 UNSUPPORTED_MEDIA_TYPE`.
- **Strict JSON-RPC 2.0 Envelope:** Batch arrays (`[{...}]`) are rejected (`400 INVALID_JSONRPC_BATCH`), and `jsonrpc: "2.0"` + bounded `method` are validated before dispatching stateless `StreamableHTTPServerTransport`.
- **Security Headers:** Both `src/api/httpAdapter.ts` and `vercel.json` attach `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'`, and `Cache-Control: no-store` (`max-age=300` on `/api/v1/openapi`).

---

## 4. Payload Bounds, Anti-DoS & CAD Output Neutralization

- **Pre-Parse Payload Limit:** `readBoundedJsonBody` measures streamed bytes directly (ignoring spoofed/missing `Content-Length`) and aborts with `413` above `256 KB`.
- **Depth & Prototype Pollution Immunity:** `safeJsonParse` rejects nesting deeper than `32` (`400 JSON_DEPTH_EXCEEDED`) and strips `__proto__`, `constructor`, and `prototype` keys recursively across API inputs, `#project=` links, and `sanitizeProProject`.
- **Strict Domain Caps (`.strict()` Zod + Engine):**
  - `buildingLevels.numFloors` / `sitePlot.proposedFloors`: `1..20`
  - `rooms` per floor: `1..100`; total rooms across all floors: `<= 400`
  - Doors / windows per project: `0..400`; polygon vertices per room: `<= 64`
  - Geometry coordinates: `[-1,000,000, +1,000,000]` mm (finite numbers only; `NaN`/`Infinity` rejected or sanitized)
  - Question parser prompt length: `<= 4,000` chars
- **Shareable `#project=` Links:** Compressed tokens enforce both encoded cap (`65,536` chars) and incremental streaming decompressed cap (`262,144` bytes) before `safeJsonParse` runs. Opening `#project=` in the browser isolates an ephemeral ID (`shared-preview-...`) and disables overwriting `vectordesk-pro-project` and `vectordesk-pro-gallery` in `localStorage`.
- **Output Exporters & Artifact Store:**
  - `SVG` escapes XML control chars and strips `<script>`, `<foreignObject>`, `<iframe>`, `<object>`, `<embed>`, `<link>`, `<meta>`, `<base>`, event handlers, `javascript:`/`data:text/html` URIs, and CSS `@import`/`expression(`.
  - `DXF` collapses newlines/control chars and caps strings to `255` chars.
  - `ASCII STL` normalizes solid names (`<= 80` chars, fallback `VectorDesk_Solid`).
  - `CSV` strips unsafe C0 controls and quotes/neutralizes leading formula triggers (`=`, `+`, `-`, `@`, `\t`, `\r`).
  - `ArtifactStore` restricts `contentType` strictly to `{ application/dxf, image/svg+xml, text/csv; charset=utf-8, model/stl }`, forces sanitized extensions/basenames (`<= 100` chars), uses `128-bit` CSPRNG hex Blob prefixes, and attaches `x-content-disposition: attachment`.

---

## 5. Production Deployment Checklist

1. Generate strong high-entropy API keys (e.g., `openssl rand -hex 32`) and set `VECTORDESK_API_KEYS` in Vercel Environment Variables (`Production` + `Preview`).
2. Ensure `VECTORDESK_ALLOW_ANON` is **unset** in Vercel Production.
3. Configure `VECTORDESK_CORS_ORIGINS` and `VECTORDESK_ALLOWED_ORIGINS` to your exact client origin(s) if calling from browser apps.
4. Set `BLOB_READ_WRITE_TOKEN` for >128 KB CAD artifact uploads (`AutoCAD DXF`, `STL`, `SVG`, `CSV`).
5. For multi-instance high-volume API traffic, replace the in-memory `SlidingWindowRateLimiter` with a distributed store (e.g., Upstash Redis).
