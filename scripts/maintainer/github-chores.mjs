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

function readLatestVerifyReport(repoRoot) {
  const reportsDir = path.join(repoRoot, 'reports');
  if (!fs.existsSync(reportsDir)) {
    return null;
  }
  const mdCandidates = fs
    .readdirSync(reportsDir)
    .filter((name) => /^verify-\d{4}-\d{2}-\d{2}T.*\.md$/.test(name))
    .sort()
    .reverse();

  if (mdCandidates.length === 0) {
    return null;
  }
  const latestMdName = mdCandidates[0];
  const mdContent = fs.readFileSync(path.join(reportsDir, latestMdName), 'utf8').trim();

  const jsonName = latestMdName.replace(/\.md$/, '.json');
  let skippedRows = [];
  const jsonPath = path.join(reportsDir, jsonName);
  if (fs.existsSync(jsonPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
      if (Array.isArray(parsed.results)) {
        skippedRows = parsed.results.filter((r) => r.status === 'SKIPPED');
      }
    } catch {
      skippedRows = [];
    }
  }

  return { fileName: latestMdName, content: mdContent, skippedRows };
}

function buildGroupedCommitSummary() {
  return [
    '### Grouped Change Summary (`phase-b2-metrics-fixes` stacked on `phase-b-geometry`)',
    '',
    '- **Metrics fixes:** Evaluated `groundCoveragePct`, `achievedFar` (`actualPlanFar`), and `footprintFitsSetbackEnvelope` against drawn building polygons/bounds instead of setback envelopes; decomposed walls into `exteriorWallFootprintSqM` vs. `interiorWallFootprintSqM`; exposed Net Clear vs. RERA-style carpet estimate; rounded displayed/exported areas to 2 decimals; added concrete breakdown parity & dense-column heuristic warning (`> 1 col / 6 m²`).',
    '- **Validation fixes:** Replaced `||` truthiness fallbacks with nullish coalescing (`??`) across `proMetrics.ts`, `pro.ts`, `proExport.ts`, `ElevationSectionStudio.tsx`, and `SitePlanFarStudio.tsx` so explicit `0` plinth/parapet/setback values persist; fixed `ErrorBoundary` post-teardown timer leak; added `"Estimate only. Verify against local rules and a qualified professional."` notices; resolved **TD-02** (`blob:` SVG preview) & **TD-08** (strict `AC1009` R12 headers without `$INSUNITS`).',
    '- **Per-floor plans:** Added `floorPlans?: FloorPlanLevel[]` schema & UI controls in `FloorPlanStudio.tsx`, deducting upper-floor `stairVoidSqM` and `liftVoidSqM` slab voids (`floorIndex >= 1`) while keeping ground footprint constant; removed redundant `plinthEnvelopeSqM`.',
    '- **Storage schema fix:** Updated `LocalStorageProjectStore.saveProProject` and legacy load paths (`storage.ts`, `providers.ts`, `App.tsx`) to upgrade loaded legacy payloads to `__vdSchema: 1`, preserve future-schema payloads via backup download + reset recovery, and handle `QuotaExceededError`.',
    '- **Accessible tooltips:** Added interactive viewport-clamped `role="tooltip"` popovers on hover, keyboard focus, and `Escape` in `FormulaTooltip.tsx`, plus formula tooltips on all 6 concrete breakdown lines in `BoqScheduleStudio.tsx`.',
    '- **Automated checks & QA tooling:** Added real `v4.1.4` / `v4.1.5` / `03aa5a2` legacy storage capture & migration suites (`scripts/legacy/capture-legacy-storage.mjs`, `tests/unit/legacyFixtures.test.ts`, `tests/e2e/legacy-migration.spec.ts`), multi-floor & tooltip checklist E2E (`tests/e2e/floor-site-boq.spec.ts`), 88-state `@axe-core/playwright` scan (`tests/e2e/accessibility.spec.ts`), `dxf-parser` + `csv-parse` + XML `DOMParser` + Print popup E2E (`tests/e2e/export-validation.spec.ts`), concrete invariants & benchmark doc (`docs/concrete-benchmarks.md`), unified `verify:all` & live deployment `verify:live` runners (`scripts/verify-all.mjs`, `scripts/smoke-live.mjs`), Playwright visual contact-sheet generator (`scripts/screenshot-pack.mjs`), PR verification CI job (`.github/workflows/ci.yml`), and `docs/AUTOMATED-CHECKS.md`.',
  ].join('\n');
}

function buildPrBody(repoRoot) {
  const templatePath = path.join(repoRoot, '.github', 'PULL_REQUEST_TEMPLATE.md');
  const template = fs.existsSync(templatePath)
    ? fs.readFileSync(templatePath, 'utf8').trim()
    : '## Summary\nStacked PR for Phase B.2 fixes and automated QA verification.';

  const groupedSummary = buildGroupedCommitSummary();
  const latestReport = readLatestVerifyReport(repoRoot);
  const reportBlock = latestReport
    ? `### Latest Local Verification (\`reports/${latestReport.fileName}\`)\n\n${latestReport.content}`
    : '### Latest Local Verification\n\nRun `npm run verify:all -- --skip-legacy-build` locally to populate verification status.';

  const skippedItems =
    latestReport && latestReport.skippedRows.length > 0
      ? latestReport.skippedRows.map((r) => `- \`${r.id}\`: ${r.detail}`)
      : [
          '- `legacy-capture`: Skipped under `--skip-legacy-build` (reuses committed `tests/fixtures/legacy/*.json`).',
          '- `optional-ezdxf-audit`: Python `ezdxf` module absent locally (validated via Node `dxf-parser`).',
        ];
  const skippedBlock = ['### Skipped Checks (`SKIPPED`)', '', ...skippedItems].join('\n');

  const needsHumanBlock = [
    '### Still Needs a Human',
    '',
    '- **LibreCAD / Autodesk Viewer check:** Open exported Academic & Pro DXF/SVG/PDF files in desktop CAD viewers.',
    '- **Civil-engineer review of structural defaults:** Validate `1500 mm` pedestals, footing pad dimensions/depths, beam sections, and `85 kg/m³` steel heuristics against site SBC and structural codes.',
    '- **RERA text check:** Verify RERA Section 2(k) carpet-area wording and local bylaw/DCR setback assumptions.',
    '- **Real-device test:** Verify touch gestures, soft keyboard handling, WebGL performance, and print-to-PDF on physical mobile devices.',
    '- **Screenshot review:** Visually inspect `reports/screenshots/index.html` (`44` PNGs across Desktop `1440×900` & Mobile `390×844` in Blueprint & Paper themes).',
  ].join('\n');

  const mergedTemplate = template.replace(
    'Briefly describe what this PR changes and why.',
    `Stacked Phase B.2 PR (\`${PR_HEAD_BRANCH}\` → \`${PR_BASE_BRANCH}\`) resolving Phase B.2 metrics, validation, per-floor voids, storage schema upgrades, accessible tooltips, security/DXF fixes, and full automated verification (Tasks A–H + \`verify:live\`).\n\n${groupedSummary}`
  );

  return `${mergedTemplate}\n\n${reportBlock}\n\n${skippedBlock}\n\n${needsHumanBlock}\n`;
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
