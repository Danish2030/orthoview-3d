#!/usr/bin/env node
/**
 * Maintainer helper for GitHub PR creation and repository metadata updates.
 *
 * Uses built-in Node fetch (`https://api.github.com`) and reads `GITHUB_TOKEN`
 * strictly from `process.env.GITHUB_TOKEN`. Never accepts tokens via CLI flags,
 * never writes tokens to disk, and never prints tokens to stdout/stderr.
 *
 * Usage:
 *   node scripts/maintainer/github-chores.mjs create-pr [--dry-run] [--title "..."]
 *   node scripts/maintainer/github-chores.mjs set-description [--dry-run]
 */
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const REPO_OWNER = 'Danish2030';
const REPO_NAME = 'orthoview-3d';
const API_BASE = `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}`;
const PR_BASE_BRANCH = 'phase-b-geometry';
const PR_HEAD_BRANCH = 'phase-b2-metrics-fixes';
const DEFAULT_PR_TITLE =
  'Phase B.2: Metrics accuracy, per-floor plans, disclaimers, security/DXF fixes & automated QA';

const REPO_ABOUT_DESCRIPTION =
  "Browser 3D & 2D CAD studio for B.Tech Engineering Graphics (projections, section cuts, line solver) and builders' CAD (floor plans, columns, stairs, MEP, FAR & BOQ estimates). Exports DXF, SVG, PDF, STL.";

const COMPARE_URL = `https://github.com/${REPO_OWNER}/${REPO_NAME}/compare/${PR_BASE_BRANCH}...${PR_HEAD_BRANCH}?expand=1`;

function parseArgs(argv) {
  const positionals = [];
  let dryRun = false;
  let customTitle = null;
  let help = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      help = true;
    } else if (arg === '--dry-run') {
      dryRun = true;
    } else if (arg === '--title') {
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        throw new Error('Missing value after --title');
      }
      customTitle = next;
      i += 1;
    } else if (arg.startsWith('--title=')) {
      customTitle = arg.slice('--title='.length);
    } else if (arg === '--token' || arg.startsWith('--token=') || arg === '--pat' || arg === '-t') {
      throw new Error(
        'Passing tokens via CLI arguments is disabled for security. Set GITHUB_TOKEN in the environment instead.'
      );
    } else if (arg.startsWith('-')) {
      throw new Error(`Unknown flag: ${arg}`);
    } else {
      positionals.push(arg);
    }
  }

  return {
    subcommand: positionals[0] || '',
    dryRun,
    customTitle,
    help,
  };
}

function readLatestVerifyReportMarkdown(repoRoot) {
  const reportsDir = path.join(repoRoot, 'reports');
  if (!fs.existsSync(reportsDir)) {
    return null;
  }
  const candidates = fs
    .readdirSync(reportsDir)
    .filter((name) => /^verify-\d{4}-\d{2}-\d{2}T.*\.md$/.test(name))
    .sort()
    .reverse();

  if (candidates.length === 0) {
    return null;
  }
  const latestName = candidates[0];
  const content = fs.readFileSync(path.join(reportsDir, latestName), 'utf8').trim();
  return { fileName: latestName, content };
}

function extractPhaseB2Bullets(repoRoot) {
  const progressPath = path.join(repoRoot, 'docs', 'AAA-PROGRESS.md');
  if (!fs.existsSync(progressPath)) {
    return [];
  }
  const raw = fs.readFileSync(progressPath, 'utf8');
  const lines = raw.split(/\r?\n/);
  const bullets = [];
  let inB2Section = false;
  for (const line of lines) {
    if (line.includes('**Phase B.2')) {
      inB2Section = true;
      continue;
    }
    if (inB2Section && (/^- \*\*/.test(line) || line.startsWith('---') || line.startsWith('## '))) {
      break;
    }
    if (inB2Section && line.trim().startsWith('- ')) {
      bullets.push(line.trim());
    }
  }
  return bullets;
}

function buildPrBody(repoRoot) {
  const templatePath = path.join(repoRoot, '.github', 'PULL_REQUEST_TEMPLATE.md');
  const template = fs.existsSync(templatePath)
    ? fs.readFileSync(templatePath, 'utf8').trim()
    : '## Summary\nStacked PR for Phase B.2 fixes and automated QA verification.';

  const bullets = extractPhaseB2Bullets(repoRoot);
  const summarySection =
    bullets.length > 0
      ? bullets.join('\n')
      : '- Phase B.2 fixes (metrics compliance, per-floor slabs/voids, disclaimers, security/DXF fixes) and automated QA verification suite (`npm run verify:all`).';

  const latestReport = readLatestVerifyReportMarkdown(repoRoot);
  const reportBlock = latestReport
    ? `### Latest Local Verification (\`reports/${latestReport.fileName}\`)\n\n${latestReport.content}`
    : '### Latest Local Verification\n\nRun `npm run verify:all -- --skip-legacy-build` locally to populate verification status.';

  const mergedTemplate = template.replace(
    'Briefly describe what this PR changes and why.',
    `Stacked Phase B.2 PR (\`${PR_HEAD_BRANCH}\` → \`${PR_BASE_BRANCH}\`) bringing metrics compliance fixes, per-floor plans & upper-floor void deductions, RERA/bylaw disclaimers, concrete heuristics documentation, and full automated verification (Tasks A–H).\n\n${summarySection}`
  );

  return `${mergedTemplate}\n\n${reportBlock}\n`;
}

