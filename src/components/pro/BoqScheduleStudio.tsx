import {
  computeBoqTakeoff,
  computeProjectJoinerySchedule,
  printGfcSheet,
  buildGfcSheetSvg,
} from '../../utils/proExport';
import { exportBoqAsCsvAsync } from '../../utils/exportWorkerClient';
import { escapeXml } from '../../core/svgPrimitives';
import React, { useId, useState, useMemo } from 'react';
import { Download, Printer, Sliders, X } from 'lucide-react';
import { BoqSettings, CadLayerId, ProProjectState } from '../../types/pro';
import { ThemeMode } from '../../types';
import { AccentId } from '../../utils/accentTheme';
import { formatArea, formatLength, formatVolume } from '../../utils/proUnits';
import { computeBuildingMetrics } from '../../utils/proMetrics';
import { FormulaTooltip } from './FormulaTooltip';

interface BoqScheduleStudioProps {
  project: ProProjectState;
  onUpdateProject: (next: ProProjectState) => void;
  theme: ThemeMode;
  accentId: AccentId;
  activeLayers: CadLayerId[];
}

export const BoqScheduleStudio: React.FC<BoqScheduleStudioProps> = ({
  project,
  onUpdateProject,
  theme,
}) => {
  const isDark = theme === 'blueprint';
  const settings = project.boqSettings;
  const [activeTab, setActiveTab] = useState<'boq' | 'joinery' | 'finishes'>('boq');
  const [isInspectorOpen, setIsInspectorOpen] = useState(false);
  const [isExportingCsv, setIsExportingCsv] = useState(false);
  const steelRateId = useId();

  const handleUpdateSettings = (updated: BoqSettings) => {
    onUpdateProject({ ...project, boqSettings: updated });
  };

  // Automated Construction Quantity Takeoff Calculations (Single source of truth)
  const metrics = useMemo(() => computeBuildingMetrics(project), [project]);
  const takeoff = useMemo(() => computeBoqTakeoff(project), [project]);

  // Unit-converted BOQ display rows for seamless Metric / Imperial presentation
  const displayRows = useMemo(() => {
    const isImp = project.unitSystem === 'imperial';
    return takeoff.rows.map((row) => {
      if (!isImp) return row;
      if (row.unit === 'm³') {
        const qty = row.qty * 35.3147;
        const rate = Math.round(row.rate / 35.3147);
        return { ...row, unit: 'cu.ft', qty, rate };
      }
      if (row.unit === 'm²') {
        const qty = row.qty * 10.7639104;
        const rate = Math.round(row.rate / 10.7639104);
        return { ...row, unit: 'sq.ft', qty, rate };
      }
      if (row.unit === 'Kg') {
        const qty = row.qty * 2.20462;
        const rate = Math.round(row.rate / 2.20462);
        return { ...row, unit: 'lbs', qty, rate };
      }
      return row;
    });
  }, [takeoff.rows, project.unitSystem]);

  // Joinery list derived from canonical deduplicated floor-plan geometry across active floors
  const joineryList = useMemo(() => {
    return computeProjectJoinerySchedule(project).map((item) => ({
      tag: item.tag,
      width: item.widthMm,
      height: item.heightMm,
      sill: item.sillMm,
      count: item.count,
      desc: item.desc,
    }));
  }, [project]);

  const formatRowQty = (qty: number, unit: string) =>
    unit === 'm²' || unit === 'sq.ft'
      ? qty.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
      : qty.toLocaleString('en-IN', { maximumFractionDigits: 1 });

  const handlePrintSheet = () => {
    const rowH = 9;
    const boqSvgRows = displayRows
      .map((row, idx) => {
        const y = 32 + idx * rowH;
        const fill = idx % 2 === 0 ? '#f8fafc' : '#ffffff';
        return `
          <rect x="6" y="${y}" width="218" height="${rowH}" fill="${fill}" stroke="#cbd5e1" stroke-width="0.25" />
          <text x="10" y="${y + 5.8}" font-size="3" font-weight="700" fill="#334155">${escapeXml(row.itemNo)}</text>
          <text x="24" y="${y + 5.8}" font-size="2.9" fill="#0f172a">${escapeXml(row.desc.slice(0, 48))}</text>
          <text x="132" y="${y + 5.8}" font-size="2.9" text-anchor="middle" fill="#475569">${escapeXml(row.unit)}</text>
          <text x="158" y="${y + 5.8}" font-size="3" font-weight="600" text-anchor="end" fill="#0f172a">${formatRowQty(row.qty, row.unit)}</text>
          <text x="184" y="${y + 5.8}" font-size="2.9" text-anchor="end" fill="#475569">${row.rate}</text>
          <text x="220" y="${y + 5.8}" font-size="3" font-weight="700" text-anchor="end" fill="#0f172a">${row.amount.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</text>
        `;
      })
      .join('');

    const totalY = 32 + takeoff.rows.length * rowH;
    const joineryRowsSvg = joineryList
      .slice(0, 10)
      .map((j, idx) => {
        const y = 32 + idx * rowH;
        const fill = idx % 2 === 0 ? '#f8fafc' : '#ffffff';
        return `
          <rect x="232" y="${y}" width="102" height="${rowH}" fill="${fill}" stroke="#cbd5e1" stroke-width="0.25" />
          <text x="236" y="${y + 5.8}" font-size="3" font-weight="700" fill="#0284c7">${escapeXml(j.tag)}</text>
          <text x="252" y="${y + 5.8}" font-size="2.9" fill="#0f172a">${escapeXml(formatLength(j.width, project.unitSystem))} x ${escapeXml(formatLength(j.height, project.unitSystem))}</text>
          <text x="308" y="${y + 5.8}" font-size="2.9" text-anchor="middle" fill="#475569">${j.sill > 0 ? escapeXml(formatLength(j.sill, project.unitSystem)) : 'FFL'}</text>
          <text x="330" y="${y + 5.8}" font-size="3" font-weight="700" text-anchor="end" fill="#0f172a">${j.count}</text>
        `;
      })
      .join('');

    const tableSvg = `
      <svg viewBox="0 0 340 175" width="100%" height="100%">
        <text x="6" y="10" font-size="4.8" font-weight="800" fill="#0f172a">DETAILED BILL OF QUANTITIES &amp; JOINERY SCHEDULE</text>
        <text x="6" y="16" font-size="3.2" fill="#475569">Gross Area: ${escapeXml(formatArea(takeoff.totalFloorAreaSqM, project.unitSystem))}  |  Concrete: ${escapeXml(formatVolume(takeoff.totalConcreteCuM, project.unitSystem))}  |  Fe500 Steel: ${(takeoff.totalSteelKg / 1000).toFixed(2)} MT  |  Masonry: ${takeoff.brickCount} nos.</text>

        <rect x="6" y="23" width="218" height="9" fill="#0f172a" />
        <text x="10" y="29" font-size="2.8" font-weight="700" fill="#ffffff">ITEM</text>
        <text x="24" y="29" font-size="2.8" font-weight="700" fill="#ffffff">WORK DESCRIPTION</text>
        <text x="132" y="29" font-size="2.8" font-weight="700" text-anchor="middle" fill="#ffffff">UNIT</text>
        <text x="158" y="29" font-size="2.8" font-weight="700" text-anchor="end" fill="#ffffff">QTY</text>
        <text x="184" y="29" font-size="2.8" font-weight="700" text-anchor="end" fill="#ffffff">RATE</text>
        <text x="220" y="29" font-size="2.8" font-weight="700" text-anchor="end" fill="#ffffff">AMOUNT (INR)</text>
        ${boqSvgRows}
        <rect x="6" y="${totalY}" width="218" height="10" fill="#e2e8f0" stroke="#0f172a" stroke-width="0.35" />
        <text x="184" y="${totalY + 6.5}" font-size="3.1" font-weight="800" text-anchor="end" fill="#0f172a">GRAND TOTAL (EXCL. TAX):</text>
        <text x="220" y="${totalY + 6.5}" font-size="3.3" font-weight="800" text-anchor="end" fill="#0284c7">INR ${takeoff.grandTotal.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</text>

        <rect x="232" y="23" width="102" height="9" fill="#0f172a" />
        <text x="236" y="29" font-size="2.8" font-weight="700" fill="#ffffff">TAG</text>
        <text x="252" y="29" font-size="2.8" font-weight="700" fill="#ffffff">SIZE (W x H)</text>
        <text x="308" y="29" font-size="2.8" font-weight="700" text-anchor="middle" fill="#ffffff">SILL</text>
        <text x="330" y="29" font-size="2.8" font-weight="700" text-anchor="end" fill="#ffffff">NOS</text>
        ${joineryRowsSvg}
      </svg>
    `;
    const fullSvg = buildGfcSheetSvg(project, tableSvg, 'BILL OF QUANTITIES & JOINERY SCHEDULE');
    printGfcSheet(fullSvg);
  };

  return (
    <div className="w-full h-full min-h-0 flex flex-col lg:flex-row overflow-hidden relative">
      {/* Center Stage: Tables & Schedules */}
      <div className="flex-1 min-w-0 min-h-0 flex flex-col h-full overflow-hidden relative">
        {/* Top Header Actions */}
        <div className="px-3 sm:px-4 py-3 border-b border-current/10 flex flex-wrap items-center justify-between gap-2.5 bg-current/[0.02] shrink-0">
          {/* Tab Switcher */}
          <div className="p-1 rounded-full glass-pill flex items-center gap-1 text-[11px] font-semibold overflow-x-auto scrollbar-none max-w-full">
            <button
              onClick={() => setActiveTab('boq')}
              className={`px-3 py-1 rounded-full transition-all cursor-pointer shrink-0 ${
                activeTab === 'boq' ? 'glass-pill-active' : 'opacity-65 hover:opacity-100'
              }`}
            >
              Takeoff &amp; BOQ
            </button>
            <button
              onClick={() => setActiveTab('joinery')}
              className={`px-3 py-1 rounded-full transition-all cursor-pointer shrink-0 ${
                activeTab === 'joinery' ? 'glass-pill-active' : 'opacity-65 hover:opacity-100'
              }`}
            >
              Joinery ({joineryList.length})
            </button>
            <button
              onClick={() => setActiveTab('finishes')}
              className={`px-3 py-1 rounded-full transition-all cursor-pointer shrink-0 ${
                activeTab === 'finishes' ? 'glass-pill-active' : 'opacity-65 hover:opacity-100'
              }`}
            >
              Finish Schedule
            </button>
          </div>

          {/* Export Action Buttons */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={isExportingCsv}
              onClick={async () => {
                setIsExportingCsv(true);
                try {
                  await exportBoqAsCsvAsync(project, takeoff.rows);
                } finally {
                  setIsExportingCsv(false);
                }
              }}
              className="px-3 py-1.5 rounded-full glass-pill text-xs font-semibold flex items-center gap-1.5 hover:text-[var(--accent-ink)] cursor-pointer disabled:opacity-60 vd-focus-ring"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="sm:hidden sr-only">
                {isExportingCsv ? 'Generating...' : 'Export CSV'}
              </span>
              <span className="hidden sm:inline">
                {isExportingCsv ? 'Generating...' : 'Export CSV'}
              </span>
            </button>
            <button
              onClick={handlePrintSheet}
              className="px-3 py-1.5 rounded-full glass-pill-active text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Sheet</span>
            </button>
            <button
              type="button"
              onClick={() => setIsInspectorOpen(true)}
              className="lg:hidden px-3 py-1.5 rounded-full glass-pill text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>Rates</span>
            </button>
          </div>
        </div>

        {/* Content Table Container */}
        <div
          role="note"
          className="px-3 sm:px-4 py-1.5 border-b border-amber-500/20 bg-amber-500/[0.06] text-[11px] font-medium text-amber-800 dark:text-amber-300 shrink-0"
        >
          Estimate only. Verify against local rules and a qualified professional.
        </div>

        <div className="flex-1 min-h-0 overflow-auto p-4 sm:p-6 custom-scrollbar">
          {/* TAB 1: BOQ TABLE */}
          {activeTab === 'boq' && (
            <div className="max-w-4xl mx-auto space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold tracking-tight">
                    Bill of Quantities (Material Estimate)
                  </h3>
                  <p className="text-xs opacity-60">
                    Computed live from active architectural &amp; structural model
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] opacity-80">
                    <span className="inline-flex items-center gap-1">
                      Net clear floor area:{' '}
                      <strong className="font-cad-mono tabular-nums">
                        {formatArea(metrics.totalNetClearFloorAreaSqM, project.unitSystem)}
                      </strong>
                      <FormulaTooltip
                        metric="Net clear floor area"
                        formula="Built-Up Area minus exterior wall footprint, internal partition footprint, and upper-floor voids (tiles and ceiling plaster basis)."
                      />
                    </span>
                    <span className="inline-flex items-center gap-1">
                      RERA-style carpet area (clear area + internal partition footprint):{' '}
                      <strong className="font-cad-mono tabular-nums">
                        {formatArea(metrics.totalReraCarpetAreaSqM, project.unitSystem)}
                      </strong>
                      <FormulaTooltip
                        metric="RERA-style carpet area"
                        formula="Net clear floor area + internal partition wall footprint (= Built-Up Area minus exterior walls). Estimate for non-apartment buildings."
                      />
                      <span className="opacity-65">(Estimate for non-apartment buildings)</span>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      Built-up area:{' '}
                      <strong className="font-cad-mono tabular-nums">
                        {formatArea(metrics.totalBuiltUpAreaSqM, project.unitSystem)}
                      </strong>
                      <FormulaTooltip
                        metric="Built-up area"
                        formula="Sum across floors of rectilinear room-union Shoelace areas minus upper-floor stair/lift voids."
                      />
                    </span>
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-[11px] opacity-60 block">Estimated Budget</span>
                  <span className="text-lg font-bold font-cad-mono tabular-nums text-[var(--accent-hex)]">
                    ₹{takeoff.grandTotal.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                  </span>
                </div>
              </div>

              {/* Visual Cost & Material Breakdown Graphic */}
              <div className="p-4 rounded-2xl border border-current/15 glass-card space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold uppercase tracking-wider opacity-70">
                    Cost Distribution Breakdown
                  </span>
                  <span className="font-cad-mono opacity-65 tabular-nums">
                    {takeoff.rows.length} Work Packages
                  </span>
                </div>

                {/* Stacked Proportional Cost Bar */}
                <div className="w-full h-4 rounded-full overflow-hidden flex bg-current/10">
                  {takeoff.rows.map((row, idx) => {
                    const pct =
                      takeoff.grandTotal > 0 ? (row.amount / takeoff.grandTotal) * 100 : 0;
                    const palette = [
                      '#38bdf8',
                      '#ef4444',
                      '#f59e0b',
                      '#10b981',
                      '#a855f7',
                      '#ec4899',
                    ];
                    return (
                      <div
                        key={`bar-${row.itemNo}`}
                        style={{ width: `${pct}%`, backgroundColor: palette[idx % palette.length] }}
                        title={`${row.desc.slice(0, 32)}: ${pct.toFixed(1)}%`}
                        className="h-full transition-all duration-300"
                      />
                    );
                  })}
                </div>

                {/* Legend Pills with Percentages */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]">
                  {takeoff.rows.map((row, idx) => {
                    const pct =
                      takeoff.grandTotal > 0 ? (row.amount / takeoff.grandTotal) * 100 : 0;
                    const palette = [
                      '#38bdf8',
                      '#ef4444',
                      '#f59e0b',
                      '#10b981',
                      '#a855f7',
                      '#ec4899',
                    ];
                    const shortName = row.desc.split(' ')[0] + ' ' + (row.desc.split(' ')[1] || '');
                    return (
                      <div
                        key={`leg-${row.itemNo}`}
                        className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-current/[0.03] border border-current/10"
                      >
                        <span className="flex items-center gap-1.5 truncate">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: palette[idx % palette.length] }}
                          />
                          <span className="truncate font-medium">{shortName}</span>
                        </span>
                        <span className="font-cad-mono font-bold tabular-nums">
                          {pct.toFixed(0)}%
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div
                tabIndex={0}
                role="region"
                aria-label="Bill of Quantities cost takeoff table"
                className="rounded-2xl border border-current/15 overflow-x-auto vd-focus-ring"
              >
                <table className="w-full text-left text-xs min-w-[600px]">
                  <thead
                    className={`sticky top-0 z-10 backdrop-blur-sm ${isDark ? 'bg-zinc-900/95' : 'bg-slate-100/95'}`}
                  >
                    <tr className="border-b border-current/10 text-[11px] font-bold text-slate-600 dark:text-zinc-400 uppercase">
                      <th className="p-3 w-16">Item</th>
                      <th className="p-3">Description of Work</th>
                      <th className="p-3 w-20 text-center">Unit</th>
                      <th className="p-3 w-24 text-right">Quantity</th>
                      <th className="p-3 w-28 text-right">Rate (₹)</th>
                      <th className="p-3 w-32 text-right">Amount (₹)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-current/10">
                    {displayRows.map((row, idx) => (
                      <tr
                        key={row.itemNo}
                        className={`hover:bg-current/[0.04] transition-colors ${idx % 2 === 1 ? 'bg-current/[0.015]' : ''}`}
                      >
                        <td className="p-3 font-cad-mono font-bold opacity-60">{row.itemNo}</td>
                        <td className="p-3 font-medium leading-relaxed">{row.desc}</td>
                        <td className="p-3 text-center opacity-75">{row.unit}</td>
                        <td className="p-3 text-right font-cad-mono font-bold tabular-nums">
                          {formatRowQty(row.qty, row.unit)}
                        </td>
                        <td className="p-3 text-right font-cad-mono opacity-80 tabular-nums">
                          ₹{row.rate}
                        </td>
                        <td className="p-3 text-right font-cad-mono font-bold tabular-nums">
                          ₹{row.amount.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                        </td>
                      </tr>
                    ))}
                    <tr className={isDark ? 'bg-zinc-900/60 font-bold' : 'bg-slate-100 font-bold'}>
                      <td
                        colSpan={5}
                        className="p-3 text-right uppercase tracking-wider text-[11px]"
                      >
                        Grand Total (Excluding Taxes):
                      </td>
                      <td className="p-3 text-right font-cad-mono text-sm text-[var(--accent-hex)] tabular-nums">
                        ₹{takeoff.grandTotal.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Concrete Breakdown & Structural Estimation Heuristics */}
              <div className="p-4 rounded-2xl border border-current/15 glass-card space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold uppercase tracking-wider opacity-75">
                    Concrete Breakdown &amp; Structural Heuristics
                  </span>
                  <span className="font-cad-mono font-bold text-[var(--accent-hex)] tabular-nums">
                    Total: {formatVolume(takeoff.totalConcreteCuM, project.unitSystem)}
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]">
                  {[
                    {
                      label: 'Footings',
                      val: takeoff.concreteBreakdown.footingsCuM,
                      formula:
                        'Sum across columns of (footingWidth × footingLength × uniform pad depth: 350 mm 1F or 450 mm >= 2F).',
                    },
                    {
                      label: 'Columns (w/ pedestal)',
                      val: takeoff.concreteBreakdown.columnsCuM,
                      formula:
                        'Sum across columns of (width × depth × columnHeight), where columnHeight = 1.50 m pedestal + plinth + numFloors × (clearHeight + slabThickness).',
                    },
                    {
                      label: 'Plinth Beams',
                      val: takeoff.concreteBreakdown.plinthBeamsCuM,
                      formula:
                        'If plinth beam enabled: grid beam run length × beamWidth × beamDepth (0 when disabled).',
                    },
                    {
                      label: 'Floor/Roof Beams',
                      val: takeoff.concreteBreakdown.floorBeamsCuM,
                      formula:
                        'Grid beam run length × beamWidth × max(0, beamDepth - slabThickness) × numFloors.',
                    },
                    {
                      label: 'Slabs',
                      val: takeoff.concreteBreakdown.slabsCuM,
                      formula:
                        'Sum of resolved per-floor union built-up areas (minus upper stair/lift voids) × slabThickness.',
                    },
                    {
                      label: 'Staircase',
                      val: takeoff.concreteBreakdown.stairsCuM,
                      formula:
                        'flightWidth × 4.20 m fixed run × (waistSlab + 0.08 m step allowance) × max(0, numFloors - 1).',
                    },
                  ].map((part) => (
                    <div
                      key={part.label}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-current/[0.03] border border-current/10"
                    >
                      <span className="opacity-75 inline-flex items-center gap-1 min-w-0">
                        <span className="truncate">{part.label}</span>
                        <FormulaTooltip metric={`${part.label} concrete`} formula={part.formula} />
                      </span>
                      <span className="font-cad-mono font-bold tabular-nums shrink-0">
                        {formatVolume(part.val, project.unitSystem)}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="pt-1 border-t border-current/10 space-y-1 text-[11px] opacity-75">
                  <div className="font-semibold opacity-90">Heuristic Assumptions (BOQ Notes):</div>
                  <ul className="list-disc pl-4 space-y-0.5 leading-snug">
                    {takeoff.concreteHeuristics.map((note) => (
                      <li
                        key={note}
                        className={
                          note.startsWith('Warning')
                            ? 'text-amber-700 dark:text-amber-300 font-medium'
                            : undefined
                        }
                      >
                        {note}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: JOINERY SCHEDULE */}
          {activeTab === 'joinery' && (
            <div className="max-w-4xl mx-auto space-y-4">
              <div>
                <h3 className="text-base font-bold tracking-tight">
                  Door &amp; Window Joinery Schedule
                </h3>
                <p className="text-xs opacity-60">
                  Architectural opening dimensions, sill heights, and material specs
                </p>
              </div>

              <div
                tabIndex={0}
                role="region"
                aria-label="Door and window joinery schedule table"
                className="rounded-2xl border border-current/15 overflow-x-auto vd-focus-ring"
              >
                <table className="w-full text-left text-xs min-w-[540px]">
                  <thead
                    className={`sticky top-0 z-10 backdrop-blur-sm ${isDark ? 'bg-zinc-900/95' : 'bg-slate-100/95'}`}
                  >
                    <tr className="border-b border-current/10 text-[11px] font-bold text-slate-600 dark:text-zinc-400 uppercase">
                      <th className="p-3 w-16">Tag</th>
                      <th className="p-3 w-36">Width × Height</th>
                      <th className="p-3 w-28 text-center">Sill Level</th>
                      <th className="p-3 w-20 text-center">Count</th>
                      <th className="p-3">Specification &amp; Hardware</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-current/10">
                    {joineryList.map((j, idx) => (
                      <tr
                        key={j.tag}
                        className={`hover:bg-current/[0.04] transition-colors ${idx % 2 === 1 ? 'bg-current/[0.015]' : ''}`}
                      >
                        <td className="p-3 font-cad-mono font-bold text-[var(--accent-hex)]">
                          {j.tag}
                        </td>
                        <td className="p-3 font-cad-mono font-medium tabular-nums">
                          {formatLength(j.width, project.unitSystem)} ×{' '}
                          {formatLength(j.height, project.unitSystem)}
                        </td>
                        <td className="p-3 text-center font-cad-mono opacity-75 tabular-nums">
                          {j.sill > 0
                            ? `+${formatLength(j.sill, project.unitSystem)}`
                            : 'Floor Level (0)'}
                        </td>
                        <td className="p-3 text-center font-bold font-cad-mono tabular-nums">
                          {j.count} nos.
                        </td>
                        <td className="p-3 opacity-80 leading-relaxed">{j.desc}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 3: FINISH SCHEDULE */}
          {activeTab === 'finishes' && (
            <div className="max-w-4xl mx-auto space-y-4">
              <div>
                <h3 className="text-base font-bold tracking-tight">Room Finish Schedule</h3>
                <p className="text-xs opacity-60">
                  Flooring, internal wall finishes, and ceiling specifications per room
                </p>
              </div>

              <div
                tabIndex={0}
                role="region"
                aria-label="Room finishes schedule table"
                className="rounded-2xl border border-current/15 overflow-x-auto vd-focus-ring"
              >
                <table className="w-full text-left text-xs min-w-[560px]">
                  <thead
                    className={`sticky top-0 z-10 backdrop-blur-sm ${isDark ? 'bg-zinc-900/95' : 'bg-slate-100/95'}`}
                  >
                    <tr className="border-b border-current/10 text-[11px] font-bold text-slate-600 dark:text-zinc-400 uppercase">
                      <th className="p-3">Room Name</th>
                      <th className="p-3 w-32">Carpet Area</th>
                      <th className="p-3">Flooring Spec</th>
                      <th className="p-3">Wall Finish</th>
                      <th className="p-3">Ceiling Finish</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-current/10">
                    {project.rooms.map((r, idx) => {
                      const intW = Math.max(0, r.width - 2 * r.wallExtMm);
                      const intD = Math.max(0, r.depth - 2 * r.wallExtMm);
                      const area = (intW * intD) / 1000000;
                      const tileLabel = `${formatLength(settings.tileSizeMm, project.unitSystem)} × ${formatLength(settings.tileSizeMm, project.unitSystem)}`;
                      return (
                        <tr
                          key={r.id}
                          className={`hover:bg-current/[0.04] transition-colors ${idx % 2 === 1 ? 'bg-current/[0.015]' : ''}`}
                        >
                          <td className="p-3 font-bold">{r.name}</td>
                          <td className="p-3 font-cad-mono text-[var(--accent-hex)] font-bold tabular-nums">
                            {formatArea(area, project.unitSystem)}
                          </td>
                          <td className="p-3 capitalize opacity-85">
                            {r.floorType || 'Vitrified'} tiles ({tileLabel})
                          </td>
                          <td className="p-3 opacity-80">
                            Acrylic emulsion over 2 coats cement putty
                          </td>
                          <td className="p-3 opacity-80">
                            Cornice plaster with premium OBD ceiling paint
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Mobile Inspector Backdrop (< lg) */}
      {isInspectorOpen && (
        <button
          type="button"
          aria-label="Close rate analysis inspector"
          className="fixed inset-0 z-30 bg-black/50 backdrop-blur-xs border-0 p-0 cursor-default lg:hidden"
          onClick={() => setIsInspectorOpen(false)}
        />
      )}

      {/* Right Material Rate & Specs Settings Sidebar */}
      <aside
        className={`${
          isInspectorOpen
            ? 'fixed inset-y-0 right-0 z-40 flex w-80 max-w-[90vw] shadow-2xl'
            : 'hidden lg:flex lg:w-80'
        } border-l border-current/10 glass-panel p-4 flex-col gap-4 overflow-y-auto shrink-0 custom-scrollbar`}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-[var(--accent-hex)]" />
            <span className="font-semibold text-sm">Rate Analysis</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] text-[var(--ink-muted)] font-cad-mono">Estimate Only</span>
            <button
              type="button"
              aria-label="Close rate analysis inspector"
              onClick={() => setIsInspectorOpen(false)}
              className="lg:hidden p-1 rounded-lg hover:bg-current/10 cursor-pointer vd-focus-ring"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Rate Controls */}
        <div className="space-y-4 text-xs">
          <div className="space-y-1">
            <span className="text-[11px] opacity-60 block">Wall Masonry Material</span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleUpdateSettings({ ...settings, brickType: 'clay-brick' })}
                className={`py-1.5 rounded-xl border text-center font-semibold cursor-pointer ${
                  settings.brickType === 'clay-brick'
                    ? 'glass-pill-active border-[var(--accent-hex)]'
                    : 'border-current/15 opacity-60'
                }`}
              >
                Red Clay Bricks
              </button>
              <button
                type="button"
                onClick={() => handleUpdateSettings({ ...settings, brickType: 'aac-block' })}
                className={`py-1.5 rounded-xl border text-center font-semibold cursor-pointer ${
                  settings.brickType === 'aac-block'
                    ? 'glass-pill-active border-[var(--accent-hex)]'
                    : 'border-current/15 opacity-60'
                }`}
              >
                AAC Light Blocks
              </button>
            </div>
          </div>

          <div className="space-y-1">
            <span className="text-[11px] opacity-60 block">Vitrified Tile Dimension</span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleUpdateSettings({ ...settings, tileSizeMm: 600 })}
                className={`py-1.5 rounded-xl border text-center font-semibold cursor-pointer font-cad-mono ${
                  settings.tileSizeMm === 600
                    ? 'glass-pill-active border-[var(--accent-hex)]'
                    : 'border-current/15 opacity-60'
                }`}
              >
                {formatLength(600, project.unitSystem)} × {formatLength(600, project.unitSystem)}
              </button>
              <button
                type="button"
                onClick={() => handleUpdateSettings({ ...settings, tileSizeMm: 800 })}
                className={`py-1.5 rounded-xl border text-center font-semibold cursor-pointer font-cad-mono ${
                  settings.tileSizeMm === 800
                    ? 'glass-pill-active border-[var(--accent-hex)]'
                    : 'border-current/15 opacity-60'
                }`}
              >
                {formatLength(800, project.unitSystem)} × {formatLength(800, project.unitSystem)}
              </button>
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor={steelRateId} className="text-[11px] opacity-60">
              Steel Rate (₹/kg)
            </label>
            <input
              id={steelRateId}
              type="number"
              value={settings.steelRateKg}
              onChange={(e) =>
                handleUpdateSettings({
                  ...settings,
                  steelRateKg: Math.max(20, Number(e.target.value) || 68),
                })
              }
              className="w-full px-3 py-1.5 rounded-xl glass-input font-medium tabular-nums font-cad-mono"
            />
          </div>

          {/* Quick Quantity Metric Cards */}
          <div className="pt-2 border-t border-current/10 space-y-2">
            <span className="font-semibold text-xs text-[var(--accent-hex)]">
              Core Materials Summary
            </span>
            <div className="p-3 rounded-2xl glass-card space-y-1.5 text-[11px]">
              <div className="flex items-center justify-between">
                <span className="opacity-75">Total Concrete Volume:</span>
                <span className="font-cad-mono font-bold tabular-nums">
                  {formatVolume(takeoff.totalConcreteCuM, project.unitSystem)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="opacity-75">TMT Fe500 Reinforcement:</span>
                <span className="font-cad-mono font-bold tabular-nums">
                  {(takeoff.totalSteelKg / 1000).toFixed(2)} MT
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="opacity-75">Wall Masonry Units:</span>
                <span className="font-cad-mono font-bold tabular-nums">
                  {takeoff.brickCount.toLocaleString('en-IN')} units
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="opacity-75">Flooring Tile Count:</span>
                <span className="font-cad-mono font-bold tabular-nums">
                  {takeoff.tileCount} tiles (+10%)
                </span>
              </div>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
};
