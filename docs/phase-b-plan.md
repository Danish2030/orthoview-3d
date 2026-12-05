# Phase B: Geometry Correctness — Architectural Plan

**Branch:** `phase-b-geometry` (target PR into `main`)  
**Date:** 2026-12-04  
**Scope:** Real polygon area math (Shoelace + exact union/overlap resolution), shared-wall deduplication across 2D/3D/DXF/SVG/BOQ, real 3D door/window wall cutouts without z-fighting, regression tests with hand calculations, golden snapshot updates, preset impact report, and backward-compatible migration for saved projects.

---

## 1. Current Representation Audit

### 1.1 Rooms, Walls, Doors & Windows (Types & Files)
- **Data types (`src/types/pro.ts`):**
  - `ProRoom`: Axis-aligned rectangle defined by `id`, `name`, `x`, `y`, `width`, `depth` (all in `mm`), `wallExtMm` (typically `230`), `wallIntMm` (typically `115`), `doors: ProRoomDoor[]`, `windows: ProRoomWindow[]`, and optional `floorType`. No explicit wall entity or room polygon vertex array exists yet.
  - `ProRoomDoor`: `{ id, wall: 'N' | 'S' | 'E' | 'W', offset, widthMm, tag }`. Height is implicitly hardcoded to `2100 mm` in BOQ/joinery code and never cut in 3D.
  - `ProRoomWindow`: `{ id, wall: 'N' | 'S' | 'E' | 'W', offset, widthMm, sillMm, heightMm, tag }`.
  - `ProProjectState`: Stores `rooms: ProRoom[]`, `buildingLevels`, `columnGrid`, `staircase`, `sitePlot`, `mepNodes`, `gfcMeta`, `boqSettings`, `unitSystem`, `activeLayerIds`, and `layers`.
  - `sanitizeProProject()` in `src/types/pro.ts`: Validates and clamps persisted `localStorage` payloads (`vectordesk-pro-project`) onto `ProProjectState`.
- **Presets (`src/utils/proPresets.ts` & `DEFAULT_PRO_PROJECT` in `src/types/pro.ts`):**
  - Four presets: `1bhk-compact`, `2bhk-villa` (`DEFAULT_PRO_PROJECT`), `3bhk-duplex`, and `commercial-shop`.
  - **Known overlap bug in `2bhk-villa`:** `room-2` (`Living & Dining`, `x: 0..4500, y: 1800..6000`) overlaps `room-5` (`Bedroom 2`, `x: 4000..7700, y: 4800..8200`) on a `500 mm × 1200 mm` (`0.60 m²`) strip (`x: 4000..4500, y: 4800..6000`).

### 1.2 Area Math (`src/utils/proMetrics.ts`)
- `computeBuildingMetrics(project)` iterates independently over `project.rooms`:
  - `builtUpPerFloorSqM += (w * d) / 1e6` — naive sum of room rectangles; double-counts overlapping room areas (e.g., `+0.60 m²` in `2bhk-villa`) and cannot represent non-rectangular / L-shaped polygons.
  - `carpetAreaPerFloorSqM += ((w - 2 * wallExtMm) * (d - 2 * wallExtMm)) / 1e6` — deducts full exterior wall thickness `wallExtMm` (`230 mm`) on all four sides of *every* room, ignoring `wallIntMm` (`115 mm`) and subtracting `2 × 230 mm = 460 mm` across every shared partition wall.
  - `plinthEnvelopeSqM = (totalWidthMm * totalDepthMm) / 1e6` — bounding-box area of all rooms (includes empty voids in L-shaped or disjoint layouts).
  - `actualPlanFar = (builtUpPerFloorSqM * proposedFloors) / plotAreaSqM` — inherits any built-up overcount.

### 1.3 3D Wall Construction (`src/components/pro/FloorPlan3DCanvas.tsx`)
- Iterates per room and creates 5 independent `THREE.BoxGeometry` meshes per room:
  - 1 floor slab (`r.width × 100 × r.depth`) — overlapping rooms produce coplanar floor slabs that z-fight.
  - 4 solid perimeter walls (`N`, `S`, `W`, `E`) all using `r.wallExtMm` thickness (`230 mm`).
  - Adjacent rooms produce two back-to-back `230 mm` walls (`460 mm` total) or intersecting/coplanar meshes at shared borders and corners, causing z-fighting and double-wall thickness.
  - **Zero door or window openings are cut into 3D walls** — every room is rendered as a completely sealed solid box.

