#!/usr/bin/env node
/**
 * Generates docs/concrete-benchmarks.md directly from the four starter presets
 * using the live TS calculation engine via esbuild so benchmarks never drift.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { createRequire } from 'node:module';

const REPO_ROOT = process.cwd();
const OUT_DOC = path.join(REPO_ROOT, 'docs', 'concrete-benchmarks.md');
const TMP_BUNDLE = path.join(os.tmpdir(), `vd-concrete-bench-${process.pid}.cjs`);
const NPX_CMD = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const require = createRequire(import.meta.url);

try {
  const entryTs = path.join(os.tmpdir(), `vd-concrete-entry-${process.pid}.ts`);
  fs.writeFileSync(
    entryTs,
    [
      `export { DEFAULT_PRO_PROJECT } from ${JSON.stringify(path.join(REPO_ROOT, 'src', 'types', 'pro.ts'))};`,
      `export { PRO_STARTER_PRESETS, applyStarterPreset } from ${JSON.stringify(path.join(REPO_ROOT, 'src', 'utils', 'proPresets.ts'))};`,
      `export { computeBuildingMetrics } from ${JSON.stringify(path.join(REPO_ROOT, 'src', 'utils', 'proMetrics.ts'))};`,
      `export { computeBoqTakeoff, COLUMN_DENSITY_WARNING_SQM_PER_COL } from ${JSON.stringify(path.join(REPO_ROOT, 'src', 'utils', 'proExport.ts'))};`,
    ].join('\n'),
    'utf8'
  );

  if (process.platform === 'win32') {
    execFileSync(
      process.env.ComSpec || 'cmd.exe',
      [
        '/d',
        '/s',
        '/c',
        NPX_CMD,
        'esbuild',
        entryTs,
        '--bundle',
        '--platform=node',
        `--outfile=${TMP_BUNDLE}`,
      ],
      { cwd: REPO_ROOT, stdio: 'pipe' }
    );
  } else {
    execFileSync(
      NPX_CMD,
      ['esbuild', entryTs, '--bundle', '--platform=node', `--outfile=${TMP_BUNDLE}`],
      { cwd: REPO_ROOT, stdio: 'pipe' }
    );
  }
  fs.rmSync(entryTs, { force: true });

  const mod = require(TMP_BUNDLE);
  const {
    DEFAULT_PRO_PROJECT,
    PRO_STARTER_PRESETS,
    applyStarterPreset,
    computeBuildingMetrics,
    computeBoqTakeoff,
    COLUMN_DENSITY_WARNING_SQM_PER_COL,
  } = mod;

  const rows = [];
  const warnings = [];
  for (const preset of PRO_STARTER_PRESETS) {
    const project = applyStarterPreset(DEFAULT_PRO_PROJECT, preset.id);
    const metrics = computeBuildingMetrics(project);
    const boq = computeBoqTakeoff(project);
    const b = boq.concreteBreakdown;
    const cols = project.columnGrid.columns.length;
    const bua = metrics.totalBuiltUpAreaSqM;
    const m3PerSqM = boq.totalConcreteCuM / bua;
    const colsPer100SqM = (cols / bua) * 100;
    const builtUpPerCol = bua / cols;

    rows.push(
      `| \`${preset.id}\` | ${metrics.numFloors} | ${bua.toFixed(2)} | ${cols} | ${colsPer100SqM.toFixed(2)} (${builtUpPerCol.toFixed(2)} m²/col) | ${b.footingsCuM.toFixed(2)} | ${b.columnsCuM.toFixed(2)} | ${b.plinthBeamsCuM.toFixed(2)} | ${b.floorBeamsCuM.toFixed(2)} | ${b.slabsCuM.toFixed(2)} | ${b.stairsCuM.toFixed(2)} | **${boq.totalConcreteCuM.toFixed(2)}** | ${m3PerSqM.toFixed(4)} |`
    );
    if (boq.columnDensityWarning) {
      warnings.push(`- **\`${preset.id}\`:** ${boq.columnDensityWarning}`);
    }
  }

  const md = [
    '# VectorDesk Pro — Concrete Takeoff Benchmarks (Starter Presets)',
    '',
    '> **Engineering Disclaimer:** All concrete, footing, column, beam, and reinforcement quantities below are **preliminary conceptual estimates derived from geometric heuristics**. They are NOT structural design calculations and **must be reviewed and stamped by a licensed civil/structural engineer** after geotechnical investigation (soil bearing capacity) before construction.',
    '',
    'Generated directly from `src/utils/proPresets.ts`, `src/utils/proMetrics.ts`, and `src/utils/proExport.ts` via `scripts/generate-concrete-benchmarks.mjs`.',
    '',
    '---',
    '',
    '## 1. Per-Element Concrete Breakdown Across All 4 Presets',
    '',
    '| Preset | Floors | Built-Up (m²) | Columns | Columns / 100 m² | Footings (m³) | Columns (m³) | Plinth Beams (m³) | Floor/Roof Beams (m³) | Slabs (m³) | Stairs (m³) | Total Concrete (m³) | m³ / m² Built-Up |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
    ...rows,
    '',
    '---',
    '',
    '## 2. Heuristic Assumptions Behind These Numbers',
    '',
    '- **Column below-ground pedestal (`pedestalHeightM = 1.50 m` / `1500 mm`):** Added to every column height (`1.50 + plinthHeightM + numFloors * (wallHeightM + slabThickM)`) to reflect typical footing-to-plinth stub columns synced with `ColumnGridStudio`.',
    '- **Uniform isolated pad footing depth (`footingDepthM`):** `350 mm` for single-storey (`1F`) layouts (`1000×1000` / `1150×1150 mm` pads) and `450 mm` for multi-storey (`>= 2F`) layouts (`1500×1500` / `1650×1650 mm` pads), without soil bearing capacity (SBC) or factored load calculations.',
    '- **Grid beam run (`computeGridBeamLengthM`):** Center-to-center spans between adjacent columns along aligned X/Y grid lines (tolerance `< 50 mm`). Plinth beam = full `beamWidth × beamDepth` (`230×380 mm`) when enabled; floor/roof tie beams = `beamWidth × max(0, beamDepth - slabThickness)` downstand web per floor, with no column-node overlap deduction.',
    '- **Slab concrete:** `sum(per-floor union built-up area minus upper-floor stair/lift voids) × slabThickness` (`125 mm` default).',
    '- **Staircase waist slab & steps:** `flightWidth × 4.20 m fixed run × (waistSlab + 0.08 m average step allowance) × max(0, numFloors - 1)`. Single-storey presets have `0` internal flights (`0.00 m³`).',
    '- **Secondary BOQ heuristics:** Earthwork trench excavation = `1.8 × footingsCuM`; TMT Fe500D steel = `85 kg/m³` total concrete; masonry = `500` clay bricks or `42` AAC blocks per `m³`; flooring tiles include `+10%` cutting wastage over net clear floor area.',
    '',
    '---',
    '',
    '## 3. Non-Failing Column Density Threshold & Active Preset Advisories',
    '',
    `VectorDesk surfaces a non-failing advisory warning in BOQ notes whenever column spacing becomes unusually dense: **more than 1 column per ${COLUMN_DENSITY_WARNING_SQM_PER_COL.toFixed(0)} m² of built-up area** (\`builtUpArea / columnCount < ${COLUMN_DENSITY_WARNING_SQM_PER_COL.toFixed(1)} m²/col\`, equivalently \`> ${(100 / COLUMN_DENSITY_WARNING_SQM_PER_COL).toFixed(2)} columns / 100 m²\`).`,
    '',
    ...(warnings.length > 0
      ? warnings
      : ['- No active presets trigger the dense-column threshold.']),
    '',
  ].join('\n');

  fs.writeFileSync(OUT_DOC, md, 'utf8');
  console.log(`Generated ${path.relative(REPO_ROOT, OUT_DOC)} cleanly.`);
} finally {
  fs.rmSync(TMP_BUNDLE, { force: true });
}
