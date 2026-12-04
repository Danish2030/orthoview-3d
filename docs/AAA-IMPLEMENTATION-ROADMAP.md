# VectorDesk 5.0 — AAA Implementation Roadmap

**Principle:** Execute strictly **one phase at a time**, preserving every existing feature, all `localStorage` keys, Dual Themes (`blueprint` / `paper`), and all 4 accents (`mono` / `cyan` / `emerald` / `amber`). Always keep `lint`, `typecheck`, unit tests, build, and Playwright smoke tests green before advancing.

---

## Current Starting State vs Roadmap Phases

Because pre-5.0 maintenance commits (`61c612d`–`39761f4`) already completed parts of repository cleanup, Vitest/Playwright setup, `useHistory`, `src/core/`, WebGL demand rendering, bundle chunking, and a Web Worker export pipeline, the VectorDesk 5.0 phases adapt cleanly around what exists today without duplicating work.

---

## Phase 1: Finish Foundation, Repo Hygiene, Uncommitted WIP & Security Baseline (CRITICAL — NEXT FOR APPROVAL)

### Objective

Cleanly land the preserved Phase 5.1 accessibility WIP, fix its JSDOM test failure, remove the obsolete public source zip, resolve immediate SVG/HTML escaping risks, verify `npm ci`, and synchronize tooling/docs.

### Task Groups

- **1A — Accessibility & Focus Trap Completion (Land Preserved WIP):**
  - Fix `el.offsetParent !== null` visibility filter in `src/hooks/useFocusTrap.ts` using computed styles so fixed-position modals and JSDOM pass cleanly.
  - Keep strict `jsx-a11y` `'error'` rules in `eslint.config.js` and commit the 21 accessibility fixes cleanly (`a11y:`).
- **1B — Security & Public Asset Hygiene:**
  - Remove tracked `public/orthoview3d-source-code.zip` (`89.5 KB`) via git (`chore(repo):`).
  - Import shared `escapeXml()` from `src/core/svgPrimitives.ts` into `src/utils/proExport.ts`, `src/utils/exportDrawingSheet.ts`, and `src/components/pro/BoqScheduleStudio.tsx` so **all** user strings (project titles, client/contractor names, room names, revision tags, sheet filenames, print HTML `<title>`) are escaped (`fix(security):`).
  - Sanitize DXF text values (strip `\r`/`\n` to prevent DXF group-code injection) in `src/core/dxfWriter.ts`.
- **1C — Hero/Orb Reduced Motion & Lockfile/Audit Baseline:**
  - Respect `prefers-reduced-motion` and off-screen `IntersectionObserver` pausing in `src/components/HeroProjectionStage.tsx` and `src/components/InteractiveOrb.tsx` (`perf(landing):`).
  - Verify `npm ci` reproducibility and `npm audit` (with user-approved network command or documented CI output).

### Exact Files Phase 1 Will Modify

- `src/hooks/useFocusTrap.ts` & `src/__tests__/useFocusTrap.test.tsx` (fix JSDOM/fixed-modal visibility check)
- Preserved working-tree accessibility files: `eslint.config.js`, `src/index.css`, `src/App.tsx`, `src/components/{AuthModal,Dashboard,ExportModal,QuestionSolverModal,QuizModal,ShortcutsModal,TheoryModal,ViewCube}.tsx`, `src/components/pro/{BoqScheduleStudio,ColumnGridStudio,ElevationSectionStudio,FloorPlanStudio,MepOverlayStudio,ProDashboard,ProWorkspace,SitePlanFarStudio,StaircaseStudio}.tsx`
- `public/orthoview3d-source-code.zip` (remove)
- `src/core/svgPrimitives.ts`, `src/core/dxfWriter.ts`, `src/utils/proExport.ts`, `src/utils/exportDrawingSheet.ts`
- `src/components/HeroProjectionStage.tsx`, `src/components/InteractiveOrb.tsx`
- New security regression tests in `src/__tests__/exportGolden.test.ts` or `src/__tests__/securityEscaping.test.ts`
- `docs/AAA-PROGRESS.md`

### Regression Risks & Validation Approach

