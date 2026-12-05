# Automated Verification & QA Guide (`VectorDesk`)

This document maps every former manual Phase B.2 verification item to its automated script, unit test, or Playwright E2E check, plus the remaining items that strictly require human, legal, or licensed engineering judgement.

---

## 1. Quick Commands

```bash
# Full automated verification (reusing committed legacy fixtures in tests/fixtures/legacy/)
npm run verify:all -- --skip-legacy-build

# Full automated verification including detached-worktree legacy rebuilds (v4.1.4, v4.1.5, 03aa5a2)
npm run verify:all

# Fast local developer feedback loop (skips V8 coverage, full E2E repeat, legacy rebuild, 88-state Axe scan)
npm run verify:all -- --fast

# Targeted step filter
node scripts/verify-all.mjs --only lint,typecheck,export-validation

# Generate 44-screenshot visual review contact sheet (reports/screenshots/index.html)
node scripts/screenshot-pack.mjs

# Preview GitHub stacked PR / About description payloads without sending API requests
node scripts/maintainer/github-chores.mjs create-pr --dry-run
node scripts/maintainer/github-chores.mjs set-description --dry-run
```

---

## 2. Former Manual Checks -> Automated Suite Mapping

| Former Manual Check                                                                                 | Automated Test / Script                                                                               | How to Run                                                                                                    | What It Proves                                                                                                                                                               | What It Cannot Prove                                                                              |
| --------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Manually checkout `v4.1.4`, `v4.1.5`, `main@03aa5a2`, create plans in DevTools, copy `localStorage` | `scripts/legacy/capture-legacy-storage.mjs`                                                           | `node scripts/legacy/capture-legacy-storage.mjs`                                                              | Builds real historical commits in isolated temp git worktrees, drives actual legacy UI in Playwright, strips PII, writes real fixtures                                       | Cannot capture future client-side corruptions invented outside those 3 versions                   |
| Import old `localStorage` payloads & verify migration + reload persistence                          | `tests/unit/legacyFixtures.test.ts` + `tests/e2e/legacy-migration.spec.ts`                            | `npx vitest run tests/unit/legacyFixtures.test.ts` / `npx playwright test tests/e2e/legacy-migration.spec.ts` | Proves real `v4.1.4`, `v4.1.5`, `03aa5a2` payloads upgrade to `__vdSchema: 1`, render Pro views without `NaN`, survive reload, and recover from corrupt/future/quota storage | Cannot prove uncaptured user modifications outside tested fixture keys                            |
| Multi-floor stair + lift voids, ground coverage invariance, FAR & carpet/clear delta math           | `tests/unit/multiFloorChecklist.test.ts` + `tests/e2e/floor-site-boq.spec.ts`                         | `npx playwright test tests/e2e/floor-site-boq.spec.ts`                                                        | Proves hand-calculated `10×8 m` multi-floor void deductions, constant ground coverage, UI updates, and dark/light rendering                                                  | Visual aesthetics or overlap clarity on arbitrary user room polygons                              |
| Hover & keyboard-focus formula tooltips + RERA/bylaw notices in dark & light themes                 | `src/__tests__/proMetricTooltips.test.tsx`, `proNotices.test.tsx`, `tests/e2e/floor-site-boq.spec.ts` | `npm run test` / `npx playwright test tests/e2e/floor-site-boq.spec.ts`                                       | Proves `<FormulaTooltip />` opens accessible `role="tooltip"` popovers on hover/focus (`Escape` closes) and notices appear in UI & Paper/Blueprint themes                    | Reading comprehension or legal adequacy of disclaimer phrasing                                    |
| Check every route across Dark Blueprint, Light Paper, Accents & 390px/1280px contrast/a11y          | `tests/e2e/accessibility.spec.ts` + `tests/a11y-baseline.json`                                        | `npx playwright test tests/e2e/accessibility.spec.ts`                                                         | Runs Axe across `88` view states (`11` surfaces × `2` themes × `2` accents × `390/1280px`), blocking any new serious/critical violation + runtime/CSP error                  | Keyboard tab order ergonomics or fixing the 17 pre-existing baseline items until prioritized      |
| Visual inspection across Desktop (`1440×900`) & Mobile (`390×844`) in Blueprint & Paper             | `scripts/screenshot-pack.mjs`                                                                         | `node scripts/screenshot-pack.mjs`                                                                            | Produces `44` real headless PNGs + `reports/screenshots/index.html` contact sheet with `0` console/page errors                                                               | Visual judgement (overlaps, clipping, typography balance) — humans inspect the sheet              |
| Verify Academic & Pro Metric/Imperial DXF exports (`AC1009`, absent `$INSUNITS`, walls, layers)     | `tests/e2e/export-validation.spec.ts` (`dxf-parser`, optional Python `ezdxf`)                         | `npx playwright test tests/e2e/export-validation.spec.ts`                                                     | Parses real downloaded DXFs via `dxf-parser`, checks `$ACADVER=AC1009`, omitted `$INSUNITS`, finite coords, `A-WALL` exact `mm`/`in` runs (+ `ezdxf.audit()` when installed) | Behavior inside proprietary desktop viewers (`Autodesk Viewer`, `LibreCAD`, `AutoCAD`)            |
| Validate BOQ CSV quoting, formula-injection escaping, 2-decimal areas, Grand Total parity           | `tests/e2e/export-validation.spec.ts` (`csv-parse/sync`) + `tests/unit/concreteInvariants.test.ts`    | `npx playwright test tests/e2e/export-validation.spec.ts`                                                     | Parses real CSV downloads strictly, checks `= + - @` neutralization, 2-decimal rounding, and sum parity across all presets                                                   | Regional construction material pricing accuracy in Indian cities                                  |
| Check SVG/HTML escaping & live Print GFC popup under `vercel.json` CSP                              | `tests/e2e/export-validation.spec.ts`, `smoke.spec.ts`, `src/__tests__/securityEscaping.test.ts`      | `npm run test:e2e`                                                                                            | Validates SVGs with XML `DOMParser`, intercepts `window.open` Print GFC popup (`0` `<script>` tags, `print()` invoked), verifies `vercel.json` CSP headers                   | Physical printer pagination & PDF margin fidelity across browser print drivers                    |
| Verify concrete takeoff sanity, dense-column warnings & benchmark table sync                        | `tests/unit/concreteInvariants.test.ts` + `scripts/generate-concrete-benchmarks.mjs`                  | `npx vitest run tests/unit/concreteInvariants.test.ts`                                                        | Checks finite `>= 0` breakdown parts, floor/area monotonicity, `> 1 col / 6 m²` warning, and live sync with `docs/concrete-benchmarks.md`                                    | Structural engineering adequacy for site soil, wind, or seismic loads                             |
| Prepare stacked PR (`phase-b2-metrics-fixes -> phase-b-geometry`) & repo description update         | `scripts/maintainer/github-chores.mjs`                                                                | `node scripts/maintainer/github-chores.mjs create-pr --dry-run`                                               | Builds exact PR body from template + `AAA-PROGRESS.md` + `reports/verify-*.md` with zero token exposure                                                                      | Actually pushing commits or calling live GitHub API without maintainer's ephemeral `GITHUB_TOKEN` |

