# Security Policy

## Architecture & Data Privacy

**VectorDesk** is a 100% browser-native, client-side application:

- Drawings, preferences, title-block metadata, and project data remain in your browser's `localStorage` under `vectordesk-*` and `orthoview-*` keys.
- No telemetry, account credentials, or CAD project files are transmitted to external servers by default.
- The local studio sign-in modal stores a convenience workspace profile locally in `localStorage` and does not provide cryptographic authentication or cloud sync.

## Supported Versions

Only the latest release on the `main` branch receives active fixes and security updates.

## Reporting a Vulnerability

If you discover a security vulnerability (for example SVG/HTML XSS injection via imported files/text, unsafe CSP behavior, or vulnerable third-party dependencies):

1. **Do not** disclose exploit details publicly in a public issue before maintainers can review it.
2. Use GitHub's **Private Vulnerability Reporting** ("Security -> Advisories -> New draft security advisory") on `Danish2030/orthoview-3d` if enabled, or open a minimal issue asking for a private contact channel.
3. Include reproduction steps, affected browser/OS, and potential impact.

We aim to acknowledge reports within 72 hours and ship a verified patch promptly.
