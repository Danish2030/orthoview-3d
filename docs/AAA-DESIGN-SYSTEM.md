# VectorDesk AAA Design System

**Version:** Stage 1 (`phase-cd-stage-1`)  
**Token Source:** [`src/styles/tokens.css`](../src/styles/tokens.css)  
**Fonts:** [`src/styles/fonts.css`](../src/styles/fonts.css), [`src/styles/fonts-mono.css`](../src/styles/fonts-mono.css)  
**Primitives:** [`src/components/ui/`](../src/components/ui/index.ts)

---

## 1. Visual Architecture & Restraint Principles

1. **Both themes are first-class citizens (`paper` light & `blueprint` dark):**
   - No hardcoded dark obsidian cards inside light `paper` mode (fixed in `HeroProjectionStage` cards & `Dashboard` bento cards; dark-framed wireframe canvas preview wells carry crisp dark-interior HUD labels).
   - Glass/backdrop-blur is restricted to compact floating HUD bars/modals over canvas viewports with opaque-enough fill tokens (`--surface-glass`: `rgba(255,255,255,0.90)` light / `rgba(17,19,24,0.88)` dark) so foreground contrast remains >= 4.5:1 everywhere.
2. **Focus & Reduced Motion (`prefers-reduced-motion`):**
   - Interactive controls share `.vd-focus-ring` (`2px solid var(--focus-ring-color)`, `2px` offset).
   - `--duration-*` tokens collapse to `1ms` under `@media (prefers-reduced-motion: reduce)`.

---

## 2. Self-Hosted Typography (`S-2`) & Technical Type Scale

| Family           | Asset (`dist/assets/`)                          | Weight / Subset      | Raw Bytes               | Loading Strategy                                                       |
| ---------------- | ----------------------------------------------- | -------------------- | ----------------------- | ---------------------------------------------------------------------- |
| `Inter Variable` | `inter-latin-wght-normal-*.woff2`               | `100..900`, Latin    | `48,256 B`              | Imported in `index.css` + `<link rel="preload" as="font">`             |
| `JetBrains Mono` | `jetbrains-mono-latin-{400,600}-normal-*.woff2` | `400` + `600`, Latin | `21,168 B` + `21,860 B` | Lazy-imported in `Header`, `Dashboard`, `ProDashboard`, `ProWorkspace` |

- **Landing `.woff2` First-Load Transfer:** **`48,256 B`** (`47.13 KiB <= 60 kB` ceiling). Zero external Google Fonts CDN calls (`font-src 'self'` strictly enforced in [`vercel.json`](../vercel.json) & [`index.html`](../index.html)).
- **Tabular Numerals:** Apply `.vd-num-tabular` (`font-variant-numeric: tabular-nums; font-feature-settings: 'tnum' 1;`) to dimensions, angles, coordinates, areas, BOQ totals, and sliders.

---

## 3. Semantic Color, Ink Contrast (WCAG AA) & Accent System

### Surface & Ink Tokens ([`src/styles/tokens.css`](../src/styles/tokens.css))

| Token              | Paper (Light)        | Blueprint (Dark)     | Notes                            |
| ------------------ | -------------------- | -------------------- | -------------------------------- |
| `--surface-canvas` | `#eceef1`            | `#0b0c10`            | App background                   |
| `--surface-panel`  | `#f7f8fa`            | `#111318`            | Toolbars, headers, side rails    |
| `--surface-card`   | `#ffffff`            | `#161922`            | Cards, modals, inputs            |
| `--surface-sunken` | `#e2e5ea`            | `#07080b`            | Recessed pills & skeletons       |
| `--ink-primary`    | `#0d0d10` (`>16:1`)  | `#f4f4f6` (`>15:1`)  | Primary headings & controls      |
| `--ink-secondary`  | `#334155` (`~9.2:1`) | `#cbd5e1` (`~11:1`)  | Button labels & body             |
| `--ink-muted`      | `#475569` (`6.52:1`) | `#a1a1aa` (`7.35:1`) | Subtitles, column headers, hints |

### All 4 Accent Tokens ([`src/utils/accentTheme.ts`](../src/utils/accentTheme.ts))

