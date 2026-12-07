# VectorDesk — AAA Experience & Realism Program Plan (Stage 0, v1.1 Amended)

**Branch:** `phase-cd-experience` (branched from `main` @ `59f304c1029837875c8c64510879818115d603db`)  
**Brief:** [`docs/AAA-EXPERIENCE-AND-REALISM-BRIEF.md`](AAA-EXPERIENCE-AND-REALISM-BRIEF.md)  
**Amendments v1.1:** [`docs/AAA-PROGRAM-AMENDMENTS.md`](AAA-PROGRAM-AMENDMENTS.md)  
**Architecture Decision Record:** [`docs/adr/0001-render-architecture.md`](adr/0001-render-architecture.md)  
**Risk Register:** [`docs/RISK-REGISTER.md`](RISK-REGISTER.md)  
**Out-of-Scope Register:** [`docs/BACKLOG.md`](BACKLOG.md)  
**PR Draft:** [`docs/pr/STAGE-00.md`](pr/STAGE-00.md)

---

## 1. Stage 0 Baseline Measurements & Probe Method (`main@59f304c`)

### 1.1 Throwaway Probe Methodology (`A2`)

All 3D scene metrics below were collected against an unmodified production `vite preview` build of `main` (`59f304c`) via an uncommitted Playwright instrumentation script (`probe-render-baseline.mjs` in local scratch storage; **not committed** to the repo):

- **How it works:** Before page scripts run (`page.addInitScript`), the probe wraps `HTMLCanvasElement.prototype.getContext` on `webgl`/`webgl2` contexts to count buffer/texture/program/framebuffer allocations plus `gl.drawElements`/`gl.drawArrays` draw calls and primitives (`TRIANGLES`, `LINES`), and wraps `window.requestAnimationFrame` to time JS frame duration and count frames fired during idle windows (`2,000 ms` pre-drag after load settle, and `2,000 ms` measured `3,500 ms` after a synthetic mouse orbit drag). CDP `Performance.getMetrics` captures `JSHeapUsedSize` and DOM `Nodes`.
- **Proxy disclosure (`1.3`):** Executed on Windows desktop Chromium/Edge headless with SwiftShader (`--use-gl=angle --use-angle=swiftshader`); frame timings are software-GL proxies rather than discrete GPU or mobile measurements.

### 1.2 Production Bundle & Landing Transfer Sizes (`npm run build`, Measured)

| Asset / Chunk                                                        | Raw Bytes        | Gzip Bytes                    | Notes                                                  |
| -------------------------------------------------------------------- | ---------------- | ----------------------------- | ------------------------------------------------------ |
| `dist/index.html`                                                    | `1,724 B`        | `869 B`                       | Initial Landing HTML                                   |
| `index-BU-I7EX-.css`                                                 | `69,512 B`       | `12,443 B`                    | Tailwind CSS (`fonts` excluded)                        |
| `index-BU6vXX_T.js`                                                  | `117,077 B`      | `35,879 B`                    | App shell + Landing                                    |
| `vendor-react-BiL2Fpg5.js`                                           | `133,934 B`      | `43,128 B`                    | React 18 runtime                                       |
| `vendor-icons-C8lnRY8E.js`                                           | `44,915 B`       | `10,146 B`                    | `lucide-react` icons                                   |
| **Core Landing (`HTML + JS + CSS`, excl. `vendor-icons`)**           | `322,247 B`      | **`92,319 B` (`92.32 kB`)**   | Initial JS+CSS+HTML core                               |
| **Full Landing App Shell (incl. `vendor-icons`)**                    | `367,162 B`      | **`102,465 B` (`102.47 kB`)** | Initial Landing total local JS+CSS+HTML                |
| External Google Fonts observed (`fonts.googleapis.com` + 3 `.woff2`) | _(external CDN)_ | _(removed in Stage 1)_        | Replaced in Stage 1 by `<= 60 kB` self-hosted `.woff2` |
| `vendor-three-DzWQwEfh.js` + `OrbitControls`                         | `582,493 B`      | **`155,387 B` (`155.39 kB`)** | Lazy-loaded only after leaving Landing                 |

### 1.3 Baseline 3D Scene Telemetry (`1440×900`, Chromium Headless + SwiftShader Proxy)