### 1.4 DXF, SVG & BOQ Derivation
- **2D Interactive SVG (`src/components/pro/FloorPlanStudio.tsx`):**
  - Renders each room as a solid `<rect>` + an even-odd `<path>` ring of uniform `wallExtMm` thickness on all 4 sides, visually doubling shared walls.
  - Draws doors by painting a thick background-colored `<line>` over the wall stroke + swing arc, and windows as `<rect>` overlays centered on the room boundary edge (misaligned with the inward-offset wall ring).
  - Displays per-room carpet area as `(width - 2 * wallExtMm) * (depth - 2 * wallExtMm)`.
- **Fallback GFC SVG (`buildFallbackPlanInnerSvg` in `src/utils/proExport.ts`):**
  - Renders outer + inner `<rect>` per room with no shared-wall deduplication and no openings.
- **AutoCAD DXF (`buildProProjectDxf` in `src/utils/proExport.ts`):**
  - Emits two full closed rectangles (`A-WALL`) per room (outer `r.x..r.x+w` and inner `r.x+t..r.x+w-t`), producing overlapping duplicate `LINE` entities on every shared boundary and unbroken wall lines right through doors and windows.
  - Emits door swing `LINE` + `ARC` and window `RECT` on `A-DOOR`.
- **BOQ & Joinery (`computeBoqTakeoff`, `buildBoqCsv` in `src/utils/proExport.ts` & `src/components/pro/BoqScheduleStudio.tsx`):**
  - `computeBoqTakeoff()` sums raw `w * d` (double-counting overlaps), sums `2 * (w + d)` per room, and applies an arbitrary `0.78` heuristic multiplier (`sharedWallFactor`) for > 1 rooms and a hardcoded `0.21 m` average wall thickness instead of real deduplicated wall geometry and per-wall thicknesses (`wallExtMm` vs `wallIntMm`).
  - Joinery counts are aggregated independently in `BoqScheduleStudio.tsx` and `buildBoqCsv()` without deduplicating co-located openings on shared walls or clamping openings to valid wall spans.

---

## 2. Planned Changes & Target Files

### New Files
1. `docs/phase-b-plan.md` — this architecture plan.
2. `src/utils/floorPlanGeometry.ts` — pure, deterministic geometry kernel providing:
   - `polygonSignedAreaMm2` / `polygonAreaMm2` (Shoelace formula).
   - `getRoomPolygon(room)` supporting both legacy rectangular rooms and optional `ProRoom.polygon` (e.g., L-shaped rooms).
   - Exact coordinate-compressed rectilinear union & disjoint room-region partitioning (eliminating overlap double-counting).
   - Canonical deduplicated wall extraction (`exterior` walls using `wallExtMm` flush inside footprint; `interior` shared walls using `max(wallIntMm_A, wallIntMm_B)` centered on shared boundaries; reflex-corner continuity and non-overlapping corner trimming).
   - Canonical opening resolution & deduplication onto host walls (`doors` + `windows`), clamping to valid wall spans and providing a shared `buildJoinerySchedule()` helper.
   - Exact 3D wall-segment decomposition around openings (`buildWall3DSegments`) generating non-overlapping pier, sill, lintel, frame, and glass boxes with zero z-fighting, plus disjoint 3D floor slab tiles.
3. `docs/geometry-formulas.md` — documented mathematical formulas for Shoelace area, union/difference, carpet vs built-up derivation, shared-wall lengths/volumes, and opening deductions.
4. `docs/phase-b-impact.md` — before/after metrics & BOQ impact table across `1BHK`, `2BHK`, `3BHK`, and `Shop` presets with explanations for every delta > 5%.
5. `src/__tests__/floorPlanGeometry.test.ts` — unit tests with hand calculations in comments covering L-shaped room, two adjacent rooms sharing a wall, disjoint rooms, room with door & window, rooms with different wall thicknesses, overlapping rooms, 3D cutout/no-z-fighting assertions, joinery count consistency, and legacy project migration.

