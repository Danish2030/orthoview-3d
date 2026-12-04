# PROJECT VECTORDESK 5.0: AAA PRODUCT TRANSFORMATION (MASTER BRIEF)

## ROLE AND MISSION

Act as a principal software architect, senior full-stack engineer, professional CAD/BIM developer, Three.js graphics engineer, UI/UX director, QA engineer and product designer.

You are transforming an existing application into a premium, reliable, commercially presentable engineering software product.

Project: VectorDesk
Repository: Danish2030/orthoview-3d
Next major milestone: VectorDesk 5.0

This is NOT a request to build a new application from scratch. Upgrade the existing application while preserving its working functionality, data, architecture and identity.

Achieve three things at once:

1. AAA-level visual and interaction quality.
2. Professional-grade engineering and CAD reliability.
3. A complete, connected engineering workflow.

An impressive interface is not a high-quality engineering product. Correct geometry, reliable calculations, precise drawings, predictable interactions and excellent performance matter equally.

---

# PART 1: THE EXISTING PRODUCT

VectorDesk is a browser-native dual-stream engineering application.

## Academic Stream (B.Tech Engineering Graphics)

Existing capabilities include: orthographic projection, projection of lines, planometric drawings, 3D solids, front/top/side views, section-cut visualization, rotation and exploded views, exam bank, quiz, theory, drawing sheets, and DXF/SVG/PDF/PNG/STL export.

## Professional Stream (architectural, civil, building design)

Seven modules: Floor Plan Studio, Column Grid Studio, Staircase Studio, Elevation and Section Studio, MEP Overlay Studio, Site Plan and FAR Studio, BOQ and Schedule Studio.

## Technology

React 18, TypeScript (strict), Vite, Three.js 0.160, Tailwind CSS, a custom SVG CAD engine, DXF/SVG/PDF/CSV exporters, localStorage persistence, Vercel and GitHub Pages deployment. Do not replace these without a documented technical reason.

Inspect the actual repository first. The list above describes known characteristics. It is not proof that every feature is fully implemented or bug-free.

---

# PART 2: NON-NEGOTIABLE RULES (apply to every phase)

1. Never delete an existing user-facing feature.
2. Never overwrite existing user project data.
3. Preserve all established localStorage keys and migrate data safely.
4. Preserve the Dark Blueprint and Light Drafting Sheet themes.
5. Preserve all four accents: Pure Mono, Blueprint Cyan, AutoCAD Emerald, Amber Technical.
6. Preserve desktop, mobile and light-mode functionality.
7. Keep TypeScript strict. No `any` without a one-line explanation.
8. No secrets, API keys or private credentials in the repo.
9. Core functionality must not require a paid backend or external service.
10. No unnecessary dependencies. Prefer boring, well-known libraries. Justify each new one in the commit message.
11. No fake authentication, fake cloud sync or misleading product claims.
12. No arbitrary delays, fake progress indicators or cosmetic functionality that does nothing.
13. Every new button must have a working action.
14. Every calculation must have an explainable mathematical basis, documented next to the code.
15. Every export must be validated, and existing exports must not regress (golden tests).
16. Escape all user-provided text that goes into SVG, DXF, PDF, CSV and HTML output.
17. Keep GitHub Pages working under `/orthoview-3d/` and keep Vercel working.
18. Any LLM or network feature must be OFF by default, opt-in, and have an offline fallback.
19. No telemetry or analytics by default.
20. Never claim a test, Lighthouse score, deployment or browser check passed unless it was actually executed. State exactly what remains unverified.
21. Do not use destructive Git operations, force-push, publish a release or deploy to production without explicit approval. Untracking files with `git rm --cached` is allowed.
22. Before changing anything, inspect `git status` and preserve all uncommitted user changes.
23. Do not rewrite the app in another framework or state library, and do not replace the architecture without demonstrating why it cannot support the feature.
24. Do not ship a redesign that removes working functionality.

## Agent working rules

