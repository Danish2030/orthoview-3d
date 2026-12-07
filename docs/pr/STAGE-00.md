# Stage 0 PR Body — AAA Experience & Realism Plan (Docs-Only)

**Compare / Open PR URL:** https://github.com/Danish2030/orthoview-3d/compare/main...phase-cd-experience?expand=1  
**Base Branch:** `main` (`59f304c1029837875c8c64510879818115d603db`)  
**Head Branch:** `phase-cd-experience`

---

## Copy-Paste PR Title

```text
docs(aaa): Stage 0 architecture plan, ADR-0001, measured baselines & Amendments v1.1
```

## Copy-Paste PR Body

```markdown
## What Changed (Docs-Only — Zero Application Code Modified)

Stage 0 planning, baseline audit, and Amendments v1.1 alignment for the VectorDesk AAA Experience & Realism Program (`phase-cd-experience` off `main@59f304c`):

- `docs/AAA-EXPERIENCE-AND-REALISM-BRIEF.md`: preserved master brief verbatim.
- `docs/AAA-PROGRAM-AMENDMENTS.md`: recorded AAA Program Amendments v1.1 (`A1`–`A17`) and Stage 0 action items (`S-1`–`S-7`).
- `docs/experience-and-render-plan.md`: full 390/768/1440 dual-theme screenshot audit (`66` real PNGs captured), baseline bundle & uncommitted WebGL probe telemetry (`A2`), requirement IDs (`S0-01`..`S13-04`), browser fallback matrix (`A15`), screenshot determinism contract (`A11`), curated CC0 download manifest (`assets-src/`), and 14-stage roadmap.
- `docs/adr/0001-render-architecture.md`: ADR covering consolidated `src/render/` (`RenderHost` single shared renderer for Academic Studio `S-3`, scale-independent `RenderLoop` `S-4`, static mesh merging `S-5`, `three@0.160.0` `GTAOPass.js` wrapper `S-6`, single-boundary `mm -> metres` conversion `A12`/`S-7`, `ACES` default + `SMAA` + strict HDR bloom `A7`–`A9`, Stage 9 `4x` tiled High stills `A4`/`A14`, and CSP `'wasm-unsafe-eval'` notes `A13`).
- `docs/BACKLOG.md`: added explicit non-goals (`A4` Ultra path tracing `"requires a separate Three upgrade ADR"`, `A17` PWA/i18n/native shells, interactive 2D drafting, development of surfaces, sections of solids, user models, accounts/sync, multiplayer).
- `docs/RISK-REGISTER.md`, `docs/AAA-QA-MATRIX.md`, `docs/AAA-PROGRESS.md`, `docs/pr/STAGE-00.md`.

## Key Baseline Telemetry Measured on `main@59f304c`

- **Landing initial gzip (HTML+JS+CSS):** `92,319 B` (`92.32 kB`) core; `102,465 B` (`102.47 kB`) incl. `vendor-icons` (plus CDN Google Fonts -> moving to `<= 60 kB` self-hosted `.woff2` in Stage 1 per `S-2`).
- **3D Draw calls / frame (Headless SwiftShader Proxy):** `13` (`#/studio`), **`120–125` un-merged (`#/pro/floor-plan` -> Stage 3 gate `<= 80` Low)**, `49` (`#/pro/staircase`).
- **Concurrent WebGL2 contexts (`#/studio`):** `5` (`Viewport3D` + `4 × ViewCanvas2D` -> consolidating in Stage 3 per `S-3`).
- **Idle frames (`2s` measured `4.5s` post-drag):** `23–50` leaked damping frames due to `1e-7 mm²` threshold in `threeLifecycle.ts:135` -> fixing in Stage 3 (`S-4`).
- **Sanitizer (`src/types/pro.ts:1211-1226`):** `sanitizeProProject` currently strips unknown keys on round-trip -> fixing + testing in Stage 1/2 (`A10`).

## Verification (`verify:all`)

| Gate                   | Status  | Details                                                             |
| ---------------------- | ------- | ------------------------------------------------------------------- |
| `format-check`         | PASS    | Prettier clean (`LF`)                                               |
| `lint`                 | PASS    | ESLint `0` errors                                                   |
| `typecheck`            | PASS    | `tsc --noEmit` `0` errors                                           |
| `test-coverage`        | PASS    | Updated after docs commit (see latest run below)                    |
| `build`                | PASS    | `1,630` modules transformed                                         |
| `test-e2e`             | PASS    | `14` Playwright specs, `0` CSP/console errors                       |
| `legacy-capture`       | SKIPPED | `--skip-legacy-build` reusing committed fixtures                    |
| `legacy-migration`     | PASS    | `6` unit + `5` E2E passed                                           |
| `accessibility-scan`   | PASS    | `88` states, `0` new serious/critical violations (`182` matched)    |
| `export-validation`    | PASS    | `3` E2E specs (`dxf-parser`, `csv-parse`, `DOMParser`, Print popup) |
| `optional-ezdxf-audit` | SKIPPED | Python `ezdxf` not installed locally (`dxf-parser` validated)       |

## Needs a Human

- Visual sign-off on `66` baseline screenshots under `reports/screenshots/` (`index.html` + `tablet-768/`).
- Optional manual CC0 downloads (`assets-src/`) before Stage 4 (procedural fallbacks active otherwise).
- Merge Stage 0 docs PR and reply `APPROVED STAGE 1`.

## Risks & Rollback

- Zero application code risk (strictly `docs/` changes). Revert or close PR to return cleanly to `main@59f304c`.
```