- **Risk 1 (Golden DXF/SVG Snapshot Drift):** Escaping normal fixture text leaves snapshots identical, whereas stripping DXF newlines or touching attribute strings could shift bytes. **Validation:** Run `vitest run src/__tests__/exportGolden.test.ts` before/after plus add XSS/XML payload tests (`<script>`, `&`, `"`, `\n`).
- **Risk 2 (Modal Focus Trap Breaking Nested Dropdowns):** Escape handler in `useFocusTrap` uses `stopPropagation()`. **Validation:** Manual/Playwright keyboard navigation (`Tab`, `Shift+Tab`, `Escape`) on `ExportModal`, `QuestionSolverModal`, `Dashboard` Command Palette, and Pro GFC Sheet modal.
- **Gate:** `npm run lint` (`0` errors, `0` warnings) + `npm run typecheck` + `npm run test:coverage` (exceeding thresholds cleanly) + `npm run build` + `npm run test:e2e`.

---

## Phase 2: Expanded Domain Testing, Schema Validation & Auth Honesty (CRITICAL)

- Install `zod` (`package.json` + lockfile); define versioned `VectorDeskProjectFile v1` schema (`src/schemas/projectFile.ts`) + migrations + corruption-safe import validator (`docs/project-format.md`).
- Expand unit tests to cover 20+ representative B.Tech Exam Questions in `questionParser.ts`, all 7 Pro modules' calculation outputs, staircase comfort/headroom across Dog-Legged/L-Shaped/Open-Well, metric/imperial DXF entity group codes, and corrupt JSON recovery.
- Rename `AuthModal.tsx` flow to honest **"Create Studio Profile"** & **"Continue as Guest"** (remove fake password input and misleading security claims); formalize `AuthProvider` and `ProjectStore` interfaces (`src/services/`) + `docs/architecture.md`.

## Phase 3: Core CAD Geometry Layer (`src/core/`) & Monolith Refactoring (HIGH)

- Add `src/core/geometry2d.ts` (`Point2D`, `Segment2D`, `Polygon2D`, shoelace polygon area, segment intersection, perpendicular/midpoint/grid/endpoint snap helpers).
- Refactor `src/utils/proMetrics.ts` and `FloorPlanStudio.tsx` to use real polygon/wall-segment geometry and fix shared-wall double-counting in `builtUpPerFloorSqM`.
- Split remaining >35 KB files (`exportDrawingSheet.ts` -> view extractors + SVG/DXF builders; `Dashboard.tsx`, `Sidebar.tsx`, `StaircaseStudio.tsx`) and reduce `App.tsx` hooks via `useModalsState` & `useStudioLayout`.
- Fix DXF `AC1009` vs `AC1015` header compatibility intentionally (with updated golden snapshots + LibreCAD/DXF structure checks).

## Phase 4: Design System Primitives (`src/components/ui/`) & Workspace Redesign (VERY HIGH)

- Author `docs/AAA-DESIGN-SYSTEM.md` (color/surface/border/spacing/typography/elevation/focus tokens across both themes & all 4 accents).
- Build `src/components/ui/`: `Button`, `IconButton`, `NumericInput` (Metric/Imperial unit badge), `Select`, `Slider`, `Tabs`, `Modal`, `Dropdown`, `Panel`, `Toolbar`, `StatusBar`, `CommandPalette`, `EmptyState`, `KeyboardShortcutHint`.
- Redesign **Landing Page**, **Academic Dashboard**, **Professional Dashboard** (with `1BHK`/`2BHK`/`3BHK`/`Duplex`/`Small Office`/`Row House`/`Commercial Shop`/`Blank` templates), and the **Pro CAD Workstation Shell** (applied to Floor Plan Studio first), plus **Settings Panel** & first-run tour.

## Phase 5: Professional 2D CAD Drafting Engine — Floor Plan Flagship (HIGHEST PRODUCT PRIORITY)

