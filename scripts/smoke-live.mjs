#!/usr/bin/env node
/**
 * Live deployment verification smoke script (`npm run verify:live`).
 *
 * Defaults to checking both GitHub Pages and Vercel deployments:
 *   - https://danish2030.github.io/orthoview-3d/
 *   - https://orthoview-3d-sepia.vercel.app
 *
 * Usage:
 *   node scripts/smoke-live.mjs [url1 url2 ...] [--require-headers]
 */
import fs from 'node:fs';
import process from 'node:process';
import { chromium } from '@playwright/test';
import DxfParser from 'dxf-parser';

const DEFAULT_URLS = [
  'https://danish2030.github.io/orthoview-3d/',
  'https://orthoview-3d-sepia.vercel.app',
];

const REQUIRED_VERCEL_HEADERS = [
  'content-security-policy',
  'x-content-type-options',
  'referrer-policy',
  'permissions-policy',
  'x-frame-options',
];

const LOCAL_EDGE_WIN = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

function parseArgs(argv) {
  const urls = [];
  let requireHeadersAll = false;
  let help = false;

  for (const arg of argv) {
    if (arg === '--help' || arg === '-h') {
      help = true;
    } else if (arg === '--require-headers') {
      requireHeadersAll = true;
    } else if (arg.startsWith('-')) {
      throw new Error(`Unknown CLI flag: ${arg}`);
    } else {
      urls.push(arg);
    }
  }

  return {
    urls: urls.length > 0 ? urls : DEFAULT_URLS,
    requireHeadersAll,
    help,
  };
}

function normalizeUrl(raw) {
  const parsed = new URL(raw.trim());
  return parsed.toString();
}

function isVercelTarget(targetUrl) {
  const parsed = new URL(targetUrl);
  return parsed.hostname.endsWith('.vercel.app');
}

function parseDxfContent(rawDxf) {
  if (!rawDxf || !rawDxf.trim()) {
    throw new Error('Downloaded DXF is empty');
  }
  const parser = new DxfParser();
  const parsed = parser.parseSync(rawDxf);
  if (!parsed || !Array.isArray(parsed.entities) || parsed.entities.length === 0) {
    throw new Error('DXF parsed with 0 entities');
  }
  return parsed;
}

