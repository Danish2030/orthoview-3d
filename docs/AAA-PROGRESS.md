# VectorDesk — Live Progress Log

**Last Updated:** 2026-12-07  
**Active Milestone:** AAA Experience & Realism Program — **Stage 0 (Plan, ADR & Baseline Measurements)**  
**Current Branch Status:** `main` synced at `59f304c`; `phase-cd-experience` created off `59f304c` with docs-only Stage 0 deliverables (`docs/AAA-EXPERIENCE-AND-REALISM-BRIEF.md`, `docs/experience-and-render-plan.md`, `docs/adr/0001-render-architecture.md`, `docs/BACKLOG.md`, updated `AAA-PROGRESS.md` & `AAA-QA-MATRIX.md`). Zero application code touched; awaiting Stage 0 plan approval before Stage 1.

---

## Program Progress (`phase-cd-experience`)

- **Stage 0 — Architecture Plan, ADR & Baseline Audit (CURRENT — Awaiting Approval):**
  - Captured `66` real screenshots across `390×844`, `768×1024`, and `1440×900` (`blueprint` & `paper`) on `main@59f304c`.
  - Audited visual/UI defects, Accessibility allowlist (`10` baseline exceptions in `tests/a11y-baseline.json`), and all existing 3D/2D modules (`Viewport3D`, `ViewCanvas2D`, `FloorPlan3DCanvas`, `Staircase3DCanvas`, `PlanometricStudio`, Pro modules).
  - Measured `dist/` exact raw & gzip landing/lazy chunk sizes (`92.32 kB` gz core / `102.47 kB` gz incl. `vendor-icons`, `155.39 kB` gz `vendor-three`) and WebGL frame telemetry via an uncommitted scratch probe (discovering `120–125` un-merged draw calls on `FloorPlan3DCanvas`, `5` simultaneous WebGL2 contexts on `#/studio`, and a post-drag damping convergence bug in `threeLifecycle.ts:136`).
  - Verified installed `three@^0.160.0` APIs (`AgXToneMapping: 6`, `OutputPass`, `RoomEnvironment`, `Sky`, `CSM`, `Line2`, plus upstream `GTAOPass.js:64/150` bugs to patch in Stage 3) and external compatibility constraints (`three-gpu-pathtracer@0.0.30` -> React 19 + `three >= 0.187.0`).
  - Authored `docs/experience-and-render-plan.md`, `docs/adr/0001-render-architecture.md`, and `docs/BACKLOG.md` with curated CC0 download checklist (`assets-src/`).

---

## Prior Completed Milestones (`main@59f304c`)

- **Baseline & Engineering Hardening (`53482d7` -> `85e3d7a`):** MIT `LICENSE`, contributor/security docs, ESLint (`jsx-a11y` `'error'`), Prettier, Husky + `lint-staged`, Vitest + V8 coverage gates, DXF/SVG/STL/CSV golden tests, Playwright E2E smoke tests, `useHistory`, versioned `storage.ts`, `threeLifecycle.ts`, Web Worker exports, `useFocusTrap`, `ErrorBoundary`.
- **Phase A — Auth Honesty, Security & Cleanup (`e17e04d` -> `03aa5a2`):** Honest local profile UI (`Create Profile` / `Continue as Guest`), `AuthProvider`/`ProjectStore`, SVG/HTML/DXF/CSV formula injection sanitization, `vercel.json` CSP headers, `HeroProjectionStage`/`InteractiveOrb` `prefers-reduced-motion` + offscreen pause.
- **Phase B & B.2 — Geometry Correctness, Multi-Floor, Storage Safety & Close-Out Automation (PRs #10 & #11, merged into `main@59f304c`):**
  - Canonical `src/utils/floorPlanGeometry.ts` (`buildFloorPlanGeometry`, `buildWall3DSegments`, `buildJoinerySchedule`), per-floor `floorPlans` with upper stair/lift voids, drawn FAR & ground coverage vs allowable envelope separation, `<FormulaTooltip />`, `"Estimate only"` notices, TD-02 `blob:` SVG preview, TD-08 strict `AC1009` DXF alignment (`$INSUNITS` omitted), immutable `.backup-pre-v1` + max-3 `.backup-corrupt-*`, 300ms debounced autosave + `ProSaveStatusBadge`, `tests/fixtures/legacy/*.json`, 88-state `@axe-core/playwright` scan (`tests/a11y-baseline.json`), `dxf-parser`/`csv-parse`/`DOMParser` E2E validation, and unified `npm run verify:all`.

---

## Exact Next Step

- User reviews and approves Stage 0 PR (`phase-cd-experience -> main`), then replies **`APPROVED STAGE 1`** to start **Stage 1: Design System & Self-Hosted Fonts**.
