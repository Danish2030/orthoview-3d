#!/usr/bin/env node
/**
 * Generates a Playwright visual review pack (44 PNG screenshots + HTML contact sheet)
 * across Landing, Academic Dashboard & Studio, Pro Dashboard, and all 7 Pro modules
 * in both `blueprint` (dark) and `paper` (light) themes at `390x844` and `1440x900`.
 *
 * Output (gitignored):
 *   reports/screenshots/index.html
 *   reports/screenshots/images/<viewport>__<theme>__<surface>.png
 *
 * Usage:
 *   node scripts/screenshot-pack.mjs
 */
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import process from 'node:process';
import { chromium } from '@playwright/test';

const REPO_ROOT = process.cwd();
const OUT_DIR = path.join(REPO_ROOT, 'reports', 'screenshots');
const IMAGES_DIR = path.join(OUT_DIR, 'images');
const IS_WIN = process.platform === 'win32';
const NPM_BIN = IS_WIN ? 'npm.cmd' : 'npm';
const LOCAL_EDGE_WIN = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

const SURFACES = [
  { name: 'landing', label: 'Landing Page', hash: '#/' },
  { name: 'academic-dashboard', label: 'Academic Dashboard', hash: '#/dashboard' },
  { name: 'academic-studio', label: 'Academic CAD Studio', hash: '#/studio' },
  { name: 'pro-dashboard', label: 'Pro Builders Hub', hash: '#/pro' },
  { name: 'pro-floor-plan', label: 'Pro: Floor Plan', hash: '#/pro/floor-plan' },
  { name: 'pro-column-grid', label: 'Pro: Column & Footing Grid', hash: '#/pro/column-grid' },
  { name: 'pro-staircase', label: 'Pro: Staircase & Railing', hash: '#/pro/staircase' },
  {
    name: 'pro-elevation-section',
    label: 'Pro: Elevation & Section',
    hash: '#/pro/elevation-section',
  },
  { name: 'pro-mep-overlay', label: 'Pro: MEP & Services Overlay', hash: '#/pro/mep-overlay' },
  { name: 'pro-site-far', label: 'Pro: Site & FAR Compliance', hash: '#/pro/site-far' },
  { name: 'pro-boq-schedule', label: 'Pro: BOQ & Joinery Schedule', hash: '#/pro/boq-schedule' },
];

const THEMES = [
  { id: 'blueprint', label: 'Blueprint (Dark)' },
  { id: 'paper', label: 'Paper (Light)' },
];

const VIEWPORTS = [
  { id: 'desktop-1440', label: 'Desktop 1440×900', width: 1440, height: 900 },
  { id: 'mobile-390', label: 'Mobile 390×844', width: 390, height: 844 },
];

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      if (!addr || typeof addr === 'string') {
        srv.close(() => reject(new Error('Failed to bind ephemeral preview port')));
        return;
      }
      const { port } = addr;
      srv.close(() => resolve(port));
    });
  });
}

