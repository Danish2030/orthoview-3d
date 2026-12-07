# Stage 5 PR Body & Pre-Coding Plan — Exterior Realism (`S5-01` .. `S5-05`, `A9`, `A10`, `A11`, `A12`)

**Base Branch:** `main` (`7d11f14`)  
**Head Branch:** `phase-cd-stage-5`

---

## Pre-Coding Stage 5 Plan (`STAGE 5 ONLY`)

### A. Architectural Scope

1. **Pure NOAA-Style Solar Engine (`src/render/lighting/solar.ts`, `tests/unit/solarRig.test.ts` — `S5-01`):**
   - Pure deterministic solar ephemeris computing Julian Day, solar declination, equation of time, hour angle, zenith, atmospheric-refraction-corrected elevation, clockwise-from-North azimuth, and right-handed Three.js Y-up (`-Z = North`, `+X = East`) sun direction vector.
   - Manual date (`dateISO`), time (`minutes`), and coordinates (`latitude`, `longitude`) inputs — **zero unrequested `navigator.geolocation` calls**.
   - Validated within `1.0°` against published NOAA Solar Calculator values across 4 global locations (New York, London, Tokyo, Sydney) plus polar solstice edge cases (`±89°`, `±90°`) with strict `NaN`-free clamping.
   - Four calibrated time-of-day presets (`day`, `golden`, `dusk`, `night`) plus Kelvin-derived color temperature & intensity curves.

2. **Physical Sky, Fitted Shadows & Night Emissive Windows (`src/render/lighting/sunSky.ts` — `S5-02`, `S5-03`, `A9`):**
   - Three.js `Sky` (Preetham physical scattering) on `Medium` / `High` tiers in `Realistic` mode; lightweight sky gradient / background fallback on `Low` tier and during `Night`.
   - Directional sunlight with `PCFSoftShadowMap` frustum strictly fitted in metres around the active building + site context bounds (`A12`), using metre-scaled `shadow.bias` and `shadow.normalBias` to eliminate shadow acne and peter-panning.
   - Night mode turns sun intensity to `0`, activates subtle cool moonlight fill, and warms exterior window glass emissive glow (`emissiveIntensity <= 0.85` — stays below HDR bloom threshold `> 1.0` per `A9`; sunlit plaster/concrete surfaces never bloom).
   - Full `ResourceTracker` disposal guaranteeing `0` leaked geometries/textures across rapid time-of-day and mode switches.

3. **Architectural Exterior Detailing & Site Context (`src/render/scenes/buildingScene.ts`, `src/render/scenes/siteScene.ts` — `S5-04`, `S5-05`):**
   - **Roofs (`flat` with parapet, `mono`, `gable`):** Built from real metre-scale geometry with world-space UVs (`roof-tile` / `rcc-concrete` PBR materials) in `Realistic` exterior mode while preserving open-top cutaways in `Technical` and `Shaded` modes.
   - **Chajjas & Balconies:** Merged `0.45 m` projecting concrete lintel sunshades above exterior windows + automatic balcony slab/brushed-steel railing generation for rooms named Balcony / Verandah / Terrace / Sitout.
   - **Plot Terrain, Compound Wall, Road, Neighbours & `InstancedMesh` Trees:** Derived from `project.sitePlot` (`MM_TO_M = 0.001`), featuring grass plot terrain, compound wall with front vehicular gate, abutting asphalt road + sidewalk + driveway, configurable neighbour massing volumes, and `mulberry32`-seeded `InstancedMesh` trees/shrubs (`2` variants, `4` instanced draw calls total; reduced count on `Low`, `prefers-reduced-motion` disables wind sway, `0` continuous idle renders per `S-4`).
   - **External Exterior Pack Budget (`S5-05`):** `0 B` external raster/model downloads (`proceduralOnly: true`, well under the `<= 2.5 MB` exterior sub-budget); High-tier total draw calls `<= 250` (target `~18–26` via static merging + instancing).

4. **Additive Schema, Camera Presets & `ExteriorControls` UI (`src/types/pro.ts`, `src/components/render/ExteriorControls.tsx`, `src/components/pro/FloorPlan3DCanvas.tsx`, `src/components/pro/FloorPlanStudio.tsx` — `A10`, `A5`):**
   - **Additive Schema (`A10`):** Extend optional `ProRenderConfig` with `time?: ProSolarConfig` and `exterior?: ProExteriorConfig`. `__vdSchema` stays `1`, `_preservedUnknown` stays intact, and all 3 legacy fixtures (`v4.1.4.json`, `v4.1.5.json`, `03aa5a2.json`) migrate unchanged.
   - **Photo-Spot Camera Presets (`Corner | Front | Aerial`):** Smooth cancellable tween transitions in `FloorPlan3DCanvas.tsx` (instant jump when `reducedMotion` is enabled; user orbit/pointer input immediately cancels active tween).
   - **Lazy Bundle Isolation:** `ExteriorControls.tsx`, `solar.ts`, `sunSky.ts`, and `siteScene.ts` stay strictly in lazy `'render-core'` / `'render-pack'` chunks (`0 B` added to Core Landing; Core Landing stays `<= 101.5 kB` gz).

---

### B. Expected Screenshot Diffs (`390×844`, `768×1024`, `1440×900` × `blueprint` & `paper`)

1. **`pro-floor-plan` (`Technical` & `Shaded` modes):**
   - Right Inspector tab bar gains a 3rd compact tab (`Rooms | Materials | Exterior`); 2D canvas and `Technical` / `Shaded` 3D cutaway rendering remain visually unchanged.