- Pointer-event 2D drafting: Wall, Line, Polyline, Rectangle, Circle, Arc, Door, Window tools.
- Snap engine (Endpoint, Midpoint, Intersection, Grid) + Shift Orthogonal Lock + Polar tracking (15/30/45/90°) + live length/angle HUD + numeric entry.
- Editing tools integrated with `useHistory` (`move`, `copy`, `rotate`, `mirror`, `offset`, `trim`, `extend`, multi-select, delete).
- Wall intersection cleanup, T-junctions, polygon room-loop detection, true polygon carpet/built-up area, door/window wall snapping, real **3D wall opening cutouts** in `FloorPlan3DCanvas.tsx` (eliminating per-room double shared walls and Z-fighting).
- Layer Manager (color, linetype, weight, freeze, lock), plotting scale selector (`1:50`, `1:100`, `1:200`) with true-scale PDF/SVG test (`1000 mm = 10 mm @ 1:100`), furniture drag/rotate library, and 500-entity smooth interaction benchmark.

## Phase 6: Advanced 3D Engine (HIGH)

- Perspective / Orthographic camera toggle, smooth animated camera bookmarks wired to `ViewCube`, zoom-to-fit, filled section caps with hatching.
- 3D measurement tools (point-to-point distance & face area), transparent PNG studio capture, glTF/GLB & OBJ export, quality tiers (`low`/`medium`/`high`).
- Dev/test assertion verifying zero GPU resource leaks across view switches.

## Phase 7: Full Pro Module Integration, Multi-Project Sync & Interoperability (HIGH)

- Adopt shared `src/core/` & workstation shell across all 7 Pro modules.
- Multi-floor (`G`/`G+1`/`G+2`) synchronized Floor Plan + Column Grid + Staircase + Elevation/Section cut lines.
- Column Grid BBS cutting lengths & SBC footing sizing (labeled educational/estimate); Staircase straight/spiral/quarter-turn; MEP circuit/pipe/HVAC schedules; Site editable NBC 2016 bylaw JSON + compliance PDF report (showing rule set & limitations); BOQ customizable rates, currency, GST/wastage & XLSX export.
- Multi-project switcher, `.vectordesk.json` save/load, shareable compressed `#/pro/...?p=` hash links, basic DXF importer (`LINE`, `LWPOLYLINE`, `CIRCLE`, `ARC`, `TEXT`, layers), and `docs/ifc-export.md` feasibility note.

## Phase 8: Academic Engineering Graphics Enhancements (HIGH)

- Progressive syllabus solvers: **Development of Surfaces** (animated unfolding for prisms/pyramids/cylinders/cones), **Section of Solids** (CSG true shape), **Auxiliary Views**, **Planes inclined to HP/VP**, **Solids Intersection**.
- Step-by-step visual construction player (`Next`/`Prev`, arcs, projectors, Hint/Answer modes), broadened `questionParser.ts` (confidence, editable parameters, missing-dimension warnings), tagged Exam Bank + timed mock tests + mastery analytics, ISO/BIS drawing readiness checklist, First/Third-angle symbol toggle, teacher assignment URL hash mode, and `docs/question-solver-llm.md` architecture spec.

## Phase 9: Mobile Touch CAD, Accessibility & i18n (HIGH)

- Two-finger pinch zoom & pan on 2D CAD SVGs, bottom-sheet inspectors, `aria-live` drawing status announcements, WCAG AA verification across all 4 accents x 2 themes, `en`/`hi`/`ml` locale bundles + `Intl` formatting, Playwright viewport suite (`360`, `390`, `768`, `1024`, `1440` px) checking zero horizontal overflow.

## Phase 10: Security Hardening, Storage Safety & Privacy Trust (HIGH)

- Strict CSP + `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `frame-ancestors` in `vercel.json` validated under Playwright preview.
- In-app **Privacy Notice**, zero default telemetry (strictly opt-in cookie-free flag), atomic import sandboxing, `npm audit` remediation.

## Phase 11: Final Performance, SEO, Optional PWA & v5.0 Release Prep

- Memory & 500-entity perf profiling, SEO meta / OG / JSON-LD / `robots.txt` / `sitemap.xml`, evaluated opt-in PWA manifest + Service Worker (`/orthoview-3d/` & `/` scoped), full `docs/` user & contributor guides, `v5.0.0` version bump + `CHANGELOG.md`, `docs/BACKLOG.md`, and complete comparison report before any push/release approval.