To guarantee WCAG AA (`>= 4.5:1`) for **both** solid accent fills (`--accent-on` on `--accent-hex`) **and** colored text on canvas/panel backgrounds (`--accent-ink` on `#eceef1` / `#ffffff`), each accent resolves two light-mode tokens:

| Accent ID | Label           | Dark `--accent-hex` (`#09090b` text) | Light Solid `--accent-hex` (`#ffffff` text) | Light Text `--accent-ink` (on `#eceef1`) |
| --------- | --------------- | ------------------------------------ | ------------------------------------------- | ---------------------------------------- |
| `mono`    | Pure Mono       | `#f4f4f6`                            | `#0d0d10`                                   | `#0d0d10`                                |
| `cyan`    | Blueprint Cyan  | `#38bdf8` (`9.29:1`)                 | `#0369a1` (`5.93:1`)                        | `#0369a1` (`5.05:1`)                     |
| `emerald` | AutoCAD Emerald | `#34d399` (`10.35:1`)                | `#047857` (`5.48:1`)                        | `#047857` (`4.67:1`)                     |
| `amber`   | Amber Technical | `#fbbf24` (`11.92:1`)                | `#b45309` (`5.02:1`)                        | `#92400e` (`6.10:1`)                     |

---

## 4. Primitive Component Inventory (`src/components/ui/`)

| Component                | File                                                                        | Key Design & Accessibility Guarantees                                                                                         |
| ------------------------ | --------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `Button`                 | [`Button.tsx`](../src/components/ui/Button.tsx)                             | Variants (`primary`, `accent`, `secondary`, `outline`, `ghost`, `danger`), sizes, `shortcut`                                  |
| `IconButton`             | [`IconButton.tsx`](../src/components/ui/IconButton.tsx)                     | TypeScript **required** `aria-label`, optional active accent state                                                            |
| `Input`                  | [`Input.tsx`](../src/components/ui/Input.tsx)                               | `useId()` label association, `aria-invalid`, `role="alert"` error messaging                                                   |
| `NumericInput`           | [`NumericInput.tsx`](../src/components/ui/NumericInput.tsx)                 | Parses `mm`, `m`, `deg`, and feet-inches (`10'6"`, `10'-6"`, `10ft 6in`, `6"`); **visible validation, never silent clamping** |
| `Select`                 | [`Select.tsx`](../src/components/ui/Select.tsx)                             | Explicit `<label htmlFor>` + chevron alignment                                                                                |
| `Slider`                 | [`Slider.tsx`](../src/components/ui/Slider.tsx)                             | Accessible range input with tabular value readout                                                                             |
| `Tabs`                   | [`Tabs.tsx`](../src/components/ui/Tabs.tsx)                                 | `role="tablist"` / `role="tab"`, ArrowLeft/Right/Home/End keyboard navigation                                                 |
| `Modal`                  | [`Modal.tsx`](../src/components/ui/Modal.tsx)                               | `useFocusTrap`, `role="dialog"`, `aria-modal`, `aria-labelledby`, Escape/backdrop close                                       |
| `Drawer` / `BottomSheet` | [`Drawer.tsx`](../src/components/ui/Drawer.tsx)                             | Focus-trapped desktop side drawers (`left`/`right`) & mobile bottom sheets                                                    |
| `Dropdown`               | [`Dropdown.tsx`](../src/components/ui/Dropdown.tsx)                         | `aria-haspopup="menu"`, `aria-expanded`, Escape / click-outside close                                                         |
| `Tooltip`                | [`Tooltip.tsx`](../src/components/ui/Tooltip.tsx)                           | Hover & keyboard focus tooltip with optional `KeyboardShortcutHint`                                                           |
| `Popover`                | [`Popover.tsx`](../src/components/ui/Popover.tsx)                           | Anchored floating panel with Escape / outside-click dismissal                                                                 |
| `Panel`                  | [`Panel.tsx`](../src/components/ui/Panel.tsx)                               | `Panel`, `PanelHeader`, `PanelSection` semantic structural containers                                                         |
| `Toolbar`                | [`Toolbar.tsx`](../src/components/ui/Toolbar.tsx)                           | `role="toolbar"`, `aria-orientation`, `ToolbarSeparator`                                                                      |
| `StatusBar`              | [`StatusBar.tsx`](../src/components/ui/StatusBar.tsx)                       | `role="status"` bottom workbench telemetry strip (`StatusBarItem`, `StatusBarDivider`)                                        |
| `CommandPalette`         | [`CommandPalette.tsx`](../src/components/ui/CommandPalette.tsx)             | Searchable listbox dialog with ArrowUp/ArrowDown/Enter/Escape keyboard selection                                              |
| `Toast`                  | [`Toast.tsx`](../src/components/ui/Toast.tsx)                               | Toned alert/status banners (integrated cleanly in [`ToastHost.tsx`](../src/components/ToastHost.tsx))                         |
| `Skeleton`               | [`Skeleton.tsx`](../src/components/ui/Skeleton.tsx)                         | Motion-respectful shimmer block                                                                                               |
| `EmptyState`             | [`EmptyState.tsx`](../src/components/ui/EmptyState.tsx)                     | Icon, heading, guidance copy, primary CTA                                                                                     |
| `Badge`                  | [`Badge.tsx`](../src/components/ui/Badge.tsx)                               | `neutral`, `accent`, `info`, `success`, `warning`, `danger`                                                                   |
| `KeyboardShortcutHint`   | [`KeyboardShortcutHint.tsx`](../src/components/ui/KeyboardShortcutHint.tsx) | Semantic `<kbd>` chips                                                                                                        |

