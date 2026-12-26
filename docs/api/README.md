# VectorDesk Headless CAD API & MCP Server (v1)

Deterministic REST API (`v1`), OpenAPI 3.1 specification, and stateless Streamable HTTP MCP server backed directly by VectorDesk's headless Node.js CAD/BIM engine (`src/engine/`).

---

## Environment Variables

| Variable                        | Required      | Default                                 | Description                                                                                                                  |
| ------------------------------- | ------------- | --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `VECTORDESK_API_KEYS`           | Prod required | _(unset)_                               | Comma-separated secret API keys (`Authorization: Bearer <key>` or `X-API-Key`). Fails closed (`503`) if unset in production. |
| `VECTORDESK_ALLOW_ANON`         | No            | `0`                                     | Set to `1` in local development to permit unauthenticated API/MCP calls when `VECTORDESK_API_KEYS` is unset.                 |
| `VECTORDESK_RATE_LIMIT_PER_MIN` | No            | `60`                                    | Sliding-window request limit per API key (or IP in anonymous mode).                                                          |
| `VECTORDESK_CORS_ORIGINS`       | No            | `*`                                     | Allowed `Origin` list (comma-separated) or `*`.                                                                              |
| `BLOB_READ_WRITE_TOKEN`         | Recommended   | _(unset)_                               | Vercel Blob RW token for artifact storage URLs. Without it, files `<= 128 KB` return `data:` URLs (`inline-fallback`).       |
| `VECTORDESK_PUBLIC_URL`         | No            | `https://orthoview-3d-sepia.vercel.app` | Base URL used when generating shareable `#project=...` interactive 3D viewer links.                                          |

---

## Hard Limits

- Max request body: `256 KB` (`413 PAYLOAD_TOO_LARGE`)
- Storeys (`numFloors`, `proposedFloors`): `1..20`
- Rooms per floor: `1..100`
- Openings (doors + windows) per project: `<= 400`
- Polygon vertices per room: `<= 64`
- Plot dimensions (`plotWidthMm`, `plotDepthMm`): `1000..500000` mm

> **Mandatory Engineering Notice:** All Pro area, FAR, setback, concrete, steel, and BOQ outputs carry `"Estimate only. Verify against local rules and a qualified professional."`

---

## Endpoints Overview

| Method & Path                 | Auth      | Purpose                                                                                        |
| ----------------------------- | --------- | ---------------------------------------------------------------------------------------------- |
| `GET /api/v1/health`          | Public    | Liveness, storage mode (`vercel-blob` \| `inline-fallback`), auth status                       |
| `GET /api/v1/openapi`         | Public    | OpenAPI `3.1.0` JSON specification                                                             |
| `GET\|POST /api/v1/schema`    | Protected | Zod-generated JSON Schemas, unit conventions, limits                                           |
| `GET /api/v1/presets`         | Protected | List Pro & Academic presets (`?stream=pro\|academic&includePayload=true`, or `?id=2bhk-villa`) |
| `POST /api/v1/academic/parse` | Protected | Parse B.Tech Engineering Graphics problem text into parameters                                 |
| `POST /api/v1/academic/draw`  | Protected | Generate A3 orthographic SVG / DXF R12 / STL + projected bounds                                |
| `POST /api/v1/pro/validate`   | Protected | Validate/sanitize Pro plan, compute metrics/BOQ, emit `suggestedFix` diagnostics               |
| `POST /api/v1/pro/export`     | Protected | Export DXF/SVG/CSV/STL pack + BOQ summary + shareable `#project=` 3D viewer URL                |
| `GET\|POST\|DELETE /api/mcp`  | Protected | Stateless Streamable HTTP MCP server exposing all 6 tools                                      |

---

## `curl` Examples

Replace `BASE_URL` (e.g. `https://orthoview-3d-sepia.vercel.app`) and `API_KEY`.

### 1. Health & Schema

```bash
curl -sS "$BASE_URL/api/v1/health"
curl -sS -H "Authorization: Bearer $API_KEY" "$BASE_URL/api/v1/presets?stream=pro&includePayload=true"
```

### 2. Academic Parse & Draw

```bash
curl -sS -X POST "$BASE_URL/api/v1/academic/parse" \
  -H "Authorization: Bearer $API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"question":"A hexagonal pyramid of base 50mm and height 60mm rests on a corner inclined 45 degrees to HP and 40 degrees to VP."}'

curl -sS -X POST "$BASE_URL/api/v1/academic/draw" \
  -H "Authorization: Bearer $API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"solidType":"l-block","formats":["svg","dxf"]}'
```

### 3. Pro Validate & Export (Self-Healing Flow)

```bash
# Validate minimal / custom plan (returns metrics, BOQ, and suggestedFix hints on errors)
curl -sS -X POST "$BASE_URL/api/v1/pro/validate" \
  -H "Authorization: Bearer $API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"project":{"name":"Compact Demo","sitePlot":{"plotWidthMm":12000,"plotDepthMm":15000,"setbackFrontMm":3000},"rooms":[{"name":"Living","x":0,"y":0,"width":4500,"depth":4000}]}}'

# Export CAD pack + clickable 3D #project= viewer link
curl -sS -X POST "$BASE_URL/api/v1/pro/export" \
  -H "Authorization: Bearer $API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"project":{"name":"Compact Demo","sitePlot":{"plotWidthMm":12000,"plotDepthMm":15000,"setbackFrontMm":3000},"rooms":[{"name":"Living","x":0,"y":0,"width":4500,"depth":4000}]},"formats":["dxf","svg","csv"]}'
```

### 4. Stateless MCP (`tools/list` & `tools/call`)

> Note: Streamable HTTP MCP requires `Accept: application/json, text/event-stream`.

```bash
curl -sS -X POST "$BASE_URL/api/mcp" \
  -H "Authorization: Bearer $API_KEY" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

---

## MCP Client Configuration (Cursor / Claude / VS Code)

```json
{
  "mcpServers": {
    "vectordesk": {
      "url": "https://orthoview-3d-sepia.vercel.app/api/mcp",
      "headers": {
        "Authorization": "Bearer YOUR_VECTORDESK_API_KEY"
      }
    }
  }
}
```
