import React, { useState } from 'react';
import {
  Box,
  Sliders,
  Rotate3d,
  Layers,
  ChevronLeft,
  ChevronRight,
  Sun,
  Moon,
  RotateCcw,
  CornerDownRight,
  SplitSquareVertical,
  Hexagon,
  Pyramid,
  Cone,
  CircleDot,
  Spline,
  Triangle,
  Info,
  Compass,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { SOLID_PRESETS } from '../data/solidPresets';
import { APP_VERSION_TAG } from '../utils/appVersion';
import { SNAP_ANGLES } from '../utils/projectionMath';
import { DisplayOptions, SolidDimensions, SolidRotation, SolidType, ThemeMode } from '../types';
import { AccentId } from '../utils/accentTheme';
import { ACADEMIC_STYLE_PRESETS } from '../render/scenes/academicSolidRig';

interface SidebarProps {
  currentSolid: SolidType;
  onSelectSolid: (type: SolidType) => void;
  dimensions: SolidDimensions;
  onUpdateDimensions: (dim: SolidDimensions) => void;
  rotation: SolidRotation;
  onUpdateRotation: (rot: SolidRotation) => void;
  onResetRotation: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  displayOptions: DisplayOptions;
  onUpdateDisplayOptions: (opts: DisplayOptions) => void;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  accentId?: AccentId;
  onCloseMobile?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentSolid,
  onSelectSolid,
  dimensions,
  onUpdateDimensions,
  rotation,
  onUpdateRotation,
  onResetRotation,
  theme,
  onToggleTheme,
  displayOptions,
  onUpdateDisplayOptions,
  isCollapsed,
  onToggleCollapse,
  onCloseMobile,
}) => {
  const [activeTab, setActiveTab] = useState<'solids' | 'dimensions' | 'orientation' | 'display'>(
    'solids'
  );
  const [dimInputMode, setDimInputMode] = useState<'sliders' | 'views'>('views');

  const handleNumericDim = (axis: keyof SolidDimensions, raw: string) => {
    const num = Number(raw);
    if (Number.isNaN(num)) return;
    const clamped = Math.max(10, Math.min(150, num));
    onUpdateDimensions({ ...dimensions, [axis]: clamped });
  };

  const handleNumericRot = (axis: keyof SolidRotation, raw: string) => {
    const num = Number(raw);
    if (Number.isNaN(num)) return;
    const norm = ((Math.round(num) % 360) + 360) % 360;
    onUpdateRotation({ ...rotation, [axis]: norm });
  };

  const isDark = theme === 'blueprint';

  const getSolidIcon = (iconName: string) => {
    switch (iconName) {
      case 'CornerDownRight':
        return <CornerDownRight className="w-4 h-4 text-[#0d0d10] dark:text-white" />;
      case 'SplitSquareVertical':
        return <SplitSquareVertical className="w-4 h-4 text-[#0d0d10] dark:text-white" />;
      case 'Hexagon':
        return <Hexagon className="w-4 h-4 text-[#0d0d10] dark:text-white" />;
      case 'Pyramid':
        return <Pyramid className="w-4 h-4 text-[#0d0d10] dark:text-white" />;
      case 'Cone':
        return <Cone className="w-4 h-4 text-[#0d0d10] dark:text-white" />;
      case 'CircleDot':
        return <CircleDot className="w-4 h-4 text-[#0d0d10] dark:text-white" />;
      case 'Spline':
        return <Spline className="w-4 h-4 text-[#0d0d10] dark:text-white" />;
      case 'Triangle':
        return <Triangle className="w-4 h-4 text-[#0d0d10] dark:text-white" />;
      default:
        return <Box className="w-4 h-4 text-[#0d0d10] dark:text-white" />;
    }
  };

  if (isCollapsed) {
    return (
      <div
        className={`w-14 h-full flex flex-col items-center py-4 border-r select-none transition-colors duration-200 z-30 shrink-0 ${
          isDark
            ? 'glass-panel border-white/10 text-[#f4f4f6]'
            : 'glass-panel border-black/10 text-[#0d0d10]'
        }`}
      >
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label="Expand Control Panel"
          title="Expand Control Panel"
          className={`p-2.5 rounded-lg mb-6 transition-all cursor-pointer vd-focus-ring ${
            isDark ? 'hover:bg-white/10 text-white' : 'hover:bg-black/5 text-blue-700'
          }`}
        >
          <ChevronRight className="w-5 h-5" />
        </button>

        <div className="flex flex-col gap-4">
          <button
            type="button"
            onClick={() => {
              onToggleCollapse();
              setActiveTab('solids');
            }}
            aria-label="Engineering Solids"
            title="Engineering Solids"
            className="p-2 rounded-lg text-[var(--ink-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink-primary)] transition-colors cursor-pointer vd-focus-ring"
          >
            <Box className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => {
              onToggleCollapse();
              setActiveTab('dimensions');
            }}
            aria-label="Parametric Dimensions"
            title="Parametric Dimensions"
            className="p-2 rounded-lg text-[var(--ink-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink-primary)] transition-colors cursor-pointer vd-focus-ring"
          >
            <Sliders className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => {
              onToggleCollapse();
              setActiveTab('orientation');
            }}
            aria-label="Orientation and Inclination"
            title="Orientation & Inclination"
            className="p-2 rounded-lg text-[var(--ink-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink-primary)] transition-colors cursor-pointer vd-focus-ring"
          >
            <Rotate3d className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => {
              onToggleCollapse();
              setActiveTab('display');
            }}
            aria-label="Display Options"
            title="Display Options"
            className="p-2 rounded-lg text-[var(--ink-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink-primary)] transition-colors cursor-pointer vd-focus-ring"
          >
            <Layers className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-auto">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={isDark ? 'Switch to Light Paper Theme' : 'Switch to Dark Blueprint Theme'}
            title={isDark ? 'Switch to Drawing Sheet (White)' : 'Switch to CAD Blueprint (Dark)'}
            className="p-2.5 rounded-lg text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer vd-focus-ring"
          >
            {isDark ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
          </button>
        </div>
      </div>
    );
  }

  return (
    <aside
      className={`w-80 max-w-[90vw] h-full flex flex-col min-h-0 border-r select-none transition-colors duration-200 z-30 shrink-0 ${
        isDark
          ? 'glass-panel border-white/10 text-[#f4f4f6]'
          : 'glass-panel border-black/10 text-[#0d0d10]'
      }`}
    >
      {/* Sidebar Header */}
      <div className="px-4 py-3.5 border-b border-black/10 dark:border-white/10 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="w-4 h-4 text-[#0d0d10] dark:text-white" />
          <span className="font-bold text-xs tracking-wider uppercase">CONTROL PALETTE</span>
        </div>
        <div className="flex items-center gap-1">
          {onCloseMobile ? (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close Inspector"
              title="Close Inspector"
              className="lg:hidden p-1.5 rounded-lg hover:bg-[var(--surface-hover)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)] transition-colors cursor-pointer vd-focus-ring"
            >
              <X className="w-4 h-4" />
            </button>
          ) : null}
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Collapse Sidebar"
            title="Collapse Sidebar"
            className="hidden lg:inline-flex p-1.5 rounded-lg hover:bg-[var(--surface-hover)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)] transition-colors cursor-pointer vd-focus-ring"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Sidebar inspector sections"
        className="grid grid-cols-4 border-b border-black/10 dark:border-white/10 p-1 text-[11px]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'solids'}
          onClick={() => setActiveTab('solids')}
          className={`py-1.5 rounded-xl transition-all text-center flex flex-col items-center gap-1 cursor-pointer vd-focus-ring ${
            activeTab === 'solids'
              ? 'glass-pill-active font-semibold'
              : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
          }`}
        >
          <Box className="w-3.5 h-3.5" />
          <span>Solids</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'dimensions'}
          onClick={() => setActiveTab('dimensions')}
          className={`py-1.5 rounded-xl transition-all text-center flex flex-col items-center gap-1 cursor-pointer vd-focus-ring ${
            activeTab === 'dimensions'
              ? 'glass-pill-active font-semibold'
              : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
          }`}
        >
          <Sliders className="w-3.5 h-3.5" />
          <span>Dimens</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'orientation'}
          onClick={() => setActiveTab('orientation')}
          className={`py-1.5 rounded-xl transition-all text-center flex flex-col items-center gap-1 cursor-pointer vd-focus-ring ${
            activeTab === 'orientation'
              ? 'glass-pill-active font-semibold'
              : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
          }`}
        >
          <Rotate3d className="w-3.5 h-3.5" />
          <span>Rotate</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'display'}
          onClick={() => setActiveTab('display')}
          className={`py-1.5 rounded-xl transition-all text-center flex flex-col items-center gap-1 cursor-pointer vd-focus-ring ${
            activeTab === 'display'
              ? 'glass-pill-active font-semibold'
              : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          <span>Display</span>
        </button>
      </div>

      {/* Tab Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-5 custom-scrollbar">
        {/* TAB 1: SOLIDS PRESETS */}
        {activeTab === 'solids' && (
          <div className="space-y-3">
            <div className="text-[11px] font-semibold text-slate-500 dark:text-[#9b99b8] uppercase tracking-wider flex items-center justify-between">
              <span>Standard Engineering Solids</span>
              <span className="text-[10px] text-[#0d0d10] dark:text-white">
                {SOLID_PRESETS.length} models
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2">
              {SOLID_PRESETS.map((preset) => {
                const isSelected = currentSolid === preset.id;
                return (
                  <button
                    key={preset.id}
                    onClick={() => onSelectSolid(preset.id)}
                    className={`p-3 rounded-xl border text-left transition-all flex items-start gap-3 ${
                      isSelected
                        ? isDark
                          ? 'border-[var(--accent-hex)] shadow-[0_0_15px_var(--accent-glow)]'
                          : 'border-[var(--accent-hex)] shadow-sm'
                        : 'glass-card hover:border-current/25'
                    }`}
                    style={
                      isSelected
                        ? {
                            borderColor: 'var(--accent-hex)',
                            backgroundColor: 'var(--accent-soft)',
                          }
                        : undefined
                    }
                  >
                    <div
                      className={`p-2 rounded-lg shrink-0 ${
                        isSelected
                          ? ''
                          : isDark
                            ? 'bg-white/[0.06] text-slate-400 dark:text-[#9b99b8]'
                            : 'bg-black/[0.05] text-slate-600'
                      }`}
                      style={
                        isSelected
                          ? {
                              backgroundColor: 'var(--accent-soft)',
                              color: 'var(--accent-hex)',
                            }
                          : undefined
                      }
                    >
                      {getSolidIcon(preset.iconName)}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1.5">
                        <span
                          className={`text-xs font-bold truncate ${
                            isSelected ? '' : 'text-[#0d0d10] dark:text-[#f3f2fa]'
                          }`}
                          style={isSelected ? { color: 'var(--accent-hex)' } : undefined}
                        >
                          {preset.name}
                        </span>
                        <span className="text-[9px] px-1.5 py-0.5 rounded-md glass-pill font-medium opacity-75 shrink-0">
                          {preset.category}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-500 dark:text-[#9b99b8] mt-1 line-clamp-2 leading-tight">
                        {preset.description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 2: PARAMETRIC DIMENSIONS */}
        {activeTab === 'dimensions' && (
          <div className="space-y-4">
            <div className="text-[11px] font-semibold text-slate-500 dark:text-[#9b99b8] uppercase tracking-wider flex items-center justify-between">
              <span>Parametric Dimensions</span>
              <span className="text-[10px] opacity-65">All in mm</span>
            </div>

            {/* Mode Switcher: By View vs Sliders */}
            <div className="grid grid-cols-2 gap-1 p-1 rounded-lg glass-card text-[11px]">
              <button
                onClick={() => setDimInputMode('views')}
                className={`py-1.5 rounded-md font-semibold transition-all ${
                  dimInputMode === 'views'
                    ? 'glass-pill-active'
                    : 'text-slate-500 dark:text-[#9b99b8] hover:text-slate-900 dark:text-[#f3f2fa]'
                }`}
              >
                Write by View
              </button>
              <button
                onClick={() => setDimInputMode('sliders')}
                className={`py-1.5 rounded-md font-semibold transition-all ${
                  dimInputMode === 'sliders'
                    ? 'glass-pill-active'
                    : 'text-slate-500 dark:text-[#9b99b8] hover:text-slate-900 dark:text-[#f3f2fa]'
                }`}
              >
                Axis Sliders
              </button>
            </div>

            {dimInputMode === 'views' ? (
              <div className="space-y-3">
                <p className="text-[11px] text-slate-500 dark:text-[#9b99b8] leading-relaxed">
                  Type exact dimensions for each orthographic view (10–150 mm). Shared axes stay
                  synced automatically and render live in the output sheet.
                </p>

                {/* Front View (FV): Length x Height */}
                <div className="p-3.5 rounded-2xl glass-card space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-[#0d0d10] dark:text-white">
                      Front View (FV)
                    </span>
                    <span className="text-[10px] text-slate-500 dark:text-[#9b99b8]">L × H</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="space-y-1">
                      <span className="text-[10px] opacity-75 block">Length (L)</span>
                      <div className="relative">
                        <input
                          type="number"
                          min={10}
                          max={150}
                          value={dimensions.length}
                          onChange={(e) => handleNumericDim('length', e.target.value)}
                          className="w-full px-2.5 py-1.5 pr-8 text-xs rounded-md glass-input tabular-nums"
                        />
                        <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-slate-500">
                          mm
                        </span>
                      </div>
                    </label>
                    <label className="space-y-1">
                      <span className="text-[10px] opacity-75 block">Height (H)</span>
                      <div className="relative">
                        <input
                          type="number"
                          min={10}
                          max={150}
                          value={dimensions.height}
                          onChange={(e) => handleNumericDim('height', e.target.value)}
                          className="w-full px-2.5 py-1.5 pr-8 text-xs rounded-md glass-input tabular-nums"
                        />
                        <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-slate-500">
                          mm
                        </span>
                      </div>
                    </label>
                  </div>
                </div>

                {/* Top View (TV): Length x Width */}
                <div className="p-3.5 rounded-2xl glass-card space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-[#0d0d10] dark:text-white">Top View (TV)</span>
                    <span className="text-[10px] text-slate-500 dark:text-[#9b99b8]">L × W</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="space-y-1">
                      <span className="text-[10px] opacity-75 block">Length (L)</span>
                      <div className="relative">
                        <input
                          type="number"
                          min={10}
                          max={150}
                          value={dimensions.length}
                          onChange={(e) => handleNumericDim('length', e.target.value)}
                          className="w-full px-2.5 py-1.5 pr-8 text-xs rounded-md glass-input tabular-nums"
                        />
                        <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-slate-500">
                          mm
                        </span>
                      </div>
                    </label>
                    <label className="space-y-1">
                      <span className="text-[10px] opacity-75 block">Width (W)</span>
                      <div className="relative">
                        <input
                          type="number"
                          min={10}
                          max={150}
                          value={dimensions.width}
                          onChange={(e) => handleNumericDim('width', e.target.value)}
                          className="w-full px-2.5 py-1.5 pr-8 text-xs rounded-md glass-input tabular-nums"
                        />
                        <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-slate-500">
                          mm
                        </span>
                      </div>
                    </label>
                  </div>
                </div>

                {/* Left Side View (LHSV): Width x Height */}
                <div className="p-3.5 rounded-2xl glass-card space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-[#0d0d10] dark:text-white">
                      Left Side View (SV)
                    </span>
                    <span className="text-[10px] text-slate-500 dark:text-[#9b99b8]">W × H</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="space-y-1">
                      <span className="text-[10px] opacity-75 block">Width (W)</span>
                      <div className="relative">
                        <input
                          type="number"
                          min={10}
                          max={150}
                          value={dimensions.width}
                          onChange={(e) => handleNumericDim('width', e.target.value)}
                          className="w-full px-2.5 py-1.5 pr-8 text-xs rounded-md glass-input tabular-nums"
                        />
                        <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-slate-500">
                          mm
                        </span>
                      </div>
                    </label>
                    <label className="space-y-1">
                      <span className="text-[10px] opacity-75 block">Height (H)</span>
                      <div className="relative">
                        <input
                          type="number"
                          min={10}
                          max={150}
                          value={dimensions.height}
                          onChange={(e) => handleNumericDim('height', e.target.value)}
                          className="w-full px-2.5 py-1.5 pr-8 text-xs rounded-md glass-input tabular-nums"
                        />
                        <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-slate-500">
                          mm
                        </span>
                      </div>
                    </label>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {/* Length (L) */}
                <div className="p-3.5 rounded-2xl glass-card space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-[var(--ink-secondary)] flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-red-400" />
                      Length (L) [X-axis]
                    </span>
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        aria-label="Length (L) in mm"
                        min={10}
                        max={150}
                        value={dimensions.length}
                        onChange={(e) => handleNumericDim('length', e.target.value)}
                        className="w-16 px-1.5 py-0.5 text-right text-xs font-bold text-[#0d0d10] dark:text-white glass-input rounded-lg tabular-nums vd-focus-ring"
                      />
                      <span className="text-[10px] text-[var(--ink-muted)]">mm</span>
                    </div>
                  </div>
                  <input
                    type="range"
                    aria-label="Length (L) slider"
                    min="10"
                    max="150"
                    step="1"
                    value={Math.min(150, Math.max(10, dimensions.length))}
                    onChange={(e) =>
                      onUpdateDimensions({ ...dimensions, length: Number(e.target.value) })
                    }
                    className="w-full cad-range"
                  />
                  <div className="flex justify-between text-[10px] text-[var(--ink-muted)]">
                    <span>10 mm</span>
                    <span>80 mm</span>
                    <span>150 mm</span>
                  </div>
                </div>

                {/* Width / Depth (W) */}
                <div className="p-3.5 rounded-2xl glass-card space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-[var(--ink-secondary)] flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-blue-400" />
                      Width / Depth (W) [Z-axis]
                    </span>
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        aria-label="Width / Depth (W) in mm"
                        min={10}
                        max={150}
                        value={dimensions.width}
                        onChange={(e) => handleNumericDim('width', e.target.value)}
                        className="w-16 px-1.5 py-0.5 text-right text-xs font-bold text-[#0d0d10] dark:text-white glass-input rounded-lg tabular-nums vd-focus-ring"
                      />
                      <span className="text-[10px] text-[var(--ink-muted)]">mm</span>
                    </div>
                  </div>
                  <input
                    type="range"
                    aria-label="Width / Depth (W) slider"
                    min="10"
                    max="150"
                    step="1"
                    value={Math.min(150, Math.max(10, dimensions.width))}
                    onChange={(e) =>
                      onUpdateDimensions({ ...dimensions, width: Number(e.target.value) })
                    }
                    className="w-full cad-range"
                  />
                  <div className="flex justify-between text-[10px] text-[var(--ink-muted)]">
                    <span>10 mm</span>
                    <span>80 mm</span>
                    <span>150 mm</span>
                  </div>
                </div>

                {/* Height (H) */}
                <div className="p-3.5 rounded-2xl glass-card space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-[var(--ink-secondary)] flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-emerald-400" />
                      Height (H) [Y-axis]
                    </span>
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        aria-label="Height (H) in mm"
                        min={10}
                        max={150}
                        value={dimensions.height}
                        onChange={(e) => handleNumericDim('height', e.target.value)}
                        className="w-16 px-1.5 py-0.5 text-right text-xs font-bold text-[#0d0d10] dark:text-white glass-input rounded-lg tabular-nums vd-focus-ring"
                      />
                      <span className="text-[10px] text-[var(--ink-muted)]">mm</span>
                    </div>
                  </div>
                  <input
                    type="range"
                    aria-label="Height (H) slider"
                    min="10"
                    max="150"
                    step="1"
                    value={Math.min(150, Math.max(10, dimensions.height))}
                    onChange={(e) =>
                      onUpdateDimensions({ ...dimensions, height: Number(e.target.value) })
                    }
                    className="w-full cad-range"
                  />
                  <div className="flex justify-between text-[10px] text-[var(--ink-muted)]">
                    <span>10 mm</span>
                    <span>80 mm</span>
                    <span>150 mm</span>
                  </div>
                </div>
              </div>
            )}

            {/* Quick Dimension Ratios */}
            <div className="pt-2 border-t border-black/10 dark:border-white/10 flex items-center justify-between">
              <span className="text-[11px] text-slate-500 dark:text-[#9b99b8]">Quick Presets:</span>
              <div className="flex gap-1.5">
                <button
                  onClick={() => onUpdateDimensions({ length: 60, width: 40, height: 50 })}
                  className="px-2 py-1 text-[10px] glass-pill rounded text-slate-700 dark:text-[#d6d4ec]"
                >
                  60×40×50
                </button>
                <button
                  onClick={() => onUpdateDimensions({ length: 50, width: 50, height: 50 })}
                  className="px-2 py-1 text-[10px] glass-pill rounded text-slate-700 dark:text-[#d6d4ec]"
                >
                  Cube 50³
                </button>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: ORIENTATION / INCLINATION */}
        {activeTab === 'orientation' && (
          <div className="space-y-4">
            {/* Two-Stage Inclination Presets (Module 2 Exam Mode) */}
            <div className="p-3.5 rounded-2xl glass-card space-y-2.5">
              <div className="flex items-center justify-between text-[11px] font-semibold">
                <span>Two-Stage Inclination (Module 2)</span>
                <span className="text-[10px] opacity-55">HP → VP</span>
              </div>
              <div className="grid grid-cols-1 gap-1.5">
                <button
                  onClick={() => onUpdateRotation({ x: 45, y: 40, z: 0 })}
                  className="px-3 py-1.5 rounded-xl glass-pill text-left text-[11px] flex items-center justify-between cursor-pointer"
                >
                  <span>Q3: Corner / Slant Edge 45° HP + 40° VP</span>
                  <span className="opacity-55 tabular-nums">45°/40°</span>
                </button>
                <button
                  onClick={() => onUpdateRotation({ x: 72, y: 30, z: 0 })}
                  className="px-3 py-1.5 rounded-xl glass-pill text-left text-[11px] flex items-center justify-between cursor-pointer"
                >
                  <span>Q4: Cone on Generator HP + 30° VP</span>
                  <span className="opacity-55 tabular-nums">72°/30°</span>
                </button>
              </div>
            </div>
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-[#9b99b8] uppercase tracking-wider">
              <span>Inclination / Rotation</span>
              <button
                onClick={onResetRotation}
                className="text-[10px] opacity-65 hover:underline flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" />
                Reset (0,0,0)
              </button>
            </div>

            {/* Rotate X */}
            <div className="p-3.5 rounded-2xl glass-card space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-[var(--ink-secondary)]">Tilt X (θ to HP)</span>
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    aria-label="Tilt X angle in degrees"
                    min={0}
                    max={360}
                    value={rotation.x}
                    onChange={(e) => handleNumericRot('x', e.target.value)}
                    className="w-14 px-1.5 py-0.5 text-right text-xs font-bold glass-input rounded-lg tabular-nums font-cad-mono"
                  />
                  <span className="text-[10px] text-[var(--ink-muted)]">°</span>
                </div>
              </div>
              <input
                type="range"
                aria-label="Tilt X angle slider"
                min="0"
                max="360"
                step="1"
                value={rotation.x}
                onChange={(e) => onUpdateRotation({ ...rotation, x: Number(e.target.value) })}
                className="w-full cad-range"
              />
              <div className="flex gap-1 flex-wrap pt-1">
                {SNAP_ANGLES.map((angle) => (
                  <button
                    key={angle}
                    type="button"
                    onClick={() => onUpdateRotation({ ...rotation, x: angle })}
                    className={`px-1.5 py-0.5 text-[9px] rounded-md font-cad-mono tabular-nums transition-colors cursor-pointer ${
                      rotation.x === angle
                        ? 'bg-rose-600 text-white font-bold shadow-sm'
                        : 'glass-pill text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    {angle}°
                  </button>
                ))}
              </div>
            </div>

            {/* Rotate Y */}
            <div className="p-3.5 rounded-2xl glass-card space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-[var(--ink-secondary)]">Spin Y (Azimuth)</span>
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    aria-label="Spin Y azimuth angle in degrees"
                    min={0}
                    max={360}
                    value={rotation.y}
                    onChange={(e) => handleNumericRot('y', e.target.value)}
                    className="w-14 px-1.5 py-0.5 text-right text-xs font-bold glass-input rounded-lg tabular-nums font-cad-mono"
                  />
                  <span className="text-[10px] text-[var(--ink-muted)]">°</span>
                </div>
              </div>
              <input
                type="range"
                aria-label="Spin Y azimuth angle slider"
                min="0"
                max="360"
                step="1"
                value={rotation.y}
                onChange={(e) => onUpdateRotation({ ...rotation, y: Number(e.target.value) })}
                className="w-full cad-range"
              />
              <div className="flex gap-1 flex-wrap pt-1">
                {SNAP_ANGLES.map((angle) => (
                  <button
                    key={angle}
                    type="button"
                    onClick={() => onUpdateRotation({ ...rotation, y: angle })}
                    className={`px-1.5 py-0.5 text-[9px] rounded-md font-cad-mono tabular-nums transition-colors cursor-pointer ${
                      rotation.y === angle
                        ? 'bg-emerald-700 text-white font-bold shadow-sm'
                        : 'glass-pill text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    {angle}°
                  </button>
                ))}
              </div>
            </div>

            {/* Rotate Z */}
            <div className="p-3.5 rounded-2xl glass-card space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-[var(--ink-secondary)]">Tilt Z (φ to VP)</span>
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    aria-label="Tilt Z angle in degrees"
                    min={0}
                    max={360}
                    value={rotation.z}
                    onChange={(e) => handleNumericRot('z', e.target.value)}
                    className="w-14 px-1.5 py-0.5 text-right text-xs font-bold glass-input rounded-lg tabular-nums font-cad-mono"
                  />
                  <span className="text-[10px] text-[var(--ink-muted)]">°</span>
                </div>
              </div>
              <input
                type="range"
                aria-label="Tilt Z angle slider"
                min="0"
                max="360"
                step="1"
                value={rotation.z}
                onChange={(e) => onUpdateRotation({ ...rotation, z: Number(e.target.value) })}
                className="w-full cad-range"
              />
              <div className="flex gap-1 flex-wrap pt-1">
                {SNAP_ANGLES.map((angle) => (
                  <button
                    key={angle}
                    type="button"
                    onClick={() => onUpdateRotation({ ...rotation, z: angle })}
                    className={`px-1.5 py-0.5 text-[9px] rounded-md font-cad-mono tabular-nums transition-colors cursor-pointer ${
                      rotation.z === angle
                        ? 'bg-sky-700 text-white font-bold shadow-sm'
                        : 'glass-pill text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    {angle}°
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: ADVANCED GRAPHICS & PEDAGOGY TOGGLES */}
        {activeTab === 'display' && (
          <div className="space-y-4">
            <div className="text-[11px] font-semibold text-slate-500 dark:text-[#9b99b8] uppercase tracking-wider">
              Drafting & Render Styles
            </div>

            {/* 3D Material / Shading Style (`S8-01`) */}
            <div className="p-3.5 rounded-2xl glass-card space-y-2">
              <div className="text-xs font-bold text-slate-900 dark:text-[#f3f2fa]">
                3D CAD Material Finish
              </div>
              <div className="grid grid-cols-2 gap-1.5 pt-1">
                {ACADEMIC_STYLE_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    data-testid={`academic-style-${preset.id}`}
                    aria-pressed={displayOptions.renderStyle === preset.id}
                    title={preset.shortDesc}
                    onClick={() =>
                      onUpdateDisplayOptions({ ...displayOptions, renderStyle: preset.id })
                    }
                    className={`py-1.5 px-2 rounded-xl border text-[10px] font-bold transition-all cursor-pointer ${
                      displayOptions.renderStyle === preset.id
                        ? 'glass-pill-active shadow-sm'
                        : 'glass-pill opacity-75 hover:opacity-100'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Transfer Method: 45° Miter vs Compass Arcs */}
            <div className="p-3.5 rounded-2xl glass-card space-y-2">
              <div className="text-xs font-bold text-slate-900 dark:text-[#f3f2fa]">
                Quadrant 4 Depth Transfer
              </div>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  onClick={() =>
                    onUpdateDisplayOptions({ ...displayOptions, transferMethod: 'miter' })
                  }
                  className={`py-1.5 px-2 rounded-xl border text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    displayOptions.transferMethod === 'miter'
                      ? 'glass-pill-active font-semibold'
                      : 'glass-pill opacity-75 hover:opacity-100'
                  }`}
                >
                  <span>45° Miter Line</span>
                </button>
                <button
                  onClick={() =>
                    onUpdateDisplayOptions({ ...displayOptions, transferMethod: 'compass' })
                  }
                  className={`py-1.5 px-2 rounded-xl border text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    displayOptions.transferMethod === 'compass'
                      ? 'glass-pill-active font-semibold'
                      : 'glass-pill opacity-75 hover:opacity-100'
                  }`}
                >
                  <Compass className="w-3.5 h-3.5" />
                  <span>Compass Arcs</span>
                </button>
              </div>
            </div>

            {/* Hidden Lines (Dashed) */}
            <div className="p-3.5 rounded-2xl glass-card flex items-center justify-between">
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-[#f3f2fa]">
                  Hidden Lines (Dashed)
                </div>
                <div className="text-[10px] text-slate-500 dark:text-[#9b99b8] mt-0.5">
                  Renders occluded edges behind solid faces
                </div>
              </div>
              <input
                type="checkbox"
                aria-label="Toggle Hidden Lines (Dashed)"
                checked={displayOptions.showHiddenLines}
                onChange={(e) =>
                  onUpdateDisplayOptions({
                    ...displayOptions,
                    showHiddenLines: e.target.checked,
                  })
                }
                className="w-4 h-4 accent-amber-500 cursor-pointer"
              />
            </div>

            {/* Dimension Callout Lines */}
            <div className="p-3.5 rounded-2xl glass-card flex items-center justify-between">
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-[#f3f2fa]">
                  Dimension Lines (L, W, H)
                </div>
                <div className="text-[10px] text-slate-500 dark:text-[#9b99b8] mt-0.5">
                  Aligned dimension arrows & text
                </div>
              </div>
              <input
                type="checkbox"
                aria-label="Toggle Dimension Lines (L, W, H)"
                checked={displayOptions.showDimensions}
                onChange={(e) =>
                  onUpdateDisplayOptions({
                    ...displayOptions,
                    showDimensions: e.target.checked,
                  })
                }
                className="w-4 h-4 accent-zinc-800 dark:accent-white cursor-pointer"
              />
            </div>

            {/* Observer Sight Arrows */}
            <div className="p-3.5 rounded-2xl glass-card flex items-center justify-between">
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-[#f3f2fa]">
                  Observer Sight Arrows
                </div>
                <div className="text-[10px] text-slate-500 dark:text-[#9b99b8] mt-0.5">
                  Visual sight-rays pointing to FV, TV, LHSV
                </div>
              </div>
              <input
                type="checkbox"
                aria-label="Toggle Observer Sight Arrows"
                checked={displayOptions.showSightArrows}
                onChange={(e) =>
                  onUpdateDisplayOptions({
                    ...displayOptions,
                    showSightArrows: e.target.checked,
                  })
                }
                className="w-4 h-4 accent-zinc-800 dark:accent-white cursor-pointer"
              />
            </div>

            {/* Center Lines */}
            <div className="p-3.5 rounded-2xl glass-card flex items-center justify-between">
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-[#f3f2fa]">
                  Axis & Center Lines
                </div>
                <div className="text-[10px] text-slate-500 dark:text-[#9b99b8] mt-0.5">
                  Dash-dot symmetry & center axes
                </div>
              </div>
              <input
                type="checkbox"
                aria-label="Toggle Axis & Center Lines"
                checked={displayOptions.showCenterLines}
                onChange={(e) =>
                  onUpdateDisplayOptions({
                    ...displayOptions,
                    showCenterLines: e.target.checked,
                  })
                }
                className="w-4 h-4 accent-zinc-800 dark:accent-white cursor-pointer"
              />
            </div>

            {/* Shaded 2D Orthographic Faces (`S8-03`) */}
            <div className="p-3.5 rounded-2xl glass-card flex items-center justify-between">
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-[#f3f2fa]">
                  Shaded 2D Faces (Lambert)
                </div>
                <div className="text-[10px] text-slate-500 dark:text-[#9b99b8] mt-0.5">
                  Soft normal-based face shading behind edges (DXF stays line-only)
                </div>
              </div>
              <input
                type="checkbox"
                data-testid="toggle-shaded-2d"
                aria-label="Toggle Shaded 2D Faces (Lambert)"
                checked={Boolean(displayOptions.showShaded2DViews)}
                onChange={(e) =>
                  onUpdateDisplayOptions({
                    ...displayOptions,
                    showShaded2DViews: e.target.checked,
                  })
                }
                className="w-4 h-4 accent-sky-600 cursor-pointer"
              />
            </div>

            {/* Alignment / Projector Lines */}
            <div className="p-3.5 rounded-2xl glass-card flex items-center justify-between">
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-[#f3f2fa]">
                  Alignment Projectors
                </div>
                <div className="text-[10px] text-slate-500 dark:text-[#9b99b8] mt-0.5">
                  Faint rays connecting FV, TV, and LHSV
                </div>
              </div>
              <input
                type="checkbox"
                aria-label="Toggle Alignment Projectors"
                checked={displayOptions.showProjectors}
                onChange={(e) =>
                  onUpdateDisplayOptions({
                    ...displayOptions,
                    showProjectors: e.target.checked,
                  })
                }
                className="w-4 h-4 accent-zinc-800 dark:accent-white cursor-pointer"
              />
            </div>

            {/* Side View Mode Toggle (LHSV vs RHSV for Module 5) */}
            <div className="p-3.5 rounded-2xl glass-card space-y-2">
              <div className="text-xs font-bold text-slate-900 dark:text-[#f3f2fa]">
                Side View Projection (Module 5)
              </div>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  onClick={() =>
                    onUpdateDisplayOptions({ ...displayOptions, sideViewMode: 'left' })
                  }
                  className={`p-2 rounded-xl border text-xs flex items-center justify-center transition-all cursor-pointer ${
                    displayOptions.sideViewMode === 'left'
                      ? 'glass-pill-active font-semibold'
                      : 'glass-pill text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  LHSV (Q10)
                </button>
                <button
                  onClick={() =>
                    onUpdateDisplayOptions({ ...displayOptions, sideViewMode: 'right' })
                  }
                  className={`p-2 rounded-xl border text-xs flex items-center justify-center transition-all cursor-pointer ${
                    displayOptions.sideViewMode === 'right'
                      ? 'glass-pill-active font-semibold'
                      : 'glass-pill text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  RHSV (Q9)
                </button>
              </div>
            </div>

            {/* Theme Toggle Button Card */}
            <div className="p-3.5 rounded-2xl glass-card space-y-2">
              <div className="text-xs font-bold text-slate-900 dark:text-[#f3f2fa]">
                Visual Drafting Theme
              </div>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  onClick={() => theme !== 'blueprint' && onToggleTheme()}
                  className={`p-2 rounded-xl border text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    isDark
                      ? 'glass-pill-active font-semibold'
                      : 'glass-pill opacity-75 hover:opacity-100'
                  }`}
                >
                  <Moon className="w-3.5 h-3.5" />
                  <span>Dark Glass</span>
                </button>

                <button
                  onClick={() => theme !== 'paper' && onToggleTheme()}
                  className={`p-2 rounded-xl border text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    !isDark
                      ? 'glass-pill-active font-semibold'
                      : 'glass-pill opacity-75 hover:opacity-100'
                  }`}
                >
                  <Sun className="w-3.5 h-3.5" />
                  <span>Light Glass</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Footer Info Box */}
      <div className="p-3 border-t border-black/10 dark:border-white/10 text-[10px] opacity-65 flex items-center justify-between shrink-0">
        <span className="flex items-center gap-1">
          <Info className="w-3.5 h-3.5 text-[#0d0d10] dark:text-white" />
          <span>1st / 3rd-Angle CAD</span>
        </span>
        <span className="font-cad-mono">VectorDesk {APP_VERSION_TAG}</span>
      </div>
    </aside>
  );
};