Verified by `5` unit tests in [`src/__tests__/designSystemUi.test.tsx`](../src/__tests__/designSystemUi.test.tsx) (`vitest`).

---

## 5. Interactive Canvas Accessibility (`A5`)

Applied consistently via [`src/hooks/useViewportKeyboard.ts`](../src/hooks/useViewportKeyboard.ts) across `HeroProjectionStage`, `InteractiveOrb`, `Viewport3D`, `FloorPlan3DCanvas`, and `Staircase3DCanvas`:

- Interactive `<canvas>` elements **never** use `role="img"` (reserved exclusively for static 2D projection views in [`ViewCanvas2D.tsx`](../src/components/ViewCanvas2D.tsx)).
- Each interactive `<canvas>` has a meaningful `aria-label` + static `aria-describedby` `<p className="sr-only">` scene summary.
- Focusable `[role="region"][tabIndex="0"]` containers bind Arrow keys (orbit), `+`/`-` (zoom or unfold), and `R`/`0` (reset) cleanly when the container itself has focus, backed by visible toolbar camera controls (`Orbit Left/Right`, `Zoom In/Out`, `Reset`).
- Automated verification runs on CI via [`tests/e2e/accessibility.spec.ts`](../tests/e2e/accessibility.spec.ts).

---

## 6. Verified Screenshot Reference Gallery (`reports/screenshots/`)

Generated via `node scripts/screenshot-pack.mjs` (`44` PNGs) and Stage 1 multi-accent/tablet capture (`7` PNGs), visually inspected during Stage 1 close-out:

- **Mobile `390×844` Paper (`cyan`):** `reports/screenshots/images/mobile-390__paper__landing.png`, `mobile-390__paper__pro-dashboard.png`, `mobile-390__paper__pro-boq-schedule.png`
- **Tablet `768×1024` (`paper` & `blueprint`):** `reports/screenshots/stage1-extras/tablet-768__paper__cyan__academic-studio.png`, `tablet-768__blueprint__cyan__pro-floor-plan.png`
- **Desktop `1440×900` Dual-Theme (`cyan`):** `reports/screenshots/images/desktop-1440__paper__academic-dashboard.png`, `desktop-1440__paper__academic-studio.png`, `desktop-1440__blueprint__academic-studio.png`, `desktop-1440__paper__pro-dashboard.png`, `desktop-1440__paper__pro-elevation-section.png`, `desktop-1440__paper__pro-mep-overlay.png`, `desktop-1440__paper__pro-boq-schedule.png`
- **Desktop `1440×900` Remaining Accents (`mono`, `emerald`, `amber`):** `reports/screenshots/stage1-extras/desktop-1440__paper__mono__dashboard-mono.png`, `desktop-1440__paper__emerald__dashboard-emerald.png`, `desktop-1440__paper__amber__dashboard-amber.png`, `desktop-1440__blueprint__emerald__studio-emerald.png`, `desktop-1440__blueprint__amber__studio-amber.png`
