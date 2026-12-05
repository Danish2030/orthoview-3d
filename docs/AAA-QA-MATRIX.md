# VectorDesk 5.0 — QA Verification Matrix

Every phase must pass automated checks, dual-theme checks, viewport checks, and export integrity gates before advancing.

---

## 1. Automated CI & Local Quality Gates

| Gate                   | Command                     | Phase B.2 Measured (`2026-12-05`)                                                   | Target Threshold / Rule                                                                                                          |
| ---------------------- | --------------------------- | ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Clean Install          | `npm ci`                    | Lockfile present (`package-lock.json`)                                              | Must succeed cleanly on Node >=20 (`.nvmrc` = 22)                                                                                |
| TypeScript             | `npm run typecheck`         | **PASS** (`0` errors)                                                               | Strict mode, zero suppressed errors, zero unannotated `any`                                                                      |
| ESLint & A11y          | `npm run lint`              | **PASS** (`0` errors, `0` warnings)                                                 | `0` errors, `0` warnings (`jsx-a11y` strict rules `'error'`)                                                                     |
| Formatting             | `npm run format:check`      | **PASS** (`Prettier`)                                                               | All changed files Prettier-clean                                                                                                 |
| Unit & Component Tests | `npm run test`              | **PASS** (`80` pass, `0` fail across `20` files)                                    | `100%` pass (`0` skipped)                                                                                                        |
| Coverage Gate          | `npm run test:coverage`     | **PASS** (`85.31%` Stmts/Lines, `79.15%` Branches, `87.80%` Funcs vs `75/75/75/65`) | Expand coverage from `src/utils/**` to `src/core/**` & `src/schemas/**`; never lower thresholds                                  |
| Production Build       | `npm run build` / `analyze` | **PASS** (`3.84s` build on Commit 7; `1,482.29 kB` total across `42` files)         | Zero TS/Vite errors; track chunk budget in `dist/stats.html`                                                                     |
| Playwright E2E         | `npm run test:e2e`          | **PASS** (`3/3` incl. enforced CSP & `blob:` SVG `<img>` preview)                   | Expand per phase to cover mobile viewports, dark/light themes, 2D drafting, STL/DXF/SVG/CSV validation, zero console/page errors |

---

## 2. Functional & Cross-Cutting Verification Matrix

| Dimension                         | Test Surface                                                           | Baseline Verified?                                                                       | Target Phase Validation                                                                                                          |
| --------------------------------- | ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| **Themes**                        | Dark Blueprint (`blueprint`) & Light Drafting (`paper`)                | Tested manually prior to 5.0                                                             | Automated Playwright toggle + contrast check across both themes & all 4 accents (`mono`, `cyan`, `emerald`, `amber`)             |
| **Responsive Breakpoints**        | `360x740`, `390x844`, `768x1024`, `1024x768`, `1440x900`               | Partially tested                                                                         | Playwright loop asserting `documentElement.scrollWidth <= innerWidth` (no horizontal overflow)                                   |
| **3D WebGL Lifecycle**            | `Viewport3D`, `ViewCanvas2D`, `FloorPlan3DCanvas`, `Staircase3DCanvas` | Unit (`disposeObject3D`) + E2E canvas check                                              | Verify `renderer.info.memory` zero leak across solid switches, demand-mode idle (`0` idle rAF draws), context-loss overlay       |
| **Academic Projections & Solids** | All 17 `SOLID_PRESETS`, Line Solver, Planometric, Development, Section | Unit (`geometryGenerators`, `projectionMath`) + Golden snapshots                         | Extend unit tests to 20+ exam questions, unfolding nets, true section areas                                                      |
| Pro Builders Engine               | Polygon areas, shared walls, multi-floor voids, RERA est., FAR, BOQ    | **Phase B.2 Verified** (`floorPlanGeometry`, `proUnitsAndMetrics`, RTL tooltips/notices) | Exact Shoelace union, deduplicated shared walls, upper-floor voids, Net Clear & RERA-style carpet estimate, drawn coverage & FAR |
| **Security**                      | XSS in SVG/PDF/HTML export, DXF control chars, CSP headers             | **Phase A + B.2 Verified** (`securityEscaping`, `securityHeaders`, E2E)                  | Escaped SVG/HTML/CSV/DXF, `blob:` `<img>` preview (TD-02), strict `AC1009` DXF (TD-08), strict `vercel.json` CSP verified in E2E |
| **Dual Deploy Targets**           | Vercel (`/`) & GitHub Pages (`/orthoview-3d/`)                         | Config verified (`vite.config.ts`)                                                       | Verify base path, SPA fallback, Web Worker loading, and Service Worker scope on both build modes                                 |

---

## 3. Baseline Metric Tracking Table (Updated Every Phase)

| Metric                                       | Phase B.2 Current (`2026-12-05`)                                                                                       | Target (v5.0)                                                   |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| Production bundle total (`dist/` raw)        | `1,482.29 kB` decimal (`42` files, `1,482,294` B) vs `1,315.71 kB` single-bundle pre-split entry                       | Keep modular chunks lean; monitor heavy libs                    |
| Landing page initial payload (`HTML+JS+CSS`) | `306.95 kB` core (`88.77 kB` gz: `index.html` + `index.js` + `vendor-react` + `index.css`; `+44.92 kB` `vendor-icons`) | `<= 350 kB` raw (`< 100 kB` gzip)                               |
| Unit tests                                   | **80 passed, 0 failed** (`20` files, incl. Phase B + B.2 geometry/metrics/notices/tooltips)                            | `100% passed` across `core`, `utils`, `schemas`, `components`   |
| Test coverage (`src/utils/**/*.ts`)          | **`85.31%` Stmts/Lines \| `79.15%` Branches \| `87.80%` Funcs** (`floorPlanGeometry` `93.83%`, `proMetrics` `96.01%`)  | `>= 80%` across `src/core/**`, `src/utils/**`, `src/schemas/**` |
| E2E Playwright suite                         | **3 passed (Edge/Chromium, incl. enforced CSP & `blob:` SVG preview)**                                                 | Full multi-viewport, drafting, theme & export suite             |
| ESLint errors / warnings                     | `0` errors / `0` warnings                                                                                              | `0` errors / `0` warnings                                       |
| Tracked files                                | `142` tracked files                                                                                                    | No large binary blobs in `public/` (`remove source zip`)        |
| Lighthouse Performance                       | _Not run_                                                                                                              | Measure on built preview in Phase 11                            |
| Lighthouse Accessibility                     | _Not run_                                                                                                              | `>= 95` target                                                  |
| Lighthouse SEO                               | _Not run_                                                                                                              | `>= 95` target                                                  |
| Lighthouse PWA                               | _Not run_                                                                                                              | Verified after Phase 11 PWA evaluation                          |