### Modified Files
- `src/types/pro.ts` — add optional `polygon?: { x: number; y: number }[]` to `ProRoom` and sanitize it in `sanitizeProProject()` while preserving 100% backward compatibility with saved rectangular projects.
- `src/utils/proMetrics.ts` — replace bounding-box / overlapping-rectangle math with `buildFloorPlanGeometry()`, exposing exact Shoelace union built-up area, carpet area, wall footprint, deduplicated wall length/area/volume, and accurate FAR.
- `src/utils/proExport.ts` — wire `computeBoqTakeoff()`, `buildBoqCsv()`, `buildProProjectDxf()`, and `buildFallbackPlanInnerSvg()` to `buildFloorPlanGeometry()` so DXF, fallback SVG, BOQ, and Joinery Schedule share one exact deduplicated geometry source.
- `src/components/pro/FloorPlan3DCanvas.tsx` — render disjoint floor slab tiles, deduplicated wall segments with real door & window cutouts (piers, sills, lintels), recessed frames, and translucent window glass with zero z-fighting.
- `src/components/pro/FloorPlanStudio.tsx` — render deduplicated walls broken around door/window openings, per-room carpet areas from the geometry model, and pass `showDoors` to `FloorPlan3DCanvas`.
- `src/components/pro/BoqScheduleStudio.tsx` — consume shared `buildJoinerySchedule()` from the geometry model so displayed counts match 3D cutouts and CSV exports.
- `src/__tests__/__snapshots__/exportGolden.test.ts.snap` — update Pro DXF / GFC SVG / BOQ CSV golden snapshots where deduplicated walls and exact geometry produce demonstrably more correct output (Academic snapshots untouched).
- `docs/AAA-PROGRESS.md` & `docs/AAA-QA-MATRIX.md` — update progress log and QA metrics.

---

## 3. Regression Risks & Mitigations

| Risk | Impact | Mitigation |
| --- | --- | --- |
| **Golden snapshot drift (`exportGolden.test.ts`)** | Pro DXF, GFC SVG, and BOQ CSV snapshots will change because duplicate wall lines and the `0.78` wall heuristic are removed. | Keep Academic DXF/SVG/STL snapshots byte-identical; inspect every Pro snapshot diff carefully and document exact mathematical reasons in commit messages. |
| **BOQ / Preset metric shifts (`> 5%`)** | Removing the `0.78` / `0.21 m` heuristics and `2 × 230 mm` shared-wall carpet over-deduction will noticeably change carpet area, wall length, brick count, and plaster area on presets. | Capture exact pre-change baseline for all 4 presets, verify every post-change value against hand calculations, and document every `> 5%` delta in `docs/phase-b-impact.md`. |
| **Overlapping rooms in existing saved projects (`2bhk-villa` Room 2 & Room 5)** | Naive polygon subtraction or wall extraction could fail or create zero-width slivers on overlapping rectangles. | Use deterministic coordinate-compressed grid partitioning so overlapping regions are assigned cleanly without negative areas, `NaN`, or z-fighting. |
| **Door/Window placement on shared walls or near room corners** | Opening offset near corners or on a shared wall could extend past trimmed wall endpoints or overlap another opening. | Clamp opening intervals cleanly into host wall spans, merge overlapping cutout intervals in 3D segmentation, and deduplicate co-located identical openings. |
| **Saved `localStorage` backward compatibility** | Existing saved projects lack `polygon` and may have legacy fields or malformed values. | Keep `ProRoom.polygon` strictly optional, retain all existing `STORAGE_KEYS`, and add dedicated migration tests in `floorPlanGeometry.test.ts`. |
| **TypeScript strictness, ESLint a11y, & V8 coverage thresholds** | New geometry module under `src/utils/` is included in the `75/75/75/65` V8 coverage gate. | Keep `floorPlanGeometry.ts` modular, strictly typed (zero `any`), and achieve high branch/line coverage via comprehensive geometry tests. |
