# VectorDesk — Live Progress Log

**Last Updated:** 2026-12-08  
**Active Milestone:** AAA Experience & Realism Program (v1.1 Amended) — **Stage 7 Active (Stacked off Stage 6 / PR #18 Green)**  
**Current Branch Status:** `main` at `536bf6b` (PRs #12–#17 merged); `phase-cd-stage-6` (`568bddb`, PR #18 open & all CI checks green); **`phase-cd-stage-7`** stacked off `phase-cd-stage-6` — _note: final rollup PR must be retargeted to `main` after PR #18 merges_.

---

## Program Progress (`phase-cd-stage-6`)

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

- **Stage 5 — Exterior Realism (`S5-01`..`S5-05`, `A9`, `A10`, `A11`, `A12`) (COMPLETE on `phase-cd-stage-5`):**
  - **Pure NOAA Solar Engine (`S5-01`):** Added `src/render/lighting/solar.ts` (Julian Day, declination, equation of time, atmospheric refraction, NaN-free polar clamping, Y-up sun vector, manual date/time/lat/lon with zero `navigator.geolocation`) and `tests/unit/solarRig.test.ts` validated within `1.0°` against NOAA benchmarks across Boulder, New York, London, Tokyo, and Sydney.
  - **Physical Sky, Fitted Shadows & Night Glow (`S5-02`, `S5-03`, `A9`):** Added `src/render/lighting/sunSky.ts` (Preetham `Sky` on Medium/High + lightweight fallback on Low/Night, metre-fitted `PCFSoftShadowMap` frustum & texel-proportional `normalBias`, moonlight fill + capped `<= 0.85` warm night window emissive preventing daylight/night bloom).
  - **Roofs, Chajjas, Balconies & Seeded Site Context (`S5-04`, `S5-05`):** Upgraded `buildingScene.ts` with real `flat` parapet, `mono`, and `gable` roofs, merged exterior window chajjas, and balcony railings; added `src/render/scenes/siteScene.ts` (grass plot terrain with world UVs, compound wall & steel gate, abutting asphalt road/sidewalk/driveway, merged configurable neighbour massing, and `mulberry32`-seeded `InstancedMesh` trees with `prefers-reduced-motion` sway stop).
  - **UI, Additive Schema & Bundle Budget (`A10`):** Added lazy `src/components/render/ExteriorControls.tsx` (`2.95 kB` gz), cancellable `Corner | Front | Aerial` camera presets, and additive `render.time` / `render.exterior` (`__vdSchema = 1`, legacy fixtures verified). Core Landing measured **`92,644 B` gz** (`8.91 kB` headroom under `101.5 kB`; `0 B` external exterior pack downloads; `33` Vitest suites / `148` tests passing).

- **Stage 6 — Interior Realism & Walkthrough (`S6-01`..`S6-05`, `A5`, `A10`, `A13`) (COMPLETE on `phase-cd-stage-6`):**
  - **Room Finishes & Canonical Cutout Joinery (`S6-01`):** Added `src/render/scenes/interiorScene.ts` with room-category default finishes (`living`, `bedroom`, `kitchen`, `bath`, `shop`, `other`), per-room editable floor/skirting/ceiling overrides, doorway-aware perimeter skirting, hinged timber door leaves with brushed-steel lever handles, and window mullions matched 1:1 to `buildWall3DSegments` cutouts.
  - **Procedural Furniture Catalog & Collision/Snap Helpers (`S6-02`):** Added `src/render/interior/furnitureCatalog.ts` (`10` parametric catalog items, `0 B` external transfer under `<= 3.5 MB`), wall-snap with clearance, AABB wall & sibling collision checks, non-crashing small-room warnings, and `mulberry32` deterministic auto-layout.
  - **Capped Shadowless Interior Lighting (`S6-03`, `A9`):** Enforced `<= 4` shadowless warm `PointLight`s per view plus emissive ceiling luminaires capped `<= 0.85` (below HDR bloom threshold) paired with High-tier `SafeGTAOPass`.
  - **First-Person Walkthrough (`S6-04`, `A5`):** Added `src/render/controls/walkthrough.ts` (`1.6 m` eye height, `0.24 m` capsule vs canonical `buildWall3DSegments` wall/sill colliders with clear doorway passage, `WASD`/Arrows + pointer lock with `Esc` exit, touch drag-look, accessible `>= 44 px` keyboard/touch stepper HUD, and instant steps under `prefers-reduced-motion`).
  - **UI, Additive Schema & Bundle Budget (`S6-05`, `A10`):** Added lazy `src/components/render/InteriorControls.tsx` (`3.15 kB` gz) and additive `render.interior` (`__vdSchema = 1`, legacy fixtures intact). Core Landing measured **`93,365 B` gz** (`8.19 kB` headroom under `101.55 kB`; `34` Vitest suites / `153` tests passing).

---

## Prior Completed Milestones (`main@59f304c`)

- **Baseline & Engineering Hardening (`53482d7` -> `85e3d7a`):** MIT `LICENSE`, ESLint (`jsx-a11y` `'error'`), Prettier, Husky + `lint-staged`, Vitest + V8 coverage gates, DXF/SVG/STL/CSV golden tests, Playwright E2E smoke tests, `useHistory`, versioned `storage.ts`, `threeLifecycle.ts`, Web Worker exports, `useFocusTrap`, `ErrorBoundary`.
- **Phase A — Auth Honesty, Security & Cleanup (`e17e04d` -> `03aa5a2`):** Honest local profile UI (`Create Profile` / `Continue as Guest`), `AuthProvider`/`ProjectStore`, SVG/HTML/DXF/CSV formula injection sanitization, `vercel.json` CSP headers, `HeroProjectionStage`/`InteractiveOrb` `prefers-reduced-motion` + offscreen pause.
- **Phase B & B.2 — Geometry Correctness, Multi-Floor, Storage Safety & Close-Out Automation (`59f304c`):** Canonical `floorPlanGeometry.ts`, per-floor `floorPlans` with upper voids, drawn FAR & coverage vs allowable envelope separation, `<FormulaTooltip />`, `"Estimate only"` notices, TD-02 `blob:` SVG preview, TD-08 strict `AC1009` DXF alignment, immutable `.backup-pre-v1` + `.backup-corrupt-*`, debounced autosave, `tests/fixtures/legacy/*.json`, 88-state Axe scan, `dxf-parser`/`csv-parse`/`DOMParser` E2E validation, and unified `verify:all`.

---

## Exact Next Step (`A1`)

- Implement & verify Stage 7 (`phase-cd-stage-7` stacked off `phase-cd-stage-6 @ 568bddb`); final Stage 7..13 rollup PR must be retargeted to `main` after PR #18 merges.
