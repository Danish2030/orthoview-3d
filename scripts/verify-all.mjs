#!/usr/bin/env node
/**
 * Unified cross-platform QA & verification runner for VectorDesk.
 *
 * Runs verification steps in order, streams live output, prints a PASS/FAIL/SKIPPED
 * summary table, and saves JSON + Markdown reports into gitignored `reports/`.
 *
 * Usage:
 *   node scripts/verify-all.mjs [--skip-legacy-build] [--fast] [--only step1,step2]
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const REPO_ROOT = process.cwd();
const REPORTS_DIR = path.join(REPO_ROOT, 'reports');
const IS_WIN = process.platform === 'win32';
const NPM_BIN = IS_WIN ? 'npm.cmd' : 'npm';
const NPX_BIN = IS_WIN ? 'npx.cmd' : 'npx';

const VALID_STEPS = [
  'format-check',
  'lint',
  'typecheck',
  'test-coverage',
  'build',
  'test-e2e',
  'legacy-capture',
  'legacy-migration',
  'accessibility-scan',
  'export-validation',
];

function parseCliArgs(argv) {
  let skipLegacyBuild = false;
  let fast = false;
  let help = false;
  let onlyList = null;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      help = true;
    } else if (arg === '--skip-legacy-build') {
      skipLegacyBuild = true;
    } else if (arg === '--fast') {
      fast = true;
      skipLegacyBuild = true;
    } else if (arg === '--only') {
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        throw new Error('Missing value after --only');
      }
      onlyList = next
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      i += 1;
    } else if (arg.startsWith('--only=')) {
      onlyList = arg
        .slice('--only='.length)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    } else {
      throw new Error(`Unknown CLI argument: ${arg}`);
    }
  }

  let onlySet = null;
  if (onlyList !== null) {
    if (onlyList.length === 0) {
      throw new Error('--only requires at least one step name');
    }
    for (const name of onlyList) {
      if (!VALID_STEPS.includes(name)) {
        throw new Error(
          `Unknown step in --only: "${name}". Valid steps: ${VALID_STEPS.join(', ')}`
        );
      }
    }
    onlySet = new Set(onlyList);
  }

  return { skipLegacyBuild, fast, help, onlySet };
}

function formatDuration(ms) {
  if (ms < 1000) return `${ms}ms`;
  const sec = ms / 1000;
  if (sec < 60) return `${sec.toFixed(1)}s`;
  const min = Math.floor(sec / 60);
  const rem = (sec - min * 60).toFixed(1);
  return `${min}m ${rem}s`;
}

function runCommand(bin, args) {
  return new Promise((resolve) => {
    const startMs = Date.now();
    const useCmdWrapper = IS_WIN && /\.(cmd|bat)$/i.test(bin);
    const execBin = useCmdWrapper ? process.env.ComSpec || 'cmd.exe' : bin;
    const execArgs = useCmdWrapper ? ['/d', '/s', '/c', bin, ...args] : args;

    const child = spawn(execBin, execArgs, {
      cwd: REPO_ROOT,
      env: process.env,
      shell: false,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let combined = '';
    child.stdout.on('data', (chunk) => {
      const text = chunk.toString();
      combined += text;
      process.stdout.write(text);
    });
    child.stderr.on('data', (chunk) => {
      const text = chunk.toString();
      combined += text;
      process.stderr.write(text);
    });

    child.on('error', (err) => {
      const durationMs = Date.now() - startMs;
      resolve({
        exitCode: 1,
        durationMs,
        output: `${combined}\nSpawn error: ${err.message}`,
      });
    });

    child.on('close', (code) => {
      const durationMs = Date.now() - startMs;
      resolve({
        exitCode: typeof code === 'number' ? code : 1,
        durationMs,
        output: combined,
      });
    });
  });
}

function extractSummary(stepId, output) {
  if (stepId === 'test-coverage') {
    const filesMatch = output.match(/Test Files\s+(\d+\s+passed(?:\s*\(\d+\))?)/);
    const testsMatch = output.match(/Tests\s+(\d+\s+passed(?:\s*\(\d+\))?)/);
    const covMatch = output.match(
      /All files\s*\|\s*([\d.]+)\s*\|\s*([\d.]+)\s*\|\s*([\d.]+)\s*\|\s*([\d.]+)/
    );
    const parts = [];
    if (filesMatch) parts.push(filesMatch[1]);
    if (testsMatch) parts.push(testsMatch[1]);
    if (covMatch) parts.push(`cov ${covMatch[1]}% Stmts / ${covMatch[2]}% Branch`);
    return parts.join('; ') || 'Completed';
  }
  if (stepId === 'build') {
    const modMatch = output.match(/✓\s*(\d+\s+modules\s+transformed)/);
    const builtMatch = output.match(/✓\s*built\s+in\s+([\d.]+s)/);
    const parts = [];
    if (modMatch) parts.push(modMatch[1]);
    if (builtMatch) parts.push(`built in ${builtMatch[1]}`);
    return parts.join(', ') || 'Bundle built';
  }
  if (stepId === 'test-e2e' || stepId === 'legacy-migration' || stepId === 'export-validation') {
    const passedMatch = output.match(/(\d+\s+passed\s*\([^)]+\))/g);
    const a11yMatch = output.match(/\[A11Y SUMMARY\]\s*(.+)/);
    const bits = [];
    if (passedMatch && passedMatch.length > 0) bits.push(passedMatch[passedMatch.length - 1]);
    if (a11yMatch) bits.push(a11yMatch[1].trim());
    return bits.join(' | ') || 'Completed';
  }
  if (stepId === 'accessibility-scan') {
    const a11yMatch = output.match(/\[A11Y SUMMARY\]\s*(.+)/);
    return a11yMatch ? a11yMatch[1].trim() : 'Completed';
  }
  return 'Passed cleanly';
}

function parseEzdxfAuditStatus(output) {
  const lines = output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.includes('[EXPORT-VALIDATION]') && line.includes('ezdxf audit:'));

  if (lines.length === 0) {
    return {
      status: 'SKIPPED',
      detail: 'No [EXPORT-VALIDATION] ezdxf output recorded',
    };
  }
  const hasFail = lines.some((l) => l.includes('ezdxf audit: FAIL'));
  if (hasFail) {
    return { status: 'FAIL', detail: lines.join(' | ') };
  }
  const allPass = lines.every((l) => l.includes('ezdxf audit: PASS'));
  if (allPass) {
    return { status: 'PASS', detail: `${lines.length} DXF exports audited cleanly with ezdxf` };
  }
  return {
    status: 'SKIPPED',
    detail: 'Python module "ezdxf" is not installed (validated via Node dxf-parser only)',
  };
}

function renderMarkdownReport(report) {
  const lines = [
    '# VectorDesk Verification Report',
    '',
    `- **Generated At:** ${report.generatedAt}`,
    `- **Platform:** ${report.platform} (Node ${report.nodeVersion})`,
    `- **Git Commit:** \`${report.gitHead}\``,
    `- **Git Branch:** \`${report.gitBranch}\``,
    `- **Flags:** \`${report.flags.length > 0 ? report.flags.join(' ') : '(default full run)'}\``,
    `- **Totals:** ${report.counts.pass} PASS | ${report.counts.fail} FAIL | ${report.counts.skipped} SKIPPED`,
    '',
    '| Step | Status | Duration | Details |',
    '| --- | --- | ---: | --- |',
  ];

  for (const row of report.results) {
    const safeDetails = row.detail.replace(/\|/g, '/').replace(/\r?\n/g, ' ');
    lines.push(
      `| \`${row.id}\` | **${row.status}** | ${formatDuration(row.durationMs)} | ${safeDetails} |`
    );
  }
  lines.push('');
  return lines.join('\n');
}

function printConsoleTable(results, counts, jsonRelPath, mdRelPath) {
  const idW = Math.max(22, ...results.map((r) => r.id.length + 2));
  const stW = 9;
  const durW = 10;

  console.log('\n=== VectorDesk verify:all Summary ===');
  console.log(`${'Step'.padEnd(idW)} ${'Status'.padEnd(stW)} ${'Duration'.padEnd(durW)} Details`);
  console.log(`${'-'.repeat(idW)} ${'-'.repeat(stW)} ${'-'.repeat(durW)} ${'-'.repeat(48)}`);
  for (const row of results) {
    console.log(
      `${row.id.padEnd(idW)} ${row.status.padEnd(stW)} ${formatDuration(row.durationMs).padEnd(durW)} ${row.detail}`
    );
  }
  console.log(`\nTotals: ${counts.pass} PASS | ${counts.fail} FAIL | ${counts.skipped} SKIPPED`);
  console.log(`Reports: ${jsonRelPath}, ${mdRelPath}\n`);
}

function getGitInfo() {
  return new Promise((resolve) => {
    const child = spawn('git', ['rev-parse', '--short', 'HEAD'], {
      cwd: REPO_ROOT,
      shell: false,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    let sha = '';
    child.stdout.on('data', (d) => {
      sha += d.toString();
    });
    child.on('close', () => {
      const branchProc = spawn('git', ['rev-parse', '--abbrev-ref', 'HEAD'], {
        cwd: REPO_ROOT,
        shell: false,
        stdio: ['ignore', 'pipe', 'ignore'],
      });
      let branch = '';
      branchProc.stdout.on('data', (d) => {
        branch += d.toString();
      });
      branchProc.on('close', () => {
        resolve({
          gitHead: sha.trim() || 'unknown',
          gitBranch: branch.trim() || 'unknown',
        });
      });
    });
  });
}

async function main() {
  const opts = parseCliArgs(process.argv.slice(2));
  if (opts.help) {
    console.log(
      [
        'Usage: node scripts/verify-all.mjs [--skip-legacy-build] [--fast] [--only step1,step2]',
        '',
        `Available steps: ${VALID_STEPS.join(', ')}`,
      ].join('\n')
    );
    return;
  }

  const results = [];
  const recordResult = (id, status, durationMs, detail) => {
    results.push({ id, status, durationMs, detail });
  };

  const shouldRun = (id) => !opts.onlySet || opts.onlySet.has(id);

  // 1. format-check
  if (!shouldRun('format-check')) {
    recordResult('format-check', 'SKIPPED', 0, 'Excluded by --only filter');
  } else {
    console.log('\n[verify:all] Step 1: format-check');
    const r = await runCommand(NPM_BIN, ['run', 'format:check']);
    recordResult(
      'format-check',
      r.exitCode === 0 ? 'PASS' : 'FAIL',
      r.durationMs,
      r.exitCode === 0 ? 'Prettier formatting passed' : `Exited with code ${r.exitCode}`
    );
  }

  // 2. lint
  if (!shouldRun('lint')) {
    recordResult('lint', 'SKIPPED', 0, 'Excluded by --only filter');
  } else {
    console.log('\n[verify:all] Step 2: lint');
    const r = await runCommand(NPM_BIN, ['run', 'lint']);
    recordResult(
      'lint',
      r.exitCode === 0 ? 'PASS' : 'FAIL',
      r.durationMs,
      r.exitCode === 0 ? 'ESLint passed with 0 errors' : `Exited with code ${r.exitCode}`
    );
  }

  // 3. typecheck
  if (!shouldRun('typecheck')) {
    recordResult('typecheck', 'SKIPPED', 0, 'Excluded by --only filter');
  } else {
    console.log('\n[verify:all] Step 3: typecheck');
    const r = await runCommand(NPM_BIN, ['run', 'typecheck']);
    recordResult(
      'typecheck',
      r.exitCode === 0 ? 'PASS' : 'FAIL',
      r.durationMs,
      r.exitCode === 0 ? 'tsc --noEmit passed' : `Exited with code ${r.exitCode}`
    );
  }

  // 4. test-coverage (or unit-tests + SKIPPED coverage under --fast)
  if (!shouldRun('test-coverage')) {
    recordResult('test-coverage', 'SKIPPED', 0, 'Excluded by --only filter');
  } else if (opts.fast) {
    console.log('\n[verify:all] Step 4 (--fast): running non-coverage vitest run');
    const r = await runCommand(NPM_BIN, ['run', 'test']);
    recordResult(
      'unit-tests-fast',
      r.exitCode === 0 ? 'PASS' : 'FAIL',
      r.durationMs,
      r.exitCode === 0 ? 'Fast Vitest run passed (no coverage)' : `Exited with code ${r.exitCode}`
    );
    recordResult('test-coverage', 'SKIPPED', 0, '--fast mode: V8 coverage omitted');
  } else {
    console.log('\n[verify:all] Step 4: test-coverage');
    const r = await runCommand(NPM_BIN, ['run', 'test:coverage']);
    recordResult(
      'test-coverage',
      r.exitCode === 0 ? 'PASS' : 'FAIL',
      r.durationMs,
      r.exitCode === 0
        ? extractSummary('test-coverage', r.output)
        : `Exited with code ${r.exitCode}`
    );
  }

  // 5. build
  if (!shouldRun('build')) {
    recordResult('build', 'SKIPPED', 0, 'Excluded by --only filter');
  } else {
    console.log('\n[verify:all] Step 5: build');
    const r = await runCommand(NPM_BIN, ['run', 'build']);
    recordResult(
      'build',
      r.exitCode === 0 ? 'PASS' : 'FAIL',
      r.durationMs,
      r.exitCode === 0 ? extractSummary('build', r.output) : `Exited with code ${r.exitCode}`
    );
  }

  // 6. test-e2e (runs non-WebGL specs in parallel, then @webgl specs in 2-worker project)
  if (!shouldRun('test-e2e')) {
    recordResult('test-e2e', 'SKIPPED', 0, 'Excluded by --only filter');
  } else if (opts.fast) {
    recordResult(
      'test-e2e',
      'SKIPPED',
      0,
      '--fast mode: full Playwright E2E skipped (targeted suites run below)'
    );
  } else {
    console.log('\n[verify:all] Step 6a: test-e2e (--project=parallel)');
    const parRes = await runCommand(NPX_BIN, ['playwright', 'test', '--project=parallel']);
    console.log('\n[verify:all] Step 6b: test-e2e (--project=webgl, max 2 workers)');
    const webglRes = await runCommand(NPX_BIN, ['playwright', 'test', '--project=webgl']);
    const totalDurationMs = parRes.durationMs + webglRes.durationMs;
    const allOk = parRes.exitCode === 0 && webglRes.exitCode === 0;
    recordResult(
      'test-e2e',
      allOk ? 'PASS' : 'FAIL',
      totalDurationMs,
      allOk
        ? `parallel: ${extractSummary('test-e2e', parRes.output)} | webgl: ${extractSummary('test-e2e', webglRes.output)}`
        : `parallel exit=${parRes.exitCode}, webgl exit=${webglRes.exitCode}`
    );
  }

  // 7. legacy-capture (optional worktree capture vs committed fixtures)
  if (!shouldRun('legacy-capture')) {
    recordResult('legacy-capture', 'SKIPPED', 0, 'Excluded by --only filter');
  } else if (opts.skipLegacyBuild) {
    recordResult(
      'legacy-capture',
      'SKIPPED',
      0,
      '--skip-legacy-build: reusing committed tests/fixtures/legacy/*.json'
    );
  } else {
    console.log('\n[verify:all] Step 7: legacy-capture');
    const r = await runCommand(process.execPath, [
      path.join('scripts', 'legacy', 'capture-legacy-storage.mjs'),
    ]);
    recordResult(
      'legacy-capture',
      r.exitCode === 0 ? 'PASS' : 'FAIL',
      r.durationMs,
      r.exitCode === 0
        ? 'Captured v4.1.4, v4.1.5, and 03aa5a2 localStorage fixtures'
        : `Exited with code ${r.exitCode}`
    );
  }

  // 8. legacy-migration (Task A)
  if (!shouldRun('legacy-migration')) {
    recordResult('legacy-migration', 'SKIPPED', 0, 'Excluded by --only filter');
  } else {
    console.log('\n[verify:all] Step 8: legacy-migration (Vitest + Playwright)');
    const unitRes = await runCommand(NPX_BIN, [
      'vitest',
      'run',
      'tests/unit/legacyFixtures.test.ts',
    ]);
    let totalMs = unitRes.durationMs;
    if (unitRes.exitCode !== 0) {
      recordResult(
        'legacy-migration',
        'FAIL',
        totalMs,
        `legacyFixtures.test.ts exited with code ${unitRes.exitCode}`
      );
    } else {
      const e2eRes = await runCommand(NPX_BIN, [
        'playwright',
        'test',
        'tests/e2e/legacy-migration.spec.ts',
      ]);
      totalMs += e2eRes.durationMs;
      recordResult(
        'legacy-migration',
        e2eRes.exitCode === 0 ? 'PASS' : 'FAIL',
        totalMs,
        e2eRes.exitCode === 0
          ? `Unit + ${extractSummary('legacy-migration', e2eRes.output)}`
          : `legacy-migration.spec.ts exited with code ${e2eRes.exitCode}`
      );
    }
  }

  // 9. accessibility-scan (88 view states)
  if (!shouldRun('accessibility-scan')) {
    recordResult('accessibility-scan', 'SKIPPED', 0, 'Excluded by --only filter');
  } else if (opts.fast) {
    recordResult(
      'accessibility-scan',
      'SKIPPED',
      0,
      '--fast mode: 88-state Axe Playwright scan skipped'
    );
  } else {
    console.log('\n[verify:all] Step 9: accessibility-scan (parallel + @webgl projects)');
    const parA11y = await runCommand(NPX_BIN, [
      'playwright',
      'test',
      '--project=parallel',
      'tests/e2e/accessibility.spec.ts',
    ]);
    const webglA11y = await runCommand(NPX_BIN, [
      'playwright',
      'test',
      '--project=webgl',
      'tests/e2e/accessibility.spec.ts',
    ]);
    const a11yOk = parA11y.exitCode === 0 && webglA11y.exitCode === 0;
    recordResult(
      'accessibility-scan',
      a11yOk ? 'PASS' : 'FAIL',
      parA11y.durationMs + webglA11y.durationMs,
      a11yOk
        ? `parallel: ${extractSummary('test-e2e', parA11y.output)} | webgl: ${extractSummary('test-e2e', webglA11y.output)}`
        : `parallel exit=${parA11y.exitCode}, webgl exit=${webglA11y.exitCode}`
    );
  }

  // 10. export-validation (Task C) + explicit optional ezdxf audit status
  if (!shouldRun('export-validation')) {
    recordResult('export-validation', 'SKIPPED', 0, 'Excluded by --only filter');
  } else {
    console.log('\n[verify:all] Step 10: export-validation');
    const r = await runCommand(NPX_BIN, [
      'playwright',
      'test',
      'tests/e2e/export-validation.spec.ts',
    ]);
    const ezdxf = parseEzdxfAuditStatus(r.output);
    recordResult(
      'export-validation',
      r.exitCode === 0 ? 'PASS' : 'FAIL',
      r.durationMs,
      r.exitCode === 0
        ? extractSummary('export-validation', r.output)
        : `Exited with code ${r.exitCode}`
    );
    recordResult('optional-ezdxf-audit', ezdxf.status, 0, ezdxf.detail);
  }

  const counts = {
    pass: results.filter((r) => r.status === 'PASS').length,
    fail: results.filter((r) => r.status === 'FAIL').length,
    skipped: results.filter((r) => r.status === 'SKIPPED').length,
  };

  fs.mkdirSync(REPORTS_DIR, { recursive: true });
  const nowIso = new Date().toISOString();
  const safeTs = nowIso.replace(/[:.]/g, '-');
  const jsonFile = `verify-${safeTs}.json`;
  const mdFile = `verify-${safeTs}.md`;
  const { gitHead, gitBranch } = await getGitInfo();

  const report = {
    generatedAt: nowIso,
    platform: `${process.platform}/${process.arch}`,
    nodeVersion: process.version,
    gitHead,
    gitBranch,
    flags: process.argv.slice(2),
    counts,
    results,
  };

  fs.writeFileSync(path.join(REPORTS_DIR, jsonFile), JSON.stringify(report, null, 2), 'utf8');
  fs.writeFileSync(path.join(REPORTS_DIR, mdFile), renderMarkdownReport(report), 'utf8');

  printConsoleTable(results, counts, `reports/${jsonFile}`, `reports/${mdFile}`);

  if (counts.fail > 0) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(`[verify:all] Fatal error: ${err instanceof Error ? err.message : String(err)}`);
  process.exitCode = 1;
});