- Keep `docs/AAA-PROGRESS.md` updated after every task: what is done, what is in progress, what is blocked, the next step. A fresh session must be able to resume from it alone.
- Ask for approval only at phase boundaries and for the risky actions listed above. Within an approved phase, keep going without asking.
- If a phase depends on an unfinished earlier phase, document the dependency and do not pretend it is complete.
- If a task is too large, split it into smaller reviewable tasks. Never leave half-implemented functionality disguised as a finished feature.

---

# PART 3: STAGE 0, COMPLETE REPOSITORY AUDIT

Do not modify code yet.

Inspect: the full repository structure; package.json and package-lock.json; README and docs; App.tsx and state management; Academic components; all seven Pro modules; CAD geometry utilities; the Three.js renderer lifecycle; SVG/DXF/PDF/CSV/STL exporters; localStorage usage; the authentication flow; GitHub Actions; Vercel and GitHub Pages configs; tracked build artifacts; dependencies; deployment status.

Verify each known concern against the checked-out code. Do not assume it is still true:

1. package.json reports v4.1.4 while the lockfile has reported v3.2.5 and a different package identity.
2. The README badge has advertised v4.1.3.
3. Header.tsx has displayed v4.0.0.
4. node_modules, dist and ALL_SOURCE_CODE.md have been tracked (repo about 33 MB).
5. patch-rollup.cjs modifies Rollup's internal native module (postinstall hack with @rollup/wasm-node).
6. Authentication accepts any email plus a 4+ character password and only stores a profile in localStorage.
7. App.tsx and AuthModal.tsx contain personal defaults (name, roll number, class, demo account).
8. FloorPlanStudio's built-up area uses the bounding rectangle of room coordinates.
9. FloorPlanStudio builds solid perimeter wall meshes independently for each room.
10. DXF exporters declare AC1009 while using header variables ($INSUNITS etc.) that need compatibility verification.
11. The FloorPlanStudio Three.js renderer uses a continuous animation loop.
12. Testing and linting infrastructure is incomplete or missing.
13. The Pro undo/redo in App.tsx calls setState for history inside another setState updater. In React StrictMode updaters run twice, so history may be duplicated or corrupted. The Academic stream has no undo.
14. three-bvh-csg is a dependency but may be unused (grep all of src/).
15. The split-pane drag handle uses mouse events only and dispatches window resize events on every mousemove.
16. App.tsx has about 40 useState calls; several components are 45-60 KB (Dashboard, Sidebar, StaircaseStudio, Viewport3D, FloorPlanStudio, exportDrawingSheet, proExport).
17. There is no LICENSE file although the README claims MIT.
18. Hover highlighting between 3D and 2D may cause excessive re-renders.
19. Heavy code (Three.js, all studios, export libraries) may be in the landing-page bundle.

## Baseline report

Produce: repository health report, current build/test/lint status, dependency inconsistencies, known bugs, file-size hotspots, bundle-size baseline, deployment status, technical debt register, prioritized roadmap. Save to `docs/AAA-BASELINE-AUDIT.md`. Do not fabricate measurements that are unavailable.

---

# PART 4: DESIGN DIRECTION

## Visual identity

Premium professional engineering software: precision CAD workstation, minimal professional desktop software, high-end architectural visualization, modern engineering dashboard, excellent typography and spacing, subtle purposeful motion. Avoid excessive glassmorphism, unnecessary gradients, large glowing elements, oversized rounded cards and decorative animation. Use effects only where they help usability.

## Design system

Create design tokens for colors, surfaces, borders, typography, font weights, spacing, radius, shadows, elevations, blur, animation durations, focus rings, hover and disabled states.

Create reusable primitives: Button, IconButton, Input (with numeric/unit input), Select, Slider, Tabs, Modal, Dropdown, Tooltip, Popover, Panel, Toolbar, StatusBar, CommandPalette, Notification (toast), LoadingSkeleton, EmptyState, KeyboardShortcutHint. All must work in both themes and all four accents.

