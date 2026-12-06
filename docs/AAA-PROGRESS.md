# VectorDesk 5.0 — Live Progress Log

**Last Updated:** 2026-12-05  
**Active Milestone:** Phase B Complete — Geometry Correctness (PR open from `phase-b-geometry` into `main`)  
**Remote Sync Status:** `main` synced at `03aa5a2` (Phase A live on GitHub Pages & Vercel); Phase B delivered on branch `phase-b-geometry` pending review/merge.

---

## What Is Done

- **Baseline & Engineering Hardening (`53482d7` -> `85e3d7a`):**
  - Untracked `node_modules/` and `dist/`, removed `ALL_SOURCE_CODE.md`, added MIT `LICENSE`, synced `__APP_VERSION__` from `package.json`, neutralized personal defaults, added `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, issue/PR templates, `.nvmrc`, `engines`, bundle `analyze`, ESLint 9 (`jsx-a11y` `'error'`), Prettier, Husky + `lint-staged`, Vitest + V8 coverage gates, DXF/SVG/STL/CSV golden snapshot tests, Playwright E2E smoke tests, CI/Dependabot workflows, reducer-based `useHistory` across Pro & Academic, versioned `storage.ts`, hash routing, `src/core/` CAD writers, Three.js code splitting + lazy loading (`100.53 kB` main entry vs `1,315.71 kB` pre-split), WebGL demand rendering (`threeLifecycle.ts`), Web Worker STL/Pro-DXF/BOQ offload (`cadExport.worker.ts`), Pointer Events split-pane drag, `useFocusTrap`, and `ErrorBoundary` diagnostics/backup recovery.
- **Phase A — Auth Honesty, Security & Cleanup (`e17e04d` -> `03aa5a2`):**
  - Replaced fake password authentication in `AuthModal.tsx` with honest **Create Profile / Continue as Guest / Demo Profile** flow and added `AuthProvider` & `ProjectStore` extension interfaces (`e17e04d`).
  - Escaped user-supplied strings across SVG/HTML/DXF exports and blocked CSV formula injection (`ecc9003`).
  - Fixed `storage.test.ts` `QuotaExceededError` spy for Node 22 / Linux CI (`d8f0c8a`), added strict CSP & browser hardening headers in `vercel.json` with script-free print popups (`e4793a8`), removed stale `public/orthoview3d-source-code.zip`, and gated `HeroProjectionStage.tsx` / `InteractiveOrb.tsx` Canvas 2D loops with `prefers-reduced-motion` and true off-screen rAF pause (`03aa5a2`).
- **Phase B — Geometry Correctness (`phase-b-geometry` branch, PR into `main`):**
  - Authored architecture plan (`docs/phase-b-plan.md`), mathematical formula spec (`docs/geometry-formulas.md`), and preset impact report (`docs/phase-b-impact.md`).
  - Built pure geometry kernel `src/utils/floorPlanGeometry.ts` (Shoelace polygon union areas, overlap deduplication, optional `ProRoom.polygon` for L-shaped/irregular rooms, canonical deduplicated exterior/interior walls with 4-tier corner trimming, opening clamping/deduplication, `buildWallSolidSpans`, `buildWall3DSegments`, and `buildJoinerySchedule`).
  - Wired `proMetrics.ts`, `proExport.ts` (BOQ, Joinery CSV, DXF, Fallback GFC SVG), `FloorPlan3DCanvas.tsx` (disjoint floor slabs + real 3D door/window cutouts + recessed frames/glass, zero z-fighting), `FloorPlanStudio.tsx`, and `BoqScheduleStudio.tsx` to the single canonical geometry source.
  - Added 7 hand-calculated regression & legacy-migration tests in `src/__tests__/floorPlanGeometry.test.ts` (`69/69` tests passing, `83.91%` Stmts/Lines, `78.72%` Branches, `88.23%` Funcs) and updated Pro golden snapshots with full rationale.

---

## Exact Next Steps (After Phase B PR Approval)

1. **Multi-Project Save, Load & Share (Phase 6.1):** Named Pro projects in `ProjectStore`, versioned JSON export/import, and compressed URL-hash sharing.
2. **Direct 2D Canvas Drafting (`FloorPlanStudio`, Phase 6.2):** Pointer-event wall/door/window drafting with snapping, ortho lock, and corner cleanup.
3. **Academic Expansion (Phase 6.3):** Development of Surfaces and Section of Solids (True Shape) using `three-bvh-csg`.
4. **Export & PWA (Phase 6.4):** glTF/GLB export, simple DXF import, and offline PWA manifest + service worker.
