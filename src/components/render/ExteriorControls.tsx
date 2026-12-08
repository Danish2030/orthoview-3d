import React, { useMemo } from 'react';
import {
  Camera,
  CloudSun,
  Compass,
  Home,
  Moon,
  RotateCcw,
  Shuffle,
  Sun,
  Sunrise,
  Sunset,
  Trees,
} from 'lucide-react';
import type { HistoryUpdateOptions } from '../../hooks/useHistory';
import {
  computeSolarPosition,
  DEFAULT_SOLAR_INPUT,
  formatMinutesToHHMM,
  resolveSolarInput,
  SOLAR_PRESET_MINUTES,
} from '../../render/lighting/solar';
import type {
  ExteriorCameraPreset,
  ProExteriorConfig,
  ProRenderConfig,
  ProSolarConfig,
  RoofType,
  TimeOfDayPreset,
} from '../../types/pro';
import type { ViewportRenderMode } from '../pro/ViewportRenderModeControl';

export interface ExteriorControlsProps {
  renderConfig?: ProRenderConfig;
  renderMode: ViewportRenderMode;
  onUpdateRenderConfig: (
    next: ProRenderConfig | undefined,
    historyOptions?: HistoryUpdateOptions
  ) => void;
  onSwitchToRealistic: () => void;
  onSelectCameraPreset: (preset: ExteriorCameraPreset) => void;
}

const TIME_PRESET_META: Array<{
  id: TimeOfDayPreset;
  label: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'day', label: 'Day', icon: Sun },
  { id: 'golden', label: 'Golden', icon: Sunrise },
  { id: 'dusk', label: 'Dusk', icon: Sunset },
  { id: 'night', label: 'Night', icon: Moon },
];

const ROOF_OPTIONS: Array<{ id: RoofType; label: string }> = [
  { id: 'flat', label: 'Flat Parapet' },
  { id: 'mono', label: 'Mono Pitch' },
  { id: 'gable', label: 'Gable Tile' },
];

const CAMERA_OPTIONS: Array<{ id: ExteriorCameraPreset; label: string }> = [
  { id: 'corner', label: 'Corner' },
  { id: 'front', label: 'Front' },
  { id: 'aerial', label: 'Aerial' },
];

