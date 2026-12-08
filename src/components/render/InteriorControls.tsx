import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Armchair,
  Footprints,
  Lightbulb,
  PaintBucket,
  Plus,
  RotateCcw,
  RotateCw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { HistoryUpdateOptions } from '../../hooks/useHistory';
import {
  FURNITURE_CATALOG,
  FURNITURE_CATALOG_LIST,
  generateDeterministicRoomFurniture,
  resolveRoomFinishes,
  snapFurnitureToNearestWall,
  validateFurniturePlacement,
} from '../../render/interior/furnitureCatalog';
import { PBR_MATERIAL_LIBRARY } from '../../render/materials/library';
import type {
  FurnitureCatalogId,
  FurniturePlacement,
  PbrMaterialId,
  ProInteriorConfig,
  ProRenderConfig,
  ProRoom,
  RoomFinishOverride,
} from '../../types/pro';
import type { ViewportRenderMode } from '../pro/ViewportRenderModeControl';

export interface InteriorControlsProps {
  rooms: ProRoom[];
  renderConfig?: ProRenderConfig;
  renderMode: ViewportRenderMode;
  walkthroughActive: boolean;
  onToggleWalkthrough: (active: boolean, roomId?: string) => void;
  onUpdateRenderConfig: (
    next: ProRenderConfig | undefined,
    historyOptions?: HistoryUpdateOptions
  ) => void;
  onSwitchToRealistic: () => void;
}

const FLOOR_MATERIAL_OPTIONS: PbrMaterialId[] = [
  'marble-granite',
  'timber-floor',
  'tile-porcelain',
  'rcc-concrete',
  'brick-clay',
];

const SKIRTING_MATERIAL_OPTIONS: PbrMaterialId[] = [
  'timber-door',
  'marble-granite',
  'tile-porcelain',
  'aluminium-frame',
  'plaster-white',
];