2. **`pro-floor-plan` (`Realistic` mode + `Exterior` tab):**
   - Physical `Sky` backdrop, fitted directional sun shadows across `Day`, `Golden Hour`, `Dusk`, and `Night` (warm emissive windows), real roof geometry (`Flat` parapet / `Mono` / `Gable`), window chajjas, grass plot terrain, compound wall & gate, asphalt road & driveway, neighbour massing boxes, and seeded `InstancedMesh` trees.
3. **Unchanged Surfaces:**
   - `landing`, `academic-dashboard`, `academic-studio`, `pro-dashboard`, and the other 6 Pro modules (`column-grid` through `boq-schedule`).

---

### C. Target Stage 5 Acceptance Gates

| Gate ID           | Acceptance Target                                                                                                                                                                                                                        | Verification Method                                                          |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| **S5-01**         | Pure NOAA solar position accurate within `1.0°` across `>= 3` global locations + `NaN`-free polar bounds; zero unrequested geolocation                                                                                                   | `tests/unit/solarRig.test.ts`                                                |
| **S5-02 / S5-03** | Physical `Sky` + fitted metre `PCFSoftShadowMap` across `Day / Golden / Dusk / Night` (emissive windows at night, zero sunlit bloom `A9`, zero shadow acne/peter-panning)                                                                | `src/__tests__/exteriorScene.test.ts` + `tests/e2e/exterior-realism.spec.ts` |
| **S5-04**         | Plot terrain, compound wall/gate, road/driveway, configurable neighbours, roofs (`flat/mono/gable`), chajjas, balconies, `mulberry32` `InstancedMesh` trees, reduced-motion stops sway, cancellable `Front/Corner/Aerial` camera presets | Unit + Playwright E2E                                                        |
| **S5-05**         | Exterior pack `<= 2.5 MB` (`0 B` procedural), High-tier draw calls `<= 250`, `0` idle renders, `0` GPU memory leaks, Core Landing `<= 101.5 kB` gz                                                                                       | Vite build + `VITE_E2E=1` probe + CI                                         |
| **A10**           | Additive `render.time` & `render.exterior` preserve `__vdSchema = 1`, `_preservedUnknown`, Undo/Redo, and all 3 legacy fixtures                                                                                                          | Vitest + `legacy-migration.spec.ts`                                          |

---

### D. Implemented Stage 5 Architecture & Measured Final Results

1. **Bundle Budget Verification (Measured on Clean Production `dist/`):**
   - **Core Landing (`index.html` `771 B` + `index-*.js` `33,768 B` + `index-*.css` `14,977 B` + `vendor-react` `43,128 B`):** **`92,644 B` (`92.64 kB` gz)** — **`+0.35%` vs Stage 0 (`92,319 B`)**, leaving **`8,905 B` (`8.91 kB`) headroom** under the `101.5 kB` ceiling.
   - **Full Landing App Shell (`+ vendor-icons` `11,256 B`):** **`103,900 B` (`103.90 kB` gz, `+1.40%` vs Stage 0)** under the `112.7 kB` cap.
   - **Isolated Lazy Chunks (`0 B` preloaded in `dist/index.html`):** `ExteriorControls` **`2,947 B` gz**, `render-pack` **`7,057 B` gz**, `render-core` **`75,867 B` gz**, `vendor-three` **`154,817 B` gz**.
   - **External Exterior Pack Asset Size (`S5-05`):** **`0 B`** (`proceduralOnly: true`, well under the `<= 2.5 MB` exterior sub-budget).

2. **Quality & Verification Results:**
   - **Formatting (`prettier --check`):** **PASS**
   - **ESLint (`eslint .`, `jsx-a11y` `'error'`):** **PASS** (`0` errors, `0` warnings)
   - **TypeScript (`tsc --noEmit`):** **PASS** (`0` errors)
   - **Unit & Coverage (`vitest run --coverage`):** **PASS** — **`33` files / `148` tests passed (`0` skipped)**; V8 coverage `85.53%` Stmts / `79.06%` Branch / `88.15%` Funcs / `85.53%` Lines.
   - **NOAA Solar Benchmarks (`tests/unit/solarRig.test.ts`):** All `5` global solar benchmarks (Boulder, New York, London, Tokyo, Sydney) pass within `<= 1.0°` elevation & azimuth; polar `±89.99°`/`±90°` & malformed inputs return finite `NaN`-free vectors; `0` calls to `navigator.geolocation`.
   - **Exterior Scene & Additive Schema (`src/__tests__/exteriorScene.test.ts`):** Verified metre-fitted shadow frustum/bias, Preetham `Sky` vs `Low`/`Night` fallback, `Flat`/`Mono`/`Gable` roofs, chajjas, balcony railings, capped `<= 0.85` night window emissive (`A9`), `mulberry32` `InstancedMesh` tree placement & `reducedMotion` sway stop, `ResourceTracker` `0`-leak disposal, and `__vdSchema = 1` legacy fixture compatibility (`v4.1.4.json`, `v4.1.5.json`, `03aa5a2.json`).
   - **Playwright E2E (`tests/e2e/exterior-realism.spec.ts`):** Validates `Realistic` mode solar presets, roof types, photo-spot camera presets (`Corner`/`Front`/`Aerial`), Undo/Redo, `__vdSchema = 1` reload persistence, and `<= 250` High-tier draw calls (run automatically in GitHub Actions CI on PR #17).
