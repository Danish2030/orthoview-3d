import { UnitSystem } from '../types/pro';

/**
 * Format linear dimensions in mm to either metric (m / mm) or imperial (ft-in).
 * Handles negative values and guards against NaN/Infinity.
 */
export function formatLength(mm: number, unit: UnitSystem): string {
  const safeMm = Number.isFinite(mm) ? mm : 0;
  const sign = safeMm < 0 ? '-' : '';
  const absMm = Math.abs(safeMm);

  if (unit === 'imperial') {
    const totalInches = absMm / 25.4;
    let feet = Math.floor(totalInches / 12);
    let inches = Math.round(totalInches % 12);
    if (inches === 12) {
      feet += 1;
      inches = 0;
    }
    return `${sign}${feet}'-${inches}"`;
  }

  if (absMm >= 1000) {
    return `${sign}${(absMm / 1000).toFixed(2)} m`;
  }
  return `${sign}${Math.round(absMm)} mm`;
}

/**
 * Format elevation/level mark with +/- sign cleanly in both Metric and Imperial
 */
export function formatElevation(mmAboveDatum: number, unit: UnitSystem): string {
  const safe = Number.isFinite(mmAboveDatum) ? mmAboveDatum : 0;
  if (Math.abs(safe) < 0.5) {
    return unit === 'imperial' ? `±0'-0"` : '±0.00 m';
  }
  const prefix = safe > 0 ? '+' : '-';
  const absVal = Math.abs(safe);
  if (unit === 'imperial') {
    return `${prefix}${formatLength(absVal, 'imperial')}`;
  }
  return `${prefix}${(absVal / 1000).toFixed(2)} m`;
}

/**
 * Format floor or wall surface area in m² or sq.ft (always rounded to 2 decimal places for display/export)
 */
export function formatArea(sqM: number, unit: UnitSystem): string {
  const safeSqM = Number.isFinite(sqM) ? Math.max(0, sqM) : 0;
  if (unit === 'imperial') {
    const sqFt = safeSqM * 10.7639104;
    return `${sqFt.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} sq.ft`;
  }
  return `${safeSqM.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m²`;
}

/**
 * Format structural concrete/excavation volume in m³ or cu.ft
 */
export function formatVolume(cuM: number, unit: UnitSystem): string {
  const safeCuM = Number.isFinite(cuM) ? Math.max(0, cuM) : 0;
  if (unit === 'imperial') {
    const cuFt = safeCuM * 35.3146667;
    return `${cuFt.toLocaleString('en-US', { maximumFractionDigits: 0 })} cu.ft`;
  }
  return `${safeCuM.toFixed(1)} m³`;
}

/**
 * Format site/plot area into standard civil units including traditional Cents (1 cent = 40.468564 m²).
 * All formatted areas use 2 decimal places while preserving full internal floating-point precision.
 */
export function formatPlotArea(
  sqM: number,
  unit: UnitSystem
): {
  primary: string;
  secondary: string;
  cents: string;
} {
  const safeSqM = Number.isFinite(sqM) ? Math.max(0, sqM) : 0;
  const sqFt = safeSqM * 10.7639104;
  const centsVal = safeSqM / 40.468564;

  const metricText = `${safeSqM.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m²`;
  const imperialText = `${sqFt.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} sq.ft`;
  const cents = `${centsVal.toFixed(2)} Cents`;

  if (unit === 'imperial') {
    return {
      primary: imperialText,
      secondary: metricText,
      cents,
    };
  }

  return {
    primary: metricText,
    secondary: imperialText,
    cents,
  };
}

/**
 * Convert mm to numeric representation in the current unit system (meters or feet)
 */
export function toNumericUnit(mm: number, unit: UnitSystem): number {
  const safeMm = Number.isFinite(mm) ? mm : 0;
  return unit === 'imperial' ? safeMm / 304.8 : safeMm / 1000;
}

/**
 * Unit symbol label for display
 */
export function getUnitLabel(unit: UnitSystem): string {
  return unit === 'imperial' ? 'ft' : 'm';
}