| Surface Measured                                 | Canvases / WebGL2 Contexts                 | Draw Calls / Frame     | Triangles / Frame | Lines / Frame | JS Frame Time Proxy (`p50 / p95`) | Idle Renders (`2s` before drag) | Idle Renders (`2s` measured `4.5s` after drag) | JS Heap Used |
| ------------------------------------------------ | ------------------------------------------ | ---------------------- | ----------------- | ------------- | --------------------------------- | ------------------------------- | ---------------------------------------------- | ------------ |
| Landing (`#/`)                                   | `1` (2D Canvas) / `0`                      | N/A                    | N/A               | N/A           | N/A                               | N/A                             | N/A                                            | `2.83 MB`    |
| **Academic Studio (`#/studio`)**                 | **`5` / `5`** (`S-3`)                      | `13..13`               | `231`             | `164`         | `1.3 / 1.9 ms`                    | `0`                             | **`23` (`S-4`)**                               | `8.36 MB`    |
| **Pro Floor Plan `2BHK`** (`#/pro/floor-plan`)   | `1` / `6` total (`478` buffers created)    | **`120..120`** (`S-5`) | `1,428`           | `62`          | `1.2 / 1.6 ms`                    | `0`                             | **`47` (`S-4`)**                               | `8.61 MB`    |
| **Pro Floor Plan `3BHK/Duplex`**                 | `1` / `6` total (`976` buffers cumulative) | **`124..125`** (`S-5`) | `1,488`           | `62`          | `1.2 / 1.7 ms`                    | `0`                             | **`45` (`S-4`)**                               | `8.74 MB`    |
| **Pro Staircase `3D Model`** (`#/pro/staircase`) | `1` / `7` total (`194` new buffers)        | `49..49`               | `780`             | `50`          | `0.6 / 1.2 ms`                    | `0`                             | **`50` (`S-4`)**                               | `8.26 MB`    |

### 1.4 Baseline Visual Matrix & Code Findings (`66` Real Screenshots Captured)

- `node scripts/screenshot-pack.mjs`: `44` PNGs (`1440×900` & `390×844` × `11` surfaces × `blueprint` & `paper`), `0` errors.
- Tablet `768×1024` sweep: `22` PNGs across all `11` surfaces × both themes.
- **Confirmed Baseline Defects & Stage Assignments (`S-1`..`S-7`, `A10`):**
  1. **Standards wording (`S-1`):** `ElevationSectionStudio.tsx:732` still shows `IS 962 CAD`; `MepOverlayStudio.tsx:625` still shows `IS 732 / NBC`. Full scan also found `TheoryModal.tsx:53` (`ISO 128 / BIS SP:46`), `dailyChallenges.ts:13` (`ISO 128`), and `proExport.ts:190,206` (`IS 1200`, `IS 1786`). Stage 1 removes `IS 962 CAD` and `IS 732 / NBC` and audits every string across UI & exports cleanly.
  2. **Font bloat (`S-2`):** `index.html` + `src/index.css` + `LineSolverStudio.tsx:346` + `PlanometricStudio.tsx:312` load `Plus Jakarta Sans` + `Inter` + `JetBrains Mono` from Google CDN. Stage 1 consolidates on at most **two self-hosted families (`Inter` variable + `JetBrains Mono` Latin `.woff2`)**, `font-display: swap`, critical font preload, separate **`<= 60 kB` `.woff2` budget** (dropping `Plus Jakarta Sans` unless proven within budget).
  3. **Sanitizer stripping unknown fields (`A10`):** Verified `sanitizeProProject` (`src/types/pro.ts:1211-1226`) rebuilds a new object literal and strips unknown keys! Fix in Stage 1/2 to preserve unknown fields on round-trip with dedicated unit test.
  4. **Paper-mode UI bugs:** `HeroProjectionStage.tsx` white-on-light invisible badges (`mobile-390__paper__landing.png`), `Dashboard.tsx` mixed full-dark cards (`desktop-1440__paper__academic-dashboard.png`), `ProDashboard.tsx` KPI wrapping (`59.05 m²`, `67.62 / m²`) & 7-card orphan row, `ProWorkspace.tsx` clipped `5. MEP` tab (`mobile-390`), `BoqScheduleStudio.tsx` truncated breakdown labels & unfocusable table overflow, `SitePlanFarStudio.tsx` empty `MAX BUILDABLE ENVELOPE` rect missing plotted rooms, `OrthographicSheet.tsx` `QUADRANT 1/2` vs `X₁` overlap & `390px` `TitleBlock` bottom overflow.
  5. **Axe baseline (`tests/a11y-baseline.json`):** `10` allowlisted exceptions (`182` nodes across `88` states). Must **only shrink** (`Stage 1` targets `color-contrast`/`label`/`button-name` reductions; `Stage 12` hits **`0`**).

