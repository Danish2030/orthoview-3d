#!/usr/bin/env node
/**
 * Captures real browser-generated localStorage state from historical releases
 * (v4.1.4, v4.1.5, main@03aa5a2) using isolated temporary git worktrees and Playwright.
 *
 * Usage:
 *   node scripts/legacy/capture-legacy-storage.mjs [--tags v4.1.4,v4.1.5,03aa5a2]
 */
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { chromium } from '@playwright/test';

const REPO_ROOT = process.cwd();
const FIXTURES_DIR = path.join(REPO_ROOT, 'tests', 'fixtures', 'legacy');
const DEFAULT_TARGETS = [
  { id: 'v4.1.4', ref: 'v4.1.4', plinthTargetMm: 0, addSecondFloor: true },
  { id: 'v4.1.5', ref: 'v4.1.5', plinthTargetMm: 450, addSecondFloor: true },
  { id: '03aa5a2', ref: '03aa5a2', plinthTargetMm: 0, addSecondFloor: true },
];

const LOCAL_EDGE_WIN = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const NPM_CMD = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const NPX_CMD = process.platform === 'win32' ? 'npx.cmd' : 'npx';

function parseTargetIds() {
  const idx = process.argv.indexOf('--tags');
  if (idx === -1 || !process.argv[idx + 1]) return DEFAULT_TARGETS;
  const wanted = new Set(
    process.argv[idx + 1]
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  );
  return DEFAULT_TARGETS.filter((t) => wanted.has(t.id) || wanted.has(t.ref));
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      if (!addr || typeof addr === 'string') {
        srv.close(() => reject(new Error('Could not bind ephemeral port')));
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
      // retry until preview server listens
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`Timed out waiting for preview server at ${url}`);
}