export const ExteriorControls: React.FC<ExteriorControlsProps> = ({
  renderConfig,
  renderMode,
  onUpdateRenderConfig,
  onSwitchToRealistic,
  onSelectCameraPreset,
}) => {
  const solarResolved = useMemo(() => resolveSolarInput(renderConfig?.time), [renderConfig?.time]);
  const solarPos = useMemo(() => computeSolarPosition(solarResolved), [solarResolved]);

  const ext = renderConfig?.exterior;
  const showSiteContext = ext?.showSiteContext !== false;
  const roofType: RoofType = ext?.roofType ?? 'flat';
  const showChajjas = ext?.showChajjas !== false;
  const showBalcony = ext?.showBalcony !== false;
  const showNeighbours = ext?.showNeighbours !== false;
  const neighbourHeightMm = ext?.neighbourHeightMm ?? 6000;
  const showTrees = ext?.showTrees !== false;
  const treeSeed = ext?.treeSeed ?? 4205;

  const commitPatch = (
    nextTime: ProSolarConfig | undefined,
    nextExterior: ProExteriorConfig | undefined,
    historyOptions?: HistoryUpdateOptions
  ) => {
    const cleanTime = nextTime && Object.keys(nextTime).length > 0 ? nextTime : undefined;
    const cleanExt =
      nextExterior && Object.keys(nextExterior).length > 0 ? nextExterior : undefined;
    const hasMats = Boolean(
      renderConfig?.materials && Object.keys(renderConfig.materials).length > 0
    );
    const hasCols = Boolean(
      renderConfig?.paintColors && Object.keys(renderConfig.paintColors).length > 0
    );
    const hasInterior = Boolean(
      renderConfig?.interior && Object.keys(renderConfig.interior).length > 0
    );

    if (!hasMats && !hasCols && !cleanTime && !cleanExt && !hasInterior) {
      onUpdateRenderConfig(undefined, historyOptions);
      return;
    }

    onUpdateRenderConfig(
      {
        ...(hasMats ? { materials: renderConfig!.materials } : {}),
        ...(hasCols ? { paintColors: renderConfig!.paintColors } : {}),
        ...(cleanTime ? { time: cleanTime } : {}),
        ...(cleanExt ? { exterior: cleanExt } : {}),
        ...(hasInterior ? { interior: renderConfig!.interior } : {}),
      },
      historyOptions
    );
  };

  const updateTime = (patch: Partial<ProSolarConfig>, historyOptions?: HistoryUpdateOptions) => {
    commitPatch(
      { ...(renderConfig?.time ?? {}), ...patch },
      renderConfig?.exterior,
      historyOptions
    );
  };

  const updateExterior = (
    patch: Partial<ProExteriorConfig>,
    historyOptions?: HistoryUpdateOptions
  ) => {
    commitPatch(
      renderConfig?.time,
      { ...(renderConfig?.exterior ?? {}), ...patch },
      historyOptions
    );
  };

  const handleSelectPreset = (preset: TimeOfDayPreset) => {
    updateTime({ preset, minutes: SOLAR_PRESET_MINUTES[preset] });
  };

  const handleResetExterior = () => {
    commitPatch(undefined, undefined);
  };

  const hasCustomExterior = Boolean(renderConfig?.time || renderConfig?.exterior);
  const activePreset =
    renderConfig?.time?.preset ??
    (solarResolved.minutes === SOLAR_PRESET_MINUTES.day
      ? 'day'
      : solarResolved.minutes === SOLAR_PRESET_MINUTES.golden
        ? 'golden'
        : solarResolved.minutes === SOLAR_PRESET_MINUTES.dusk
          ? 'dusk'
          : solarResolved.minutes === SOLAR_PRESET_MINUTES.night
            ? 'night'
            : undefined);

  return (
    <div className="space-y-3 text-xs" data-testid="exterior-controls">
      {renderMode !== 'realistic' && (
        <div className="p-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 space-y-1.5">
          <p className="text-[11px] leading-snug opacity-90">
            Solar &amp; site settings save in any mode. Switch the 3D viewport to{' '}
            <strong>Realistic</strong> to preview physical sky, roofs, and site context live.
          </p>
          <button
            type="button"
            onClick={onSwitchToRealistic}
            data-testid="exterior-switch-realistic"
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--accent-hex)] text-[var(--accent-contrast)] text-[11px] font-semibold cursor-pointer vd-focus-ring"
          >
            <CloudSun className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Switch to Realistic</span>
          </button>
        </div>
      )}

      {/* Photo-Spot Camera Presets (`S5-04`) */}
      <div className="p-3 rounded-2xl glass-card space-y-2">
        <div className="flex items-center justify-between">
          <span className="font-semibold flex items-center gap-1.5 text-[11px]">
            <Camera className="w-3.5 h-3.5 text-[var(--accent-hex)]" aria-hidden="true" />
            <span>Photo-Spot Camera</span>
          </span>
          {hasCustomExterior && (
            <button
              type="button"
              onClick={handleResetExterior}
              data-testid="exterior-reset-all"
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-semibold opacity-75 hover:opacity-100 glass-pill cursor-pointer vd-focus-ring"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
              <span>Reset</span>
            </button>
          )}
        </div>
        <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Exterior camera presets">
          {CAMERA_OPTIONS.map((cam) => (
            <button
              key={cam.id}
              type="button"
              data-testid={`camera-preset-${cam.id}`}
              onClick={() => onSelectCameraPreset(cam.id)}
              className="py-1.5 px-2 rounded-xl glass-pill hover:opacity-100 text-[11px] font-semibold cursor-pointer vd-focus-ring"
            >
              {cam.label}
            </button>
          ))}
        </div>
      </div>

      {/* Sun & Physical Sky Rig (`S5-01`, `S5-02`) */}
      <div className="p-3 rounded-2xl glass-card space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="font-semibold flex items-center gap-1.5 text-[11px]">
            <Compass className="w-3.5 h-3.5 text-[var(--accent-hex)]" aria-hidden="true" />
            <span>Sun &amp; Sky (NOAA)</span>
          </span>
          <span
            className="text-[10px] font-cad-mono opacity-75 tabular-nums"
            data-testid="solar-telemetry-readout"
          >
            El {solarPos.elevationDeg.toFixed(1)}° · Az {solarPos.azimuthDeg.toFixed(0)}°
          </span>
        </div>

        <div className="grid grid-cols-4 gap-1" role="radiogroup" aria-label="Time of day preset">
          {TIME_PRESET_META.map((p) => {
            const Icon = p.icon;
            const checked = activePreset === p.id;
            return (
              <button
                key={p.id}
                type="button"
                role="radio"
                aria-checked={checked}
                data-testid={`solar-preset-${p.id}`}
                onClick={() => handleSelectPreset(p.id)}
                className={`flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-xl text-[10px] font-semibold cursor-pointer vd-focus-ring ${
                  checked ? 'glass-pill-active' : 'glass-pill opacity-75 hover:opacity-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{p.label}</span>
              </button>
            );
          })}
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px]">
            <label htmlFor="ext-solar-time" className="opacity-75">
              Local Solar Time
            </label>
            <span
              className="font-cad-mono font-semibold tabular-nums"
              data-testid="solar-time-value"
            >
              {formatMinutesToHHMM(solarResolved.minutes)}
            </span>
          </div>
          <input
            id="ext-solar-time"
            type="range"
            min={0}
            max={1435}
            step={15}
            value={solarResolved.minutes}
            data-testid="solar-time-slider"
            onChange={(e) =>
              updateTime(
                { minutes: Number(e.target.value), preset: undefined },
                { coalesceKey: 'solar-time-minutes' }
              )
            }
            className="w-full accent-[var(--accent-hex)] cursor-pointer"
          />
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          <div className="space-y-0.5 col-span-3">
            <label htmlFor="ext-solar-date" className="text-[10px] opacity-70">
              Date (Manual)
            </label>
            <input
              id="ext-solar-date"
              type="date"
              value={solarResolved.dateISO}
              data-testid="solar-date-input"
              onChange={(e) => {
                if (/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) {
                  updateTime({ dateISO: e.target.value });
                }
              }}
              className="w-full px-2 py-1 rounded-lg glass-input text-[11px] font-cad-mono"
            />
          </div>
          <div className="space-y-0.5 col-span-1">
            <label htmlFor="ext-solar-lat" className="text-[10px] opacity-70">
              Lat (°)
            </label>
            <input
              id="ext-solar-lat"
              type="number"
              min={-89.9}
              max={89.9}
              step={0.1}
              value={solarResolved.latitude}
              data-testid="solar-lat-input"
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                if (Number.isFinite(v)) {
                  updateTime({ latitude: Math.max(-89.999, Math.min(89.999, v)) });
                }
              }}
              className="w-full px-2 py-1 rounded-lg glass-input text-[11px] font-cad-mono tabular-nums"
            />
          </div>
          <div className="space-y-0.5 col-span-2">
            <label htmlFor="ext-solar-lon" className="text-[10px] opacity-70">
              Lon (° East)
            </label>
            <input
              id="ext-solar-lon"
              type="number"
              min={-180}
              max={180}
              step={0.1}
              value={solarResolved.longitude}
              data-testid="solar-lon-input"
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                if (Number.isFinite(v)) {
                  updateTime({ longitude: Math.max(-180, Math.min(180, v)) });
                }
              }}
              className="w-full px-2 py-1 rounded-lg glass-input text-[11px] font-cad-mono tabular-nums"
            />
          </div>
        </div>
        <p className="text-[10px] opacity-60 leading-snug">
          Default {DEFAULT_SOLAR_INPUT.latitude.toFixed(2)}°N,{' '}
          {DEFAULT_SOLAR_INPUT.longitude.toFixed(2)}°E · Manual entry only (no geolocation).
        </p>
      </div>

      {/* Roof & Building Exterior Detailing (`S5-04`) */}
      <div className="p-3 rounded-2xl glass-card space-y-2.5">
        <div className="flex items-center gap-1.5 font-semibold text-[11px]">
          <Home className="w-3.5 h-3.5 text-[var(--accent-hex)]" aria-hidden="true" />
          <span>Roof &amp; Exterior Massing</span>
        </div>

        <div className="grid grid-cols-3 gap-1" role="radiogroup" aria-label="Roof geometry type">
          {ROOF_OPTIONS.map((opt) => {
            const checked = roofType === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={checked}
                data-testid={`roof-type-${opt.id}`}
                onClick={() => updateExterior({ roofType: opt.id })}
                className={`py-1.5 px-1.5 rounded-xl text-[10px] font-semibold cursor-pointer vd-focus-ring ${
                  checked ? 'glass-pill-active' : 'glass-pill opacity-75 hover:opacity-100'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-2 gap-1.5 text-[11px]">
          <label className="flex items-center gap-1.5 p-1.5 rounded-lg glass-pill cursor-pointer">
            <input
              type="checkbox"
              checked={showChajjas}
              data-testid="toggle-exterior-chajjas"
              onChange={(e) => updateExterior({ showChajjas: e.target.checked })}
              className="accent-[var(--accent-hex)]"
            />
            <span>Window Chajjas</span>
          </label>
          <label className="flex items-center gap-1.5 p-1.5 rounded-lg glass-pill cursor-pointer">
            <input
              type="checkbox"
              checked={showBalcony}
              data-testid="toggle-exterior-balcony"
              onChange={(e) => updateExterior({ showBalcony: e.target.checked })}
              className="accent-[var(--accent-hex)]"
            />
            <span>Balcony Rails</span>
          </label>
        </div>
      </div>

      {/* Site Context, Neighbours & Instanced Trees (`S5-04`, `S5-05`) */}
      <div className="p-3 rounded-2xl glass-card space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="font-semibold flex items-center gap-1.5 text-[11px]">
            <Trees className="w-3.5 h-3.5 text-[var(--accent-hex)]" aria-hidden="true" />
            <span>Site Context &amp; Foliage</span>
          </span>
          <label className="inline-flex items-center gap-1.5 text-[11px] cursor-pointer">
            <input
              type="checkbox"
              checked={showSiteContext}
              data-testid="toggle-site-context"
              onChange={(e) => updateExterior({ showSiteContext: e.target.checked })}
              className="accent-[var(--accent-hex)]"
            />
            <span>Enabled</span>
          </label>
        </div>

        {showSiteContext && (
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-1.5 text-[11px]">
              <label className="flex items-center gap-1.5 p-1.5 rounded-lg glass-pill cursor-pointer">
                <input
                  type="checkbox"
                  checked={showNeighbours}
                  data-testid="toggle-site-neighbours"
                  onChange={(e) => updateExterior({ showNeighbours: e.target.checked })}
                  className="accent-[var(--accent-hex)]"
                />
                <span>Neighbours</span>
              </label>
              <label className="flex items-center gap-1.5 p-1.5 rounded-lg glass-pill cursor-pointer">
                <input
                  type="checkbox"
                  checked={showTrees}
                  data-testid="toggle-site-trees"
                  onChange={(e) => updateExterior({ showTrees: e.target.checked })}
                  className="accent-[var(--accent-hex)]"
                />
                <span>Instanced Trees</span>
              </label>
            </div>

            {showNeighbours && (
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <label htmlFor="ext-neighbour-height" className="opacity-75">
                    Neighbour Height
                  </label>
                  <span className="font-cad-mono tabular-nums">
                    {(neighbourHeightMm / 1000).toFixed(1)} m
                  </span>
                </div>
                <input
                  id="ext-neighbour-height"
                  type="range"
                  min={3000}
                  max={12000}
                  step={500}
                  value={neighbourHeightMm}
                  data-testid="neighbour-height-slider"
                  onChange={(e) =>
                    updateExterior(
                      { neighbourHeightMm: Number(e.target.value) },
                      { coalesceKey: 'exterior-neighbour-height' }
                    )
                  }
                  className="w-full accent-[var(--accent-hex)] cursor-pointer"
                />
              </div>
            )}

            {showTrees && (
              <div className="flex items-center justify-between text-[11px]">
                <span className="opacity-75 font-cad-mono">Seed #{treeSeed}</span>
                <button
                  type="button"
                  data-testid="shuffle-tree-seed"
                  onClick={() =>
                    updateExterior({ treeSeed: ((treeSeed * 1664525 + 1013904223) % 90000) + 1000 })
                  }
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg glass-pill text-[10px] font-semibold cursor-pointer vd-focus-ring"
                >
                  <Shuffle className="w-3 h-3" aria-hidden="true" />
                  <span>Shuffle Trees</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