---

## 2. Target Architecture, Browser Matrix & Screenshot Contract

Full technical architecture, upstream `three@0.160.0` `GTAOPass.js` fixes (`S-6`), unit conversion boundary (`A12`/`S-7`), and CSP (`A13`) are detailed in [`docs/adr/0001-render-architecture.md`](adr/0001-render-architecture.md).

### Quality Tiers Table (`A4`, `A7`, `A8`, `A9` Amended)

| Tier       | DPR Cap | Shadows                         | AA                        | AO                                     | Bloom (`A9`)                                                              | Glass                                            | Texture Cap | Aniso | Foliage / Furniture            |
| ---------- | ------- | ------------------------------- | ------------------------- | -------------------------------------- | ------------------------------------------------------------------------- | ------------------------------------------------ | ----------- | ----- | ------------------------------ |
| **Low**    | `1.0`   | Off (contact plane / 1024 PCF)  | FXAA / direct MSAA (`A8`) | Off                                    | Off                                                                       | Transparent                                      | `512 px`    | `1`   | Few / simple (`InstancedMesh`) |
| **Medium** | `1.5`   | `2048 px` PCFSoft (`m` frustum) | `SMAAPass` (`A8`)         | Off                                    | Off                                                                       | Transparent + PMREM + Fresnel                    | `1024 px`   | `4`   | Normal (`InstancedMesh`)       |
| **High**   | `2.0`   | `4096 px` PCFSoft (`m` frustum) | `SMAAPass` (`A8`)         | Wrapped `GTAOPass` (`S-6`) or deferred | HDR threshold `> 1.0` only if daylight sunlit walls do not glow; else off | Physical `transmission` (if frame budget passes) | `1024 px`   | `8`   | Full (`InstancedMesh`)         |

_(Note per **`A4`**: Path-traced **Ultra** mode is out of scope on `three` r160 and moved to [`docs/BACKLOG.md`](BACKLOG.md). Stage 9 delivers **4x tiled High-quality hardware stills** cleanly instead.)_

### Browser Matrix & Per-Browser Fallbacks (`A15`)

- **Supported Browsers:** Current **Chrome**, **Edge**, **Firefox**, and **Safari / iOS `16.4+`**.
- **Required Fallbacks (`Stage 3 / 9 / 12`):**
  - **WebGL Context Loss:** `webglcontextlost` pauses demand loop cleanly and shows non-blocking banner; `webglcontextrestored` rebuilds `RenderHost` & scenes deterministically from project state.
  - **WebGL2 / Float Render Target Unsupported (e.g., strict mobile Safari GPU caps):** Probe `EXT_color_buffer_float` & `HalfFloatType` FBO status cleanly; degrade composer to `UnsignedByteType` LDR target (skip HDR bloom cleanly) or drop directly to full-feature `Technical` mode if WebGL2 fails.
  - **`MediaRecorder` Video Turntable (`Stage 9`):** Probe `MediaRecorder.isTypeSupported` (`video/webm;codecs=vp9` -> `vp8` -> `video/mp4` where supported on Safari); if unsupported, show honest unavailable notice cleanly rather than crashing.

### Screenshot Determinism Contract (`A11`)

- Every Playwright visual comparison test configures: fixed viewport (`360/390/768/1024/1440`), `deviceScaleFactor: 1` (`DPR = 1`), `await page.evaluate(() => document.fonts.ready)`, fixed deterministic time of day (`ISO date + solar minutes`), reduced motion / animations disabled, seeded PRNG (`mulberry32`), and SMAA temporal jitter off.
- **Canonical CI baselines are generated on Linux CI**, never Windows (avoiding DirectWrite vs FreeType subpixel drift), compared with `maxDiffPixelRatio` tolerance, with every expected pixel diff explicitly documented per Stage PR.

### Budgets (`A12`, `S-2`, `S-4`, `S-5`, Performance)

