# VectorDesk — Live Progress Log

**Last Updated:** 2026-12-07  
**Active Milestone:** AAA Experience & Realism Program (v1.1 Amended) — **Stage 4 Complete (Awaiting Approval)**  
**Current Branch Status:** `main` at `fb3782c` (Stages 1 & 2 merged via PRs #12–#14); **`phase-cd-stage-3`** holds Stage 3 (`60d4a64`); **`phase-cd-stage-4`** stacked off `phase-cd-stage-3` with Stage 4 Materials & Texture Pipeline complete and awaiting PR review & Stage 5 kickoff.

---

## Program Progress (`phase-cd-stage-4`)

- **Stage 0 — Plan, ADR, Measurements & Risk Register (COMPLETE — `6766d31`):**
  - Captured `66` baseline PNGs across `390×844`, `768×1024`, and `1440×900` on `main@59f304c`; measured baseline bundles and WebGL proxy metrics; aligned all v1.1 Amendments (`A1`–`A17`) & Findings (`S-1`–`S-7`).
- **Stage 1 — Design System, Self-Hosted Fonts, Light Contrast, `S-1`, `S-2`, & `A10` (MERGED):**
  - Self-hosted `Inter Variable` + `JetBrains Mono`, stripped CDN calls, WCAG AA tokens, 21-primitive UI kit, unverified standards cleanup, `A10` unknown-field bag, `0`-entry Axe baseline across `88` states.
- **Stage 2 — Pro Workstation Shell, Command Palette, Shortcuts, Settings & Gallery (MERGED — `fb3782c`):**
  - Unified `ProWorkspaceShell` across all 7 Pro modules (`Technical`-only pre-Stage 3), Command Palette (`Ctrl/Cmd+K`), Keyboard Shortcuts (`?`), persisted `WorkspaceSettings`, and geometry-thumbnail Project Gallery.
- **Stage 3 — Render Foundation (`S-3`..`S-7`, `A3`, `A7`..`A9`, `A12`, `A15`) (COMPLETE on `phase-cd-stage-3`):**
  - **`src/render/core/` (`S3-01`, `S-7`, `A7`, `A12`, `A15`):** `units.ts` (`MM_TO_M = 0.001`), `ColorManagement.ts` (`SRGBColorSpace` + `ACESFilmicToneMapping` default), `QualityManager.ts` (`auto | low | medium | high` + `EXT_color_buffer_float` & WebGL2-unavailable Technical fallbacks), `ResourceTracker.ts`, `ContextLoss.ts`, `RenderLoop.ts` (`0` idle renders after normalized settle), `RenderProbe.ts`, `RenderHost.ts`, and `SharedAcademicRenderer.ts` (`5 -> 1` shared WebGL2 context across `Viewport3D` + 4 `ViewCanvas2D` canvases + `WEBGL_lose_context` recovery).
  - **Scene Merging, Lighting, Procedural PBR & Post (`S-5`, `S-6`, `A3`, `A8`, `A9`):** `buildingScene.ts` (`mergeGeometries` + world-space metre UVs bringing Floor Plan Low-tier down to **`9` draw calls** `<= 80`), `StudioLighting.ts` (`RoomEnvironment` neutral PMREM + metre shadows), `ProceduralMaterials.ts` (seeded offline `CanvasTexture` maps), `SafeGTAOPass.ts` (fixes r160 `defines.PERSPECTIVE_CAMERA` typo & full G-buffer/shader disposal), `PostPipeline.ts` (`SMAAPass` inside composer `A8`, zero daylight bloom `A9`), plus per-scene `MeshDepthMaterial` scoping in `RenderHost` fixing `WebGLShadowMap`'s stale `_depthMaterial.map` uniform leak (`0` leaked geometries/textures across 21 rapid switches).
  - **UI Switch (`A3`) & CI Split:** Exposed persisted `Technical | Shaded | Realistic` radio toggle on `ViewportRenderModeControl` + live StatusBar indicator + `390 px` responsive wrap; lazy `'render-core'` chunk (`68.2 kB` gz, `0 B` in Landing preloads; full Landing shell `+8.81% <= +10%`); split `tests/e2e/accessibility.spec.ts` into `blueprint`/`paper` jobs under `180 s`.
  - **Side-by-Side Tone Mapping (`A7`) & Docs:** Captured `ACES` vs `AgX` Realistic comparisons (keeping `ACESFilmicToneMapping` default); recorded full Stage 3 plan & results in [`docs/pr/STAGE-03.md`](pr/STAGE-03.md).
- **Stage 4 — Materials & Texture Pipeline (`S4-01`..`S4-04`, `A10`, `A13`) (COMPLETE on `phase-cd-stage-4`):**
  - **Bundle Audit & Deferrals:** Deferred `questionParser.ts`, moved `proGallery`/`proPresets` into lazy `ProDashboard`, extracted lazy `AcademicStudioView` + `ResetProjectModal`, and split `'render-pack'` (`7,038 B` gz JS, `0 B` external raster images) cleanly — reducing Core Landing from `100,920 B` down to **`91,918 B` gz** (`-9,002 B` / `-0.43%` vs Stage 0).
  - **PBR Library, World UVs & Procedural Fallbacks:** Implemented `15` calibrated architectural PBR materials (`brick-clay` through `fabric`) in `src/render/materials/library.ts` + deterministic offline `ProceduralMaterials.ts` generators (`0 B` downloaded assets), pure `computeWorldSpaceBoxUV` / `applyWorldSpaceBoxUVs` in `src/render/materials/uv.ts`, and tier-gated float glass (`Standard` transparent on Low, `Physical` IOR/transmission on Medium/High).
  - **Texture Pipeline & Manifest Fallback:** Added `scripts/optimize-textures.mjs` (validating `'wasm-unsafe-eval'` in `vercel.json` `A13`, `<= 3.0 MB` budget, `--check` verification), generated `public/render-pack/materials/manifest.json` (`proceduralOnly: true`, `0 B`), added strict `parseMaterialsManifest` + graceful fallback + `ToastHost` alert in `textureLoader.ts`, and updated `docs/ASSET-LICENSES.md`.
  - **Per-Surface `MaterialPicker`, Undo/Redo & Schema (`A10`):** Added additive optional `ProProjectState.render?: { materials, paintColors }` keeping `__vdSchema = 1` (`docs/ROLLBACK.md` + legacy fixtures `v4.1.4`/`v4.1.5`/`03aa5a2`), wired `HistoryUpdateOptions` (`coalesceKey`) through `useProProjectState` / `ProWorkspace` / `FloorPlanStudio`, and built accessible `MaterialPicker` inspector UI (`docs/pr/STAGE-04.md`).

---

## Prior Completed Milestones (`main@59f304c`)

- **Baseline & Engineering Hardening (`53482d7` -> `85e3d7a`):** MIT `LICENSE`, ESLint (`jsx-a11y` `'error'`), Prettier, Husky + `lint-staged`, Vitest + V8 coverage gates, DXF/SVG/STL/CSV golden tests, Playwright E2E smoke tests, `useHistory`, versioned `storage.ts`, `threeLifecycle.ts`, Web Worker exports, `useFocusTrap`, `ErrorBoundary`.
- **Phase A — Auth Honesty, Security & Cleanup (`e17e04d` -> `03aa5a2`):** Honest local profile UI (`Create Profile` / `Continue as Guest`), `AuthProvider`/`ProjectStore`, SVG/HTML/DXF/CSV formula injection sanitization, `vercel.json` CSP headers, `HeroProjectionStage`/`InteractiveOrb` `prefers-reduced-motion` + offscreen pause.
- **Phase B & B.2 — Geometry Correctness, Multi-Floor, Storage Safety & Close-Out Automation (`59f304c`):** Canonical `floorPlanGeometry.ts`, per-floor `floorPlans` with upper voids, drawn FAR & coverage vs allowable envelope separation, `<FormulaTooltip />`, `"Estimate only"` notices, TD-02 `blob:` SVG preview, TD-08 strict `AC1009` DXF alignment, immutable `.backup-pre-v1` + `.backup-corrupt-*`, debounced autosave, `tests/fixtures/legacy/*.json`, 88-state Axe scan, `dxf-parser`/`csv-parse`/`DOMParser` E2E validation, and unified `verify:all`.

---

## Exact Next Step (`A1`)

- Push `phase-cd-stage-4` and open PR into `phase-cd-stage-3` (`https://github.com/Danish2030/orthoview-3d/compare/phase-cd-stage-3...phase-cd-stage-4?expand=1`) using [`docs/pr/STAGE-04.md`](pr/STAGE-04.md), then reply **`APPROVED STAGE 5`** to begin Stage 5.