export const InteriorControls: React.FC<InteriorControlsProps> = ({
  rooms,
  renderConfig,
  renderMode,
  walkthroughActive,
  onToggleWalkthrough,
  onUpdateRenderConfig,
  onSwitchToRealistic,
}) => {
  const [selectedRoomId, setSelectedRoomId] = useState<string>(
    () => rooms.find((r) => /living|hall|lounge|bed|shop/i.test(r.name))?.id ?? rooms[0]?.id ?? ''
  );
  const [placementAlert, setPlacementAlert] = useState<string | null>(null);

  const activeRoom = useMemo(
    () => rooms.find((r) => r.id === selectedRoomId) ?? rooms[0],
    [rooms, selectedRoomId]
  );

  const interior = renderConfig?.interior;
  const showInteriorFinishes = interior?.showInteriorFinishes !== false;
  const showCeiling = interior?.showCeiling === true;
  const showFurniture = interior?.showFurniture !== false;
  const showInteriorLights = interior?.showInteriorLights !== false;
  const furnitureList = useMemo(() => interior?.furniture ?? [], [interior?.furniture]);

  const activeRoomFinishes = useMemo(
    () => (activeRoom ? resolveRoomFinishes(activeRoom, interior?.roomFinishes) : null),
    [activeRoom, interior?.roomFinishes]
  );

  const roomFurniture = useMemo(
    () => (activeRoom ? furnitureList.filter((f) => f.roomId === activeRoom.id) : []),
    [activeRoom, furnitureList]
  );

  const commitInterior = (
    nextInterior: ProInteriorConfig | undefined,
    historyOptions?: HistoryUpdateOptions
  ) => {
    const cleanInt =
      nextInterior && Object.keys(nextInterior).length > 0 ? nextInterior : undefined;
    const hasMats = Boolean(
      renderConfig?.materials && Object.keys(renderConfig.materials).length > 0
    );
    const hasCols = Boolean(
      renderConfig?.paintColors && Object.keys(renderConfig.paintColors).length > 0
    );
    const hasTime = Boolean(renderConfig?.time && Object.keys(renderConfig.time).length > 0);
    const hasExt = Boolean(renderConfig?.exterior && Object.keys(renderConfig.exterior).length > 0);

    if (!hasMats && !hasCols && !hasTime && !hasExt && !cleanInt) {
      onUpdateRenderConfig(undefined, historyOptions);
      return;
    }

    onUpdateRenderConfig(
      {
        ...(hasMats ? { materials: renderConfig!.materials } : {}),
        ...(hasCols ? { paintColors: renderConfig!.paintColors } : {}),
        ...(hasTime ? { time: renderConfig!.time } : {}),
        ...(hasExt ? { exterior: renderConfig!.exterior } : {}),
        ...(cleanInt ? { interior: cleanInt } : {}),
      },
      historyOptions
    );
  };

  const patchInterior = (
    patch: Partial<ProInteriorConfig>,
    historyOptions?: HistoryUpdateOptions
  ) => {
    commitInterior({ ...(renderConfig?.interior ?? {}), ...patch }, historyOptions);
  };

  const updateRoomFinish = (field: keyof RoomFinishOverride, matId: PbrMaterialId) => {
    if (!activeRoom) return;
    const prevAll = { ...(renderConfig?.interior?.roomFinishes ?? {}) };
    prevAll[activeRoom.id] = {
      ...(prevAll[activeRoom.id] ?? {}),
      [field]: matId,
    };
    patchInterior({ roomFinishes: prevAll });
  };

  const handleAddFurniture = (catalogId: FurnitureCatalogId) => {
    if (!activeRoom) return;
    const roomW = activeRoom.width / 1000;
    const roomD = activeRoom.depth / 1000;

    const anchors = [
      { x: roomW * 0.5, z: 0.25, rot: 0 },
      { x: roomW * 0.5, z: roomD - 0.25, rot: 180 },
      { x: 0.25, z: roomD * 0.5, rot: 90 },
      { x: roomW - 0.25, z: roomD * 0.5, rot: 270 },
      { x: roomW * 0.5, z: roomD * 0.5, rot: 0 },
    ];

    const existingIds = new Set(furnitureList.map((f) => f.id));
    let nextNum = furnitureList.length + 1;
    while (existingIds.has(`furn-${activeRoom.id}-${catalogId}-${nextNum}`)) {
      nextNum += 1;
    }

    let chosen: FurniturePlacement | null = null;
    let bestWarnings: string[] = [];

    for (const anchor of anchors) {
      const snapped = snapFurnitureToNearestWall(activeRoom, catalogId, anchor, anchor.rot, 0.5);
      const candidate: FurniturePlacement = {
        id: `furn-${activeRoom.id}-${catalogId}-${nextNum}`,
        catalogId,
        roomId: activeRoom.id,
        position: snapped.position,
        rotationDeg: snapped.rotationDeg,
      };
      const check = validateFurniturePlacement(candidate, activeRoom, roomFurniture);
      if (check.valid) {
        chosen = candidate;
        bestWarnings = [];
        break;
      }
      if (!chosen) {
        chosen = candidate;
        bestWarnings = check.warnings;
      }
    }

    if (!chosen) return;
    setPlacementAlert(bestWarnings.length > 0 ? bestWarnings[0] : null);

    patchInterior({
      showFurniture: true,
      furniture: [...furnitureList, chosen],
    });
  };

  const handleRotateFurniture = (id: string) => {
    if (!activeRoom) return;
    const nextList = furnitureList.map((item) => {
      if (item.id !== id) return item;
      const nextRot = (item.rotationDeg + 90) % 360;
      const snapped = snapFurnitureToNearestWall(
        activeRoom,
        item.catalogId,
        item.position,
        nextRot,
        0.3
      );
      return {
        ...item,
        position: snapped.position,
        rotationDeg: nextRot,
      };
    });
    patchInterior({ furniture: nextList });
  };

  const handleRemoveFurniture = (id: string) => {
    const nextList = furnitureList.filter((item) => item.id !== id);
    patchInterior({ furniture: nextList.length > 0 ? nextList : undefined });
  };

  const handleAutoFurnish = () => {
    const { placements, warnings } = generateDeterministicRoomFurniture(rooms, 6021);
    setPlacementAlert(warnings.length > 0 ? warnings[0] : null);
    patchInterior({
      showInteriorFinishes: true,
      showFurniture: true,
      furniture: placements,
    });
  };

  const handleResetInterior = () => {
    setPlacementAlert(null);
    commitInterior(undefined);
  };

  const hasCustomInterior = Boolean(renderConfig?.interior);

  return (
    <div className="space-y-3 text-xs" data-testid="interior-controls">
      {renderMode !== 'realistic' && (
        <div className="p-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 space-y-1.5">
          <p className="text-[11px] leading-snug opacity-90">
            Interior finishes &amp; furniture save in any mode. Switch the 3D viewport to{' '}
            <strong>Realistic</strong> to walk through furnished rooms live.
          </p>
          <button
            type="button"
            onClick={onSwitchToRealistic}
            data-testid="interior-switch-realistic"
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--accent-hex)] text-[var(--accent-on)] text-[11px] font-semibold cursor-pointer vd-focus-ring"
          >
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Switch to Realistic</span>
          </button>
        </div>
      )}

      <div className="p-3 rounded-2xl glass-card space-y-2">
        <div className="flex items-center justify-between">
          <span className="font-semibold flex items-center gap-1.5 text-[11px]">
            <Footprints className="w-3.5 h-3.5 text-[var(--accent-hex)]" aria-hidden="true" />
            <span>First-Person Walkthrough</span>
          </span>
          {hasCustomInterior && (
            <button
              type="button"
              onClick={handleResetInterior}
              data-testid="interior-reset-all"
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-semibold opacity-75 hover:opacity-100 glass-pill cursor-pointer vd-focus-ring"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
              <span>Reset</span>
            </button>
          )}
        </div>
        <button
          type="button"
          data-testid="interior-walkthrough-toggle"
          aria-pressed={walkthroughActive}
          onClick={() => onToggleWalkthrough(!walkthroughActive, activeRoom?.id)}
          className={`w-full py-2 px-3 rounded-xl font-semibold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer vd-focus-ring ${
            walkthroughActive
              ? 'bg-[var(--accent-hex)] text-[var(--accent-on)]'
              : 'glass-pill hover:opacity-100'
          }`}
        >
          <Footprints className="w-3.5 h-3.5" aria-hidden="true" />
          <span>
            {walkthroughActive
              ? 'Exit Walkthrough (Esc)'
              : `Enter Walkthrough (${activeRoom?.name ?? 'Room'}, 1.6m Eye)`}
          </span>
        </button>
        <p className="text-[10px] opacity-80 leading-snug">
          WASD / Arrows move, click canvas to look (Esc unlocks), or use the on-screen stepper.
        </p>
      </div>

      <div className="p-3 rounded-2xl glass-card space-y-2">
        <div className="flex items-center gap-1.5 font-semibold text-[11px]">
          <Lightbulb className="w-3.5 h-3.5 text-[var(--accent-hex)]" aria-hidden="true" />
          <span>Finishes, Ceilings &amp; Lights (&lt;= 4)</span>
        </div>
        <div className="grid grid-cols-2 gap-1.5 text-[11px]">
          <label className="flex items-center gap-1.5 p-1.5 rounded-lg glass-pill cursor-pointer">
            <input
              type="checkbox"
              checked={showInteriorFinishes}
              data-testid="toggle-interior-finishes"
              onChange={(e) => patchInterior({ showInteriorFinishes: e.target.checked })}
              className="accent-[var(--accent-hex)]"
            />
            <span>Finishes &amp; Doors</span>
          </label>
          <label className="flex items-center gap-1.5 p-1.5 rounded-lg glass-pill cursor-pointer">
            <input
              type="checkbox"
              checked={showCeiling}
              data-testid="toggle-interior-ceiling"
              onChange={(e) => patchInterior({ showCeiling: e.target.checked })}
              className="accent-[var(--accent-hex)]"
            />
            <span>Ceilings</span>
          </label>
          <label className="flex items-center gap-1.5 p-1.5 rounded-lg glass-pill cursor-pointer">
            <input
              type="checkbox"
              checked={showFurniture}
              data-testid="toggle-interior-furniture"
              onChange={(e) => patchInterior({ showFurniture: e.target.checked })}
              className="accent-[var(--accent-hex)]"
            />
            <span>Furniture</span>
          </label>
          <label className="flex items-center gap-1.5 p-1.5 rounded-lg glass-pill cursor-pointer">
            <input
              type="checkbox"
              checked={showInteriorLights}
              data-testid="toggle-interior-lights"
              onChange={(e) => patchInterior({ showInteriorLights: e.target.checked })}
              className="accent-[var(--accent-hex)]"
            />
            <span>Indoor Lights</span>
          </label>
        </div>
      </div>

      {activeRoom && activeRoomFinishes && (
        <div className="p-3 rounded-2xl glass-card space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="font-semibold flex items-center gap-1.5 text-[11px]">
              <PaintBucket className="w-3.5 h-3.5 text-[var(--accent-hex)]" aria-hidden="true" />
              <span>Room Finishes</span>
            </span>
            <span className="text-[10px] font-cad-mono opacity-80 uppercase">
              {activeRoomFinishes.category}
            </span>
          </div>

          <div className="space-y-1">
            <label htmlFor="int-room-select" className="text-[10px] opacity-80">
              Active Room
            </label>
            <select
              id="int-room-select"
              data-testid="interior-room-select"
              value={activeRoom.id}
              onChange={(e) => {
                setSelectedRoomId(e.target.value);
                setPlacementAlert(null);
              }}
              className="w-full px-2 py-1.5 rounded-xl glass-input text-[11px] font-semibold"
            >
              {rooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} ({(r.width / 1000).toFixed(1)}m × {(r.depth / 1000).toFixed(1)}m)
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <div className="space-y-0.5">
              <label htmlFor="int-floor-mat" className="text-[10px] opacity-80">
                Floor Finish
              </label>
              <select
                id="int-floor-mat"
                data-testid="interior-floor-finish-select"
                value={activeRoomFinishes.floor}
                onChange={(e) => updateRoomFinish('floor', e.target.value as PbrMaterialId)}
                className="w-full px-2 py-1 rounded-lg glass-input text-[11px]"
              >
                {Object.values(PBR_MATERIAL_LIBRARY)
                  .filter((m) => FLOOR_MATERIAL_OPTIONS.includes(m.id))
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
              </select>
            </div>
            <div className="space-y-0.5">
              <label htmlFor="int-skirt-mat" className="text-[10px] opacity-80">
                Skirting
              </label>
              <select
                id="int-skirt-mat"
                data-testid="interior-skirting-finish-select"
                value={activeRoomFinishes.skirting}
                onChange={(e) => updateRoomFinish('skirting', e.target.value as PbrMaterialId)}
                className="w-full px-2 py-1 rounded-lg glass-input text-[11px]"
              >
                {Object.values(PBR_MATERIAL_LIBRARY)
                  .filter((m) => SKIRTING_MATERIAL_OPTIONS.includes(m.id))
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
              </select>
            </div>
          </div>
        </div>
      )}

      <div className="p-3 rounded-2xl glass-card space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="font-semibold flex items-center gap-1.5 text-[11px]">
            <Armchair className="w-3.5 h-3.5 text-[var(--accent-hex)]" aria-hidden="true" />
            <span>Furniture ({furnitureList.length})</span>
          </span>
          <button
            type="button"
            data-testid="interior-auto-furnish"
            onClick={handleAutoFurnish}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--accent-hex)] text-[var(--accent-on)] text-[10px] font-semibold cursor-pointer vd-focus-ring"
          >
            <Sparkles className="w-3 h-3" aria-hidden="true" />
            <span>Auto-Furnish</span>
          </button>
        </div>

        {placementAlert && (
          <div
            role="status"
            data-testid="furniture-size-warning"
            className="p-2 rounded-xl border border-amber-500/40 bg-amber-500/10 text-[10px] leading-snug flex items-start gap-1.5"
          >
            <AlertTriangle
              className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-400"
              aria-hidden="true"
            />
            <span>{placementAlert}</span>
          </div>
        )}

        <div className="grid grid-cols-2 gap-1">
          {FURNITURE_CATALOG_LIST.map((item) => (
            <button
              key={item.id}
              type="button"
              data-testid={`furniture-add-${item.id}`}
              onClick={() => handleAddFurniture(item.id)}
              className="flex items-center justify-between gap-1 px-2 py-1.5 rounded-lg glass-pill hover:opacity-100 text-[10px] font-medium text-left cursor-pointer vd-focus-ring"
            >
              <span className="truncate">{item.label}</span>
              <Plus className="w-3 h-3 shrink-0 opacity-75" aria-hidden="true" />
            </button>
          ))}
        </div>

        {roomFurniture.length > 0 && (
          <div className="space-y-1 pt-1 border-t border-white/10">
            <div className="text-[10px] opacity-80 font-semibold">
              In {activeRoom?.name} ({roomFurniture.length})
            </div>
            {roomFurniture.map((f) => {
              const spec = FURNITURE_CATALOG[f.catalogId];
              return (
                <div
                  key={f.id}
                  data-testid={`placed-furniture-${f.catalogId}`}
                  className="flex items-center justify-between gap-1 px-2 py-1 rounded-lg glass-pill text-[10px]"
                >
                  <span className="truncate font-medium">
                    {spec.label} · {f.rotationDeg}°
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      aria-label={`Rotate ${spec.label} 90 degrees`}
                      data-testid={`rotate-furniture-${f.catalogId}`}
                      onClick={() => handleRotateFurniture(f.id)}
                      className="p-1 rounded hover:bg-current/10 cursor-pointer vd-focus-ring"
                    >
                      <RotateCw className="w-3 h-3" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Remove ${spec.label}`}
                      data-testid={`remove-furniture-${f.catalogId}`}
                      onClick={() => handleRemoveFurniture(f.id)}
                      className="p-1 rounded hover:bg-red-500/20 text-red-700 dark:text-red-400 cursor-pointer vd-focus-ring"
                    >
                      <Trash2 className="w-3 h-3" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