- **Landing Shell (`HTML+JS+CSS`, gzip):** `<= 112.7 kB` gz (`+ <= 10%` above measured `102.47 kB` gz full shell).
- **Fonts (`S-2`, tracked separately):** **`<= 60 kB` `.woff2` transferred on first load** (`Inter` variable + `JetBrains Mono` Latin subset, `font-display: swap`, preloaded).
- **Lazy Render Pack (`<= 10.0 MB` total):** `materials <= 3.0 MB`, `exterior <= 2.5 MB`, `interior/furniture <= 3.5 MB`, `HDRI <= 1.0 MB` (via [`docs/experience-and-render-plan.md#5-exact-cc0-asset-download-checklist`](experience-and-render-plan.md) into `assets-src/`).
- **Draw calls:** `Floor Plan Low <= 80` (`S-5` gate before new materials!), `Medium <= 150`, `High <= 250`; Triangles `<= 150k / 500k / 1.5M`; Est. Texture Memory `<= 48 / 128 / 256 MB`; Settle idle renders `0` in `1s` post-damping (`S-4`).
- **Frame time targets:** Desktop `High`/`Medium` `p95 <= 16.7 ms`, mobile proxy `Low p95 <= 33 ms`; `QualityManager` auto steps down when 90-frame `p95 > 24 ms`. Headless Playwright runs with 4x/6x CPU throttle + SwiftShader are reported explicitly as proxies; physical devices marked "needs a human".

---

## 3. Staged Acceptance Requirements (`S0-01` .. `S13-04`, `A16`) & Regression Controls

Every stage (`0..13`) maps these requirement IDs to automated checks in [`docs/AAA-QA-MATRIX.md`](AAA-QA-MATRIX.md), creates `docs/pr/STAGE-NN.md` (`A1`), pushes without merging, and **stops for user approval**.

### Stage 0 — Plan, ADR, Measurements (Current — Docs Only)

- **S0-01:** Capture baseline screenshots at `390`, `768`, and `1440` across both themes (`66` real PNGs).
- **S0-02:** Measure and report baseline bundle + Landing gzip (`92.32 kB` / `102.47 kB`), `5`-context WebGL count, draw calls (`120–125` Floor Plan), and `2s` idle post-drag leak (`23–50` frames) via uncommitted probe (`A2`).
- **S0-03:** Author [`experience-and-render-plan.md`](experience-and-render-plan.md), [`adr/0001-render-architecture.md`](adr/0001-render-architecture.md), [`BACKLOG.md`](BACKLOG.md), and [`RISK-REGISTER.md`](RISK-REGISTER.md).
- **S0-04:** Curate verified CC0 download manifest (`assets-src/` paths + license URLs) + procedural fallback coverage.
- **S0-05:** Publish [`docs/pr/STAGE-00.md`](pr/STAGE-00.md) (`A1`) and pass `verify:all --skip-legacy-build` with zero app code changes.

### Stage 1 — Design System, Self-Hosted Fonts, Standards & A11y Baseline Reduction

- **Files:** `docs/AAA-DESIGN-SYSTEM.md`, `package.json`, `index.html`, `vercel.json`, `src/index.css`, `src/components/ui/*`, `src/components/{HeroProjectionStage,Dashboard,LineSolverStudio,PlanometricStudio,TheoryModal}.tsx`, `src/components/pro/{ElevationSectionStudio,MepOverlayStudio}.tsx`, `src/utils/proExport.ts`, `src/types/pro.ts`, `tests/`.
- **S1-01:** Define CSS tokens + build `ui/` primitives (`Button`, `IconButton`, `Input`, `NumericInput` with feet-inches parser + visible validation, `Select`, `Slider`, `Tabs`, `Modal`, `Drawer`/`BottomSheet`, `Dropdown`, `Tooltip`, `Popover`, `Panel`, `Toolbar`, `StatusBar`, `CommandPalette`, `Toast`, `Skeleton`, `EmptyState`, `Badge`, `KeyboardShortcutHint`).
- **S1-02 (`S-2`):** Self-host at most 2 families (`Inter` variable + `JetBrains Mono` Latin `.woff2`), `font-display: swap`, preloaded critical fonts, **`<= 60 kB` `.woff2` first-load budget**; strip Google Fonts from `index.html` & `vercel.json` CSP (`font-src 'self' data:`); keep Landing JS+CSS gzip `<= +10%`.
- **S1-03 (`S-1`):** Remove `"IS 962 CAD"` (`ElevationSectionStudio:732`) & `"IS 732 / NBC"` (`MepOverlayStudio:625`), and audit/reword unverified standards wording across UI and exports cleanly.
- **S1-04 (`A5`):** Interactive canvases expose `aria-label` + static `aria-describedby` + real keyboard camera controls (no `role="img"` or untested `role="application"`); `role="img"` only on static previews.
- **S1-05 (`A10`):** Fix `sanitizeProProject` to preserve unknown fields on round-trip + add unit test.
- **S1-06:** Fix `HeroProjectionStage` `paper` contrast & `Dashboard` mixed dark cards cleanly across both themes × 4 accents.
- **S1-07:** Shrink `tests/a11y-baseline.json` (eliminate `color-contrast` + header/input baseline violations) with zero regressions.

