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
