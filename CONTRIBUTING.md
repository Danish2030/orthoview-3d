# Contributing to VectorDesk

Thank you for helping improve **VectorDesk** (`Danish2030/orthoview-3d`) — the browser-native dual-stream 3D & 2D CAD studio!

---

## Development Setup

### Prerequisites

- **Node.js `>= 20`** (recommended `22` — see `.nvmrc`)
- **npm `>= 10`**

### Install & Run Locally

```bash
git clone https://github.com/Danish2030/orthoview-3d.git
cd orthoview-3d
npm install
npm run dev
```

### Build & Quality Checks

```bash
npm run build       # TypeScript strict check (tsc) + Vite production build
npm run lint        # ESLint across src/
npm run format      # Check/apply Prettier formatting
```

> **Note on `patch-rollup.cjs`:**  
> During `npm install`, `postinstall` runs `patch-rollup.cjs`, which adds a fallback from Rollup's platform-specific native binding (`@rollup/rollup-*`) to `@rollup/wasm-node`. This keeps Vite builds working cleanly on ARM/Termux, restricted Windows sandboxes, and systems without native binary support.

---

## Dual-Stream Architecture Guidelines

1. **Academic Stream (`src/components/` & `src/utils/`):**
   - Strictly follows **BIS SP:46 / ISO 128 First-Angle Orthographic Projection** conventions unless explicitly labeled Third-Angle.
   - All solid generators live in `src/utils/geometryGenerators.ts` and must clean up Three.js geometries cleanly.
2. **Professional Builders Stream (`src/components/pro/`):**
   - All calculations live in shared pure helpers (`src/utils/proMetrics.ts`, `src/utils/proUnits.ts`, `src/utils/proPresets.ts`) so Dashboard KPIs, 2D/3D canvases, BOQ schedules, and CAD exports always agree.
   - Both **Metric (`mm` / `m` / `m²`)** and **Imperial (`ft-in` / `sq.ft`)** unit switches must work consistently across UI readouts and DXF/GFC/CSV exports.
3. **Dual Theme & 4-Accent Support:**
   - Every UI control, SVG sheet, and `<select>` option must remain readable in both **Dark Blueprint (`blueprint`)** and **Light Drafting Sheet (`paper`)** themes across all 4 liquid-glass accents (`mono`, `cyan`, `emerald`, `amber`).
4. **TypeScript & Code Style:**
   - Strict TypeScript (`strict`, `noUnusedLocals`, `noUnusedParameters`) — avoid `any` (if strictly required at a browser API boundary, include a one-line comment explaining why).
   - Keep commits focused and follow [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `refactor:`, `test:`, `docs:`, `chore:`).

---

## Submitting a Pull Request

1. Fork or branch off `main`.
2. Make focused changes with tests covering new geometry, math helpers, or parsers.
3. Verify `npm run build` (and `npm run lint` / tests) pass with zero errors.
4. Open a PR using the repository PR template and attach before/after screenshots for UI or CAD drawing changes.

---

## Maintainer GitHub Chores & Scoped Token Usage

`scripts/maintainer/github-chores.mjs` automates opening stacked PRs (`create-pr`) and syncing the repository "About" description (`set-description`). Always verify changes locally with `--dry-run` first:

```bash
node scripts/maintainer/github-chores.mjs create-pr --dry-run
node scripts/maintainer/github-chores.mjs set-description --dry-run
```

If executing live updates outside dry-run mode:

1. Create a short-lived **fine-grained personal access token** scoped **only** to `Danish2030/orthoview-3d` (under GitHub **Settings -> Developer settings -> Personal access tokens -> Fine-grained tokens**) with minimum permissions:
   - **Pull requests:** Read and write (for `create-pr`)
   - **Administration:** Read and write (only if running `set-description`)
2. Export it ephemerally in your current shell session **without committing or writing it to disk**:
   - PowerShell: `$env:GITHUB_TOKEN = "github_pat_..."`
   - Bash/zsh: `export GITHUB_TOKEN="github_pat_..."`
3. Run the subcommand without `--dry-run`, clear the shell variable (`Remove-Item Env:GITHUB_TOKEN` / `unset GITHUB_TOKEN`), and **revoke the fine-grained PAT immediately** in GitHub Settings after use.