function runSync(cmd, args, cwd) {
  if (process.platform === 'win32' && /\.(cmd|bat)$/i.test(cmd)) {
    return execFileSync(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', cmd, ...args], {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  }
  return execFileSync(cmd, args, {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

function gitRefExists(ref) {
  try {
    const sha = runSync('git', ['rev-parse', '--verify', `${ref}^{commit}`], REPO_ROOT).trim();
    return sha || null;
  } catch {
    return null;
  }
}

function sanitizeCapturedPiiKeys(storageObj) {
  const sanitized = { ...storageObj };
  if (typeof sanitized['orthoview-titleblock-meta'] === 'string') {
    try {
      const meta = JSON.parse(sanitized['orthoview-titleblock-meta']);
      sanitized['orthoview-titleblock-meta'] = JSON.stringify({
        ...meta,
        name: 'Fixture Student',
        className: 'Fixture Class',
        rollNo: '00',
        valuedBy: '',
      });
    } catch {
      delete sanitized['orthoview-titleblock-meta'];
    }
  }
  if (typeof sanitized['orthoview-user'] === 'string') {
    try {
      const u = JSON.parse(sanitized['orthoview-user']);
      delete u.email;
      sanitized['orthoview-user'] = JSON.stringify({
        ...u,
        name: 'Fixture User',
        initials: 'FU',
      });
    } catch {
      delete sanitized['orthoview-user'];
    }
  }
  return sanitized;
}

/**
 * Scans captured storage JSON for emails, phone numbers, or known personal names
 * before writing any fixture into the repository.
 */
function scanForPersonalData(storageObj) {
  const findings = [];
  const emailRe = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i;
  const bannedTokens = ['danish', 'jubily', 'rajesh'];
  const personalTokenRes = [/\bRBA\b/i, /"rollNo"\s*:\s*"28"/i];
  // Match formatted phone numbers (+XX-..., (XXX) XXX-XXXX, XXX-XXX-XXXX) while ignoring dates/IDs
  const phoneRe =
    /(?:\+\d{1,3}[\s-]\d{6,12}|\(\d{2,5}\)\s*\d{3,5}[\s-]\d{4,5}|\b\d{3}-\d{3}-\d{4}\b)/;

  const walk = (val, keyPath) => {
    if (typeof val === 'string') {
      if (emailRe.test(val)) findings.push(`Email found at ${keyPath}: ${val}`);
      if (phoneRe.test(val)) findings.push(`Phone-like number found at ${keyPath}: ${val}`);
      const lower = val.toLowerCase();
      for (const tok of bannedTokens) {
        if (lower.includes(tok)) {
          findings.push(`Personal name token "${tok}" found at ${keyPath}`);
        }
      }
      for (const re of personalTokenRes) {
        if (re.test(val)) {
          findings.push(`Personal identifier matching ${re} found at ${keyPath}`);
        }
      }
      return;
    }
    if (Array.isArray(val)) {
      val.forEach((item, idx) => walk(item, `${keyPath}[${idx}]`));
      return;
    }
    if (val && typeof val === 'object') {
      for (const [k, v] of Object.entries(val)) {
        walk(v, `${keyPath}.${k}`);
      }
    }
  };

  walk(storageObj, 'storage');
  return findings;
}

async function launchBrowser() {
  const useLocalEdge = !process.env.CI && fs.existsSync(LOCAL_EDGE_WIN);
  return chromium.launch({
    headless: true,
    ...(useLocalEdge ? { channel: 'msedge' } : {}),
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl'],
  });
}

async function driveLegacyUi(page, url, target) {
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page
    .getByRole('button', { name: /Open Pro Builders Hub|Launch Pro Hub/i })
    .first()
    .waitFor({ state: 'visible', timeout: 15_000 });

  // Neutralize any pre-populated legacy author defaults in Academic Title Block via real UI when needed
  const academicBtn = page.getByRole('button', { name: /Launch Academic Studio|3D View/i }).first();
  if (await academicBtn.isVisible().catch(() => false)) {
    await academicBtn.click();
    const exportBtn = page.getByRole('button', { name: /Export \/ DWG/i }).first();
    await exportBtn.waitFor({ state: 'visible', timeout: 15_000 });
    await exportBtn.click();
    const studentInput = page.locator('input[placeholder="Student Name"]').first();
    await studentInput.waitFor({ state: 'visible', timeout: 10_000 }).catch(() => {});
    if (await studentInput.isVisible().catch(() => false)) {
      await studentInput.fill('Fixture Student');
      await page.waitForTimeout(100);
    }
    const rollInput = page.locator('input[placeholder="Roll No."]').first();
    if (await rollInput.isVisible().catch(() => false)) {
      await rollInput.fill('00');
      await page.waitForTimeout(100);
    }
    const classInput = page.locator('input[placeholder^="S1 ME"]').first();
    if (await classInput.isVisible().catch(() => false)) {
      await classInput.fill('Fixture Class');
      await page.waitForTimeout(250);
    }
    await page.keyboard.press('Escape');
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page
      .getByRole('button', { name: /Open Pro Builders Hub|Launch Pro Hub/i })
      .first()
      .waitFor({ state: 'visible', timeout: 15_000 });
  }

  // Open Professional Stream Hub / Dashboard
  await page
    .getByRole('button', { name: /Open Pro Builders Hub|Launch Pro Hub/i })
    .first()
    .click();

  // Launch Floor Plan Studio from Pro Dashboard
  await page
    .getByRole('heading', { name: /Floor Plan/i })
    .first()
    .click();

  // 1. Apply 3BHK starter preset
  await page
    .getByRole('button', { name: /^3BHK$/i })
    .first()
    .click();

  // 2. Neutralize legacy default Client/Architect GFC metadata via real UI setup modal
  const gfcBtn = page.getByTitle('GFC Sheet & Title Block Settings');
  if (await gfcBtn.isVisible().catch(() => false)) {
    await gfcBtn.click();
    const clientLabel = page.locator('label', { hasText: /Client Name/i }).first();
    const clientInput = clientLabel.locator('..').locator('input').first();
    if (await clientInput.isVisible().catch(() => false)) {
      await clientInput.fill('Sample Legacy Residence');
    }
    const archLabel = page.locator('label', { hasText: /Architect \/ Engineer/i }).first();
    const archInput = archLabel.locator('..').locator('input').first();
    if (await archInput.isVisible().catch(() => false)) {
      await archInput.fill('VectorDesk Legacy Fixture');
    }
    await page.waitForTimeout(150);
    await page
      .getByRole('button', { name: /^Save & Close$/i })
      .first()
      .click();
  }

  // 3. Edit room width / wall numeric field in Floor Plan inspector when visible
  const selectedWidthInput = page
    .locator('label', { hasText: /^Width \(/i })
    .first()
    .locator('..')
    .locator('input[type="number"]')
    .first();
  if (await selectedWidthInput.isVisible().catch(() => false)) {
    await selectedWidthInput.fill('4600');
  }

  // 4. Switch to Site & FAR and adjust numeric plot dimension
  const nav = page.locator('nav').first();
  await nav
    .getByRole('button', { name: /Site & FAR/i })
    .first()
    .click();
  const plotWidthInput = page
    .locator('label', { hasText: /Plot Width/i })
    .first()
    .locator('..')
    .locator('input[type="number"]')
    .first();
  if (await plotWidthInput.isVisible().catch(() => false)) {
    await plotWidthInput.fill('18000');
  }

  // 5. Switch to Section & Elevation: toggle 2F (G+1) if enabled and set explicit plinth height
  await nav
    .getByRole('button', { name: /Section/i })
    .first()
    .click();
  if (target.addSecondFloor) {
    const twoFloorBtn = page.getByRole('button', { name: /G\+1 \(2F\)/i }).first();
    if (await twoFloorBtn.isVisible().catch(() => false)) {
      await twoFloorBtn.click();
    }
  }
  const plinthInput = page
    .locator('label', { hasText: /Plinth Height above GL/i })
    .first()
    .locator('..')
    .locator('input[type="number"]')
    .first();
  if (await plinthInput.isVisible().catch(() => false)) {
    await plinthInput.fill(String(target.plinthTargetMm));
  }

  // 6. Toggle Metric <-> Imperial unit system (leaving target v4.1.5 in Imperial to verify unit preservation)
  const unitBtn = page.locator('button[title*="Click to switch"]').first();
  await unitBtn.click();
  if (target.id !== 'v4.1.5') {
    await unitBtn.click();
  }

  // Allow React effects to flush localStorage writes
  await page.waitForTimeout(300);

  return page.evaluate(() => {
    const out = {};
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k) out[k] = window.localStorage.getItem(k);
    }
    return out;
  });
}

async function captureTarget(target) {
  const commitSha = gitRefExists(target.ref);
  if (!commitSha) {
    return {
      id: target.id,
      status: 'SKIPPED',
      reason: `Git ref "${target.ref}" not found in local repository`,
    };
  }

  const tmpWorktree = fs.mkdtempSync(path.join(os.tmpdir(), `vd-legacy-${target.id}-`));
  const emptyHooksDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-empty-hooks-'));
  let previewProc = null;
  let browser = null;

  try {
    // Worktree add requires empty/non-existent target path; use empty hooks dir so Git hooks never run
    fs.rmSync(tmpWorktree, { recursive: true, force: true });
    runSync(
      'git',
      [
        '-c',
        `core.hooksPath=${emptyHooksDir}`,
        'worktree',
        'add',
        '--detach',
        tmpWorktree,
        commitSha,
      ],
      REPO_ROOT
    );

    try {
      runSync(NPM_CMD, ['ci', '--ignore-scripts=false'], tmpWorktree);
    } catch (err) {
      return {
        id: target.id,
        status: 'SKIPPED',
        reason: `npm ci failed in isolated worktree (offline/network unavailable?): ${err.message.split('\n')[0]}`,
      };
    }

    runSync(NPM_CMD, ['run', 'build'], tmpWorktree);

    const port = await getFreePort();
    const previewUrl = `http://127.0.0.1:${port}/orthoview-3d/`;
    previewProc =
      process.platform === 'win32'
        ? spawn(
            process.env.ComSpec || 'cmd.exe',
            [
              '/d',
              '/s',
              '/c',
              NPX_CMD,
              'vite',
              'preview',
              '--port',
              String(port),
              '--host',
              '127.0.0.1',
              '--strictPort',
            ],
            { cwd: tmpWorktree, stdio: 'ignore' }
          )
        : spawn(
            NPX_CMD,
            ['vite', 'preview', '--port', String(port), '--host', '127.0.0.1', '--strictPort'],
            { cwd: tmpWorktree, stdio: 'ignore' }
          );

    await waitForHttpOk(previewUrl, 30_000);
    browser = await launchBrowser();
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();

    const rawStorage = await driveLegacyUi(page, previewUrl, target);
    const dumpedStorage = sanitizeCapturedPiiKeys(rawStorage);
    const piiFindings = scanForPersonalData(dumpedStorage);
    if (piiFindings.length > 0) {
      throw new Error(
        `Personal data scan aborted fixture "${target.id}": ${piiFindings.join('; ')}`
      );
    }

    if (!dumpedStorage['vectordesk-pro-project']) {
      throw new Error(`Fixture "${target.id}" missing vectordesk-pro-project localStorage key`);
    }

    fs.mkdirSync(FIXTURES_DIR, { recursive: true });
    const fixturePath = path.join(FIXTURES_DIR, `${target.id}.json`);
    const fixturePayload = {
      tag: target.id,
      gitRef: target.ref,
      gitCommit: commitSha,
      capturedAt: new Date().toISOString(),
      source: 'playwright-real-ui',
      storage: dumpedStorage,
    };
    fs.writeFileSync(fixturePath, `${JSON.stringify(fixturePayload, null, 2)}\n`, 'utf8');

    return {
      id: target.id,
      status: 'PASS',
      reason: `Captured ${Object.keys(dumpedStorage).length} localStorage keys -> ${path.relative(REPO_ROOT, fixturePath)}`,
    };
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
    if (previewProc && !previewProc.killed) {
      if (process.platform === 'win32' && previewProc.pid) {
        try {
          execFileSync('taskkill', ['/PID', String(previewProc.pid), '/T', '/F'], {
            stdio: 'ignore',
          });
        } catch {
          previewProc.kill('SIGKILL');
        }
      } else {
        previewProc.kill('SIGTERM');
      }
    }
    try {
      runSync('git', ['worktree', 'remove', '--force', tmpWorktree], REPO_ROOT);
    } catch {
      // Fallback cleanup below
    }
    try {
      fs.rmSync(tmpWorktree, { recursive: true, force: true, maxRetries: 5, retryDelay: 250 });
    } catch {
      // ignore late Windows handle lock after prune
    }
    try {
      fs.rmSync(emptyHooksDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
    } catch {
      // ignore cleanup error
    }
    try {
      runSync('git', ['worktree', 'prune'], REPO_ROOT);
    } catch {
      // ignore prune error
    }
  }
}

async function main() {
  const targets = parseTargetIds();
  const results = [];
  for (const target of targets) {
    try {
      const res = await captureTarget(target);
      results.push(res);
      console.log(`[${res.status}] ${res.id}: ${res.reason}`);
    } catch (err) {
      results.push({ id: target.id, status: 'FAIL', reason: err.message });
      console.error(`[FAIL] ${target.id}: ${err.message}`);
    }
  }

  const failed = results.filter((r) => r.status === 'FAIL');
  if (failed.length > 0) {
    process.exitCode = 1;
  }
}

main();