async function runTargetChecks(browser, rawUrl, requireHeadersAll) {
  const targetUrl = normalizeUrl(rawUrl);
  const rows = [];
  const addRow = (check, status, detail) => {
    rows.push({ target: targetUrl, check, status, detail });
  };

  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    acceptDownloads: true,
  });
  const page = await context.newPage();

  const consoleErrors = [];
  const pageErrors = [];

  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) => {
      const w = window;
      w.__vdLiveCspViolations = w.__vdLiveCspViolations || [];
      w.__vdLiveCspViolations.push(`${e.violatedDirective}: ${e.blockedURI}`);
    });
  });

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });
  page.on('pageerror', (err) => {
    pageErrors.push(err.message);
  });

  try {
    let response = null;
    try {
      response = await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 30_000 });
    } catch (err) {
      addRow('http-200', 'FAIL', err instanceof Error ? err.message : String(err));
      return rows;
    }

    const status = response ? response.status() : 0;
    if (status === 200) {
      addRow('http-200', 'PASS', `HTTP ${status}`);
    } else {
      addRow('http-200', 'FAIL', `Expected HTTP 200, got ${status}`);
    }

    // Security header verification (mandatory on *.vercel.app or when --require-headers is passed)
    if (isVercelTarget(targetUrl) || requireHeadersAll) {
      const headers = response ? await response.allHeaders() : {};
      const missing = REQUIRED_VERCEL_HEADERS.filter((h) => !headers[h] || !headers[h].trim());
      if (missing.length === 0) {
        addRow(
          'security-headers',
          'PASS',
          `All ${REQUIRED_VERCEL_HEADERS.length} required headers present`
        );
      } else {
        addRow('security-headers', 'FAIL', `Missing header(s): ${missing.join(', ')}`);
      }
    } else {
      addRow(
        'security-headers',
        'SKIPPED',
        'Non-Vercel host (GitHub Pages does not serve custom response headers)'
      );
    }

    // Landing page visible
    try {
      await page.getByRole('heading', { name: /Precision 3D/i }).waitFor({
        state: 'visible',
        timeout: 15_000,
      });
      addRow('landing-load', 'PASS', 'Landing headline rendered cleanly');
    } catch (err) {
      addRow('landing-load', 'FAIL', err instanceof Error ? err.message : String(err));
    }

    // Open Academic Studio + trigger Academic DXF export
    try {
      await page.getByRole('button', { name: /Launch Academic Studio/i }).click();
      await page.locator('canvas').first().waitFor({ state: 'visible', timeout: 15_000 });
      await page.getByRole('button', { name: /Export \/ DWG/i }).click();
      await page.getByText(/Export AutoCAD Drawing Sheet/i).waitFor({
        state: 'visible',
        timeout: 10_000,
      });

      const acadDxfBtn = page.getByRole('button', { name: /AutoCAD Native Vector CAD/i });
      await acadDxfBtn.waitFor({ state: 'visible', timeout: 10_000 });
      const [download] = await Promise.all([
        page.waitForEvent('download', { timeout: 30_000 }),
        acadDxfBtn.click(),
      ]);
      const dxfPath = await download.path();
      if (!dxfPath) {
        throw new Error('Academic DXF download path unavailable');
      }
      const rawDxf = fs.readFileSync(dxfPath, 'utf8');
      const parsed = parseDxfContent(rawDxf);
      addRow(
        'academic-studio-dxf',
        'PASS',
        `Opened 3D canvas & parsed Academic DXF (${rawDxf.length} bytes, ${parsed.entities.length} entities)`
      );

      // Dismiss Export Modal before switching to Pro Hub
      await page.keyboard.press('Escape');
      await page
        .getByText(/Export AutoCAD Drawing Sheet/i)
        .waitFor({ state: 'hidden', timeout: 5_000 })
        .catch(async () => {
          const closeBtn = page.getByRole('button', { name: /Close/i }).first();
          if (await closeBtn.isVisible().catch(() => false)) {
            await closeBtn.click();
          }
        });
    } catch (err) {
      addRow('academic-studio-dxf', 'FAIL', err instanceof Error ? err.message : String(err));
    }

    // Navigate to one Pro module (Floor Plan) + trigger Pro DXF export
    try {
      await page.evaluate(() => {
        window.location.hash = '#/pro';
      });
      await page
        .getByRole('heading', { name: /Professional Drawing & Engineering Studios/i })
        .waitFor({ state: 'visible', timeout: 15_000 });
      await page
        .getByRole('heading', { name: /Floor Plan/i })
        .first()
        .click();
      await page.locator('#pro-active-stage').waitFor({ state: 'visible', timeout: 15_000 });

      await page.getByRole('button', { name: /^Export$/i }).click();
      const proDxfBtn = page.getByRole('button', { name: /AutoCAD \.DXF/i });
      await proDxfBtn.waitFor({ state: 'visible', timeout: 10_000 });
      const [proDownload] = await Promise.all([
        page.waitForEvent('download', { timeout: 30_000 }),
        proDxfBtn.click(),
      ]);
      const proDxfPath = await proDownload.path();
      if (!proDxfPath) {
        throw new Error('Pro DXF download path unavailable');
      }
      const rawProDxf = fs.readFileSync(proDxfPath, 'utf8');
      const parsedPro = parseDxfContent(rawProDxf);
      addRow(
        'pro-module-dxf',
        'PASS',
        `Opened Pro Floor Plan & parsed Pro DXF (${rawProDxf.length} bytes, ${parsedPro.entities.length} entities)`
      );
    } catch (err) {
      addRow('pro-module-dxf', 'FAIL', err instanceof Error ? err.message : String(err));
    }

    // Evaluate collected browser runtime errors & CSP violations
    const cspViolations = await page
      .evaluate(() => window.__vdLiveCspViolations || [])
      .catch(() => []);

    if (consoleErrors.length === 0 && pageErrors.length === 0 && cspViolations.length === 0) {
      addRow('runtime-and-csp', 'PASS', '0 console errors, 0 page errors, 0 CSP violations');
    } else {
      const details = [
        ...consoleErrors.map((e) => `console.error: ${e}`),
        ...pageErrors.map((e) => `pageerror: ${e}`),
        ...cspViolations.map((e) => `CSP: ${e}`),
      ].join(' | ');
      addRow('runtime-and-csp', 'FAIL', details);
    }
  } finally {
    await context.close();
  }

  return rows;
}

function printSummaryTable(allRows) {
  const targetW = Math.max(20, ...allRows.map((r) => r.target.length + 2));
  const checkW = 21;
  const stW = 9;

  console.log('\n=== VectorDesk verify:live Summary ===');
  console.log(
    `${'Target'.padEnd(targetW)} ${'Check'.padEnd(checkW)} ${'Status'.padEnd(stW)} Details`
  );
  console.log(`${'-'.repeat(targetW)} ${'-'.repeat(checkW)} ${'-'.repeat(stW)} ${'-'.repeat(48)}`);
  for (const row of allRows) {
    console.log(
      `${row.target.padEnd(targetW)} ${row.check.padEnd(checkW)} ${row.status.padEnd(stW)} ${row.detail}`
    );
  }

  const pass = allRows.filter((r) => r.status === 'PASS').length;
  const fail = allRows.filter((r) => r.status === 'FAIL').length;
  const skipped = allRows.filter((r) => r.status === 'SKIPPED').length;
  console.log(`\nTotals: ${pass} PASS | ${fail} FAIL | ${skipped} SKIPPED\n`);
  return fail;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log(
      [
        'Usage: node scripts/smoke-live.mjs [url1 url2 ...] [--require-headers]',
        '',
        `Default URLs: ${DEFAULT_URLS.join(', ')}`,
      ].join('\n')
    );
    return;
  }

  const useEdge = !process.env.CI && fs.existsSync(LOCAL_EDGE_WIN);
  const browser = await chromium.launch({
    headless: true,
    ...(useEdge ? { executablePath: LOCAL_EDGE_WIN } : {}),
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl'],
  });

  const allRows = [];
  try {
    for (const url of opts.urls) {
      const targetRows = await runTargetChecks(browser, url, opts.requireHeadersAll);
      allRows.push(...targetRows);
    }
  } finally {
    await browser.close();
  }

  const failCount = printSummaryTable(allRows);
  if (failCount > 0) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(`[verify:live] Fatal error: ${err instanceof Error ? err.message : String(err)}`);
  process.exitCode = 1;
});
