# VectorDesk 5.0 — Live Progress Log

**Last Updated:** 2026-12-06  
**Active Milestone:** Phase B.2 Complete + Full Close-Out Automation Suite (`Tasks A–H`)  
**Remote Sync Status:** `main` synced at `03aa5a2`; PR #10 open (`phase-b-geometry` @ `cb280ae` -> `main`); stacked branch `phase-b2-metrics-fixes` verified locally with Tasks A–H (ready for review/push on approval).

---

## What Is Done

- **Baseline & Engineering Hardening (`53482d7` -> `85e3d7a`):**
  - Untracked `node_modules/` and `dist/`, removed `ALL_SOURCE_CODE.md`, added MIT `LICENSE`, synced `__APP_VERSION__` from `package.json`, neutralized personal defaults, added `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, issue/PR templates, `.nvmrc`, `engines`, bundle `analyze`, ESLint 9 (`jsx-a11y` `'error'`), Prettier, Husky + `lint-staged`, Vitest + V8 coverage gates, DXF/SVG/STL/CSV golden snapshot tests, Playwright E2E smoke tests, CI/Dependabot workflows, reducer-based `useHistory` across Pro & Academic, versioned `storage.ts`, hash routing, `src/core/` CAD writers, Three.js code splitting + lazy loading (`100.53 kB` main entry vs `1,315.71 kB` pre-split), WebGL demand rendering (`threeLifecycle.ts`), Web Worker STL/Pro-DXF/BOQ offload (`cadExport.worker.ts`), Pointer Events split-pane drag, `useFocusTrap`, and `ErrorBoundary` diagnostics/backup recovery.
- **Phase A — Auth Honesty, Security & Cleanup (`e17e04d` -> `03aa5a2`):**
  - Replaced fake password authentication in `AuthModal.tsx` with honest **Create Profile / Continue as Guest / Demo Profile** flow and added `AuthProvider` & `ProjectStore` extension interfaces (`e17e04d`).
  - Escaped user-supplied strings across SVG/HTML/DXF exports and blocked CSV formula injection (`ecc9003`).
  - Fixed `storage.test.ts` `QuotaExceededError` spy for Node 22 / Linux CI (`d8f0c8a`), added strict CSP & browser hardening headers in `vercel.json` with script-free print popups (`e4793a8`), removed stale `public/orthoview3d-source-code.zip`, and gated `HeroProjectionStage.tsx` / `InteractiveOrb.tsx` Canvas 2D loops with `prefers-reduced-motion` and true off-screen rAF pause (`03aa5a2`).
- **Phase B — Geometry Correctness (`phase-b-geometry` branch, PR into `main`):**
  - Authored architecture plan (`docs/phase-b-plan.md`), mathematical formula spec (`docs/geometry-formulas.md`), and preset impact report (`docs/phase-b-impact.md`).
  - Built pure geometry kernel `src/utils/floorPlanGeometry.ts` (Shoelace polygon union areas, overlap deduplication, optional `ProRoom.polygon` for L-shaped/irregular rooms, canonical deduplicated exterior/interior walls with 4-tier corner trimming, opening clamping/deduplication, `buildWallSolidSpans`, `buildWall3DSegments`, and `buildJoinerySchedule`).
  - Wired `proMetrics.ts`, `proExport.ts` (BOQ, Joinery CSV, DXF, Fallback GFC SVG), `FloorPlan3DCanvas.tsx` (disjoint floor slabs + real 3D door/window cutouts + recessed frames/glass, zero z-fighting), `FloorPlanStudio.tsx`, and `BoqScheduleStudio.tsx` to the single canonical geometry source.
- **Phase B.2 — Metrics, Per-Floor Plans, Disclaimers & Security/DXF Fixes (`phase-b2-metrics-fixes` stacked on `phase-b-geometry`):**
  - Fixed `groundCoveragePct`, `achievedFar` (`actualPlanFar`), and `footprintFitsSetbackEnvelope` in `proMetrics.ts` to evaluate drawn building polygons and dimensions instead of setback envelope maximums, separating **Drawn Building Compliance** vs. **Allowable Envelope** in `SitePlanFarStudio.tsx`.
  - Replaced `||` truthiness fallbacks with nullish coalescing (`??`) across `proMetrics.ts`, `pro.ts`, `proExport.ts`, `ElevationSectionStudio.tsx`, and `SitePlanFarStudio.tsx` so explicit `0` plinth/parapet/setback values are preserved, with explicit validation banners.
  - Added per-floor `floorPlans?: FloorPlanLevel[]` support with upper-floor `stairVoidSqM` / `liftVoidSqM` slab void deductions (`floorIndex >= 1`), legacy v4.1 backward compatibility, and UI floor selector + void controls in `FloorPlanStudio.tsx`; removed redundant `plinthEnvelopeSqM`.
  - Decomposed wall footprints into `exteriorWallFootprintSqM` vs. `interiorWallFootprintSqM`, exposing **Net clear floor area** alongside **RERA-style carpet area (clear area + internal partition footprint)** (labelled **Estimate for non-apartment buildings**) and accessible `<FormulaTooltip />` help icons across `ProDashboard`, `FloorPlanStudio`, `SitePlanFarStudio`, `BoqScheduleStudio`, and `docs/geometry-formulas.md`.
  - Added in-app notice `"Estimate only. Verify against local rules and a qualified professional."` in `SitePlanFarStudio.tsx` and `BoqScheduleStudio.tsx`.
  - Resolved **TD-02** (replaced `ExportModal.tsx` `dangerouslySetInnerHTML` preview with `URL.createObjectURL(Blob)` `<img>` + enforced CSP E2E check) and **TD-08** (omitted R2000 `$INSUNITS` from strict `AC1009` R12 headers while keeping `$MEASUREMENT` and `$LUNITS`).
  - Added automated Phase B.2 close-out QA suite (Tasks A–H): real legacy `v4.1.4` / `v4.1.5` / `03aa5a2` storage capture & migration suites (`scripts/legacy/capture-legacy-storage.mjs`, `tests/fixtures/legacy/*.json`), `__vdSchema` upgrade & future-schema recovery fixes, interactive `<FormulaTooltip />` hover/focus popovers & BOQ breakdown tooltips, multi-floor/checklist & 88-state `@axe-core/playwright` scan (`0` new serious/critical violations), `dxf-parser` + `csv-parse` + XML `DOMParser` + Print popup E2E validation, concrete preset invariants + dense-column advisories (`docs/concrete-benchmarks.md`), unified `npm run verify:all` (`scripts/verify-all.mjs`) + PR CI verification job, `44`-shot visual contact sheet (`scripts/screenshot-pack.mjs`), dry-run GitHub chores helper (`scripts/maintainer/github-chores.mjs`), and `docs/AUTOMATED-CHECKS.md`.
  - Verified **`24` test files / `99` tests passing** (`85.76%` Stmts/Lines, `79.86%` Branches, `88.00%` Funcs), **`14` Playwright E2E tests passing across `5` spec files** (`88` Axe states, `0` new violations; optional Python `ezdxf` audit reported `SKIPPED` when absent), and **`41` built dist files (`1,496.75 kB`)**.

---

## Exact Next Steps (After Phase B PR Approval)

1. **Multi-Project Save, Load & Share (Phase 6.1):** Named Pro projects in `ProjectStore`, versioned JSON export/import, and compressed URL-hash sharing.
2. **Direct 2D Canvas Drafting (`FloorPlanStudio`, Phase 6.2):** Pointer-event wall/door/window drafting with snapping, ortho lock, and corner cleanup.
3. **Academic Expansion (Phase 6.3):** Development of Surfaces and Section of Solids (True Shape) using `three-bvh-csg`.
4. **Export & PWA (Phase 6.4):** glTF/GLB export, simple DXF import, and offline PWA manifest + service worker.