### Stage 2 — Pro Workspace Shell & Productivity (`A3` Technical Only)

- **Files:** `src/components/pro/{ProWorkspace,ProDashboard}.tsx`, `src/components/ShortcutsModal.tsx`, `src/components/ExportModal.tsx`, `src/utils/projectThumbnails.ts`, `tests/`.
- **S2-01:** Implement workstation layout across all 7 Pro modules (`top bar` project/saved/undo/redo/export/settings, `left palette slot` reserved for future drafting, `right inspector/layers`, `bottom status bar` coords/grid/snap/units/scale/zoom).
- **S2-02 (`A3`):** Show **`Technical` mode cleanly with NO Shaded/Realistic switch yet** (mode switch waits for Stage 3).
- **S2-03:** Ship `Ctrl/Cmd+K` Command Palette (`Academic` & `Pro`), `"?"` Shortcut Sheet, Settings modal (units, theme/accent, grid, autosave, reduced motion, reset/backup), Project Gallery with real offscreen geometry thumbnails (`role="img"`).
- **S2-04:** Fix `ProDashboard` KPI wrapping & odd 7-card grid at `390/768/1440`, zero horizontal overflow, clean `ExportModal` preview `<img>`.
- **S2-05:** Maintain Axe shrink & keep undo/redo/autosave/DXF/CSV/SVG golden outputs unchanged.

### Stage 3 — Render Foundation (`S-3` .. `S-7`, `A3`, `A7` .. `A9`, `A12`, `A15`)

- **Files:** `src/render/{core,lighting,post,materials/procedural,scenes}/*`, `src/components/render/*`, `src/utils/threeLifecycle.ts`, `src/components/pro/FloorPlan3DCanvas.tsx`, `src/components/{Viewport3D,ViewCanvas2D}.tsx`, `vite.config.ts`, `tests/`.
- **S3-01 (`S-7`, `A12`):** Implement `src/render/` (`RenderHost`, `RenderLoop`, `QualityManager`, `ResourceTracker`, `ContextLoss`, `ColorManagement`) with single-boundary **`mm -> metres` (`0.001`) scene conversion** & conversion tests.
- **S3-02 (`S-3`):** Consolidate Academic Studio's `5` WebGL2 contexts to a single shared renderer (`setViewport`/`setScissor` or offscreen snapshot) + test `WEBGL_lose_context` recovery.
- **S3-03 (`S-4`):** Replace `1e-7` settle check cleanly; gate **`0` idle renders during the `1 s` after last control change + damping settle** in every scene.
- **S3-04 (`S-5`):** Merge static walls/openings per material (`mergeGeometries`); gate **`Floor Plan <= 80` draw calls on `Low`** before PBR textures.
- **S3-05 (`S-6`):** Wrap r160 `GTAOPass` (`PERSPECTIVE_CAMERA` define + `dispose()` fix) or defer AO; pass 20-switch `ResourceTracker` & `renderer.info.memory` leak test (`VITE_E2E` build flag only).
- **S3-06 (`A3`, `A7`, `A8`, `A9`):** Expose `Technical | Shaded | Realistic` switch (`Shaded` = `RoomEnvironment` neutral PMREM + shadows; `Realistic` = procedural maps initially). Use `ACESFilmicToneMapping` default (capture side-by-side `AgX` comparison before any switch), `SMAAPass` inside composer (`MSAA` direct-to-screen only), HDR bloom (`> 1.0`) only if sunlit surfaces stay un-glowed.
- **S3-07 (`A15`):** Probe `EXT_color_buffer_float` / WebGL2 cleanly with `UnsignedByteType` & `Technical` fallback; lazy-split `render-core` chunk cleanly (`Landing <= +10%`).
- **S3-08:** `Technical` visual parity (`maxDiffPixelRatio`) + Linux CI deterministic baseline snapshots generated (`A11`).

### Stage 4 — Materials & Texture Pipeline (`A10`, `A13`)

