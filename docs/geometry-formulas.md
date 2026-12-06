# VectorDesk Pro — Floor Plan Geometry & Quantity Formulas

This document specifies the exact mathematical formulas implemented in `src/utils/floorPlanGeometry.ts`, `src/utils/proMetrics.ts`, and `src/utils/proExport.ts` (Phase B: Geometry Correctness).

All internal model coordinates are stored in **millimetres (`mm`)**. Areas are converted to square metres (`m²`) via division by $10^6$, and volumes to cubic metres (`m³`) via division by $10^9$ (or $\text{m}^2 \times \text{m}$).

---

## 1. Polygon Area (Shoelace / Gauss Formula)

For any simple closed polygon with vertices $(x_0, y_0), (x_1, y_1), \dots, (x_{n-1}, y_{n-1})$ (wrapping $x_n = x_0, y_n = y_0$):

$$A_{\text{signed}} = \frac{1}{2} \sum_{i=0}^{n-1} \left( x_i y_{i+1} - x_{i+1} y_i \right)$$

$$A_{\text{polygon}} = \left| A_{\text{signed}} \right|$$

Implemented in `polygonSignedAreaMm2()` and `polygonAreaMm2()`.

- Rectangular rooms without an explicit `ProRoom.polygon` expand to the 4-vertex polygon $[(x, y), (x+w, y), (x+w, y+d), (x, y+d)]$.
- Irregular rooms (e.g., L-shaped, T-shaped, U-shaped) supply explicit vertices via `ProRoom.polygon`.

---

## 2. Exact Union & Overlap Resolution (Built-Up Area)

To eliminate double-counting when two rooms overlap (and to avoid bounding-box overestimation on L-shaped or disjoint footprints):

1. Collect all unique sorted $x$-coordinates $\{x_0, \dots, x_{n_x}\}$ and $y$-coordinates $\{y_0, \dots, y_{n_y}\}$ from all room polygons.
2. Partition the plane into elementary axis-aligned grid cells $C_{i,j} = [x_i, x_{i+1}] \times [y_j, y_{j+1}]$.
3. Assign each cell to the first room whose polygon contains its center $(c_x, c_y)$ via even-odd ray casting (`pointInPolygon`). Any cell belonging to $\ge 1$ room is occupied **exactly once**.
4. Trace all oriented boundary edges between occupied and outside cells into closed union boundary loops $\{L_1, \dots, L_m\}$ (outer contours oriented positively; internal courtyard holes oriented negatively).
5. Compute the per-floor **Built-Up Area** via the Shoelace formula summed over the traced union loops:

$$A_{\text{built-up, floor}} = \frac{1}{10^6} \left| \sum_{k=1}^{m} A_{\text{signed}}(L_k) \right| \quad (\text{m}^2)$$

$$\text{Overlap Removed} = \max\left(0, \sum_{r} \frac{A_{\text{polygon}}(r)}{10^6} - A_{\text{built-up, floor}}\right)$$

Multi-storey total:

$$A_{\text{built-up, total}} = A_{\text{built-up, floor}} \times N_{\text{floors}}$$

---

## 3. Canonical Deduplicated Walls & Corner Trimming

Every elementary grid edge separating cell owner $a$ from cell owner $b$ ($a \neq b$) defines a unique physical wall:

- **Exterior Wall** (one side outside, owner $r$):
  - Thickness: $t = r.\text{wallExtMm}$ (default `230 mm`).
  - Placement: flush **inside** the room's built-up boundary by $t$.
- **Shared Interior Partition Wall** (two distinct rooms $r_a, r_b$):
  - Emitted **once** (eliminating double-counting in 2D, 3D, DXF, SVG, and BOQ).
  - Thickness: $t = \max(r_a.\text{wallIntMm}, r_b.\text{wallIntMm})$ (default `115 mm`).
  - Placement: **centered** on the shared boundary line ($t/2$ into $r_a$, $t/2$ into $r_b$).

Collinear contiguous edges with matching `(orientation, kind, thickness, inwardNormal)` are merged into maximal wall bands. Reflex $90^\circ$ exterior corners are closed on horizontal exterior walls when the corner square lies inside occupied building space.

To guarantee **pairwise-disjoint wall boxes** (zero overlapping corner masonry and zero 3D z-fighting), candidate wall boxes are trimmed in strict 4-tier priority order using 1D interval subtraction:

1. Exterior horizontal walls
2. Exterior vertical walls (trimmed against Tier 1)
3. Interior horizontal walls (trimmed against Tiers 1–2)
4. Interior vertical walls (trimmed against Tiers 1–3)

