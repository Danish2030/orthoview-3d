# VectorDesk API & Headless Engine v1 — Architecture Decisions

## 1. Pure Node Engine Boundary (`src/engine/`)

- Extracted browser-only download/print/canvas helpers (`triggerBlobDownload`, `triggerTextDownload`, `window.open`, `document.querySelector('#pro-active-stage svg')`) from `src/utils/proExport.ts` and `src/utils/exportDrawingSheet.ts` into `src/utils/browserExport.ts`.
- Created `src/engine/` as the single headless facade shared by both browser exports (where golden snapshots remain unchanged) and Node.js REST/MCP servers.
- Locked the boundary with:
  1. `tsconfig.api.json` compiling `src/engine/**`, `src/api/**`, and `api/**` with `lib: ["ES2022"]` (zero DOM types).
  2. ESLint `no-restricted-globals` (`window`, `document`, `localStorage`, `sessionStorage`) and `no-restricted-imports` (`react`, `react-dom`, UI components, browser wrappers) across `src/engine/**` and its transitive pure engine modules.

## 2. Fail-Closed Auth, Rate Limiting & Validation (`src/api/security.ts`, `src/api/schemas.ts`)

- **Timing-safe Auth:** Compares SHA-256 digests via `crypto.timingSafeEqual` against comma-separated keys in `VECTORDESK_API_KEYS` (avoiding key-length side channels). Production fails closed with `503 AUTH_NOT_CONFIGURED` when keys are unset unless `VECTORDESK_ALLOW_ANON=1` (local dev) or `NODE_ENV === 'test'`.
- **Rate Limiter Tradeoff:** Implemented an in-memory `SlidingWindowRateLimiter` (default `60 req/min` per API key hash or IP in anonymous mode). Because serverless instances scale horizontally with separate memory spaces, production multi-instance enforcement should swap this adapter cleanly for a shared store (e.g., Upstash Redis).
- **Two-Layer Validation:**
  - Structural & DoS caps live in Zod (`256 KB` body cap -> `413`; `1..20` storeys, `1..100` rooms/floor, `0..400` openings/project, `<= 64` polygon vertices/room, `1000..500000` mm plot -> `400`).
  - Domain engineering checks (`NEGATIVE_SETBACK`, `ROOM_EXCEEDS_PLOT`, `ZERO_BUILDABLE_ENVELOPE`, `FAR_EXCEEDED`, etc.) run in `validateAndMeasureProject` before `sanitizeProProject` clamps fields silently, returning actionable `suggestedFix` strings for AI self-healing (`200` on `/api/v1/pro/validate`, `422` on `/api/v1/pro/export`, `isError: true` in MCP).

## 3. Artifact Delivery (`src/api/artifactStore.ts`)

- Never dumps unbounded raw CAD files into LLM responses by default.
- Uses Vercel Blob REST PUT (`vectordesk-api-exports/` prefix) automatically when `BLOB_READ_WRITE_TOKEN` is configured.
- Falls back cleanly to `InlineFallbackArtifactStore` (`data:<mime>;base64,...`) when `BLOB_READ_WRITE_TOKEN` is absent or `delivery: "inline"`, omitting files over `128 KB` with a clear configuration warning.

## 4. Stateless MCP Transport (`api/mcp.ts`, `src/api/mcpServer.ts`)

- Uses `@modelcontextprotocol/sdk`'s `StreamableHTTPServerTransport` in stateless mode (`sessionIdGenerator: undefined, enableJsonResponse: true`) creating a fresh `McpServer` + transport per request so concurrent Vercel function invocations remain completely isolated.
- Note per MCP Streamable HTTP specification: `POST /api/mcp` clients must send `Accept: application/json, text/event-stream`.

## 5. Shareable `#project=` Links (`src/engine/hashCodec.ts`, `src/App.tsx`)

- Uses native `CompressionStream('deflate-raw')` / `DecompressionStream('deflate-raw')` (`v1z.` token prefix, plus `v1u.` fallback) with canonical sorted JSON serialization, `64 KB` hash limit, and `256 KB` bounded streaming decompression to block zip-bomb OOMs without adding runtime npm compression dependencies or touching `node:zlib`.
- `App.tsx` lazy-loads `src/engine/hashCodec.ts` (`~1.17 kB` gzip) ONLY when `#project=` is present in the URL hash (adding zero weight to landing) and pauses `useProProjectState` browser autosave during shared link preview so saved localStorage projects are never overwritten silently.

## 6. Deferred & Untouched Items

- `phase-cd-stage-9` (`b5425ad` / `720996a`) and AAA Stages 9–13 remain frozen/deferred and completely untouched.
- Pinned dependencies (`three` r160, `react` 18, `lucide-react` 0.344.0) remain unchanged; `.github/dependabot.yml` queues ignore rules for version bumps while keeping security alerts enabled.
- GitHub PR merges requiring write access (Stage 8 PR `#20`, Dependabot closures `#6`, `#23`, `#25`) are documented for maintainer execution because no GitHub token/CLI credentials exist in this autonomous environment.
