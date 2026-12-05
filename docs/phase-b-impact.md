# Phase B: Geometry Correctness — Preset Impact Report

**Branch:** `phase-b-geometry`  
**Baseline (`main` @ `03aa5a2`) vs. Phase B (`floorPlanGeometry.ts`):**  
All values below were measured directly against the 4 starter presets (`1BHK`, `2BHK`, `3BHK`, `Shop`) using `computeBuildingMetrics()` and `computeBoqTakeoff()` on a default `15 m × 20 m` (`300 m²`) plot.

---

## 1. Before / After Comparison Table

### 1BHK Compact (`1 Floor`, `H = 3.0 m`, `5 Rooms`)
| Metric | Before (Old Heuristic) | After (Phase B Exact) | Delta | `> 5%`? |
| --- | ---: | ---: | ---: | :---: |
| Built-Up Area (per floor / total) | `46.80 m²` | `46.80 m²` | `0.0%` | No |
| Carpet Area (per floor / total) | `33.92 m²` | `38.23 m²` | **`+12.7%`** | **Yes** |
| Wall Length (per floor) | `47.27 m` | `43.67 m` (`30.88` ext + `12.79` int) | **`-7.6%`** | **Yes** |
| Net Wall Area (total) | `127.03 m²` | `116.24 m²` | **`-8.5%`** | **Yes** |
| Actual Plan FAR | `0.1560` | `0.1560` | `0.0%` | No |
| Concrete (RCC) | `24.23 m³` | `24.23 m³` | `0.0%` | No |
| Steel (Fe500D) | `2,060 kg` | `2,060 kg` | `0.0%` | No |
| Bricks (Clay Nos.) | `13,338` | `11,589` | **`-13.1%`** | **Yes** |
| Plastering Area | `293.84 m²` | `270.70 m²` | **`-7.9%`** | **Yes** |
| Flooring Tiles (`600×600`) | `144` | `117` | **`-18.8%`** | **Yes** |
| Est. Grand Total (INR) | `₹541,086` | `₹514,519` | `-4.9%` | No |

### 2BHK Villa — Default (`1 Floor`, `H = 3.0 m`, `6 Rooms`)
| Metric | Before (Old Heuristic) | After (Phase B Exact) | Delta | `> 5%`? |
| --- | ---: | ---: | ---: | :---: |
| Built-Up Area (per floor / total) | `68.22 m²` | `67.62 m²` (`0.60 m²` overlap removed) | `-0.9%` | No |
| Carpet Area (per floor / total) | `51.04 m²` | `56.87 m²` | **`+11.4%`** | **Yes** |
| Wall Length (per floor) | `62.56 m` | `56.21 m` (`37.28` ext + `18.93` int) | **`-10.1%`** | **Yes** |
| Net Wall Area (total) | `164.19 m²` | `145.16 m²` | **`-11.6%`** | **Yes** |
| Actual Plan FAR | `0.2274` | `0.2254` | `-0.9%` | No |
| Concrete (RCC) | `24.11 m³` | `24.04 m³` | `-0.3%` | No |
| Steel (Fe500D) | `2,049 kg` | `2,043 kg` | `-0.3%` | No |
| Bricks (Clay Nos.) | `17,240` | `13,983` | **`-18.9%`** | **Yes** |
| Plastering Area | `386.37 m²` | `347.18 m²` | **`-10.1%`** | **Yes** |
| Flooring Tiles (`600×600`) | `209` | `174` | **`-16.7%`** | **Yes** |
| Est. Grand Total (INR) | `₹607,320` | `₹560,508` | **`-7.7%`** | **Yes** |

### 3BHK Duplex (`2 Floors`, `H = 3.0 m`, `8 Rooms`)
| Metric | Before (Old Heuristic) | After (Phase B Exact) | Delta | `> 5%`? |
| --- | ---: | ---: | ---: | :---: |
| Built-Up Area (per floor / 2F total) | `106.30 m²` / `212.60 m²` | `106.30 m²` / `212.60 m²` | `0.0%` | No |
| Carpet Area (per floor / 2F total) | `81.63 m²` / `163.27 m²` | `92.37 m²` / `184.75 m²` | **`+13.2%`** | **Yes** |
| Wall Length (per floor) | `89.39 m` | `76.61 m` (`44.48` ext + `32.13` int) | **`-14.3%`** | **Yes** |
| Net Wall Area (2F total) | `485.51 m²` | `408.83 m²` | **`-15.8%`** | **Yes** |
| Actual Plan FAR | `0.7087` | `0.7087` | `0.0%` | No |
| Concrete (RCC) | `59.26 m³` | `59.26 m³` | `0.0%` | No |
| Steel (Fe500D) | `5,037 kg` | `5,037 kg` | `0.0%` | No |
| Bricks (Clay Nos.) | `50,978` | `37,452` | **`-26.5%`** | **Yes** |
| Plastering Area | `1,151.73 m²` | `1,002.40 m²` | **`-13.0%`** | **Yes** |
| Flooring Tiles (`600×600`) | `650` | `565` | **`-13.1%`** | **Yes** |
| Est. Grand Total (INR) | `₹1,638,605` | `₹1,461,956` | **`-10.8%`** | **Yes** |