---

## 4. Net Clear Floor Area, RERA-Style Carpet Area & Built-Up Area

Using the refined grid combining all room polygon vertices and all canonical wall footprint boxes:

- Every occupied cell is classified into one of three pairwise-disjoint buckets:
  1. **Exterior Wall Footprint** (`w.kind === 'exterior'`)
  2. **Interior Partition Wall Footprint** (`w.kind === 'interior'`)
  3. **Net Clear Floor Area** (`carpetArea`, interior usable floor space inside all wall faces belonging to its owning room $r$)
- When upper-floor stair or lift voids (`voidDeductionSqM`) are specified on floors with `floorIndex >= 1`, deductions are subtracted from net clear floor area first (and, if an unphysically large void exceeds clear floor area, cascaded into interior partitions and exterior walls), preserving exact conservation on every floor:

$$A_{\text{built-up}, f} = A_{\text{net clear}, f} + A_{\text{int-wall}, f} + A_{\text{ext-wall}, f}$$

where:

$$A_{\text{net clear, gross}} = \sum_{r} A_{\text{carpet}}(r), \qquad A_{\text{wall-footprint, gross}} = A_{\text{ext-wall}} + A_{\text{int-wall}} = \frac{1}{10^6} \sum_{w} L_w \cdot t_w$$

- **Net Clear Floor Area (`netClearFloorAreaSqM` / `carpetAreaSqM`):** Clear usable area inside room wall faces (minus upper-floor voids). Flooring tile quantities and internal ceiling plastering soffit areas in `computeBoqTakeoff()` use `totalNetClearFloorAreaSqM` (`totalCarpetAreaSqM`).
- **RERA-Style Carpet Area (`reraCarpetAreaSqM`, Estimate for Non-Apartment Buildings):**

$$A_{\text{RERA-carpet}, f} = A_{\text{net clear}, f} + A_{\text{int-wall}, f} = A_{\text{built-up}, f} - A_{\text{ext-wall}, f}$$

> **Basis & Scope Note:** Section 2(k) of the Real Estate (Regulation and Development) Act, 2016 (RERA, India) defines apartment "carpet area" as _"the net usable floor area of an apartment, excluding the area covered by the external walls, areas under services shafts, exclusive balcony or verandah area and exclusive open terrace area, but includes the area covered by the internal partition walls of the apartment"_ (statutory wording checked via secondary legal search summaries; primary IndiaCode/Gazette text was not directly opened). Because detached houses, villas, shops, and commercial buildings do not fall uniformly under statutory apartment sale rules, VectorDesk displays both **Net clear floor area** and **RERA-style carpet area (clear area + internal partition footprint)**, clearly labelled as an estimate for non-apartment buildings.

- For a single rectangular room of width $W$, depth $D$, and exterior wall thickness $t_{\text{ext}}$:
  $$A_{\text{net clear}} = A_{\text{RERA-carpet}} = \frac{(W - 2 t_{\text{ext}})(D - 2 t_{\text{ext}})}{10^6}$$
- For two adjacent rooms sharing an interior partition of thickness $t_{\text{int}}$, each room loses $t_{\text{int}} / 2$ in **Net clear floor area**, while the shared partition footprint ($L \cdot t_{\text{int}}$) is included inside **RERA-style carpet area**.

---

## 5. Openings, Wall Areas, Masonry Volume & BOQ Quantities

Each door ($h = \min(2100\text{ mm}, H_{\text{floor}})$, $\text{sill} = 0$) and window ($h = \text{heightMm}$, $\text{sill} = \text{sillMm}$) is resolved onto its matching canonical host wall, clamped within the trimmed wall span, deduplicated if both rooms on a shared wall declare co-located same-kind openings, and separated by a `40 mm` mullion clearance if two distinct openings partially collide.

For each canonical wall $w$ with trimmed length $L_w$ (`mm`), thickness $t_w$ (`mm`), and storey height $H$ (`m`):

- **Gross Wall Area:** $A_{\text{gross}, w} = (L_w / 1000) \cdot H \quad (\text{m}^2)$
- **Opening Area Deduction:** $A_{\text{open}, w} = \min\left(A_{\text{gross}, w}, \sum_{o \in w} (o.\text{widthMm}/1000)(o.\text{heightMm}/1000)\right)$
- **Net Wall Area:** $A_{\text{net}, w} = \max(0, A_{\text{gross}, w} - A_{\text{open}, w})$
- **Net Masonry Volume:** $V_{\text{wall}, w} = A_{\text{net}, w} \cdot (t_w / 1000) \quad (\text{m}^3)$