Typography must clearly distinguish: app headings, tool labels, technical annotations, dimensions, coordinates, numeric values, secondary information. Use tabular numerals for dimensional values.

---

# PART 5: PHASED IMPLEMENTATION

Execute one phase at a time. Never do the whole roadmap in one uncontrolled rewrite.

## PHASE 1: REPOSITORY HYGIENE AND FOUNDATION (CRITICAL)

1. Synchronize package.json and package-lock.json; verify `npm ci`.
2. Fix README, Header and app version inconsistencies. Create ONE version source of truth (package.json) used by the UI footer/header and the README badge.
3. Improve .gitignore (node_modules, dist, .env\*, \*.log, .DS_Store, coverage).
4. Untrack node_modules, dist and generated source dumps (delete ALL_SOURCE_CODE.md) AFTER verifying that no deployment depends on committed dist/. Make CI build dist for GitHub Pages.
5. Audit the Rollup postinstall workaround. Remove it only if a verified alternative exists; otherwise document why it exists in code comments and CONTRIBUTING.md.
6. Check whether three-bvh-csg is used. Remove it if not, keep it if it is.
7. Replace personal defaults (name, roll number, class, demo account) with neutral placeholders.
8. Add MIT LICENSE (copyright Danish Jubily), .nvmrc, package.json "engines".
9. Add ESLint (typescript-eslint, react-hooks, jsx-a11y), Prettier, husky + lint-staged. Fix findings or suppress each with a reason.
10. Add scripts: typecheck, lint, format, test, test:watch, test:e2e, analyze (bundle visualizer).
11. Add CONTRIBUTING.md, SECURITY.md, CODE_OF_CONDUCT.md, issue templates (bug, feature, exam-question-request), PR template, Dependabot (npm and GitHub Actions).
12. Add CHANGELOG.md (Keep a Changelog format) backfilled from git history (v3.5.x through current). Propose git tags for existing versions (do not publish releases without approval).
13. Keep release and deployment workflows separate.

Acceptance: clean install, TypeScript passes, Vite build passes, both deploy targets still work, no unexplained install hacks.

## PHASE 2: AUTOMATED TESTING AND QUALITY GATES (CRITICAL)

Introduce Vitest, React Testing Library and Playwright.

Unit-test: projectionMath, geometryGenerators (vertex counts and bounds for every preset solid), proUnits, proPresets, accentTheme, examBank, questionParser (20+ representative exam questions), proExport, sanitizeProProject.

Specific tests: geometry vertex counts and bounds; projection calculations; unit conversion; metric and imperial DXF; DXF entity layers (A-WALL, A-DOOR, S-COLS, E-LITE, P-PIPE, M-HVAC, A-DIMS); DXF LINE coordinates (regression for the past Y2 bug); door swing arcs; SVG output; CSV escaping and quoting; BOQ takeoff including multi-floor (regression for past math fixes); door/window schedules; site coverage; FAR; m2/sq.ft/cents conversions; staircase comfort (2R+T) and headroom rules for Dog-Legged, L-Shaped and Open-Well; localStorage migration; malformed imports; legacy project compatibility.

Golden-file tests for DXF, SVG and CSV exports.

Playwright smoke tests: landing page, Academic Dashboard, 3D viewport renders without console errors, orthographic drawing, line solver, planometric solver, all seven Pro modules open, section-cut control works, undo/redo, theme switching, export actions produce non-empty files.

GitHub Actions CI: npm ci, typecheck, lint, unit tests, coverage, production build, Playwright smoke tests, and a bundle-size report on PRs. Set coverage thresholds for src/utils/ and never lower them just to make CI green.

## PHASE 3: ARCHITECTURE AND STATE MANAGEMENT (HIGH)

Improve App.tsx and large components incrementally with hooks: useHistory, useProProject, useTitleBlock, useTheme, useAccent, useSavedQuestions, useStudioLayout, useProjectStorage, plus a modals-state hook.