async function waitForHttpOk(url, timeoutMs = 30_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry until vite preview starts
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for preview server at ${url}`);
}

function runNpmBuildIfNeeded() {
  const distIndex = path.join(REPO_ROOT, 'dist', 'index.html');
  if (fs.existsSync(distIndex)) return;
  console.log('[screenshot-pack] dist/index.html missing — running npm run build...');
  if (IS_WIN) {
    execFileSync(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', NPM_BIN, 'run', 'build'], {
      cwd: REPO_ROOT,
      stdio: 'inherit',
    });
  } else {
    execFileSync(NPM_BIN, ['run', 'build'], { cwd: REPO_ROOT, stdio: 'inherit' });
  }
}

function launchPreviewServer(port) {
  const previewArgs = [
    'run',
    'preview',
    '--',
    '--port',
    String(port),
    '--host',
    '127.0.0.1',
    '--strictPort',
  ];
  const bin = IS_WIN ? process.env.ComSpec || 'cmd.exe' : NPM_BIN;
  const args = IS_WIN ? ['/d', '/s', '/c', NPM_BIN, ...previewArgs] : previewArgs;

  return spawn(bin, args, {
    cwd: REPO_ROOT,
    shell: false,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

function renderContactSheetHtml({ generatedAt, records, runtimeErrors }) {
  const sectionsHtml = VIEWPORTS.map((vp) => {
    const cardsHtml = SURFACES.map((surface) => {
      const imgsHtml = THEMES.map((theme) => {
        const rec = records.find(
          (r) => r.viewport === vp.id && r.surface === surface.name && r.theme === theme.id
        );
        if (!rec) return '';
        return `
          <figure class="shot-card">
            <figcaption>${escapeHtml(theme.label)} — <code>${escapeHtml(rec.relPath)}</code></figcaption>
            <a href="${escapeHtml(rec.relPath)}" target="_blank" rel="noopener">
              <img src="${escapeHtml(rec.relPath)}" alt="${escapeHtml(`${surface.label} (${vp.label}, ${theme.label})`)}" loading="lazy" />
            </a>
          </figure>`;
      }).join('\n');

      return `
        <article class="surface-row">
          <h3>${escapeHtml(surface.label)} <span class="hash">${escapeHtml(surface.hash)}</span></h3>
          <div class="theme-grid">
            ${imgsHtml}
          </div>
        </article>`;
    }).join('\n');

    return `
      <section class="viewport-section">
        <h2>${escapeHtml(vp.label)} (${vp.width}×${vp.height})</h2>
        ${cardsHtml}
      </section>`;
  }).join('\n');

  const errNote =
    runtimeErrors.length === 0
      ? '<span class="badge ok">0 console/page errors during capture</span>'
      : `<span class="badge warn">${runtimeErrors.length} runtime error(s) observed</span>`;

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>VectorDesk Visual Review Contact Sheet</title>
  <style>
    :root { color-scheme: dark; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 24px;
      font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
      background: #0b1120;
      color: #e2e8f0;
      line-height: 1.5;
    }
    header {
      max-width: 1560px;
      margin: 0 auto 28px;
      padding: 18px 22px;
      border: 1px solid #1e293b;
      border-radius: 12px;
      background: #0f172a;
    }
    h1 { margin: 0 0 6px; font-size: 1.4rem; }
    .meta { display: flex; flex-wrap: wrap; gap: 14px; font-size: 0.9rem; color: #94a3b8; }
    .badge { padding: 2px 10px; border-radius: 999px; font-weight: 600; font-size: 0.8rem; }
    .badge.ok { background: #064e3b; color: #a7f3d0; }
    .badge.warn { background: #7f1d1d; color: #fecaca; }
    .viewport-section { max-width: 1560px; margin: 0 auto 36px; }
    .viewport-section > h2 {
      padding-bottom: 8px;
      border-bottom: 1px solid #334155;
      color: #38bdf8;
      font-size: 1.15rem;
    }
    .surface-row {
      margin: 18px 0 26px;
      padding: 16px;
      border: 1px solid #1e293b;
      border-radius: 10px;
      background: #111827;
    }
    .surface-row h3 { margin: 0 0 12px; font-size: 1rem; color: #f8fafc; }
    .hash { font-family: ui-monospace, monospace; font-size: 0.8rem; color: #64748b; margin-left: 8px; }
    .theme-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(360px, 1fr));
      gap: 16px;
      align-items: start;
    }
    .shot-card {
      margin: 0;
      border: 1px solid #334155;
      border-radius: 8px;
      overflow: hidden;
      background: #020617;
    }
    .shot-card figcaption {
      padding: 8px 12px;
      font-size: 0.82rem;
      color: #cbd5e1;
      border-bottom: 1px solid #1e293b;
    }
    .shot-card img { display: block; width: 100%; height: auto; }
  </style>
</head>
<body>
  <header>
    <h1>VectorDesk Visual Review Pack (${records.length} Screenshots)</h1>
    <div class="meta">
      <span>Generated: ${escapeHtml(generatedAt)}</span>
      <span>Surfaces: ${SURFACES.length} × 2 themes (blueprint/paper) × 2 viewports (1440×900 & 390×844)</span>
      ${errNote}
    </div>
  </header>
  ${sectionsHtml}
</body>
</html>
`;
}