Total multi-floor BOQ quantities (`computeBoqTakeoff`):

- **Concrete Breakdown ($V\_{\text{total}} = V\_{\text{footing}} + V\_{\text{col}} + V\_{\text{plinth-beam}} + V\_{\text{beam}} + V\_{\text{slab}} + V\_{\text{stair}}$):**
  - **Isolated Footings (heuristic):** $V_{\text{footing}} = \sum_{c} W_{f,c} \cdot L_{f,c} \cdot d_f$, where flat rectangular pad thickness heuristic $d_f = 0.35\text{ m}$ (`1F`) or $0.45\text{ m}$ (`2F+`).
  - **RCC Columns (heuristic):** $V_{\text{col}} = \sum_{c} w_c \cdot d_c \cdot H_{\text{col}}$, where $H_{\text{col}} = 1.50\text{ m (pedestal)} + H_{\text{plinth}} + N_{\text{floors}}(H_{\text{floor}} + t_{\text{slab}})$.
  - **Plinth Beams (heuristic):** $V_{\text{plinth-beam}} = L_{\text{grid}} \cdot w_b \cdot d_b$ when `showPlinthBeam` is enabled ($L_{\text{grid}}$ summed along adjacent column spans).
  - **Floor / Roof Tie Beams (heuristic):** $V_{\text{beam}} = N_{\text{floors}} \cdot L_{\text{grid}} \cdot w_b \cdot \max(0, d_b - t_{\text{slab}})$ (downstand web below slab).
  - **Slab Concrete Volume:** $V_{\text{slab}} = \sum_{f} A_{\text{built-up}, f} \cdot t_{\text{slab}}$ (minus upper-floor stair/lift voids).
  - **Staircase Volume (heuristic):** $V_{\text{stair}} = w_{\text{flight}} \cdot 4.2\text{ m} \cdot (t_{\text{waist}} + 0.08\text{ m}) \cdot \max(0, N_{\text{floors}} - 1)$.
- **Bricks / AAC Blocks:** $\text{round}(V_{\text{wall, total}} \times 500)$ for clay bricks or $\text{round}(V_{\text{wall, total}} \times 42)$ for AAC blocks
- **Plastering Area:** $2 \cdot A_{\text{net, total}} + A_{\text{net clear, total}}$ (both wall faces + clear ceiling soffit)
- **Flooring Tiles (+10% cutting wastage heuristic):** $\lceil (A_{\text{net clear, total}} \times 1.10) / s_{\text{tile}}^2 \rceil$

---

## 6. 3D Wall Segmentation Around Openings (Zero Z-Fighting)

Rather than performing runtime CSG mesh booleans (`three-bvh-csg`), `buildWall3DSegments()` analytically decomposes each wall into strictly non-overlapping `BoxGeometry` primitives:

- **Piers:** full-height $[0, H]$ solid wall boxes spanning intervals between openings.
- **Sill walls:** $[0, \text{sillMm}]$ solid boxes directly beneath windows.
- **Lintel walls:** $[\text{sillMm} + \text{heightMm}, H]$ solid boxes directly above doors and windows.
- **Frames & Glazing:** recessed inside the opening span (`1 mm` pier clearance, `t - 16 mm` frame depth, `8–14 mm` centered glass pane) so no two triangles are ever coplanar.

Floor slabs are emitted from merged disjoint occupied grid strips (`FloorSlabTile[]`) at $Y \in [0, 100\text{ mm}]$, eliminating slab overlap z-fighting even on projects with overlapping room definitions.

---

## 7. Site Plan & FAR Formulas

- **Plot Area:** $A_{\text{plot}} = (W_{\text{plot}} \cdot D_{\text{plot}}) / 10^6\text{ m}^2$
- **Drawn Ground Coverage (%):** $\text{Coverage}_{\text{drawn}} = (A_{\text{built-up, ground}} / A_{\text{plot}}) \times 100$ (uses drawn ground-floor footprint; upper-floor voids do not reduce ground coverage)
- **Drawn FAR (`achievedFar` / `actualPlanFar`):** $\text{FAR}_{\text{drawn}} = \left(\sum_{f=0}^{N_{\text{floors}}-1} A_{\text{built-up}, f}\right) / A_{\text{plot}}$ (uses drawn multi-floor built-up area after upper-floor stair/lift void deductions)
- **Allowable Envelope FAR:** $\text{FAR}_{\text{max-envelope}} = (A_{\text{buildable}} \cdot N_{\text{proposed}}) / A_{\text{plot}}$
- **Cents Conversion:** $\text{Cents} = A_{\text{plot}} / 40.468564$