- **Files:** `scripts/optimize-textures.mjs`, `public/render-pack/*`, `src/render/{materials,assets}/*`, `src/types/pro.ts`, `src/utils/storage.ts`, `docs/{ASSET-LICENSES,ROLLBACK}.md`, `tests/`.
- **S4-01:** `scripts/optimize-textures.mjs` compresses `assets-src/` (`<= 1024 px`, WebP color + PNG data + manifest `{ id, files, tileSizeM, colorSpace, bytes, hash, license }`, optional `meshopt` under `'wasm-unsafe-eval'` CSP check per `A13`). Total materials chunk `<= 3.0 MB`.
- **S4-02:** World-space UV projection (`tileSizeM` in metres) unit-tested for scale constancy & zero seams across adjacent piers/lintels.
- **S4-03:** Offline procedural fallbacks (`CanvasTexture`/`DataTexture`) + non-blocking toast on asset fetch error; verify GPU memory disposal.
- **S4-04 (`A10`):** Add optional validated `render.materials` persisted cleanly via `useHistory`; `__vdSchema` remains `1` if purely additive or bumps to `2` with `.backup-pre-v2` + `docs/ROLLBACK.md` + legacy fixture tests (`v4.1.4`/`v4.1.5`/`03aa5a2`).

### Stage 5 — Exterior Realism (`S5-01` .. `S5-05`)

- **Files:** `src/render/scenes/{siteScene,buildingScene}.ts`, `src/render/lighting/{solar,sunSky}.ts`, `tests/unit/solarRig.test.ts`.
- **S5-01:** Pure NOAA-style solar engine (date/time/lat/lon; manual entry default, no unrequested geolocation); unit-tested within `1°` across `3+` locations + NaN-free polar bounds.
- **S5-02:** Sky (`Sky` + fitted `PCFSoftShadowMap` frustum/bias in metres) + presets (`Day`, `Golden Hour`, `Dusk`, `Night` with emissive windows).
- **S5-03 (`A9`):** Capture Golden Hour / Dusk / Night / Noon screenshots; confirm zero shadow acne/peter-panning and prove sunlit plaster/concrete surfaces do not bloom.
- **S5-04:** Plot terrain, compound wall & gate, abutting road, driveway, configurable neighbour massing, roofs (`flat/mono/gable`), chajjas, balcony railings, and `InstancedMesh` trees (`mulberry32` seeded; `prefers-reduced-motion` stops wind sway).
- **S5-05:** Exterior pack `<= 2.5 MB`, total draw calls `<= 250` (`High`), tier fallbacks verified.

### Stage 6 — Interior Realism (`S6-01` .. `S6-05`, `A13`)

- **Files:** `src/render/scenes/interiorScene.ts`, `src/render/assets/gltfCatalog.ts`, `tests/unit/furniturePlacement.test.ts`.
- **S6-01:** Room-type finishes (floor, walls, ceiling, skirting) + real doors/windows (frames, leaves, handles, glass) using `buildWall3DSegments` cutouts only.
- **S6-02:** Compressed CC0 furniture catalog (`<= 3.5 MB`) + procedural fallback; snap-to-wall & AABB wall/furniture collision helpers (minimum-size warning, never crash).
- **S6-03:** Capped shadowless interior point lights (`<= 4` per view) + emissive luminaires + `GTAO`.
- **S6-04 (`A5`):** First-person walkthrough (`1.6 m` eye height, capsule wall collision, doorway passage, `WASD`/mouse lock w/ `Esc`, touch controls, keyboard stepper alternative, reduced-motion instant transitions).
- **S6-05:** Budgets & CSP checks pass (`<= 3.5 MB` pack, zero CSP violations).

### Stage 7 — Other Pro Modules in 3D & Rendered 2D (`S7-01` .. `S7-05`)

- **S7-01:** Staircase 3D upgraded materials, balusters/handrail continuity & shadows.
- **S7-02:** Column Grid 3D RCC + X-ray concrete revealing Fe500 rebar & stirrups matching exact `ColumnGridStudio` bar counts/cover (unit-tested).
- **S7-03:** MEP colored 3D tube/conduit/duct runs visible cleanly through translucent walls (`depthWrite`/sorting flicker-free in screenshots) + decluttered 2D labels.
- **S7-04:** Site Plan 3D translucent setback volume + building mass + sun shadows + plotted drawn room footprint on 2D SVG (parity with `proMetrics.ts`).
- **S7-05:** Rendered Elevations & Stencil-Capped Hatched Sections (world-space UVs; line drawings remain export default).

### Stage 8 — B.Tech & Planning Realism + Learning UX (`S8-01` .. `S8-06`)