Undo/redo: a reducer-based useHistory<T>(initial, limit = 40) with past/present/future, configurable limit, undo, redo, reset, canUndo, canRedo, and optional rapid-change coalescing (a slider drag becomes one entry). Never nest state updates inside other state updater functions. Support Ctrl+Z, Ctrl+Y, Ctrl+Shift+Z, Cmd+Z, Cmd+Shift+Z, ignored while typing in inputs, textareas or editable elements. Extend it to the Academic stream (dimensions, rotation, solid type, title-block edits). Test it.

Storage: a typed, versioned storage layer with migrations. Preserve old keys. Handle corrupt JSON, missing fields, legacy versions, quota errors (tell the user), invalid imports, recovery and backup ("Download backup", "Reset data").

Project model: a versioned project file schema validated with a schema library (for example Zod), with readable validation errors, documented in docs/project-format.md.

Interfaces for the future: AuthProvider and ProjectStore interfaces with a LocalStorage implementation now, and a documented path for Supabase/Firebase later. Do not add keys or a backend.

Routing: lightweight hash routing (for example #/studio, #/pro/floor-plan) so studios are linkable, the back button works, and GitHub Pages is not broken.

Shared geometry layer: create `src/core/` with typed CAD primitives (Point, Segment, Wall, Polyline, Arc, Transform, snapping helpers, unit conversion). Migrate Pro modules incrementally and prove the output is unchanged with golden tests.

Error handling: global error reporting (window.onerror, unhandledrejection) feeding the existing ErrorBoundary UI, with a "Copy diagnostics" button (app version, browser, project size, last error). No third-party service by default.

Split oversized files without breaking public interfaces: Dashboard, Sidebar, StaircaseStudio, FloorPlanStudio, Viewport3D, ProWorkspace, exportDrawingSheet, proExport. Extract sub-components and pure helpers, and add tests to extracted pure functions.

## PHASE 4: DESIGN SYSTEM AND VISUAL REDESIGN (VERY HIGH)

Sequencing: build the design-system primitives first, then the landing page and dashboards, then the new Professional workspace shell. Apply the new shell to Floor Plan first, because Phase 5 builds directly on it. The other modules adopt the shell in Phase 7. Do not redesign every module before the drafting engine exists.

### Landing page

Premium VectorDesk identity; live 3D CAD showcase; Academic and Professional introductions; real feature demonstrations; example project gallery; export-format showcase; learning resources; clear launch actions. Use real screenshots or genuine rendered previews. No fake dashboard screenshots and no illustrations of nonexistent features.

### Academic Dashboard

Clear access to 3D Studio, Orthographic Studio, Line Projection, Planometric Studio, Exam Bank, Theory, Quiz, Saved Projects, Drawing Exports.

### Professional Dashboard

Project gallery, recent projects, new project, templates (1BHK, 2BHK, 3BHK, duplex, commercial shop, small office, row house, blank), project metadata, module overview, recent activity, project health, quick export, "Load example project".

### Professional workspace layout

TOP: project controls, file actions, undo/redo, export, settings.
LEFT: CAD tool palette and drawing commands.
CENTER: main 2D/3D viewport.
RIGHT: properties inspector, layers, contextual settings.
BOTTOM: coordinate readout, grid, snap, unit, drawing status.
On mobile, use responsive patterns (bottom sheets, collapsible panels), not a shrunken desktop UI.

### Productivity and onboarding

- Command palette (Ctrl/Cmd+K) with all actions.
- Keyboard shortcut system with a "?" cheat-sheet overlay and shortcut hints in tooltips.
- Skippable, remembered first-run guided tour for both streams.
- Settings panel: units (metric/imperial), default theme and accent, grid size, snap toggles, autosave interval, reduced motion, backup/restore.
- Skeleton loading states and thoughtful empty states.

## PHASE 5: PROFESSIONAL CAD DRAFTING ENGINE (HIGHEST PRODUCT PRIORITY)

Floor Plan Studio becomes the flagship. Keep existing presets.

### Direct 2D drafting

Pointer-event drawing (mouse, touch, pen) for lines, polylines, rectangles, circles, arcs, walls, doors, windows.
Snapping: endpoint, midpoint, intersection, grid. Orthogonal lock (Shift), polar tracking (15/30/45/90 degrees), live length and angle display, coordinate/numeric input, zoom, pan, zoom to extents, ruler, measure tool.

### Editing

Select, multi-select, move, copy, rotate, mirror, delete, offset, trim, extend. Use a typed internal geometry representation built on `src/core/`. All edits integrate with undo/redo (coalesced) and the layer manager.

### Walls and rooms

Configurable wall thickness (230 mm, 115 mm, custom), clean intersections, shared-wall handling, T-junctions, room-loop detection, automatic room labels, correct room area from actual polygon geometry (not bounding rectangles), carpet vs built-up area, door/window placement that snaps to walls with swing direction and sill/lintel heights, real wall opening geometry.

### Dimensioning and annotation

Linear, aligned, angular and continuous dimensions (automatic and manual), text labels, leaders, room tags, north arrow, scale bar, title block, revision table. Dimension style settings (text size, arrow type, units, precision).

### Layers, scale and plotting

Full layer manager (color, linetype, lineweight, lock, freeze, rename). Drawing scale selector (1:50, 1:100, 1:200). Paper sizes A4-A0 with margins and ISO 5457 borders. Print preview must match exported PDF at true scale. Add a test proving that a 1 m wall measures 10 mm at 1:100.

### Furniture and fixtures

A library (bed, sofa, dining set, WC, wash basin, kitchen counter, wardrobe) with drag-and-drop, rotation and layer assignment.

### 3D integration

Every 2D change synchronizes with the 3D model, room areas, elevations and sections where supported, DXF, SVG and BOQ. Avoid duplicated geometry and z-fighting. The 3D model must contain real door and window openings, not separate visual indicators. Test irregular rooms, multiple connected rooms and disjoint rooms.

### Performance budget

Interaction stays smooth with at least 500 drawn entities on a mid-range laptop. Measure and report it.

## PHASE 6: ADVANCED 3D ENGINE (HIGH)

Views: front, back, left, right, top, bottom, isometric, perspective and orthographic modes, zoom to fit, camera transitions, camera bookmarks (wired to the ViewCube).
Visuals: material presets, improved lighting, shadows, section-cut visualization with filled section caps and hatching, exploded views.
Tools: 3D measurement (point-to-point distance, face area), model screenshots, transparent PNG export, glTF/GLB and OBJ export.
Quality levels (low/medium/high) with automatic fallback on weak devices.

Renderer lifecycle requirements: dispose geometries, materials and textures; dispose the renderer correctly; cancel animation frames; disconnect observers; remove event listeners; avoid rebuilding the scene unnecessarily; pause when the tab is hidden or the viewport is off-screen; cap devicePixelRatio; demand-based rendering for static scenes (no idle animation loop). Add a test or dev assertion that renderer instances and GPU resources do not leak across view changes.

## PHASE 7: PROFESSIONAL MODULE INTEGRATION (HIGH)

All modules adopt the shared project state, the `src/core/` geometry foundation and the new workspace shell.

- Floor Plan: freeform drafting, room recognition, furniture, doors, windows, multi-floor (G+1/G+2) with floor switcher, copy floor, aligned stair/lift openings, stacked 3D view and through-all-floors section. Stretch goal: first-person walkthrough (WASD and mouse look, touch joystick, wall collision).
- Column Grid: beam layout, column schedules, auto-sized footings from load and soil bearing inputs, footing quantities, reinforcement schedules including a bar bending schedule with cutting lengths, quantities feeding the BOQ.
- Staircase: straight, spiral, quarter-turn-with-landing, dog-legged, L-shaped, open-well; handrail/baluster, nosing and stringer options; detailed geometry and quantity calculations linked to the BOQ.
- Elevation and Section: generated from the real project model; live section-line placement on the plan; level markers (GL/PL/Sill/Lintel/Slab); roof types (flat, sloped, gable) and parapets; material hatching.
- MEP: electrical (circuit grouping, load schedule, switchboard schedule), plumbing (fixture units, pipe sizing hints, slope validation), HVAC (tonnage estimate per room). Proper layers, legends and schedule exports.
- Site Plan and FAR: better area calculations, setbacks, ground coverage, FAR compliance; editable location-specific rule sets stored as data (JSON). Include editable defaults based on NBC 2016, plus helpers: rainwater harvesting, septic tank sizing, rooftop solar area estimate, and a sun-path/orientation overlay.
- Compliance report: setback, FAR, minimum room size and height, staircase limits, ventilation (window area vs floor area), exported as PDF with the rule set and its limitations shown.
- BOQ and Schedule: editable unit rates, currency, regional pricing, GST, overheads, contingency, wastage factors, rate analysis, materials and finishes schedule (room-wise), door/window schedule, cost per sq.ft summary, versioned estimates; export CSV, XLSX and PDF.

Never claim regulatory compliance without naming the rule set and its limitations. Present structural calculations as estimates or educational tools unless independently verified for professional use.

Project management (also in this phase): multiple named projects with create/rename/duplicate/delete, autosave with a visible "saved" indicator, JSON export/import (versioned and validated), and a shareable link encoding a compressed project in the URL hash with a size limit and a graceful error.

Interoperability: DXF import (LINE, LWPOLYLINE, CIRCLE, ARC, TEXT, layers), SVG export preserving layers, "copy as image". Write a feasibility note for IFC export in docs/ifc-export.md and do not implement it.

## PHASE 8: ACADEMIC ENGINEERING GRAPHICS (HIGH)

Add progressively, in order of how common they are in B.Tech Engineering Graphics syllabi: auxiliary views; true length of lines; inclinations to HP and VP; traces; planes inclined to reference planes; true shape of plane figures; development of surfaces (animated unfolding for prisms, pyramids, cylinders, cones); sections of solids with true-shape views (use three-bvh-csg if kept); intersections of solids; isometric and orthographic conversion; interpenetration.

### Step-by-step solution engine

Every supported problem gets a visual construction process: construction step list, next/previous, projector animation, construction arcs, reference axes, dimension annotations, show/hide construction lines, hint mode, final-answer mode.

### Question parser

Broaden grammar, units, synonyms ("resting on", "inclined at", "axis makes"), and error handling. Return parsed parameters, a confidence score, a human-readable interpretation, editable values, and unsupported-condition warnings. Test with representative problems. Never invent missing dimensions.

### Learning features

- Exam Bank: tagged questions (topic, difficulty, marks), randomized practice, timed mock test, score history per topic, suggestions for weak topics. Progress in localStorage with export/import.
- Drawing sheet: ISO 128 line types and weights, BIS SP:46 conventions, first-angle/third-angle toggle with the correct symbol, printable A3/A4 sheets, and an automatic checklist flagging missing dimensions, hidden lines or centre lines.
- Assignment mode: a teacher creates a problem set as a shareable link (parameters in the URL hash, no backend) that students open, solve and export.
- Optional LLM-assisted solver: DESIGN ONLY in docs/question-solver-llm.md (serverless proxy, strict schema validation, rate limiting, prompt-injection safety, offline fallback to the regex parser, no secrets in the repo). Implement only if trivial and behind a disabled-by-default flag.

## PHASE 9: MOBILE, ACCESSIBILITY, INTERNATIONALISATION (HIGH)

Mobile: pointer events everywhere (replace mouse-only handlers, including the split pane, with pointer capture), pinch zoom, two-finger pan, larger touch targets, mobile tool panels, bottom-sheet controls, responsive properties inspector. Test at 360, 390, 768, 1024 px and desktop. No horizontal overflow.

Accessibility: semantic landmarks, accessible labels, keyboard navigation for every modal/dropdown/tab, visible focus indicators, focus trapping and Esc-to-close in all modals (AuthModal, ExportModal, QuizModal, TheoryModal, QuestionSolverModal), ARIA status messages (aria-live), screen-reader descriptions for drawings, WCAG AA contrast in both themes and all four accents, prefers-reduced-motion support (disable auto-spin, confetti and heavy transitions).

Internationalisation: i18n scaffolding with strings extracted, English as base, Malayalam and Hindi as starter locales if feasible, Intl-based number and unit formatting.

## PHASE 10: SECURITY, STORAGE AND TRUST (HIGH)

- Authentication honesty: rename the flow to "Create Profile" and "Continue as Guest". Remove the password field and misleading account-security wording. Keep the demo option, clearly labelled. A future authentication adapter may be designed (see AuthProvider in Phase 3), but do not add backend credentials or services without approval.
- Import security: validate project JSON, DXF, shared links, SVG and imported values with schema validation, size limits and safe parsing. Never use eval or unsafe HTML insertion (no dangerouslySetInnerHTML with user content).
- Headers: add a Content-Security-Policy and security headers in vercel.json (X-Content-Type-Options, Referrer-Policy, Permissions-Policy, frame-ancestors) and verify the app still works under it.
- Dependencies: run `npm audit`, update vulnerable packages, pin the Node version in CI, document the update policy.
- Privacy: add a privacy page explaining what stays local and what happens when users export or share projects. No analytics by default. If opt-in privacy-friendly analytics is added, it must be off by default, cookie-free, controlled by an environment flag, and documented exactly.
- Data safety: autosave reliability, backup and restore, and proof that an invalid import cannot corrupt the active project.

## PHASE 11: PERFORMANCE, SEO AND RELEASE QUALITY

- Lazy-load studios and modals (Viewport3D, the seven studios, ProWorkspace, ExportModal, QuizModal, TheoryModal) with React.lazy and Suspense; Three.js code splitting; manual Vite chunks where useful; skeleton loaders.
- Move heavy operations (large BOQ takeoffs, DXF/PDF generation, CSG sections) into Web Workers with real progress indication.
- Memory profiling, bundle analysis, non-invasive performance monitoring.
- SEO: title, meta description, Open Graph and Twitter cards, social preview image, favicon set, sitemap, robots.txt, SoftwareApplication JSON-LD.
- Evaluate PWA and offline support only after core functionality is stable (manifest, service worker, update prompt, correct scope for both deploy targets).
- Verify deployment under Vercel and GitHub Pages `/orthoview-3d/` (Vite base, SPA fallback, asset paths).
- Documentation: architecture, design system, export pipeline, project format, testing, adding a solid, adding a Pro module, user guides with real screenshots. Optional component gallery only if cheap.
- Release prep: bump version, update CHANGELOG, draft (do not publish) release notes.
- Create GitHub issues, or write docs/BACKLOG.md if issues cannot be created directly, for everything not completed, labelled by area (academic, pro, 3d, perf, a11y, docs, infra) and priority.

---

# PART 6: AAA QUALITY ACCEPTANCE CRITERIA

A phase is not complete just because code compiles.

Visual: consistent typography, spacing and controls; no broken layouts, accidental horizontal overflow, illegible text or misaligned components; both themes and all accents work; motion is deliberate and performant.

CAD: accurate dimensions; valid geometry; predictable snapping; clean wall connections; no unnecessary duplicated shared walls; real door/window openings; areas computed from real geometry; correct exported coordinates; true-scale printing.

3D: no unnecessary renderer instances; no persistent animation when idle; no obvious z-fighting; no geometry leaks; correct camera controls and alignment; sensible behaviour on weak devices.

Data: existing projects survive upgrades; migrations are tested; autosave is reliable; backup and restore work; invalid imports cannot corrupt active projects.

Software: TypeScript, ESLint, unit, integration and end-to-end tests pass; production build succeeds; no unexplained console errors.

---

# PART 7: DEVELOPMENT DISCIPLINE (per phase)

1. Inspect the affected code.
2. Verify all assumptions.
3. Produce an implementation plan.
4. Identify the exact files to change.
5. Identify potential regressions.
6. Identify required tests.
7. Implement a bounded change set.
8. Run the relevant tests.
9. Run `npm run typecheck`.
10. Run `npm run lint`.
11. Run `npm run build`.
12. Fix failures before moving on.
13. Inspect the real browser result.
14. Test dark and light themes.
15. Test desktop and mobile.
16. Review the diff.
17. Document the result and update docs/AAA-PROGRESS.md.
18. Create a conventional commit only when the whole change set passes.

Commit prefixes: chore, test, refactor, feat, fix, perf, a11y, docs. Example: `feat: add interactive CAD drafting`. Every commit must leave the app building. Do not hide failures by suppressing checks, skipping tests or weakening TypeScript.

---

# PART 8: REQUIRED DELIVERABLES

Create and maintain:

1. docs/AAA-BASELINE-AUDIT.md
2. docs/AAA-IMPLEMENTATION-ROADMAP.md
3. docs/AAA-DESIGN-SYSTEM.md
4. docs/AAA-QA-MATRIX.md
5. docs/AAA-TECHNICAL-DEBT.md
6. docs/AAA-PROGRESS.md
7. docs/BACKLOG.md

For every completed phase, provide a walkthrough: features delivered, files changed, screenshots of real application output, tests executed, build result, known limitations, commit hashes.

Comparison report (real measured values only, no invented numbers):

| Metric                                     | Before | After |
| ------------------------------------------ | ------ | ----- |
| Production bundle (total and landing page) |        |       |
| Unit tests                                 |        |       |
| Test coverage                              |        |       |
| E2E tests                                  |        |       |
| Build                                      |        |       |
| Repo size                                  |        |       |
| Lighthouse performance                     |        |       |
| Lighthouse accessibility                   |        |       |
| Lighthouse SEO                             |        |       |
| Lighthouse PWA                             |        |       |

State exactly what could not be verified.

---

# PART 9: PRIORITIES AND BOUNDARIES

P0: repository correctness, build reliability, data safety, export accuracy.
P1: automated testing, architecture, design system, professional workspace redesign.
P2: direct CAD drafting, geometry correctness, 3D improvements, connected project workflows.
P3: academic enhancements, accessibility, mobile, performance, documentation.
P4: advanced integrations, PWA, future premium capabilities.

Work in this order. Do not start all phases at once. Do not trade a complete, tested foundation for a large number of unfinished features. If budget runs short, finish phases in order and skip later ones. The most important parts are Phases 1-5, then Phase 7 project management and Phase 8 development of surfaces.

---

# PART 10: YOUR FIRST TASK

Start with the repository audit only.

1. Inspect the current repository and the entire application architecture.
2. Identify existing features and their implementation status.
3. Verify every known concern in this brief.
4. Capture baseline build, test, lint and bundle-size results.
5. Identify the 20 highest-impact improvements and categorize them as critical, high, medium and low.
6. Prepare a detailed implementation plan with separate task groups.
7. List the exact files that Phase 1 will modify.
8. Explain regression risks and the validation approach.
9. Create the audit, roadmap, technical-debt, QA-matrix and progress documents.

Do not make large code changes until the plan has been produced and I have approved it. After approval, execute Phase 1, validate it, report, and wait for approval before starting the next phase.

Your objective is not to maximize the amount of code changed. It is to turn VectorDesk into a cohesive, reliable and visually exceptional engineering product.

FINAL PRODUCT STANDARD:
When someone opens VectorDesk, it should feel like a professionally designed engineering platform.
When someone drafts in VectorDesk, it should feel precise.
When someone exports from VectorDesk, it should be trustworthy.
When someone learns through VectorDesk, it should genuinely teach.
When someone returns to VectorDesk, their project should still be there.

Build VectorDesk 5.0 with that standard in mind.