async function main() {
  runNpmBuildIfNeeded();

  fs.rmSync(IMAGES_DIR, { recursive: true, force: true });
  fs.mkdirSync(IMAGES_DIR, { recursive: true });

  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}/orthoview-3d/`;
  const server = launchPreviewServer(port);

  const useEdge = !process.env.CI && fs.existsSync(LOCAL_EDGE_WIN);
  let browser;
  const records = [];
  const runtimeErrors = [];

  try {
    await waitForHttpOk(baseUrl);
    browser = await chromium.launch({
      headless: true,
      ...(useEdge ? { executablePath: LOCAL_EDGE_WIN } : {}),
      args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl'],
    });

    for (const vp of VIEWPORTS) {
      for (const theme of THEMES) {
        const context = await browser.newContext({
          viewport: { width: vp.width, height: vp.height },
          deviceScaleFactor: 1,
        });
        const page = await context.newPage();

        await page.addInitScript(
          ({ t }) => {
            window.localStorage.setItem('orthoview-theme', t);
            window.localStorage.setItem('orthoview-accent', 'cyan');
            window.localStorage.setItem(
              'orthoview-user',
              JSON.stringify({
                name: 'Alex Morgan',
                email: '',
                branch: 'Demo Profile',
                initials: 'AM',
                isDemo: true,
              })
            );
          },
          { t: theme.id }
        );

        page.on('pageerror', (err) => {
          runtimeErrors.push(`${vp.id}/${theme.id}: ${err.message}`);
        });

        await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });

        for (const surface of SURFACES) {
          await page.evaluate((h) => {
            window.location.hash = h;
          }, surface.hash);

          await page.waitForFunction(
            () => {
              const bodyText = document.body.innerText;
              if (
                bodyText.includes('Loading Pro Builders Hub') ||
                bodyText.includes('Loading Pro CAD Workspace') ||
                bodyText.includes('Loading CAD Studio') ||
                bodyText.includes('Loading Dashboard')
              ) {
                return false;
              }
              const animated = Array.from(document.querySelectorAll('.animate-view-enter'));
              return animated.every(
                (el) => Number.parseFloat(window.getComputedStyle(el).opacity || '1') >= 0.99
              );
            },
            { timeout: 15_000 }
          );
          await page.waitForTimeout(300);

          const fileName = `${vp.id}__${theme.id}__${surface.name}.png`;
          const outPath = path.join(IMAGES_DIR, fileName);
          await page.screenshot({ path: outPath, fullPage: true });

          records.push({
            viewport: vp.id,
            theme: theme.id,
            surface: surface.name,
            relPath: `images/${fileName}`,
          });
        }

        await context.close();
      }
    }

    const html = renderContactSheetHtml({
      generatedAt: new Date().toISOString(),
      records,
      runtimeErrors,
    });
    fs.writeFileSync(path.join(OUT_DIR, 'index.html'), html, 'utf8');

    console.log(
      `[screenshot-pack] Captured ${records.length} PNG screenshots and generated reports/screenshots/index.html (${runtimeErrors.length} page errors).`
    );
    if (runtimeErrors.length > 0) {
      console.error('[screenshot-pack] Runtime errors:\n' + runtimeErrors.join('\n'));
      process.exitCode = 1;
    }
  } finally {
    if (browser) await browser.close();
    if (server && !server.killed) {
      if (IS_WIN && server.pid) {
        try {
          execFileSync('taskkill', ['/pid', String(server.pid), '/T', '/F'], {
            stdio: 'ignore',
          });
        } catch {
          server.kill();
        }
      } else {
        server.kill('SIGTERM');
      }
    }
  }
}

main().catch((err) => {
  console.error(`[screenshot-pack] Failed: ${err instanceof Error ? err.message : String(err)}`);
  process.exitCode = 1;
});