- **S8-01:** Solids studio rig (`Technical Clay`, `Brushed Metal`, `Transparent Acrylic`, `Blueprint`), `Line2` silhouettes + dashed hidden edges, stencil-capped hatched cut with keyboard plane handle, translucent `HP`/`VP`/`PP` planes + projector lines (reduced-motion safe) in both themes.
- **S8-02:** Planometric 3D textured rooms diorama + presentation mode.
- **S8-03:** Optional Lambert flat-shaded 2D orthographic preview; exam exports untouched.
- **S8-04:** Data-driven `ConstructionStep` engine with `aria-live` step narration, hint/final-answer modes & full keyboard solvability.
- **S8-05:** Question parser `"What I Understood"` editable parameters + `30+` unit tests; practice & mock-test UI with SVG badges.
- **S8-06:** Exam export DXF/SVG golden snapshots unchanged (`S-3` shared renderer verified).

### Stage 9 — Render Export & Photo Mode (`A4`, `A14`, `A15`, `S9-01` .. `S9-05`)

- **S9-01 (`A4`, `A14`):** Tiled High stills (`1x`/`2x`/`4x`/custom `<= 64 MP`, `setViewOffset` `<= min(maxTextureSize, 4096)`) with **tile overlap padding (`borderPadPx`) or disabled screen-space passes** so seams never appear; parity check vs live view tone mapping. _(Ultra path tracing deferred to `BACKLOG.md`.)_
- **S9-02 (`A14`):** Transparent PNG export via explicit alpha path (`clearAlpha(0)`, `alpha: true`, premultiplied edge check).
- **S9-03 (`A15`):** Turntable `MediaRecorder` export (`isTypeSupported` VP9/VP8/MP4 fallback + clear unsupported notice on iOS/browsers cleanly).
- **S9-04:** IndexedDB render gallery (`navigator.storage.estimate()` quota meter, export-all, backup metadata, `QuotaExceededError` tested).
- **S9-05:** Photo Mode panel (exposure, FOV, optional DOF, bookmarks, reset).

### Stage 10 — Drawing & Sheet Graphics (`S10-01` .. `S10-04`)

- **S10-01:** Fix `OrthographicSheet` `QUADRANT 1/2` vs `X₁` collision + `390px` `TitleBlock` mobile clipping; A3/A4 editable sheet fields + first/third-angle symbol.
- **S10-02:** Dimension styles, north arrow, scale bar, leaders, room tags, level markers, revision table, layer legend, reusable SVG hatches + matching DXF (`dxf-parser` validated).
- **S10-03:** True-scale print verification (`1 m = 10 mm @ 1:100` unit/E2E assertion).
- **S10-04:** Zero unverified ISO/BIS compliance claims (`S-1`); document any intentional golden diff cleanly.

### Stage 11 — Brand, Landing & SEO (`S11-01` .. `S11-04`)

- **S11-01:** Present **3 original SVG logo concepts** for user choice + favicon/app icons.
- **S11-02:** Replace hero/showcase filler with real captured renders & optimized Playwright clips (`paused` when off-screen / hidden / `prefers-reduced-motion`).
- **S11-03:** Open Graph/Twitter preview image, JSON-LD `SoftwareApplication`, `sitemap.xml`, `robots.txt`, per-route `<title>`, guided tour & example projects.
- **S11-04:** Landing shell `<= baseline + 10%` (`<= 112.7 kB` gz), `.woff2 <= 60 kB`, report real Lighthouse mobile + desktop scores honestly.

### Stage 12 — Mobile, Touch, Empty/Error States (`S12-01` .. `S12-04`)

- **S12-01:** Pointer events & pinch/two-finger gestures across canvases, mobile `2D/3D` tab view, bottom-sheet Inspectors, `>= 44 px` touch targets, `0` horizontal overflow down to `360 px`, mobile defaults `Low/Medium`.
- **S12-02:** Original SVG empty/error states (no projects, WebGL unsupported, context lost, storage full/corrupt, offline, invalid input) + `Toast` feedback.
- **S12-03 (`A5`):** Full keyboard + screen-reader verification on interactive 3D toolbar controls + updated manual screen-reader notes.
- **S12-04:** Reduce `tests/a11y-baseline.json` allowlist cleanly to **`0` remaining violations**.

### Stage 13 — Final QA, Benchmarks & Release Notes Draft (`S13-01` .. `S13-04`)

