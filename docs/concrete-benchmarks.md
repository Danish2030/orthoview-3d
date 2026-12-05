# VectorDesk Pro — Concrete Takeoff Benchmarks (Starter Presets)

> **Engineering Disclaimer:** All concrete, footing, column, beam, and reinforcement quantities below are **preliminary conceptual estimates derived from geometric heuristics**. They are NOT structural design calculations and **must be reviewed and stamped by a licensed civil/structural engineer** after geotechnical investigation (soil bearing capacity) before construction.

Generated directly from `src/utils/proPresets.ts`, `src/utils/proMetrics.ts`, and `src/utils/proExport.ts` via `scripts/generate-concrete-benchmarks.mjs`.

---

## 1. Per-Element Concrete Breakdown Across All 4 Presets

| Preset            | Floors | Built-Up (m²) | Columns |    Columns / 100 m² | Footings (m³) | Columns (m³) | Plinth Beams (m³) | Floor/Roof Beams (m³) | Slabs (m³) | Stairs (m³) | Total Concrete (m³) | m³ / m² Built-Up |
| ----------------- | -----: | ------------: | ------: | ------------------: | ------------: | -----------: | ----------------: | --------------------: | ---------: | ----------: | ------------------: | ---------------: |
| `1bhk-compact`    |      1 |         46.80 |      12 | 25.64 (3.90 m²/col) |          4.54 |         4.33 |              3.88 |                  2.60 |       5.85 |        0.00 |           **21.20** |           0.4530 |
| `2bhk-villa`      |      1 |         67.62 |      10 | 14.79 (6.76 m²/col) |          3.84 |         3.61 |              4.21 |                  2.83 |       8.45 |        0.00 |           **22.94** |           0.3392 |
| `3bhk-duplex`     |      2 |        212.60 |      17 | 8.00 (12.51 m²/col) |         18.70 |        14.69 |              6.90 |                  9.27 |      26.57 |        0.97 |           **77.10** |           0.3627 |
| `commercial-shop` |      1 |         78.96 |      10 | 12.66 (7.90 m²/col) |          3.73 |         4.02 |              4.40 |                  2.96 |       9.87 |        0.00 |           **24.98** |           0.3163 |

---

## 2. Heuristic Assumptions Behind These Numbers

- **Column below-ground pedestal (`pedestalHeightM = 1.50 m` / `1500 mm`):** Added to every column height (`1.50 + plinthHeightM + numFloors * (wallHeightM + slabThickM)`) to reflect typical footing-to-plinth stub columns synced with `ColumnGridStudio`.
- **Uniform isolated pad footing depth (`footingDepthM`):** `350 mm` for single-storey (`1F`) layouts (`1000×1000` / `1150×1150 mm` pads) and `450 mm` for multi-storey (`>= 2F`) layouts (`1500×1500` / `1650×1650 mm` pads), without soil bearing capacity (SBC) or factored load calculations.
- **Grid beam run (`computeGridBeamLengthM`):** Center-to-center spans between adjacent columns along aligned X/Y grid lines (tolerance `< 50 mm`). Plinth beam = full `beamWidth × beamDepth` (`230×380 mm`) when enabled; floor/roof tie beams = `beamWidth × max(0, beamDepth - slabThickness)` downstand web per floor, with no column-node overlap deduction.
- **Slab concrete:** `sum(per-floor union built-up area minus upper-floor stair/lift voids) × slabThickness` (`125 mm` default).
- **Staircase waist slab & steps:** `flightWidth × 4.20 m fixed run × (waistSlab + 0.08 m average step allowance) × max(0, numFloors - 1)`. Single-storey presets have `0` internal flights (`0.00 m³`).
- **Secondary BOQ heuristics:** Earthwork trench excavation = `1.8 × footingsCuM`; TMT Fe500D steel = `85 kg/m³` total concrete; masonry = `500` clay bricks or `42` AAC blocks per `m³`; flooring tiles include `+10%` cutting wastage over net clear floor area.

---

## 3. Non-Failing Column Density Threshold & Active Preset Advisories

VectorDesk surfaces a non-failing advisory warning in BOQ notes whenever column spacing becomes unusually dense: **more than 1 column per 6 m² of built-up area** (`builtUpArea / columnCount < 6.0 m²/col`, equivalently `> 16.67 columns / 100 m²`).

- **`1bhk-compact`:** Warning (dense column layout): 12 columns over 46.80 m² built-up (3.90 m²/col, 25.64 cols/100 m²) exceeds the 1 column per 6 m² threshold (staggered room grids can overlap footings — review with a structural engineer).
