# VectorDesk — Live Progress Log

**Last Updated:** 2026-12-07  
**Active Milestone:** AAA Experience & Realism Program (v1.1 Amended) — **Stage 1 Complete (Awaiting Approval)**  
**Current Branch Status:** `main` at `59f304c`; `phase-cd-experience` at `6766d31` (Stage 0 docs); **`phase-cd-stage-1`** stacked on `6766d31` with full Stage 1 implementation + docs, awaiting Stage 1 PR review & `APPROVED STAGE 2`.

---

## Program Progress (`phase-cd-stage-1`)

- **Stage 0 — Plan, ADR, Measurements & Risk Register (COMPLETE — `6766d31`):**
  - Captured `66` baseline PNGs across `390×844`, `768×1024`, and `1440×900` on `main@59f304c`; measured baseline bundles and WebGL proxy metrics; aligned all v1.1 Amendments (`A1`–`A17`) & Findings (`S-1`–`S-7`).
- **Stage 1 — Design System, Self-Hosted Fonts, Light Contrast, `S-1`, `S-2`, & `A10` (COMPLETE — Awaiting `APPROVED STAGE 2`):**
  - Saved verbatim Nerd Master Prompt into `docs/AAA-NERD-MASTER-PROMPT.md` (`4f99df5`).
  - Recorded pre-coding visual diffs & planned Axe removals in `docs/pr/STAGE-01.md` (`5e050ff`).
  - **`S-2` Self-hosted fonts & CSP (`ade48b8`):** Self-hosted `Inter Variable` Latin (`48,256 B <= 60 kB`, preloaded) + lazy `JetBrains Mono` (`21,168 B` + `21,860 B`); stripped Google Fonts CDN from `index.html` and `vercel.json` CSP. Landing entry transfer `+4.57%` (`102.47 kB` -> `104.63 kB` gz).
  - **`A10` Sanitizer (`094de0f`):** Preserved unknown fields in bounded opaque bag (`_preservedUnknown`, max `16 KB` / `32` keys / depth `4`, never rendered or exported) + tests in `src/__tests__/sanitizerUnknownFields.test.ts`.
  - **Design System (`bdd196e`):** Added semantic surface/ink/accent/spacing/radius/elevation/focus/motion/z-index tokens in `src/styles/tokens.css`, WCAG AA dual-token light accents (`lightHex` + `lightTextHex`) in `src/utils/accentTheme.ts`, full 21-primitive library in `src/components/ui/` (incl. `NumericInput` with feet-inches parser `10'6"` & visible error state), and unit tests (`src/__tests__/designSystemUi.test.tsx`).
  - **`S-1` Standards Cleanup (`1744137`, `94516be`):** Removed unverified badges (`IS 962 CAD`, `IS 732 / NBC`, `DSR 2026`, `Bylaws 2026`), reframed textbook references (`TheoryModal`, `QuizModal`, `dailyChallenges.ts`, `solidPresets.ts`), and updated BOQ CSV (`IS 1200`/`IS 1786`) with intentional 2-line CSV snapshot update (`DXF`/`SVG`/`STL` unchanged).
  - **Light-mode Contrast & Axe Zero Baseline (`ee3f28b`):** Fixed hardcoded dark cards (`HeroProjectionStage`, `Dashboard`), Pro launch CTA contrast (`bg-sky-700`), `useViewportKeyboard` shared `A5` interactive canvas accessibility (`HeroProjectionStage`, `InteractiveOrb`, `Viewport3D`, `FloorPlan3DCanvas`, `Staircase3DCanvas`), `ViewCube` label parity, and mobile `button-name`/`select-name`/`scrollable-region-focusable` across all studios -> shrunk `tests/a11y-baseline.json` from **`17` entries (`182` nodes) to `0` (`0` violations across `88` scanned states)** + automated `A5` Playwright assertions.
  - **Docs & Screenshots:** Authored [`docs/AAA-DESIGN-SYSTEM.md`](AAA-DESIGN-SYSTEM.md), updated [`docs/pr/STAGE-01.md`](pr/STAGE-01.md), refreshed `44` pack + `7` tablet/4-accent screenshots (`0` errors).

---

## Prior Completed Milestones (`main@59f304c`)

- **Baseline & Engineering Hardening (`53482d7` -> `85e3d7a`):** MIT `LICENSE`, ESLint (`jsx-a11y` `'error'`), Prettier, Husky + `lint-staged`, Vitest + V8 coverage gates, DXF/SVG/STL/CSV golden tests, Playwright E2E smoke tests, `useHistory`, versioned `storage.ts`, `threeLifecycle.ts`, Web Worker exports, `useFocusTrap`, `ErrorBoundary`.
- **Phase A — Auth Honesty, Security & Cleanup (`e17e04d` -> `03aa5a2`):** Honest local profile UI (`Create Profile` / `Continue as Guest`), `AuthProvider`/`ProjectStore`, SVG/HTML/DXF/CSV formula injection sanitization, `vercel.json` CSP headers, `HeroProjectionStage`/`InteractiveOrb` `prefers-reduced-motion` + offscreen pause.
- **Phase B & B.2 — Geometry Correctness, Multi-Floor, Storage Safety & Close-Out Automation (`59f304c`):** Canonical `floorPlanGeometry.ts`, per-floor `floorPlans` with upper voids, drawn FAR & coverage vs allowable envelope separation, `<FormulaTooltip />`, `"Estimate only"` notices, TD-02 `blob:` SVG preview, TD-08 strict `AC1009` DXF alignment, immutable `.backup-pre-v1` + `.backup-corrupt-*`, debounced autosave, `tests/fixtures/legacy/*.json`, 88-state Axe scan, `dxf-parser`/`csv-parse`/`DOMParser` E2E validation, and unified `verify:all`.

---

## Exact Next Step (`A1`)

- Push `phase-cd-stage-1` and open PR into `phase-cd-experience` (or updated target base) using [`docs/pr/STAGE-01.md`](pr/STAGE-01.md), then reply **`APPROVED STAGE 2`** to begin Stage 2.
