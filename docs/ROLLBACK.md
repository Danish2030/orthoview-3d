# Storage Schema Upgrade & Rollback Guide (`VectorDesk`)

This document explains how `vectordesk-pro-project` is upgraded from unwrapped legacy JSON (`v4.1.4`, `v4.1.5`, `main@03aa5a2`) to versioned `v1` envelopes (`{ "__vdSchema": 1, "data": ... }`), the exact limitation if a deployment rolls back to `v4.1.5`, and step-by-step recovery procedures.

---

## 1. Automatic Backup & Upgrade Behavior (Current Build)

When `LocalStorageProjectStore.loadProProject` runs in the browser:

1. **Legacy (`v4.1.4` / `v4.1.5` / `03aa5a2`) unwrapped JSON -> `v1`:**
   - Before writing the upgraded `{ "__vdSchema": 1, "data": ... }` envelope, VectorDesk copies the **exact raw legacy JSON string** to `vectordesk-pro-project.backup-pre-v1`.
   - `vectordesk-pro-project.backup-pre-v1` is **never overwritten** once created.
   - Quota errors while writing `.backup-pre-v1` are caught cleanly so loading never blocks or crashes.
2. **Corrupt JSON (`inspectStorageSchema` returns `'corrupt'`):**
   - Copies the raw corrupt string to `vectordesk-pro-project.backup-corrupt-<timestamp>` (retaining at most **3** recent backups; oldest pruned first).
   - Pauses autosave (`blocked` / `"Recovery mode"`) so defaults are **never** written over `vectordesk-pro-project` until the user explicitly chooses **Start Fresh** -> **Confirm Start Fresh**.
   - Surfaces a recovery banner with **Download Backup JSON** and **Start Fresh** (with confirmation).
3. **Future Schema (`__vdSchema > 1`):**
   - Pauses autosave (`blocked`) without overwriting `vectordesk-pro-project` and displays the same backup + confirmation recovery banner.

---

## 2. Rollback Limitation (`v1` -> `v4.1.5`)

Verified directly against the `v4.1.5` loader (`v4.1.5:src/App.tsx:312`):

```ts
// Tiny replica of v4.1.5 Pro project initialization:
const saved = localStorage.getItem('vectordesk-pro-project');
if (saved) return sanitizeProProject(JSON.parse(saved));
```

Because `v4.1.5` passes the parsed `localStorage` object directly to `sanitizeProProject(...)` without unwrapping `{ __vdSchema, data }`:

- `sanitizeProProject({ __vdSchema: 1, data: { ... } })` sees missing top-level `name`, `rooms`, and `buildingLevels` fields.
- **Limitation:** `v4.1.5` falls back to `DEFAULT_PRO_PROJECT` (`Sunrise Villa`), and its immediate save effect (`localStorage.setItem('vectordesk-pro-project', JSON.stringify(proProject))`) overwrites `vectordesk-pro-project` with defaults.

This behavior is tested directly in `src/__tests__/providers.test.tsx` (`"simulates rolling back a v1 wrapped project to the v4.1.5 loader..."`).

---

## 3. Recovery Steps After Rollback (or Backup Export)

Even if a user reverts to `v4.1.5`, their project can be recovered via either method:

### Option A — Restore the Automatic `backup-pre-v1` Snapshot (Zero-Loss Pre-Upgrade Data)

If the user originally upgraded from `v4.1.4` / `v4.1.5` on this browser, open browser **DevTools -> Console** on the site and run:

```js
const rawBackup = localStorage.getItem('vectordesk-pro-project.backup-pre-v1');
if (rawBackup) {
  localStorage.setItem('vectordesk-pro-project', rawBackup);
  location.reload();
}
```

### Option B — Unwrap a `v1` Envelope Before Opening `v4.1.5` (Preserves Post-Upgrade Edits)

If changes were made after upgrading to `v1`, run this in DevTools Console **before** loading `v4.1.5` (or extract `"vectordesk-pro-project"` from a downloaded `vectordesk_storage_backup.json` / `vectordesk_diagnostics.json`):

```js
const raw = localStorage.getItem('vectordesk-pro-project');
const parsed = raw ? JSON.parse(raw) : null;
if (parsed && parsed.__vdSchema === 1 && parsed.data) {
  localStorage.setItem('vectordesk-pro-project', JSON.stringify(parsed.data));
  location.reload();
}
```

---

## 4. Stage 4 Additive Schema Policy (`render?: { materials, paintColors }`, `A10`)

- Stage 4 adds an **optional, strictly additive** `render?: ProRenderConfig` field on `ProProjectState` (`materials?: Partial<Record<SurfaceId, PbrMaterialId>>`, `paintColors?: Partial<Record<SurfaceId, string>>`).
- Per Amendment **`A10`**, `__vdSchema` remains **`1`** (`CURRENT_STORAGE_SCHEMA_VERSION = 1`).
- **Backwards & Rollback Compatibility:**
  - Unwrapped legacy JSON (`v4.1.4`, `v4.1.5`, `main@03aa5a2`) loads unchanged with `render` omitted (preserving `.backup-pre-v1` on first upgrade).
  - Earlier `__vdSchema = 1` builds (Stage 1–3) treat unknown top-level keys safely via `A10` `_preservedUnknown` round-tripping without triggering the "Future Schema" lock or discarding user geometry.
  - Invalid/corrupt `render` entries are pruned cleanly during `sanitizeProProject` without failing load or mutating valid room/site/BOQ fields.

---

## 5. Stage 5 Additive Schema Policy (`render.time` & `render.exterior`, `A10`)

- Stage 5 extends `ProProjectState.render?: ProRenderConfig` with purely optional, additive `time?: ProSolarConfig` (manual `dateISO`, `minutes`, `latitude`, `longitude`, `preset`) and `exterior?: ProExteriorConfig` (`showSiteContext`, `roofType`, `showChajjas`, `showBalcony`, `showNeighbours`, `neighbourHeightMm`, `showTrees`, `treeSeed`).
- Per Amendment **`A10`**, `__vdSchema` remains **`1`** (`CURRENT_STORAGE_SCHEMA_VERSION = 1`).
- **Backwards & Rollback Compatibility:**
  - All 3 committed legacy fixtures (`v4.1.4.json`, `v4.1.5.json`, `03aa5a2.json`) and Stage 1–4 projects load unchanged with Stage 5 defaults applied dynamically.
  - Invalid solar/exterior fields (e.g., out-of-range latitudes, NaN minutes, or extreme neighbour heights) are safely clamped or dropped by `sanitizeProProject` without discarding user geometry or `_preservedUnknown`.

---

## 6. Stage 6 Additive Schema Policy (`render.interior`, `A10`)

- Stage 6 extends `ProProjectState.render?: ProRenderConfig` with purely optional, additive `interior?: ProInteriorConfig` (`showInteriorFinishes`, `showCeiling`, `showFurniture`, `showInteriorLights`, `roomFinishes`, `furniture[]`).
- Per Amendment **`A10`**, `__vdSchema` remains **`1`** (`CURRENT_STORAGE_SCHEMA_VERSION = 1`).
- **Backwards & Rollback Compatibility:**
  - All 3 committed legacy fixtures (`v4.1.4.json`, `v4.1.5.json`, `03aa5a2.json`) and Stage 1–5 projects load unchanged with room-category interior defaults applied dynamically.
  - Invalid catalog IDs, duplicate furniture IDs, out-of-range coordinates, or invalid material IDs inside `render.interior` are pruned or clamped cleanly by `sanitizeProProject` without discarding user geometry or `_preservedUnknown`.
