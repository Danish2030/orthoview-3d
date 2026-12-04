# VectorDesk 5.0 — QA Verification Matrix

Every phase must pass automated checks, dual-theme checks, viewport checks, and export integrity gates before advancing.

---

## 1. Automated CI & Local Quality Gates

| Gate                   | Command                     | Current Baseline (2026-12-04)                                                       | Target Threshold / Rule                                                                                                          |
| ---------------------- | --------------------------- | ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Clean Install          | `npm ci`                    | Lockfile verified (`286,383` B)                                                     | Must succeed cleanly on Node >=20 (`.nvmrc` = 22)                                                                                |
| TypeScript             | `npm run typecheck`         | **PASS** (`0` errors)                                                               | Strict mode, zero suppressed errors, zero unannotated `any`                                                                      |
| ESLint & A11y          | `npm run lint`              | **PASS** (`0` errors, `0` warnings)                                                 | `0` errors, `0` warnings (`jsx-a11y` strict rules `'error'`)                                                                     |
| Formatting             | `npm run format:check`      | Available (`Prettier`)                                                              | All changed files Prettier-clean                                                                                                 |
| Unit & Component Tests | `npm run test`              | **PASS** (`49` pass, `0` fail across `14` files)                                    | `100%` pass (`0` skipped)                                                                                                        |
| Coverage Gate          | `npm run test:coverage`     | **PASS** (`80.91%` Stmts/Lines, `71.66%` Branches, `86.00%` Funcs vs `75/75/75/65`) | Expand coverage from `src/utils/**` to `src/core/**` & `src/schemas/**`; never lower thresholds                                  |
| Production Build       | `npm run build` / `analyze` | **PASS** (`5.62s` build / `8.58s` analyze)                                          | Zero TS/Vite errors; track chunk budget in `dist/stats.html`                                                                     |
| Playwright E2E         | `npm run test:e2e`          | **PASS** (`2/2`, `24.7s`)                                                           | Expand per phase to cover mobile viewports, dark/light themes, 2D drafting, STL/DXF/SVG/CSV validation, zero console/page errors |

---

## 2. Functional & Cross-Cutting Verification Matrix

| Dimension                         | Test Surface                                                                        | Baseline Verified?                                               | Target Phase Validation                                                                                                             |
| --------------------------------- | ----------------------------------------------------------------------------------- | ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| **Themes**                        | Dark Blueprint (`blueprint`) & Light Drafting (`paper`)                             | Tested manually prior to 5.0                                     | Automated Playwright toggle + contrast check across both themes & all 4 accents (`mono`, `cyan`, `emerald`, `amber`)                |
| **Responsive Breakpoints**        | `360x740`, `390x844`, `768x1024`, `1024x768`, `1440x900`                            | Partially tested                                                 | Playwright loop asserting `documentElement.scrollWidth <= innerWidth` (no horizontal overflow)                                      |
| **3D WebGL Lifecycle**            | `Viewport3D`, `ViewCanvas2D`, `FloorPlan3DCanvas`, `Staircase3DCanvas`              | Unit (`disposeObject3D`) + E2E canvas check                      | Verify `renderer.info.memory` zero leak across solid switches, demand-mode idle (`0` idle rAF draws), context-loss overlay          |
| **Academic Projections & Solids** | All 17 `SOLID_PRESETS`, Line Solver, Planometric, Development, Section              | Unit (`geometryGenerators`, `projectionMath`) + Golden snapshots | Extend unit tests to 20+ exam questions, unfolding nets, true section areas                                                         |
| **Pro Builders Engine**           | Polygon areas, shared walls, 3D openings, 1:100 plot scale, BOQ, FAR                | Unit (`proUnitsAndMetrics`, `exportGolden`)                      | Assert `1000 mm` wall plots as `10 mm` at `1:100`, shared walls not double-counted, irregular L-shaped room polygon loop area exact |
| **Data Safety & Imports**         | `localStorage` migration, corrupt JSON, quota error, `.vectordesk.json`, DXF import | Unit (`storage.test.ts`, `ErrorBoundary.test.tsx`)               | Fuzz test malformed imports proving active `ProProjectState` stays untouched on validation failure                                  |
| **Security**                      | XSS in SVG/PDF/HTML export, DXF control chars, CSP headers                          | **Gap identified** (Phase 1B/10)                                 | Unit tests injecting `<script>alert(1)</script>`, `"?>`, and `\n0\nEOF` into titles/rooms; verify CSP preview compliance            |
| **Dual Deploy Targets**           | Vercel (`/`) & GitHub Pages (`/orthoview-3d/`)                                      | Config verified (`vite.config.ts`)                               | Verify base path, SPA fallback, Web Worker loading, and Service Worker scope on both build modes                                    |

---

## 3. Baseline Metric Tracking Table (Updated Every Phase)

| Metric                                       | Stage 0 Baseline (2026-12-04)                                                     | Target (v5.0)                                                   |
| -------------------------------------------- | --------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| Production bundle total (`dist/` raw)        | `1,427.05 kB` decimal (`41` files) vs `1,315.71 kB` single-bundle pre-split entry | Keep modular chunks lean; monitor heavy libs                    |
| Landing page initial payload (`HTML+JS+CSS`) | `346.89 kB` raw (`97.47 kB` gzip); `index-*.js` `100.53 kB` (`31.43 kB` gz)       | `<= 350 kB` raw (`< 100 kB` gzip)                               |
| Unit tests                                   | **49 passed, 0 failed** (`14` files)                                              | `100% passed` across `core`, `utils`, `schemas`, `components`   |
| Test coverage (`src/utils/**/*.ts`)          | **`80.91%` Stmts/Lines \| `71.66%` Branches \| `86.00%` Funcs**                   | `>= 80%` across `src/core/**`, `src/utils/**`, `src/schemas/**` |
| E2E Playwright suite                         | **2 passed (24.7s)**                                                              | Full multi-viewport, drafting, theme & export suite             |
| ESLint errors / warnings                     | `0` errors / `0` warnings                                                         | `0` errors / `0` warnings                                       |
| Repo size (`.git` / tracked files)           | `33.7 MB` `.git` / `122` tracked files                                            | No large binary blobs in `public/` (`remove source zip`)        |
| Lighthouse Performance                       | _Not run_                                                                         | Measure on built preview in Phase 11                            |
| Lighthouse Accessibility                     | _Not run_                                                                         | `>= 95` target                                                  |
| Lighthouse SEO                               | _Not run_                                                                         | `>= 95` target                                                  |
| Lighthouse PWA                               | _Not run_                                                                         | Verified after Phase 11 PWA evaluation                          |
