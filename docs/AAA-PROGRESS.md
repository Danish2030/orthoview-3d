# VectorDesk — Live Progress Log

**Last Updated:** 2026-12-07  
**Active Milestone:** AAA Experience & Realism Program (v1.1 Amended) — **Stage 0 Complete (Awaiting Approval)**  
**Current Branch Status:** `main` synced at `59f304c`; `phase-cd-experience` branched from `59f304c` with docs-only Stage 0 deliverables (`AAA-EXPERIENCE-AND-REALISM-BRIEF.md`, `AAA-PROGRAM-AMENDMENTS.md`, `experience-and-render-plan.md`, `adr/0001-render-architecture.md`, `RISK-REGISTER.md`, `BACKLOG.md`, `AAA-PROGRESS.md`, `AAA-QA-MATRIX.md`, `pr/STAGE-00.md`). Zero application code touched; awaiting Stage 0 review & approval (`APPROVED STAGE 1`).

---

## Program Progress (`phase-cd-experience`)

- **Stage 0 — Plan, ADR, Measurements & Risk Register (COMPLETE — Docs Only, Awaiting PR & Approval):**
  - Captured `66` real baseline PNGs across `390×844`, `768×1024`, and `1440×900` (`blueprint` & `paper`) on `main@59f304c`.
  - Audited UI/UX bugs (`HeroProjectionStage` paper contrast, `Dashboard` mixed dark cards, `OrthographicSheet` overlaps & `390px` `TitleBlock` clip, `ProDashboard` KPI wrapping & odd 7-card grid, `ProWorkspace` mobile clip), Standards wording (`S-1`: `IS 962 CAD`, `IS 732 / NBC`, `ISO 128`, `IS 1200`), Fonts (`S-2`), Sanitizer unknown-field stripping (`A10` at `src/types/pro.ts:1211-1226`), and Accessibility baseline (`10` rules / `182` nodes in `tests/a11y-baseline.json`).
  - Measured `dist/` bundle bytes (`92.32 kB` gz core / `102.47 kB` gz incl. `vendor-icons`; `155.39 kB` gz `vendor-three`) and uncommitted WebGL telemetry (`5` concurrent contexts on `#/studio`, `120–125` un-merged draw calls on `FloorPlan3DCanvas`, `23–50` idle damping frames `4.5s` post-drag via `threeLifecycle.ts:135`).
  - Audited `three@0.160.0` JSM internals (`GTAOPass.js:64` `definesPERSPECTIVE_CAMERA` typo & `:150-163` leaked `dispose()` materials/depthTexture) and aligned all v1.1 Amendments (`A1`–`A17`) & Findings (`S-1`–`S-7`) across `docs/adr/0001-render-architecture.md`, `docs/experience-and-render-plan.md`, `docs/BACKLOG.md`, `docs/RISK-REGISTER.md`, `docs/AAA-QA-MATRIX.md`, and `docs/pr/STAGE-00.md`.
  - Verified clean tree via `node scripts/verify-all.mjs --skip-legacy-build` (**`9 PASS | 0 FAIL | 2 SKIPPED`**).

---

## Prior Completed Milestones (`main@59f304c`)

- **Baseline & Engineering Hardening (`53482d7` -> `85e3d7a`):** MIT `LICENSE`, ESLint (`jsx-a11y` `'error'`), Prettier, Husky + `lint-staged`, Vitest + V8 coverage gates, DXF/SVG/STL/CSV golden tests, Playwright E2E smoke tests, `useHistory`, versioned `storage.ts`, `threeLifecycle.ts`, Web Worker exports, `useFocusTrap`, `ErrorBoundary`.
- **Phase A — Auth Honesty, Security & Cleanup (`e17e04d` -> `03aa5a2`):** Honest local profile UI (`Create Profile` / `Continue as Guest`), `AuthProvider`/`ProjectStore`, SVG/HTML/DXF/CSV formula injection sanitization, `vercel.json` CSP headers, `HeroProjectionStage`/`InteractiveOrb` `prefers-reduced-motion` + offscreen pause.
- **Phase B & B.2 — Geometry Correctness, Multi-Floor, Storage Safety & Close-Out Automation (`59f304c`):** Canonical `floorPlanGeometry.ts`, per-floor `floorPlans` with upper voids, drawn FAR & coverage vs allowable envelope separation, `<FormulaTooltip />`, `"Estimate only"` notices, TD-02 `blob:` SVG preview, TD-08 strict `AC1009` DXF alignment, immutable `.backup-pre-v1` + `.backup-corrupt-*`, debounced autosave, `tests/fixtures/legacy/*.json`, 88-state Axe scan, `dxf-parser`/`csv-parse`/`DOMParser` E2E validation, and unified `verify:all`.

---

## Exact Next Step (`A1`)

- Open Docs-Only PR from `phase-cd-experience` -> `main` using `docs/pr/STAGE-00.md` and reply **`APPROVED STAGE 1`** to begin Stage 1.
