import React, { useState } from 'react';
import { Palette, RotateCcw, Sparkles } from 'lucide-react';
import type { PbrMaterialId, ProRenderConfig, SurfaceId } from '../../types/pro';
import type { HistoryUpdateOptions } from '../../hooks/useHistory';
import {
  getMaterialsForSurface,
  PAINT_SWATCH_PRESETS,
  PBR_MATERIAL_LIBRARY,
  resolveSurfaceMaterialId,
  SURFACE_DESCRIPTORS,
} from '../../render/materials/library';
import type { ViewportRenderMode } from '../pro/ViewportRenderModeControl';

export interface MaterialPickerProps {
  renderConfig?: ProRenderConfig;
  renderMode: ViewportRenderMode;
  onUpdateRenderConfig: (
    nextRender: ProRenderConfig | undefined,
    options?: HistoryUpdateOptions
  ) => void;
  onSwitchToRealistic?: () => void;
}

export const MaterialPicker: React.FC<MaterialPickerProps> = ({
  renderConfig,
  renderMode,
  onUpdateRenderConfig,
  onSwitchToRealistic,
}) => {
  const [activeSurface, setActiveSurface] = useState<SurfaceId>('exterior-wall');

  const activeSurfaceMeta =
    SURFACE_DESCRIPTORS.find((s) => s.id === activeSurface) ?? SURFACE_DESCRIPTORS[0];
  const compatibleMaterials = getMaterialsForSurface(activeSurface);
  const assignedMaterialId = resolveSurfaceMaterialId(activeSurface, renderConfig?.materials);
  const activePreset = PBR_MATERIAL_LIBRARY[assignedMaterialId];
  const activePaintHex = renderConfig?.paintColors?.[activeSurface] ?? activePreset.defaultColorHex;

  const commitRender = (
    nextMaterials: Partial<Record<SurfaceId, PbrMaterialId>>,
    nextPaintColors: Partial<Record<SurfaceId, string>>,
    historyOptions?: HistoryUpdateOptions
  ) => {
    const cleanMaterials = { ...nextMaterials };
    for (const desc of SURFACE_DESCRIPTORS) {
      if (cleanMaterials[desc.id] === desc.defaultMaterialId) {
        delete cleanMaterials[desc.id];
      }
    }
    const cleanColors = { ...nextPaintColors };
    const hasMats = Object.keys(cleanMaterials).length > 0;
    const hasCols = Object.keys(cleanColors).length > 0;
    const hasTime = Boolean(renderConfig?.time && Object.keys(renderConfig.time).length > 0);
    const hasExterior = Boolean(
      renderConfig?.exterior && Object.keys(renderConfig.exterior).length > 0
    );
    const hasInterior = Boolean(
      renderConfig?.interior && Object.keys(renderConfig.interior).length > 0
    );
    if (!hasMats && !hasCols && !hasTime && !hasExterior && !hasInterior) {
      onUpdateRenderConfig(undefined, historyOptions);
      return;
    }
    onUpdateRenderConfig(
      {
        ...(hasMats ? { materials: cleanMaterials } : {}),
        ...(hasCols ? { paintColors: cleanColors } : {}),
        ...(hasTime ? { time: renderConfig!.time } : {}),
        ...(hasExterior ? { exterior: renderConfig!.exterior } : {}),
        ...(hasInterior ? { interior: renderConfig!.interior } : {}),
      },
      historyOptions
    );
  };

  const handleSelectMaterial = (materialId: PbrMaterialId) => {
    const nextMaterials: Partial<Record<SurfaceId, PbrMaterialId>> = {
      ...(renderConfig?.materials ?? {}),
      [activeSurface]: materialId,
    };
    const nextColors = { ...(renderConfig?.paintColors ?? {}) };
    if (!PBR_MATERIAL_LIBRARY[materialId].paintable) {
      delete nextColors[activeSurface];
    }
    commitRender(nextMaterials, nextColors);
  };

  const handleSelectPaintHex = (hex: string, coalesce = false) => {
    const nextMaterials: Partial<Record<SurfaceId, PbrMaterialId>> = {
      ...(renderConfig?.materials ?? {}),
    };
    const nextColors: Partial<Record<SurfaceId, string>> = {
      ...(renderConfig?.paintColors ?? {}),
      [activeSurface]: hex.toLowerCase(),
    };
    commitRender(
      nextMaterials,
      nextColors,
      coalesce ? { coalesceKey: `material-paint-${activeSurface}` } : undefined
    );
  };

  const handleResetSurface = () => {
    const nextMaterials = { ...(renderConfig?.materials ?? {}) };
    delete nextMaterials[activeSurface];
    const nextColors = { ...(renderConfig?.paintColors ?? {}) };
    delete nextColors[activeSurface];
    commitRender(nextMaterials, nextColors);
  };

  const handleResetAll = () => {
    commitRender({}, {});
  };

  const hasAnyOverride =
    Boolean(renderConfig?.materials && Object.keys(renderConfig.materials).length > 0) ||
    Boolean(renderConfig?.paintColors && Object.keys(renderConfig.paintColors).length > 0);

  return (
    <div className="space-y-3 text-xs" data-testid="material-picker">
      {renderMode !== 'realistic' && (
        <div className="p-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 space-y-1.5">
          <p className="text-[11px] leading-snug opacity-90">
            Assignments save cleanly in any mode. Switch the 3D viewport to{' '}
            <strong>Realistic</strong> to preview PBR materials live.
          </p>
          {onSwitchToRealistic && (
            <button
              type="button"
              onClick={onSwitchToRealistic}
              className="px-2.5 py-1 rounded-full glass-pill-active text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer vd-focus-ring"
            >
              <Sparkles className="w-3 h-3" />
              <span>Switch to Realistic</span>
            </button>
          )}
        </div>
      )}

      {/* Surface Selector */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold opacity-75">Architectural Surface</span>
          {hasAnyOverride && (
            <button
              type="button"
              data-testid="material-reset-all"
              onClick={handleResetAll}
              className="text-[10px] underline opacity-75 hover:opacity-100 cursor-pointer vd-focus-ring"
            >
              Reset All
            </button>
          )}
        </div>
        <div
          role="tablist"
          aria-label="Architectural surface slots"
          className="grid grid-cols-2 gap-1.5"
        >
          {SURFACE_DESCRIPTORS.map((surf) => {
            const isActive = surf.id === activeSurface;
            const currentId = resolveSurfaceMaterialId(surf.id, renderConfig?.materials);
            const isOverridden =
              Boolean(renderConfig?.materials?.[surf.id]) ||
              Boolean(renderConfig?.paintColors?.[surf.id]);
            const preset = PBR_MATERIAL_LIBRARY[currentId];
            const swatchHex = renderConfig?.paintColors?.[surf.id] ?? preset.defaultColorHex;
            return (
              <button
                key={surf.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                data-testid={`material-surface-${surf.id}`}
                onClick={() => setActiveSurface(surf.id)}
                className={`p-2 rounded-xl border text-left transition-colors cursor-pointer flex items-center gap-2 vd-focus-ring ${
                  isActive
                    ? 'glass-pill-active border-[var(--accent-hex)]'
                    : 'border-current/15 hover:border-current/30 bg-current/[0.02]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className="w-4 h-4 rounded-md border border-current/25 shrink-0"
                  style={{ backgroundColor: swatchHex }}
                />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold truncate text-[11px]">
                    {surf.label}
                    {isOverridden ? ' *' : ''}
                  </span>
                  <span className="block text-[10px] opacity-65 truncate">{preset.label}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Material Swatches for Selected Surface */}
      <div className="space-y-1.5 pt-1 border-t border-current/10">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="font-semibold text-[11px]">{activeSurfaceMeta.label} Material</div>
            <div className="text-[10px] opacity-65">{activeSurfaceMeta.description}</div>
          </div>
          {(renderConfig?.materials?.[activeSurface] ||
            renderConfig?.paintColors?.[activeSurface]) && (
            <button
              type="button"
              data-testid="material-reset-surface"
              onClick={handleResetSurface}
              title={`Reset ${activeSurfaceMeta.label} to default`}
              className="px-2 py-1 rounded-full border border-current/20 text-[10px] font-medium inline-flex items-center gap-1 cursor-pointer hover:bg-current/5 vd-focus-ring shrink-0"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Default</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-1.5">
          {compatibleMaterials.map((mat) => {
            const isSelected = mat.id === assignedMaterialId;
            return (
              <button
                key={mat.id}
                type="button"
                aria-pressed={isSelected}
                data-testid={`material-option-${mat.id}`}
                onClick={() => handleSelectMaterial(mat.id)}
                className={`p-2 rounded-xl border text-left transition-colors cursor-pointer flex items-center gap-2.5 vd-focus-ring ${
                  isSelected
                    ? 'glass-pill-active border-[var(--accent-hex)]'
                    : 'border-current/15 hover:border-current/35 bg-current/[0.02]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className="w-7 h-7 rounded-lg border border-current/25 shrink-0"
                  style={{
                    backgroundColor: mat.defaultColorHex,
                    backgroundImage:
                      mat.pattern === 'brick'
                        ? 'linear-gradient(180deg, rgba(255,255,255,0.22) 1px, transparent 1px)'
                        : mat.pattern === 'tile'
                          ? 'linear-gradient(90deg, rgba(0,0,0,0.16) 1px, transparent 1px), linear-gradient(180deg, rgba(0,0,0,0.16) 1px, transparent 1px)'
                          : mat.pattern === 'wood-plank'
                            ? 'repeating-linear-gradient(0deg, rgba(0,0,0,0.12) 0 2px, transparent 2px 6px)'
                            : undefined,
                    backgroundSize: mat.pattern === 'tile' ? '10px 10px' : '100% 7px',
                  }}
                />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold text-[11px] truncate">{mat.label}</span>
                  <span className="block text-[10px] font-cad-mono opacity-65 tabular-nums">
                    Tile {mat.tileSizeM.toFixed(2)} m · R {mat.roughness.toFixed(2)} · M{' '}
                    {mat.metalness.toFixed(2)}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Paint / Tint Selector for Paintable Plasters & Fabrics */}
      {activePreset.paintable && (
        <div className="p-2.5 rounded-xl glass-card space-y-2 border border-current/10">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-[11px] inline-flex items-center gap-1.5">
              <Palette className="w-3.5 h-3.5 text-[var(--accent-hex)]" />
              Paint / Tint Color
            </span>
            <label className="inline-flex items-center gap-1.5 text-[10px] font-cad-mono">
              <span className="opacity-70">{activePaintHex.toUpperCase()}</span>
              <input
                type="color"
                aria-label={`${activeSurfaceMeta.label} custom paint color`}
                data-testid="material-paint-color-input"
                value={activePaintHex}
                onChange={(e) => handleSelectPaintHex(e.target.value, true)}
                className="w-6 h-6 rounded border border-current/25 bg-transparent cursor-pointer p-0"
              />
            </label>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {PAINT_SWATCH_PRESETS.map((sw) => {
              const isSwatchActive = activePaintHex.toLowerCase() === sw.hex.toLowerCase();
              return (
                <button
                  key={sw.hex}
                  type="button"
                  aria-label={`Tint ${sw.name}`}
                  aria-pressed={isSwatchActive}
                  title={sw.name}
                  onClick={() => handleSelectPaintHex(sw.hex, false)}
                  className={`w-6 h-6 rounded-full border cursor-pointer transition-transform vd-focus-ring ${
                    isSwatchActive
                      ? 'ring-2 ring-offset-1 ring-[var(--accent-hex)] scale-110 border-current'
                      : 'border-current/25 hover:scale-105'
                  }`}
                  style={{ backgroundColor: sw.hex }}
                />
              );
            })}
          </div>
        </div>
      )}

      {/* Calibrated PBR Rationale */}
      <div className="p-2.5 rounded-xl bg-current/[0.03] border border-current/10 text-[10px] leading-relaxed opacity-80">
        <strong className="font-semibold">{activePreset.label}:</strong> {activePreset.visualReason}
      </div>
    </div>
  );
};
