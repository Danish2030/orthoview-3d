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

## 4. Carpet Area vs. Built-Up Area

Using the refined grid combining all room polygon vertices and all canonical wall footprint boxes:

- Every occupied cell is classified as either **Wall Footprint** (covered by a canonical wall box) or **Clear Carpet** (interior usable floor space belonging to its owning room $r$).
- This enforces the exact architectural conservation identity:

$$A_{\text{built-up, floor}} = A_{\text{carpet, floor}} + A_{\text{wall-footprint, floor}}$$

where:

$$A_{\text{carpet, floor}} = \sum_{r} A_{\text{carpet}}(r), \qquad A_{\text{wall-footprint, floor}} = \frac{1}{10^6} \sum_{w} L_w \cdot t_w$$

- For a single rectangular room of width $W$, depth $D$, and exterior wall thickness $t_{\text{ext}}$:
  $$A_{\text{carpet}} = \frac{(W - 2 t_{\text{ext}})(D - 2 t_{\text{ext}})}{10^6}$$
- For two adjacent rooms sharing an interior partition of thickness $t_{\text{int}}$, each room only loses $t_{\text{int}} / 2$ along the shared edge (not $t_{\text{ext}}$).

---

## 5. Openings, Wall Areas, Masonry Volume & BOQ Quantities

Each door ($h = \min(2100\text{ mm}, H_{\text{floor}})$, $\text{sill} = 0$) and window ($h = \text{heightMm}$, $\text{sill} = \text{sillMm}$) is resolved onto its matching canonical host wall, clamped within the trimmed wall span, deduplicated if both rooms on a shared wall declare co-located same-kind openings, and separated by a `40 mm` mullion clearance if two distinct openings partially collide.

For each canonical wall $w$ with trimmed length $L_w$ (`mm`), thickness $t_w$ (`mm`), and storey height $H$ (`m`):

- **Gross Wall Area:** $A_{\text{gross}, w} = (L_w / 1000) \cdot H \quad (\text{m}^2)$
- **Opening Area Deduction:** $A_{\text{open}, w} = \min\left(A_{\text{gross}, w}, \sum_{o \in w} (o.\text{widthMm}/1000)(o.\text{heightMm}/1000)\right)$
- **Net Wall Area:** $A_{\text{net}, w} = \max(0, A_{\text{gross}, w} - A_{\text{open}, w})$
- **Net Masonry Volume:** $V_{\text{wall}, w} = A_{\text{net}, w} \cdot (t_w / 1000) \quad (\text{m}^3)$

Total multi-floor BOQ quantities (`computeBoqTakeoff`):
- **Slab Concrete Volume:** $V_{\text{slab}} = A_{\text{built-up, floor}} \cdot N_{\text{floors}} \cdot t_{\text{slab}}$
- **Bricks / AAC Blocks:** $\text{round}(V_{\text{wall, total}} \times 500)$ for clay bricks or $\text{round}(V_{\text{wall, total}} \times 42)$ for AAC blocks
- **Plastering Area:** $2 \cdot A_{\text{net, total}} + A_{\text{carpet, total}}$ (both wall faces + clear ceiling soffit)
- **Flooring Tiles (IS 1200 + 10% wastage):** $\lceil (A_{\text{carpet, total}} \times 1.10) / s_{\text{tile}}^2 \rceil$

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
- **Actual Plan FAR:** $\text{FAR}_{\text{actual}} = (A_{\text{built-up, floor}} \cdot N_{\text{proposed}}) / A_{\text{plot}}$
- **Max Allowable Buildable FAR:** $\text{FAR}_{\text{max-envelope}} = (A_{\text{buildable}} \cdot N_{\text{proposed}}) / A_{\text{plot}}$
- **Cents Conversion:** $\text{Cents} = A_{\text{plot}} / 40.468564$