- **S13-01:** Full screenshot review (`360/390/768/1024/1440` × both themes × 2 accents) with Linux CI baseline parity.
- **S13-02:** Full tier performance measurements (draw calls, triangles, tex memory, 4x/6x CPU-throttled SwiftShader p50/p95 proxies) + Lighthouse report.
- **S13-03:** Complete `README.md` with real renders, honest capabilities, `docs/ASSET-LICENSES.md`, `docs/BACKLOG.md`, `docs/AUTOMATED-CHECKS.md`, `docs/RISK-REGISTER.md`.
- **S13-04:** Release notes DRAFT (`do NOT publish/tag/deploy`).

---

## 4. Exact CC0 Asset Download Checklist (`assets-src/` Workflow)

Download curated CC0 source files into gitignored **`assets-src/`** ahead of **Stage 4** (`scripts/optimize-textures.mjs` builds `<= 10.0 MB` lazy `public/render-pack/` + `docs/ASSET-LICENSES.md`). Until assets exist in `assets-src/`, procedural `CanvasTexture`/`DataTexture` fallbacks run offline cleanly.

1. **Environment HDRI (`Poly Haven` — License: [`https://polyhaven.com/license`](https://polyhaven.com/license), `CC0 1.0`) -> `assets-src/hdri/`:**
   - `kloofendal_48d_partly_cloudy_puresky_1k.hdr`: [`polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky`](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky) · [`direct 1K HDR`](https://dl.polyhaven.com/file/ph-assets/HDRIs/hdr/1k/kloofendal_48d_partly_cloudy_puresky_1k.hdr)
2. **11 Core PBR Sets (`ambientCG` — License: [`https://docs.ambientcg.com/`](https://docs.ambientcg.com/), `CC0 1.0`, `1K-JPG` ZIPs -> `assets-src/textures/<id>/`):**
   - `brick`: [`Bricks059`](https://ambientcg.com/a/Bricks059) (`Bricks059_1K-JPG.zip`)
   - `rcc_concrete`: [`Concrete034`](https://ambientcg.com/a/Concrete034) (`Concrete034_1K-JPG.zip`)
   - `plaster`: [`Plaster003`](https://ambientcg.com/a/Plaster003) (`Plaster003_1K-JPG.zip`)
   - `floor_tile`: [`Tiles074`](https://ambientcg.com/a/Tiles074) (`Tiles074_1K-JPG.zip`)
   - `timber`: [`WoodFloor041`](https://ambientcg.com/a/WoodFloor041) (`WoodFloor041_1K-JPG.zip`)
   - `marble_granite`: [`Marble012`](https://ambientcg.com/a/Marble012) (`Marble012_1K-JPG.zip`)
   - `roof_tile`: [`RoofingTiles010`](https://ambientcg.com/a/RoofingTiles010) (`RoofingTiles010_1K-JPG.zip`)
   - `grass`: [`Grass004`](https://ambientcg.com/a/Grass004) (`Grass004_1K-JPG.zip`)
   - `asphalt`: [`Asphalt023`](https://ambientcg.com/a/Asphalt023) (`Asphalt023_1K-JPG.zip`)
   - `brushed_steel`: [`Metal049A`](https://ambientcg.com/view?id=Metal049A) (`Metal049A_1K-JPG.zip`)
   - `fabric`: [`Fabric030`](https://ambientcg.com/a/Fabric030) (`Fabric030_1K-JPG.zip`)
3. **3D Furniture & Tree Kits (`CC0 1.0` -> `assets-src/models/`):**
   - **Kenney Furniture Kit:** [`https://kenney.nl/assets/furniture-kit`](https://kenney.nl/assets/furniture-kit) -> extract `10–15` `.glb` props into `assets-src/models/kenney-furniture/`.
   - **Quaternius Ultimate Nature Pack:** [`https://quaternius.com/packs/ultimatenature.html`](https://quaternius.com/packs/ultimatenature.html) -> extract `3` tree/bush models into `assets-src/models/quaternius-nature/`.
4. **Procedural-Only (No downloads needed):** `glass`, `aluminium`, `Fe500` rebar & stirrups, `MEP` pipes/ducts, B.Tech `Technical Clay`/`Acrylic`/`Blueprint` + offline procedural PBR maps.
5. **Self-Hosted Fonts (`npm`, `SIL OFL 1.1` — Stage 1):** `@fontsource-variable/inter` + `@fontsource/jetbrains-mono` (`<= 60 kB` Latin `.woff2` ceiling).
