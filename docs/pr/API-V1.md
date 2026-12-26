# VectorDesk — Headless CAD Engine, REST API (v1) & Stateless MCP Server

**Branch:** `feat/vectordesk-api-v1`
**Base:** `phase-cd-stage-8` (`49b18b4`) — _Note: PR #20 (`phase-cd-stage-8` -> `main`) has all CI checks green and is awaiting maintainer merge; retarget this PR to `main` after PR #20 merges._
**Compare URL (vs `phase-cd-stage-8`):** `https://github.com/Danish2030/orthoview-3d/compare/phase-cd-stage-8...feat/vectordesk-api-v1?expand=1`

---

## Summary of Changes

1. **Pure Node Headless CAD Engine (`src/engine/`):**
   - Extracted browser-only download/print/canvas helpers (`exportSheetInFormat`, `exportSheetAsPNG`, `exportProjectAsDxf`, `exportGfcSvgSheetFile`, `exportBoqAsCsv`, `printGfcSheet`) into `src/utils/browserExport.ts`, leaving `src/utils/proExport.ts` and `src/utils/exportDrawingSheet.ts` 100% DOM-free.
   - Created `src/engine/index.ts`, `src/engine/validation.ts`, `src/engine/buildingMesh.ts`, and `src/engine/hashCodec.ts` exporting deterministic Pro/Academic presets, Engineering Graphics parser, orthographic A3 SVG / R12 DXF / STL generation, unified metrics/BOQ validation with actionable `diagnostics[].suggestedFix`, Pro building export pack (`dxf`, `svg`, `csv`, `stl`), and native `CompressionStream('deflate-raw')` `#project=` codec with zip-bomb decompression limits.
   - Locked the boundary with `tsconfig.api.json` (`lib: ["ES2022"]`, zero DOM) and ESLint `no-restricted-globals` / `no-restricted-imports` across `src/engine/**` and transitive pure modules.

2. **Shared API Core, Guardrails & Storage (`src/api/`):**
   - Added `zod@^4.6.7` and `@modelcontextprotocol/sdk@^1.32.3` (zero changes to pinned `three` r160, `react` 18, or `lucide-react`).
   - Implemented timing-safe SHA-256 `VECTORDESK_API_KEYS` auth (`401` invalid/missing, fail-closed `503` in production if unset, `VECTORDESK_ALLOW_ANON=1` local opt-in), `256 KB` payload cap (`413`), Zod domain caps (`1..20` floors, `1..100` rooms/floor, `0..400` openings, `<= 64` polygon vertices, `1000..500000` mm plot), sliding-window rate limiter (`429` + `Retry-After` + `X-RateLimit-*`), CORS, and `{ error: { code, message, details?, requestId } }` envelopes.
   - Added `VercelBlobArtifactStore` (`BLOB_READ_WRITE_TOKEN`) + `128 KB`-capped `InlineFallbackArtifactStore`.
   - Enforced `"Estimate only. Verify against local rules and a qualified professional."` on all Pro validation & export responses.

3. **Vercel Serverless REST API v1, OpenAPI 3.1 & Stateless MCP Server (`api/`, `vercel.json`):**
   - Added `api/v1/{health,openapi,schema,presets,academic/parse,academic/draw,pro/validate,pro/export}.ts` and `api/mcp.ts`.
   - Hardened `/api/(.*)` headers (`X-Content-Type-Options: nosniff`, `Cache-Control: no-store`, short cache on `/api/v1/openapi`) without relaxing frontend `/(.*)` strict CSP headers or rewriting `/api/*` to `/index.html`.
   - Wired lazy `#project=` decoding in `src/utils/hashRouter.ts`, `src/hooks/useProProjectState.ts`, and `src/App.tsx` so shared links open Pro Workspace directly without overwriting `localStorage`.

4. **Dependabot Hygiene (`.github/dependabot.yml`):**
   - Added ignore rules for pinned version bumps (`three`, `@types/three`, `react`, `react-dom`, `@types/react`, `@types/react-dom`, major `lucide-react`) while keeping security updates active.

---

## Bundle & Test Highlights (Measured)

- **Core Landing gzip (`dist/index.html + index.js + vendor-react + index.css`):** `94,034 B` (`94.03 kB` <= `101.55 kB` ceiling; `7.52 kB` headroom).
- **Zero API/MCP Leak in Landing:** `hashCodec` splits into a `1.17 kB` gz lazy chunk; `zod` and `@modelcontextprotocol/sdk` do not appear anywhere in `dist/`.
- **Unit & Integration Suites:** `38` files / `180` tests passing (`engineHeadless.test.ts` + `apiAndMcp.test.ts` + all existing unit & golden export suites; `86.55%` Statements / `80.53%` Branch coverage on `src/utils/**`).
- **Accessibility:** `0` Axe serious/critical violations across `140` scanned states (`tests/a11y-baseline.json` remains `0`).

---

## Maintainer Manual Finish Checklist

1. Merge PR #20 (`phase-cd-stage-8` -> `main`; all CI checks green).
2. Close open Dependabot PRs targeting pinned packages (`#6` `three-bvh-csg`, `#23` `react-dom`, `#25` dev group if unwanted) — note `#7`, `#8`, `#9` are already closed.
3. Retarget this PR (`feat/vectordesk-api-v1`) to `main`, review, and merge.
4. Configure production environment variables in Vercel Project Settings:
   - `VECTORDESK_API_KEYS` (comma-separated API keys)
   - `BLOB_READ_WRITE_TOKEN` (Vercel Blob store token for artifact URLs)
   - Optional: `VECTORDESK_RATE_LIMIT_PER_MIN`, `VECTORDESK_CORS_ORIGINS`, `VECTORDESK_PUBLIC_URL`
5. Trigger production deployment and verify with the `curl` smoke checks in `docs/api/README.md`.
