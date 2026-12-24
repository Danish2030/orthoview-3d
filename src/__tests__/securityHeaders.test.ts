import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

interface VercelHeader {
  key: string;
  value: string;
}

interface VercelConfig {
  framework?: string;
  rewrites?: Array<{
    source: string;
    destination: string;
  }>;
  headers?: Array<{
    source: string;
    headers: VercelHeader[];
  }>;
}

describe('vercel.json security headers & index.html CSP compatibility', () => {
  const rootDir = process.cwd();
  const vercelRaw = fs.readFileSync(path.join(rootDir, 'vercel.json'), 'utf8');
  const vercel = JSON.parse(vercelRaw) as VercelConfig;
  const globalHeaders = vercel.headers?.find((rule) => rule.source === '/(.*)')?.headers ?? [];
  const headerMap = new Map(globalHeaders.map((h) => [h.key, h.value]));

  it('defines strict CSP and standard browser hardening headers', () => {
    const csp = headerMap.get('Content-Security-Policy') ?? '';
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("script-src 'self' 'wasm-unsafe-eval'");
    expect(csp).not.toContain("'unsafe-eval'");
    expect(csp).toContain("style-src 'self' 'unsafe-inline'");
    expect(csp).not.toContain('fonts.googleapis.com');
    expect(csp).toContain("font-src 'self' data:");
    expect(csp).not.toContain('fonts.gstatic.com');
    expect(csp).toContain("img-src 'self' data: blob:");
    expect(csp).toContain("worker-src 'self' blob:");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("base-uri 'self'");
    expect(csp).toContain("frame-ancestors 'none'");

    expect(headerMap.get('X-Content-Type-Options')).toBe('nosniff');
    expect(headerMap.get('Referrer-Policy')).toBe('strict-origin-when-cross-origin');
    expect(headerMap.get('Permissions-Policy')).toBe('camera=(), microphone=(), geolocation=()');
    expect(headerMap.get('X-Frame-Options')).toBe('DENY');
  });

  it('hardens /api/(.*) headers without rewriting API routes to index.html', () => {
    const apiHeaders = vercel.headers?.find((rule) => rule.source === '/api/(.*)')?.headers ?? [];
    const apiMap = new Map(apiHeaders.map((h) => [h.key, h.value]));
    expect(apiMap.get('Content-Security-Policy')).toBe(
      "default-src 'none'; frame-ancestors 'none'"
    );
    expect(apiMap.get('X-Content-Type-Options')).toBe('nosniff');
    expect(apiMap.get('X-Frame-Options')).toBe('DENY');
    expect(apiMap.get('Referrer-Policy')).toBe('no-referrer');
    expect(apiMap.get('Cache-Control')).toBe('no-store');

    const catchAllRewrite = (vercel.rewrites ?? []).find(
      (r) => r.source === '/(.*)' || r.source.startsWith('/api')
    );
    expect(catchAllRewrite).toBeUndefined();
  });

  it('keeps index.html free of inline <script> blocks and external Google Fonts CDN links', () => {
    const indexHtml = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
    const inlineScripts = indexHtml.match(/<script(?![^>]*\bsrc=)[^>]*>/gi);
    expect(inlineScripts).toBeNull();
    expect(indexHtml).not.toContain('fonts.googleapis.com');
    expect(indexHtml).not.toContain('fonts.gstatic.com');
  });
});