function buildRequestSpec(subcommand, repoRoot, customTitle) {
  if (subcommand === 'create-pr') {
    return {
      method: 'POST',
      url: `${API_BASE}/pulls`,
      payload: {
        title: customTitle || DEFAULT_PR_TITLE,
        head: PR_HEAD_BRANCH,
        base: PR_BASE_BRANCH,
        body: buildPrBody(repoRoot),
      },
    };
  }
  if (subcommand === 'set-description') {
    return {
      method: 'PATCH',
      url: API_BASE,
      payload: {
        description: REPO_ABOUT_DESCRIPTION,
      },
    };
  }
  throw new Error(
    `Unknown or missing subcommand "${subcommand}". Expected "create-pr" or "set-description".`
  );
}

function printManualFallback(subcommand) {
  console.log('[github-chores] SKIPPED: GITHUB_TOKEN environment variable is not set.');
  console.log('No network request was made. Complete this step manually in GitHub UI:\n');
  if (subcommand === 'create-pr') {
    console.log(
      '1. Ensure branches are pushed to origin cleanly (e.g. git push -u origin phase-b2-metrics-fixes).'
    );
    console.log(`2. Open: ${COMPARE_URL}`);
    console.log(
      `3. Confirm base branch is "${PR_BASE_BRANCH}" (NOT main) and compare branch is "${PR_HEAD_BRANCH}".`
    );
    console.log(`4. Set title to:\n   ${DEFAULT_PR_TITLE}`);
    console.log(
      '5. Paste summary from docs/AAA-PROGRESS.md and latest reports/verify-*.md report, then click "Create pull request".'
    );
  } else {
    console.log(`1. Open: https://github.com/${REPO_OWNER}/${REPO_NAME}`);
    console.log('2. Click the Settings gear icon next to "About" on the right sidebar.');
    console.log('3. Paste the exact Description:');
    console.log(`   ${REPO_ABOUT_DESCRIPTION}`);
    console.log('4. Click "Save changes".');
  }
}

async function main() {
  const repoRoot = process.cwd();
  const opts = parseArgs(process.argv.slice(2));

  if (opts.help || !opts.subcommand) {
    console.log(
      [
        'Usage:',
        '  node scripts/maintainer/github-chores.mjs create-pr [--dry-run] [--title "..."]',
        '  node scripts/maintainer/github-chores.mjs set-description [--dry-run]',
        '',
        'Reads GITHUB_TOKEN strictly from process.env.GITHUB_TOKEN (never printed or saved).',
      ].join('\n')
    );
    return;
  }

  const spec = buildRequestSpec(opts.subcommand, repoRoot, opts.customTitle);

  if (opts.dryRun) {
    const safeHeaders = {
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json',
      'X-GitHub-Api-Version': '2022-11-28',
      Authorization: 'Bearer [REDACTED]',
    };
    console.log('[github-chores] DRY RUN — no network request sent.');
    console.log(`Method:  ${spec.method}`);
    console.log(`URL:     ${spec.url}`);
    console.log(`Headers: ${JSON.stringify(safeHeaders, null, 2)}`);
    console.log(`Body:\n${JSON.stringify(spec.payload, null, 2)}`);
    return;
  }

  const token = process.env.GITHUB_TOKEN?.trim();
  if (!token) {
    printManualFallback(opts.subcommand);
    return;
  }

  const response = await fetch(spec.url, {
    method: spec.method,
    headers: {
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json',
      'X-GitHub-Api-Version': '2022-11-28',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(spec.payload),
  });

  const text = await response.text();
  if (!response.ok) {
    console.error(`[github-chores] GitHub API returned HTTP ${response.status}: ${text}`);
    process.exitCode = 1;
    return;
  }

  let parsed = null;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = null;
  }

  if (opts.subcommand === 'create-pr' && parsed?.html_url) {
    console.log(`[github-chores] Created stacked PR #${parsed.number}: ${parsed.html_url}`);
  } else if (opts.subcommand === 'set-description' && parsed?.description) {
    console.log(`[github-chores] Updated repository About description: "${parsed.description}"`);
  } else {
    console.log(`[github-chores] Success (HTTP ${response.status}).`);
  }
}

main().catch((err) => {
  console.error(`[github-chores] Error: ${err instanceof Error ? err.message : String(err)}`);
  process.exitCode = 1;
});
