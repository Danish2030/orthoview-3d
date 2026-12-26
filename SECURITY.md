# Security Policy

## Architecture & Data Privacy

**VectorDesk** consists of two cleanly separated surfaces:

1. **Browser-Native CAD Studio (Default Client Mode):**
   - Drawings, preferences, title-block metadata, workspace gallery entries, and project backups stay in your browser's `localStorage` under `vectordesk-*` and `orthoview-*` keys.
   - No telemetry, account credentials, or CAD project files are transmitted to external servers when using the browser app.
   - The local studio sign-in modal stores a convenience workspace profile locally in `localStorage` and does not provide cloud accounts or remote authentication.
   - Opening a shared `#project=...` link decodes the payload in-memory into an isolated preview (`shared-preview-...`) without overwriting your saved `vectordesk-pro-project` or `vectordesk-pro-gallery` data unless you take explicit save/switch actions. `#project=` tokens are redacted from captured diagnostics reports.
   - Strict frontend Content Security Policy and framing protections (`Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`) are enforced in `vercel.json`.

2. **Serverless REST API (`api/v1/*`) & Stateless MCP Server (`api/mcp`):**
   - Protected routes enforce `VECTORDESK_API_KEYS` (keyed HMAC-SHA256 + `crypto.timingSafeEqual`) and fail closed (`503`) in production if unconfigured (`VECTORDESK_ALLOW_ANON` is blocked in production).
   - Requests are bounded pre-parse at `256 KB` (`413`), JSON depth `<= 32` (`400`), strict Zod domain bounds, and sliding-window rate limiting (`429`).
   - `/api/mcp` enforces `Origin` allowlists (`403`), `Host` syntax checks (`400`/`403`), `Content-Type: application/json` on `POST` (`415`), and single JSON-RPC 2.0 envelopes (`400`).
   - Uploaded CAD artifacts restrict MIME types strictly to `{ application/dxf, image/svg+xml, text/csv; charset=utf-8, model/stl }`, randomize Blob prefixes, and attach `x-content-disposition: attachment`.
   - See [`docs/security/API-SECURITY.md`](docs/security/API-SECURITY.md) for deployment controls and [`docs/security/AUDIT-V1.md`](docs/security/AUDIT-V1.md) for the security audit record.

## Supported Versions

Only the latest release on the `main` branch (and stacked feature/security branches awaiting merge into `main`) receives active fixes and security updates.

## Reporting a Vulnerability

If you discover a security vulnerability (for example SVG/HTML/DXF/CSV injection, API auth/rate-limit bypass, MCP CSRF/DNS rebinding, unsafe CSP behavior, or vulnerable dependencies):

1. **Do not** disclose exploit details publicly in a public issue before maintainers can review it.
2. Use GitHub's **Private Vulnerability Reporting** ("Security -> Advisories -> New draft security advisory") on `Danish2030/orthoview-3d` if enabled, or open a minimal issue asking for a private contact channel.
3. Include reproduction steps, affected surface (Web app / Headless engine / API / MCP), browser or Node version, and potential impact.

We aim to acknowledge reports within 72 hours and ship a verified patch promptly.