### Commercial Shopfront (`1 Floor`, `H = 3.6 m`, `4 Rooms`)
| Metric | Before (Old Heuristic) | After (Phase B Exact) | Delta | `> 5%`? |
| --- | ---: | ---: | ---: | :---: |
| Built-Up Area (per floor / total) | `78.96 m²` | `78.96 m²` | `0.0%` | No |
| Carpet Area (per floor / total) | `64.81 m²` | `69.40 m²` | **`+7.1%`** | **Yes** |
| Wall Length (per floor) | `50.86 m` | `48.45 m` (`34.68` ext + `13.77` int) | `-4.7%` | No |
| Net Wall Area (total) | `161.29 m²` | `152.61 m²` | **`-5.4%`** | **Yes** |
| Actual Plan FAR | `0.2632` | `0.2632` | `0.0%` | No |
| Concrete (RCC) | `25.86 m³` | `25.86 m³` | `0.0%` | No |
| Steel (Fe500D) | `2,198 kg` | `2,198 kg` | `0.0%` | No |
| Bricks (Clay Nos.) | `16,935` | `15,033` | **`-11.2%`** | **Yes** |
| Plastering Area | `389.69 m²` | `374.61 m²` | `-3.9%` | No |
| Flooring Tiles (`600×600`) | `242` | `213` | **`-12.0%`** | **Yes** |
| Est. Grand Total (INR) | `₹633,786` | `₹607,180` | `-4.2%` | No |

---

## 2. Explanation of Every Change Exceeding 5%

1. **Carpet Area (`+7.1%` to `+13.2%` across all 4 presets):**
   - **Old bug:** `proMetrics.ts` subtracted full exterior thickness `wallExtMm` (`230 mm`) on all 4 edges of *every* room, deducting `2 × 230 mm = 460 mm` across every shared partition wall instead of one `115 mm` partition (`57.5 mm` per side).
   - **Phase B fix:** Exact polygon union minus pairwise-disjoint wall footprint (`Built-Up = Carpet + Wall Footprint`), recovering true clear interior floor area.

2. **Wall Length (`-7.6%` to `-14.3%`) & Net Wall Area (`-5.4%` to `-15.8%`):**
   - **Old bug:** `computeBoqTakeoff()` summed raw room perimeters `2(w + d)` multiplied by an arbitrary `0.78` guess without corner trimming.
   - **Phase B fix:** Every shared wall exists once with 4-tier non-overlapping corner trims. Multi-room plans (`3BHK`, `2BHK`) share significantly more than `22%` of raw room perimeters.

3. **Brick Count (`-11.2%` to `-26.5%` across all 4 presets):**
   - **Old bug:** Multiplied all walls by a flat `0.21 m` average thickness instead of distinguishing `230 mm` exterior walls from `115 mm` interior partitions.
   - **Phase B fix:** Sums exact per-wall masonry volume `netArea_w * (thicknessMm_w / 1000)`. In `3BHK`, `42%` of wall length is `115 mm` partitioning—previously over-counted by ~83% in brick volume.

4. **Plastering Area (`-7.9%` to `-13.0%` on 1BHK, 2BHK, 3BHK):**
   - Uses `2 × exact net deduplicated wall area + exact clear ceiling soffit (carpet area)` instead of the inflated `0.78` wall heuristic + `0.85 × gross built-up`.

5. **Flooring Tiles (`-12.0%` to `-18.8%` across all 4 presets):**
   - **Old bug:** Computed tiles over gross built-up area (including footprint underneath brick walls).
   - **Phase B fix:** Computes tiles over clear **carpet area** (`+10%` IS 1200 wastage).

6. **Estimated Grand Total (`-7.7%` on 2BHK, `-10.8%` on 3BHK):**
   - Direct result of eliminating brick, plaster, and flooring tile over-counting (plus `0.60 m²` overlapping room slab removal on `2BHK`). RCC Concrete & Steel stayed within `0.3%`.
