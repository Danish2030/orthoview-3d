# VectorDesk — Security Audit, Patching & Hardening (`security/hardening-v1`)

**Branch:** `security/hardening-v1`  
**Base:** `feat/vectordesk-api-v1` (`1003a5e`) — _Note: stacked atop `feat/vectordesk-api-v1`; retarget PRs sequentially (`phase-cd-stage-8` -> `main`, `feat/vectordesk-api-v1` -> `main`, `security/hardening-v1` -> `main`) as each upstream PR merges._  
**Compare URL (vs `feat/vectordesk-api-v1`):** `https://github.com/Danish2030/orthoview-3d/compare/feat/vectordesk-api-v1...security/hardening-v1?expand=1`  
**Rollup Compare URL (vs `main` @ `faefcf1`):** `https://github.com/Danish2030/orthoview-3d/compare/main...security/hardening-v1?expand=1`

---

## Summary of Security Hardening

1. **Auth, Production Fail-Closed & Error Redaction (`8e6069d`):**
   - Replaced bare digest comparisons with per-process keyed HMAC-SHA256 + `crypto.timingSafeEqual` so mismatched-length or non-ASCII API keys never leak lengths or throw `RangeError`.
   - Blocked `VECTORDESK_ALLOW_ANON=1` and `NODE_ENV=test` anonymous bypasses whenever `VERCEL_ENV === 'production'` or `NODE_ENV === 'production'` (`503 AUTH_NOT_CONFIGURED`). Empty/whitespace-only `VECTORDESK_API_KEYS` always fails closed.
   - Redacted internal `500` error details, env var names, and upstream Vercel Blob HTTP response bodies; validated inbound `X-Request-Id` (`^[a-zA-Z0-9_-]{1,64}$`) and removed `appVersion` (`npm_package_version`) from `/api/v1/health`.

2. **MCP Origin/Host/CSRF Protection, CORS & Security Headers (`a989cad`):**
   - Enforced `validateHostHeader`, `validateMcpOrigin` (`VECTORDESK_ALLOWED_ORIGINS` / `VECTORDESK_CORS_ORIGINS` / `VECTORDESK_PUBLIC_URL`, `403 ORIGIN_NOT_ALLOWED`), `Content-Type: application/json` (`415`) on `POST` requests, and single JSON-RPC 2.0 envelope checks rejecting batch arrays (`400 INVALID_JSONRPC_BATCH`) on `/api/mcp`.
   - Scoped `Access-Control-Allow-Methods` per endpoint, banned reflected unapproved CORS origins (`Vary: Origin`), and verified zero wildcard-with-credentials exposure.
   - Added strict `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `X-Content-Type-Options: nosniff`, and `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'` across `src/api/httpAdapter.ts` and `vercel.json`.

3. **Anti-DoS, Prototype Pollution Immunity & Rate-Limit Hardening (`411e900`, `1735ba8`):**
   - Added `src/core/jsonSafety.ts` (`MAX_JSON_DEPTH = 32`, recursive stripping of `__proto__`, `constructor`, `prototype`) wired into pre-parse size-bounded `readBoundedJsonBody` (`256 KB` streaming byte cap -> `413`), `#project=` hash decoding, and `sanitizeProProject`.
   - Tightened `.strict()` Zod request sub-schemas with coordinate bounds (`[-1e6, 1e6]` mm), total-room limits (`<= 400`), string length caps, and finite-number guarantees; capped `questionParser.ts` input length (`4,000` chars) and regex loop iterations (`50`).
   - Hardened `extractClientIp` (`x-vercel-forwarded-for` > `x-real-ip` > `socket.remoteAddress`), added per-IP throttling (`defaultAuthFailureLimiter`) against `401` key-guessing floods, and bounded `SlidingWindowRateLimiter` (`MAX_RATE_LIMIT_BUCKETS = 10_000`) with expired-entry pruning and FIFO eviction.

4. **XSS, SVG/DXF/STL/CSV Injection & Filename/URL Hardening (`4434605`):**
   - Stripped disallowed XML 1.0 C0 controls in `escapeXml`, hardened `stripUnsafeSvgMarkup` against `<foreignObject>`, `<iframe>`, `<object>`, `<embed>`, `<link>`, `<meta>`, `<base>`, `javascript:`/`data:text/html` URIs, and CSS `@import`/`expression(`, escaped `viewBox` in live SVG captures, and severed `win.opener = null` on print popups.
   - Enforced flat traversal-safe filenames (`<= 100` chars, extension enforcement in `artifactStore.ts`, `sanitizeDownloadFilename` in `src/core/download.ts`), bounded ASCII STL (`<= 80`) & R12 DXF (`<= 255`) strings, stripped C0 evasion chars before CSV formula triggers, and constrained `resolvePublicViewerUrl` to `https:` (or non-prod loopback `http:`).

5. **Hash-Link State Isolation, Diagnostics Redaction & Blob MIME Allowlist (`14de1ee`):**
   - Assigned isolated ephemeral IDs (`shared-preview-...`) and skipped `vectordesk-pro-gallery` synchronization while `sharedPreviewActive` is active (`src/App.tsx`, `ProDashboard.tsx`, `proGallery.ts`), preserving saved browser projects until explicit user action.
   - Redacted `#project=...`, `Bearer`, and `x-api-key` tokens from captured error logs and diagnostics bundles (`errorReporter.ts`).
   - Enforced a strict CAD MIME allowlist (`application/dxf`, `image/svg+xml`, `text/csv; charset=utf-8`, `model/stl`), `128-bit` CSPRNG hex Blob prefixes, and `x-content-disposition: attachment` headers inside `artifactStore.ts`.

6. **CI Least Privilege, `.gitignore` & Deep-Link Race Fix (`b434257`, `c53056b`):**
   - Scoped `.github/workflows/deploy.yml` and `.github/workflows/release.yml` top-level `permissions` to `contents: read`, elevating write scopes only on `deploy`/`release` jobs, and removed `|| npm install` fallback.
   - Added `.vercel`, `*.pem`, `*.key`, `*.p12`, `*.pfx` to `.gitignore`.
   - Eliminated a hash-sync race on initial `#/studio/<module>` navigation (`c53056b`) discovered during concurrent Playwright execution.

---

## Measured Verification & Security Artifacts

- **Audit & Policy Docs:** [`docs/security/AUDIT-V1.md`](../security/AUDIT-V1.md), [`docs/security/API-SECURITY.md`](../security/API-SECURITY.md), [`SECURITY.md`](../../SECURITY.md)
- **Regression Suites Added:** `tests/unit/securityHardening.test.ts` and `src/__tests__/securityStateIsolation.test.ts` (testing `SEC-01`..`SEC-16` adversarial scenarios alongside `apiAndMcp.test.ts`, `securityHeaders.test.ts`, `securityEscaping.test.ts`, and `exportGolden.test.ts`)
- **Production vs Dev `npm audit`:** `0` production advisories (`npm audit --omit=dev --json`); `10` dev-only advisories (`6 moderate`, `4 critical`) in pinned dev tooling (`vite@5`, `vitest@2`, `esbuild`, `tinypool`, `glob`, `minimatch`). Zero changes to pinned `three@0.160.0`, `react@18.3.1`, or `lucide-react@0.344.0`.
- **Bundle Budget (`measured`):** Core Landing `94,798 B` (`94.80 kB` <= `101.55 kB` ceiling); `0` server/API/MCP code leaks in `dist/assets/`.
- **Accessibility Baseline (`tests/a11y-baseline.json`):** Remains `0` serious/critical violations.
