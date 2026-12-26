# Stage 8 PR Body & Pre-Coding Plan — B.Tech Solids Realism, Planometric Diorama, Construction Engine & Learning UX (`S8-01` .. `S8-06`, `A5`, `A11`, `A15`)

**Base Branch:** `phase-cd-stage-7` (`cf2f246`, stacked while PR #18 awaits merge; final Stage 7–13 rollup must be retargeted to `main` after PR #18 merges)  
**Head Branch:** `phase-cd-stage-8`

---

## Pre-Coding Stage 8 Plan (`STAGE 8 ONLY`)

### A. Architectural Scope & File Map

1. **B.Tech Solids Studio Rig (`S8-01`, `src/render/scenes/academicSolidRig.ts`, `src/render/core/SharedAcademicRenderer.ts`, `src/components/Viewport3D.tsx`, `src/components/Sidebar.tsx`):**
   - Preserve `SharedAcademicRenderer` single WebGL2 context (`webgl2ContextsCreated <= 1`), enabling explicit `stencil: true` + per-blit stencil clearing.
   - Upgrade `Viewport3D` onto curated academic styles (`Technical Clay` / `Brushed Metal` / `Transparent Acrylic` / `Blueprint` / `Machined Tool Steel` preserving `RenderStyle` IDs cleanly), thick `LineSegments2` / `LineMaterial` (`EdgesGeometry`) silhouette outlines synced with resize, dashed hidden lines (`GreaterDepth`), two-pass stencil-capped hatched section cuts + world-space hatch UVs (`createSectionHatchTexture`), and a keyboard-operable draggable cut-plane handle (`Shift+Arrows` / toolbar / focusable slider grip).
   - Add glowing `HP`/`VP`/`PP` translucent glass planes (`depthWrite: false`, `renderOrder` ordered), projector dashed bounding lines (`LineDashedMaterial` animated cleanly with static `prefers-reduced-motion` safety), labelled projection plane/fold badges, and a cancellable tween controller (`src/render/controls/academicTween.ts`, keyboard pause/skip + instant reduced-motion snaps).

2. **Planometric 3D Textured Diorama & Presentation Mode (`S8-02`, `src/render/scenes/planometricDioramaScene.ts`, `src/components/Planometric3DCanvas.tsx`, `src/components/PlanometricStudio.tsx`):**
   - Keep existing 2D CAD SVG planometric sheet & `Export Planometric (SVG)` unchanged by default.
   - Add `2D CAD | 3D Diorama | Presentation` view toggle in `PlanometricStudio.tsx`, lazy-loading `Planometric3DCanvas` built on `ManagedViewport3D` (`hostId: 'planometric-3d'`) with world-UV PBR masonry/plaster/tile/timber materials, block room accents, true `35.264° / 45°` isometric & planometric camera presets, soft shadows, and uncluttered presentation backdrop mode.

3. **Optional Lambert Flat-Shaded 2D Orthographic Views (`S8-03`, `S8-06`, `src/components/ViewCanvas2D.tsx`, `src/components/OrthographicSheet.tsx`, `src/components/Sidebar.tsx`, `src/types/index.ts`):**
   - Add additive optional `DisplayOptions.showShaded2DViews?: boolean` (default `false`), toggling `THREE.MeshLambertMaterial({ flatShading: true })` directional face shading behind thick edges in `ViewCanvas2D` while keeping shared-renderer blit & exam DXF/SVG line exports completely unchanged (`S8-06`).

4. **Data-Driven `ConstructionStep` Engine (`S8-04`, `src/utils/constructionSteps.ts`, `src/components/ConstructionPlayer.tsx`, `src/components/LineSolverStudio.tsx`, `src/components/PlanometricStudio.tsx`, `src/components/AcademicStudioView.tsx`):**
   - Typed `ConstructionStep { id, title, explanation, primitives, highlights, hint }` generator covering `'lines'`, `'planometric'`, and `'orthographic'` (all supported solids).
   - Full keyboard-operable `ConstructionPlayer` (`Previous` `[` / `Next` `]` / `Show/Hide Construction Lines` / `Hint` `H` / `Final Answer` `F`) with `aria-live="polite"` step narration, reduced-motion safe SVG step highlighting inside `LineSolverStudio`, and synchronized solid/sheet highlights in `AcademicStudioView` & `PlanometricStudio`.

5. **Question Parser `"What I Understood"` UX & Practice / Timed Mock Test (`S8-05`, `src/utils/questionParser.ts`, `src/components/QuestionSolverModal.tsx`, `src/utils/practiceProgress.ts`, `src/components/QuizModal.tsx`, `src/__tests__/questionParser.test.ts`):**
   - Upgrade `questionParser.ts` to report `understood` parameters explicitly tagged `'parsed' | 'default'`, `missingFields`, and `unsupportedConditions` without silently fabricating missing facts; expose live editable `"What I Understood"` parameter fields + confidence badge in `QuestionSolverModal.tsx`; expand `questionParser.test.ts` to `32+` representative exam problems.
   - Upgrade `QuizModal.tsx` with pure `practiceProgress.ts`: tagged question bank filters (`Projection Rules`, `Lines & Traces`, `Solids & Sections`, `Planometric`), Timed Mock Test timer, persisted per-topic score history, weak-topic study links, validated progress JSON export/import, and original inline SVG achievement badges.

6. **Budgets, Goldens & Accessibility (`S8-06`):**
   - Zero Core Landing impact (`<= 101.55 kB` gz; all Stage 8 code resides in lazy Academic chunks).
   - Exam export goldens (`src/__tests__/exportGolden.test.ts` & `tests/e2e/export-validation.spec.ts`) remain bit-identical.
   - `0`-entry Axe baseline preserved across Academic studio, line solver, planometric diorama, and quiz/solver modals.

---

### B. Expected Screenshot Diffs (`390×844`, `768×1024`, `1440×900` × `blueprint` & `paper`)

1. **`academic-studio`:** Default view preserves `SharedAcademicRenderer` 1-context `Viewport3D` + `OrthographicSheet` with upgraded `Line2` silhouette crispness, subtle labeled `HP/VP/PP` plane badges & projector guides; interactive stencil section cut & shaded 2D views are opt-in toggles.
2. **`academic-dashboard` & `landing` / Pro views:** Unchanged in default screenshot pack; new Stage 8 modes (`Planometric 3D Diorama`, `Line Solver Step Engine`, `Question Solver What I Understood`, `Practice Mock Test`) captured and reviewed in dedicated Stage 8 screenshots.

---

### C. Target Stage 8 Acceptance Gates

| Gate ID        | Acceptance Target                                                                                   | Verification Method                    |
| -------------- | --------------------------------------------------------------------------------------------------- | -------------------------------------- |
| **S8-01**      | Solids studio rig (`Clay/Metal/Acrylic/Blueprint`), `Line2` edges, stencil cut + keyboard handle    | `src/__tests__/stage8Academic.test.ts` |
| **S8-02**      | Planometric 3D textured rooms diorama + Presentation mode + isometric preset (`0` idle renders)     | Unit + E2E (`stage8-academic.spec.ts`) |
| **S8-03**      | Optional Lambert flat-shaded 2D orthographic faces (`ViewCanvas2D` + shared `1`-context renderer)   | Unit + E2E                             |
| **S8-04**      | Data-driven `ConstructionStep` engine covering Lines, Planometric & Solids + keyboard-only solve    | Unit + E2E (`stage8-academic.spec.ts`) |
| **S8-05**      | Parser `32+` tests + editable `"What I Understood"` + Timed Mock Test / badges / JSON import-export | `src/__tests__/questionParser.test.ts` |
| **S8-06/A11y** | Unchanged exam DXF/SVG goldens, `0` Core Landing delta (`<= 101.55 kB` gz), `0` Axe serious nodes   | `verify:all -- --skip-legacy-build`    |

---

## Final Verification & Telemetry Results (`phase-cd-stage-8`)

### D. Automated Verification Summary (`npm run verify:all -- --skip-legacy-build`)

> Run after final edit (`Viewport3D.tsx`): **`9 PASS | 0 FAIL | 2 SKIPPED`** (`exit code 0`).

| Check                  | Status      | Measured Output / Details                                                                                              |
| ---------------------- | ----------- | ---------------------------------------------------------------------------------------------------------------------- |
| `format-check`         | **PASS**    | `4.0s` — All matched TS/TSX/CSS/MJS files Prettier-clean                                                               |
| `lint`                 | **PASS**    | `9.5s` — ESLint (`jsx-a11y` `'error'`) `0` errors                                                                      |
| `typecheck`            | **PASS**    | `5.3s` — Strict `tsc --noEmit` `0` errors                                                                              |
| `test-coverage`        | **PASS**    | `46.2s` — **`36` files / `166` tests passed** (`86.69%` Stmts, `80.06%` Branch, `87.03%` Funcs); Goldens bit-exact     |
| `build`                | **PASS**    | `9.9s` — `1,730` modules in `3.01s`; Core Landing `93,690 B` gz (`+1.49%` vs Stage 0, `7.86 kB` under `101.55 kB`)     |
| `test-e2e`             | **PASS**    | `4m 45.5s` — `parallel: 16 passed (2.2m)` \| `webgl (max 2 workers): 26 passed, 1 conditional skip (2.5m)`             |
| `legacy-capture`       | **SKIPPED** | `--skip-legacy-build` (reused committed `tests/fixtures/legacy/*.json`)                                                |
| `legacy-migration`     | **PASS**    | `46.2s` — `6` unit + `5` E2E (`03aa5a2`, `v4.1.4`, `v4.1.5`)                                                           |
| `accessibility-scan`   | **PASS**    | `3m 53.7s` — `0` serious/critical violations across **`88 + 20 (Stage 6) + 20 (Stage 7) + 12 (Stage 8) = 140` states** |
| `export-validation`    | **PASS**    | `20.1s` — `3` E2E (`dxf-parser`, `csv-parse`, `DOMParser`, Print popup)                                                |
| `optional-ezdxf-audit` | **SKIPPED** | Python `ezdxf` not installed locally (`A6` honest skip)                                                                |

### E. Measured Budgets & Stage 8 Probe / Visual Review (`VITE_E2E=1`)

- **Core Landing Bundle (`dist/`):** `index.html` (`779 B` gz) + `index.js` (`34,554 B` gz) + `vendor-react` (`43,127 B` gz) + `index.css` (`15,230 B` gz) = **`93,690 B` gz** (`7.86 kB` below `101.55 kB` ceiling); `.woff2` first-load **`48,256 B`** (`<= 60 kB`); lazy `AcademicStudioView` (`7.57 kB` gz), `academicSolidRig` (`6.93 kB` gz), `Planometric3DCanvas` (`2.67 kB` gz), `LineSolverStudio` (`4.20 kB` gz), `QuizModal` (`9.37 kB` gz), `QuestionSolverModal` (`3.94 kB` gz).
- **WebGL & Runtime Probes:** `planometric-3d` idle renders post-settle **`0`** (`2 -> 2` over `1.05 s`, `High` tier `Realistic` mode); `SharedAcademicRenderer` `<= 1` shared context check in `render-foundation.spec.ts` passed; `0` browser console/page/CSP errors across `44` `screenshot-pack.mjs` PNGs and `8` Stage 8 probe PNGs.
- **Visual Inspection Findings Logged (`docs/KNOWN-ISSUES.md`):** Verified Full 3D Y-axis stencil hatched section cap, Brushed Metal / Acrylic finishes, 3D textured Planometric diorama + cyclorama Presentation mode, Construction Engine Player, Editable `"What I Understood"`, and Timed Mock badges via `read_file`; logged minor default label proximities in `KI-02` (`LineSolverStudio` Q1) and `KI-03` (`OrthographicSheet`, scheduled for Stage 10).
