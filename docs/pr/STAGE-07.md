# Stage 7 PR Body & Pre-Coding Plan — Structural, MEP, Site & Rendered Elevations/Sections (`S7-01` .. `S7-05`, `A5`, `A10`, `A11`, `A12`, `A15`)

**Base Branch:** `phase-cd-stage-6` (`568bddb`, stacked while PR #18 awaits merge; final rollup must be retargeted to `main` after PR #18 merges)  
**Head Branch:** `phase-cd-stage-7`

---

## Pre-Coding Stage 7 Plan (`STAGE 7 ONLY`)

### A. Architectural Scope & File Map

1. **Staircase 3D Realism (`S7-01`, `src/render/scenes/staircaseScene.ts`, `src/components/pro/Staircase3DCanvas.tsx`, `src/components/pro/StaircaseStudio.tsx`):**
   - Migrate `Staircase3DCanvas` onto `createRenderHost` (`id: 'staircase-3d'`, `MM_TO_M = 0.001` metre boundary `A12`, `Technical | Shaded | Realistic` synced with `WorkspaceSettings.renderMode`, `ResourceTracker` disposal, `0` idle renders post-settle).
   - Add selectable tread materials (`stone`, `tile`, `timber` via world-space UVs & `ProceduralMaterials`), beveled tread nosings, selectable railing styles (`steel` tubular vs `glass` tempered panels with `depthWrite: false`), `<= 100 mm` baluster spacing rule, continuous mitered landing handrails across `dog-legged`, `l-shaped`, and `open-well`, and real directional shadow casting.

2. **Column Grid 3D RCC + X-Ray Rebar (`S7-02`, `src/render/scenes/columnGridScene.ts`, `src/components/pro/ColumnGrid3DCanvas.tsx`, `src/components/pro/ColumnGridStudio.tsx`):**
   - Pure unit-tested `computeColumnRebarLayout` generating exact longitudinal bars (`mainBarsCount`, `mainBarsDiaMm`), lateral ties/stirrups (`stirrupDiaMm`, `stirrupSpacingMm`), and `40 mm` concrete clear cover matching `ColumnGridStudio` schedules 1:1.
   - Render footings, plinth beams, and columns on `RenderHost` (`id: 'column-grid-3d'`) with **Solid RCC** vs **X-Ray Concrete** mode (`opacity: 0.28`, `depthWrite: false`, `renderOrder` separation revealing crisp internal `Fe500` rebar + stirrups).

3. **MEP 3D Service Runs & Decluttered 2D Labels (`S7-03`, `src/render/scenes/mepScene.ts`, `src/components/pro/Mep3DCanvas.tsx`, `src/components/pro/MepOverlayStudio.tsx`):**
   - Build colored 3D discipline runs in metres: Electrical (`E-LITE` amber `TubeGeometry` conduits + fixture orbs), Plumbing (`P-PIPE` cyan sloped supply/soil runs + `IC-1` chamber), and HVAC (`M-HVAC` purple trunk + branch ducts/diffusers) enclosed inside translucent architectural walls (`depthWrite: false`, `renderOrder` ordered so runs never flicker/Z-fight).
   - Pure unit-tested `declutterMepLabels` helper nudging overlapping 2D SVG fixture tags cleanly in `MepOverlayStudio`, plus lazy `2D Schematic | 3D Services` viewport toggle.

4. **Site Plan 3D Setback Envelope & 2D Room Footprint Parity (`S7-04`, `src/render/scenes/siteVolumeScene.ts`, `src/components/pro/Site3DCanvas.tsx`, `src/components/pro/SitePlanFarStudio.tsx`):**
   - Plot actual ground-floor room polygons (`computeBuildingMetrics(project).floorMetrics[0].geom`) inside the `MAX BUILDABLE ENVELOPE` of `SitePlanFarStudio`'s 2D SVG (with setback overshoot highlighting if exceeded, zero duplicated metric formulas).
   - Add lazy `Site3DCanvas` (`2D Site | 3D Envelope`) rendering terrain, road, gate, sun/shadows, building mass, and the translucent `depthWrite: false` 3D setback allowable volume box + boundary wireframe.

5. **Rendered Elevations & Stencil-Capped Hatched Sections (`S7-05`, `src/render/scenes/elevationSectionRender.ts`, `src/components/pro/ElevationSection3DCanvas.tsx`, `src/components/pro/ElevationSectionStudio.tsx`):**
   - Pure `computeElevationProjectionFrame` framing an `OrthographicCamera` deterministically to exact building width/depth/height (`plinth + floors * (floorH + slabT) + parapet`) matching `ElevationSectionStudio`'s 2D SVG bounds cleanly (`< 1 px` dimensional parity).
   - Support **Rendered Elevation** (`Front | Rear | Side`, ortho camera + materials + sun shadows) and **Rendered Section** (`renderer.localClippingEnabled = true`, `THREE.Plane` section cut + two-pass stencil buffer capping with world-space UV hatched cut-face cap mesh). Keep 2D Line Drawing as default and keep DXF/SVG exports purely line-based.

6. **Schema, Budgets & A11y (`A5`, `A10`, `S7-01..S7-05`):**
   - Additive optional `ProRenderConfig.staircase?: { treadMaterial?: 'stone' | 'tile' | 'timber'; railingStyle?: 'steel' | 'glass' }` keeping `__vdSchema = 1` and all 3 legacy fixtures untouched.
   - All new 3D canvases lazy-loaded inside Pro module chunks -> `0 B` Core Landing delta (`<= 101.55 kB` gz ceiling).
   - Every new interactive canvas follows `A5` (`role="region" tabIndex={0}`, static `aria-describedby`, accessible camera toolbar buttons, `0`-entry Axe baseline maintained).

---

### B. Expected Screenshot Diffs (`390×844`, `768×1024`, `1440×900` × `blueprint` & `paper`)

1. **`pro-staircase`, `pro-column-grid`, `pro-mep-overlay`, `pro-site-far`, `pro-elevation-section`:**
   - Default views preserve CAD line/split defaults (`Line Drawing` default on Elevation/Section; `2D` default on Site/MEP/ColumnGrid except `SitePlanFarStudio` now plots true ground rooms inside `MAX BUILDABLE ENVELOPE` and `MepOverlayStudio` declutters overlapping labels cleanly).
   - New mode toggles (`3D RCC / X-Ray`, `3D Services`, `3D Envelope`, `Rendered Ortho/Section`) render upgraded Stage 7 3D visuals cleanly in `Technical | Shaded | Realistic`.
2. **Unchanged Surfaces:**
   - `landing`, `academic-dashboard`, `academic-studio`, `pro-dashboard`, `pro-floor-plan`, `pro-boq-schedule`.

---

### C. Target Stage 7 Acceptance Gates

| Gate ID          | Acceptance Target                                                                                                         | Verification Method                 |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| **S7-01**        | Staircase `stone/tile/timber` treads, nosings, `<= 100 mm` baluster spacing, continuous handrails, `RenderHost` shadows   | `src/__tests__/stage7Pro3D.test.ts` |
| **S7-02**        | Column Grid 3D RCC + X-Ray concrete revealing exact `mainBarsCount` Fe500 bars & `stirrup` spacing / `40 mm` cover        | `src/__tests__/stage7Pro3D.test.ts` |
| **S7-03**        | MEP 3D colored runs visible cleanly through translucent walls (`depthWrite: false`, ordered) + decluttered 2D labels      | Unit + E2E (`stage7-pro-modules`)   |
| **S7-04**        | Site 3D translucent setback volume + sun shadows + 2D SVG plotted real rooms matching `proMetrics.ts`                     | Unit + E2E (`stage7-pro-modules`)   |
| **S7-05**        | Rendered ortho elevations match 2D line bounds 1:1 + stencil-capped hatched sections (`localClippingEnabled` + world UVs) | Unit + E2E (`stage7-pro-modules`)   |
| **Budgets/A11y** | Core Landing `<= 101.55 kB` gz, `0` GPU leaks (`ResourceTracker`), `0` Axe serious/critical violations, `__vdSchema = 1`  | Vite build + `verify:all`           |

---

### D. Stage 7 Measured Implementation & Verification Results

- **Verification Suite (`npm run verify:all -- --skip-legacy-build`):** **`9 PASS | 0 FAIL | 2 SKIPPED`** (`legacy-capture` skipped; optional Python `ezdxf` audit skipped — validated via Node `dxf-parser`).
- **Unit & Integration (`vitest run --coverage`):** **`35` files / `159` tests passed** (`85.53%` Stmts / `79.24%` Branch / `88.15%` Funcs), including `src/__tests__/stage7Pro3D.test.ts` (`6` tests covering `<= 100 mm` baluster spacing, rebar cover/count/stirrup parity, MEP declutter & `depthWrite: false` ordering, Site 2D/3D envelope parity, Ortho camera framing, stencil-capped `Section A-A` hatch, and `0`-leak `ResourceTracker` disposal).
- **Playwright E2E (`parallel` + `@webgl` max `<= 2` workers):**
  - `parallel`: **`16` passed** (`0` console/page/CSP errors).
  - `webgl`: **`20` passed, `1` skipped** (`render-foundation.spec.ts:172` skipped without `VITE_E2E`), incl. `tests/e2e/stage7-pro-modules.spec.ts` (`5` E2E specs) & Stage 7 Axe states.
  - `accessibility-scan`: **`88` base states + `20` Stage 6 + `20` Stage 7 states (`blueprint` & `paper`, `390×844` & `1280×800`) = `0` serious/critical violations** (`tests/a11y-baseline.json` stays `0`).
- **Bundle Telemetry (`dist/`):**
  - Landing Core gzip (`HTML + index.js + vendor-react + index.css`): **`93,543 B`** (`+1.33%` vs Stage 0 `92,319 B`; **`8.01 kB`** under `101.55 kB` ceiling); with `vendor-icons`: **`105,367 B`** (`<= 112.7 kB`).
  - Self-hosted `.woff2` initial transfer: **`48,256 B`** (`<= 60 kB`); lazy `render-core`: **`81,463 B` gz** (`193,863 B` raw); `render-pack`: **`7,056 B` gz + `0 B` external assets**; lazy Stage 7 canvases: `1.26 kB` (`Site3DCanvas`), `1.32 kB` (`Mep3DCanvas`), `2.68 kB` (`siteVolumeScene`), `3.49 kB` (`ColumnGrid3DCanvas`), `3.89 kB` (`Staircase3DCanvas`), `5.81 kB` (`ElevationSection3DCanvas`).
- **`VITE_E2E=1` Probe & Visual Inspection (`44` official pack PNGs + `7` Stage 7 3D PNGs):**
  - All 6 Stage 7 3D views (`staircase-3d`, `column-grid-3d`, `mep-3d`, `site-3d`, `elevation-section-3d` Front & Section) recorded **`0` idle renders post-settle**.
  - Visual screenshot inspection caught and fixed two real rendering bugs before sign-off: (1) `computeElevationProjectionFrame` `top/bottom` double-offset on `OrthographicCamera` corrected to `±halfH` centered on `camera.position.y`, centering plinth and subterranean footings cleanly; (2) `staircaseScene.ts` glass balustrade panels converted from tilted `BoxGeometry` to plumb-edged sheared prisms so corners stay flush inside stanchions.
- **Branch / PR Note (`A1`):** Stacked on `phase-cd-stage-6` (`568bddb`); final Stage 7–13 rollup PR must be retargeted to `main` after PR #18 merges. Compare link: `https://github.com/Danish2030/orthoview-3d/compare/phase-cd-stage-6...phase-cd-stage-7`.