---

## 3. Continuous Integration (`/.github/workflows/ci.yml`)

Every `push` to `main` and every `pull_request` (including stacked PRs targeting non-`main` branches such as `phase-b-geometry`) triggers:

1. **`quality`**: `npm ci`, `npm run format:check`, `npm run lint`, `npm run typecheck`, `npm run test:coverage`, `npm run build`.
2. **`e2e`**: Chromium install + `npx playwright test tests/e2e/smoke.spec.ts tests/e2e/floor-site-boq.spec.ts`.
3. **`automated-verification`**: Reuses committed legacy fixtures (`tests/fixtures/legacy/*.json` — does NOT rebuild historical git worktrees in CI), runs `tests/unit/legacyFixtures.test.ts`, and runs `legacy-migration.spec.ts`, `export-validation.spec.ts`, and `accessibility.spec.ts`.

---

## 4. Still Needs a Human

Automation catches regressions fast, but **never substitutes** for the following human checks before public sign-off or construction use:

1. **Visual inspection of `reports/screenshots/index.html`:** Review all `44` PNG captures (`Desktop 1440×900` & `Mobile 390×844` × `Blueprint` & `Paper`) for overlapping badges, truncated labels, canvas framing, or contrast issues outside automated Axe rules (there are no automated pixel-diff baselines).
2. **External CAD Viewer round-trip check (`LibreCAD` & `Autodesk Viewer`):** Open exported Academic A3 and Pro Metric/Imperial DXF/SVG/PDF files in LibreCAD and Autodesk Viewer to confirm layer visibility, dimension styles, LTSCALE rendering, and print page margins. Note that local runs without Python `ezdxf` mark the optional `ezdxf` audit as `SKIPPED`.
3. **Licensed Civil / Structural Engineer review of BOQ heuristics:** Confirm column pedestal height (`1500 mm`), footing pad sizing/depths (`350 mm` / `450 mm`), tie-beam dimensions (`230×380 mm`), steel coefficient (`85 kg/m³`), and dense-column warnings against geotechnical soil bearing capacity (SBC), IS/local structural codes, and member load paths.
4. **Legal verification of RERA Section 2(k) carpet-area & municipal bylaws:** Check VectorDesk's conceptual `"RERA-style carpet area (clear area + internal partition footprint)"` readout and FAR/setback limits against official Gazette / IndiaCode statutory text and local municipal Development Control Regulations (DCR).
5. **Real physical mobile device testing:** Verify touch drag/pinch responsiveness, soft-keyboard viewport shifts, WebGL stability, and system print dialogs on real iOS/Android devices (automated E2E uses desktop Edge/Chromium SwiftShader emulation at `390×844`).
6. **Maintainer GitHub execution (`GITHUB_TOKEN`):** Push verified branches intentionally and run `create-pr` / `set-description` (or complete them in the GitHub web UI) when ready to publish the stacked PR.
