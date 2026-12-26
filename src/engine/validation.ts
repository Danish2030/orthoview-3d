import { DEFAULT_PRO_PROJECT, ProProjectState, ProRoom, sanitizeProProject } from '../types/pro';
import { JoineryScheduleItem } from '../utils/floorPlanGeometry';
import {
  BoqTakeoffSummary,
  computeBoqTakeoff,
  computeProjectJoinerySchedule,
} from '../utils/proExport';
import { computeBuildingMetrics, UnifiedBuildingMetrics } from '../utils/proMetrics';

export const PRO_ESTIMATE_DISCLAIMER =
  'Estimate only. Verify against local rules and a qualified professional.';

export interface EngineDiagnostic {
  severity: 'error' | 'warning';
  code: string;
  field: string;
  message: string;
  suggestedFix?: string;
}

export interface ValidationAndMeasurementResult {
  valid: boolean;
  project: ProProjectState;
  metrics: UnifiedBuildingMetrics;
  boq: BoqTakeoffSummary;
  joinery: JoineryScheduleItem[];
  diagnostics: EngineDiagnostic[];
  disclaimer: string;
}

function asRecord(val: unknown): Record<string, unknown> | null {
  return val && typeof val === 'object' && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : null;
}

function checkRoomsArray(
  rawRooms: unknown,
  fieldPrefix: string,
  plotW: number | null,
  plotD: number | null,
  diagnostics: EngineDiagnostic[]
): void {
  if (!Array.isArray(rawRooms) || rawRooms.length === 0) {
    diagnostics.push({
      severity: 'error',
      code: 'NO_ROOMS',
      field: fieldPrefix,
      message: `At least 1 room is required in ${fieldPrefix}.`,
      suggestedFix: `Add at least one room object with x, y, width (> 0), and depth (> 0) in mm to ${fieldPrefix}.`,
    });
    return;
  }

  if (rawRooms.length > 100) {
    diagnostics.push({
      severity: 'error',
      code: 'ROOM_LIMIT_EXCEEDED',
      field: fieldPrefix,
      message: `Floor room count (${rawRooms.length}) exceeds the 100 rooms/floor limit.`,
      suggestedFix: `Reduce ${fieldPrefix} to at most 100 rooms.`,
    });
  }

  rawRooms.forEach((entry, idx) => {
    const room = asRecord(entry) as Partial<ProRoom> | null;
    if (!room) {
      diagnostics.push({
        severity: 'error',
        code: 'INVALID_ROOM_OBJECT',
        field: `${fieldPrefix}[${idx}]`,
        message: `Room at ${fieldPrefix}[${idx}] must be an object.`,
        suggestedFix: `Provide an object with id, name, x, y, width, depth in mm.`,
      });
      return;
    }

    const x = room.x;
    const y = room.y;
    const w = room.width;
    const d = room.depth;

    if (
      typeof w !== 'number' ||
      !Number.isFinite(w) ||
      w <= 0 ||
      typeof d !== 'number' ||
      !Number.isFinite(d) ||
      d <= 0
    ) {
      diagnostics.push({
        severity: 'error',
        code: 'INVALID_ROOM_DIMENSIONS',
        field: `${fieldPrefix}[${idx}]`,
        message: `Room "${room.name || idx}" width and depth must be positive numbers in mm.`,
        suggestedFix: `Set width and depth on ${fieldPrefix}[${idx}] to positive values >= 600 mm.`,
      });
    }

    if (
      typeof x !== 'number' ||
      !Number.isFinite(x) ||
      typeof y !== 'number' ||
      !Number.isFinite(y)
    ) {
      diagnostics.push({
        severity: 'error',
        code: 'INVALID_ROOM_COORDINATES',
        field: `${fieldPrefix}[${idx}]`,
        message: `Room "${room.name || idx}" x and y coordinates must be finite numbers in mm.`,
        suggestedFix: `Set numeric x and y coordinates on ${fieldPrefix}[${idx}].`,
      });
      return;
    }

    if (
      plotW !== null &&
      plotD !== null &&
      typeof w === 'number' &&
      Number.isFinite(w) &&
      typeof d === 'number' &&
      Number.isFinite(d)
    ) {
      const exceedsPlot = x < 0 || y < 0 || x + w > plotW || y + d > plotD;
      const polyExceeds =
        Array.isArray(room.polygon) &&
        room.polygon.some(
          (pt) =>
            pt &&
            typeof pt.x === 'number' &&
            typeof pt.y === 'number' &&
            Number.isFinite(pt.x) &&
            Number.isFinite(pt.y) &&
            (pt.x < 0 || pt.y < 0 || pt.x > plotW || pt.y > plotD)
        );
      if (exceedsPlot || polyExceeds) {
        diagnostics.push({
          severity: 'error',
          code: 'ROOM_EXCEEDS_PLOT',
          field: `${fieldPrefix}[${idx}]`,
          message: `Room "${room.name || room.id || idx}" (x=${x}..${x + w} mm, y=${y}..${y + d} mm) exceeds plot dimensions (${plotW} × ${plotD} mm).`,
          suggestedFix: `Keep room coordinates within [0, ${plotW}] × [0, ${plotD}] mm, or enlarge sitePlot.plotWidthMm / plotDepthMm.`,
        });
      }
    }

    if (
      typeof w === 'number' &&
      Number.isFinite(w) &&
      w > 0 &&
      typeof d === 'number' &&
      Number.isFinite(d) &&
      d > 0
    ) {
      const checkOpenings = (list: unknown, kind: 'doors' | 'windows') => {
        if (!Array.isArray(list)) return;
        list.forEach((op, oIdx) => {
          if (!op || typeof op !== 'object') return;
          const rec = op as { wall?: unknown; offset?: unknown; widthMm?: unknown };
          if (typeof rec.offset !== 'number' || typeof rec.widthMm !== 'number') return;
          if (!Number.isFinite(rec.offset) || !Number.isFinite(rec.widthMm)) return;
          const wallLen = rec.wall === 'N' || rec.wall === 'S' ? w : d;
          if (rec.offset < 0 || rec.offset + rec.widthMm > wallLen + 1) {
            diagnostics.push({
              severity: 'warning',
              code: 'OPENING_OUT_OF_BOUNDS',
              field: `${fieldPrefix}[${idx}].${kind}[${oIdx}]`,
              message: `Opening on wall ${String(rec.wall ?? '?')} (${rec.offset}..${rec.offset + rec.widthMm} mm) exceeds host wall length (${wallLen} mm).`,
              suggestedFix: `Adjust offset and widthMm so 0 <= offset and offset + widthMm <= ${wallLen} mm.`,
            });
          }
        });
      };
      checkOpenings(room.doors, 'doors');
      checkOpenings(room.windows, 'windows');
    }
  });
}

function inspectRawProjectInputs(rawInput: unknown): EngineDiagnostic[] {
  const diagnostics: EngineDiagnostic[] = [];
  const obj = asRecord(rawInput);
  if (!obj) {
    diagnostics.push({
      severity: 'error',
      code: 'INVALID_PROJECT_OBJECT',
      field: '',
      message: 'Project payload must be a non-null JSON object.',
      suggestedFix: 'Pass a valid ProProjectState object (for example from list_presets).',
    });
    return diagnostics;
  }

  const levels = asRecord(obj.buildingLevels);
  if (levels) {
    const numFloors = levels.numFloors;
    if (numFloors !== undefined) {
      if (
        typeof numFloors !== 'number' ||
        !Number.isFinite(numFloors) ||
        numFloors < 1 ||
        numFloors > 20
      ) {
        diagnostics.push({
          severity: 'error',
          code: 'INVALID_FLOOR_COUNT',
          field: 'buildingLevels.numFloors',
          message: `buildingLevels.numFloors (${String(numFloors)}) must be between 1 and 20.`,
          suggestedFix: 'Set buildingLevels.numFloors to an integer between 1 and 20.',
        });
      }
    }
    const floorH = levels.floorHeightMm;
    if (floorH !== undefined) {
      if (typeof floorH !== 'number' || !Number.isFinite(floorH) || floorH <= 0) {
        diagnostics.push({
          severity: 'error',
          code: 'INVALID_FLOOR_HEIGHT',
          field: 'buildingLevels.floorHeightMm',
          message: `buildingLevels.floorHeightMm (${String(floorH)}) must be greater than 0 mm.`,
          suggestedFix: 'Set buildingLevels.floorHeightMm to at least 2100 mm (default 3000 mm).',
        });
      }
    }
  }

  const site = asRecord(obj.sitePlot);
  let validPlotW: number | null = DEFAULT_PRO_PROJECT.sitePlot.plotWidthMm;
  let validPlotD: number | null = DEFAULT_PRO_PROJECT.sitePlot.plotDepthMm;

  if (site) {
    const pw = site.plotWidthMm;
    const pd = site.plotDepthMm;
    if (pw !== undefined) {
      if (typeof pw !== 'number' || !Number.isFinite(pw) || pw <= 0 || pw > 500000) {
        validPlotW = null;
        diagnostics.push({
          severity: 'error',
          code: 'INVALID_PLOT_DIMENSIONS',
          field: 'sitePlot.plotWidthMm',
          message: `sitePlot.plotWidthMm (${String(pw)}) must be between 1 and 500000 mm.`,
          suggestedFix: 'Set sitePlot.plotWidthMm to a positive number in mm (e.g. 15000).',
        });
      } else {
        validPlotW = pw;
      }
    }
    if (pd !== undefined) {
      if (typeof pd !== 'number' || !Number.isFinite(pd) || pd <= 0 || pd > 500000) {
        validPlotD = null;
        diagnostics.push({
          severity: 'error',
          code: 'INVALID_PLOT_DIMENSIONS',
          field: 'sitePlot.plotDepthMm',
          message: `sitePlot.plotDepthMm (${String(pd)}) must be between 1 and 500000 mm.`,
          suggestedFix: 'Set sitePlot.plotDepthMm to a positive number in mm (e.g. 20000).',
        });
      } else {
        validPlotD = pd;
      }
    }

    const setbackKeys = [
      'setbackFrontMm',
      'setbackRearMm',
      'setbackLeftMm',
      'setbackRightMm',
    ] as const;
    for (const key of setbackKeys) {
      const val = site[key];
      if (val !== undefined && (typeof val !== 'number' || !Number.isFinite(val) || val < 0)) {
        diagnostics.push({
          severity: 'error',
          code: 'NEGATIVE_SETBACK',
          field: `sitePlot.${key}`,
          message: `sitePlot.${key} (${String(val)}) cannot be negative.`,
          suggestedFix: `Set sitePlot.${key} to a non-negative distance in mm (>= 0).`,
        });
      }
    }

    if (site.proposedFloors !== undefined) {
      const pf = site.proposedFloors;
      if (typeof pf !== 'number' || !Number.isFinite(pf) || pf < 1 || pf > 20) {
        diagnostics.push({
          severity: 'error',
          code: 'INVALID_PROPOSED_FLOORS',
          field: 'sitePlot.proposedFloors',
          message: `sitePlot.proposedFloors (${String(pf)}) must be between 1 and 20.`,
          suggestedFix: 'Set sitePlot.proposedFloors to match buildingLevels.numFloors (1..20).',
        });
      }
    }
  }

  if (obj.rooms !== undefined) {
    checkRoomsArray(obj.rooms, 'rooms', validPlotW, validPlotD, diagnostics);
  }

  if (Array.isArray(obj.floorPlans)) {
    obj.floorPlans.forEach((fp, fIdx) => {
      const fpObj = asRecord(fp);
      if (fpObj) {
        checkRoomsArray(
          fpObj.rooms,
          `floorPlans[${fIdx}].rooms`,
          validPlotW,
          validPlotD,
          diagnostics
        );
      }
    });
  }

  return diagnostics;
}

/**
 * Validates raw Pro project inputs, sanitizes defaults, runs unified CAD geometry/metrics/BOQ
 * calculations, and emits structured machine-readable diagnostics with `suggestedFix` hints.
 */
export function validateAndMeasureProject(rawInput: unknown): ValidationAndMeasurementResult {
  const diagnostics = inspectRawProjectInputs(rawInput);
  const project = sanitizeProProject(rawInput);
  const metrics = computeBuildingMetrics(project);
  const boq = computeBoqTakeoff(project);
  const joinery = computeProjectJoinerySchedule(project);

  // Also check openings total count across project
  let totalOpenings = 0;
  for (const r of project.rooms) {
    totalOpenings += r.doors.length + r.windows.length;
  }
  for (const fp of project.floorPlans ?? []) {
    for (const r of fp.rooms) {
      totalOpenings += r.doors.length + r.windows.length;
    }
  }
  if (totalOpenings > 400) {
    diagnostics.push({
      severity: 'error',
      code: 'OPENING_LIMIT_EXCEEDED',
      field: 'rooms',
      message: `Total project openings (${totalOpenings}) exceed the 400 openings cap.`,
      suggestedFix: 'Reduce total door and window entries across floors to <= 400.',
    });
  }

  if (
    metrics.hasZeroBuildableArea &&
    !diagnostics.some((d) => d.code === 'INVALID_PLOT_DIMENSIONS')
  ) {
    diagnostics.push({
      severity: 'error',
      code: 'ZERO_BUILDABLE_ENVELOPE',
      field: 'sitePlot',
      message:
        'Combined plot setbacks consume the entire plot width or depth, leaving zero buildable area.',
      suggestedFix: `Ensure setbackLeftMm + setbackRightMm < ${project.sitePlot.plotWidthMm} mm and setbackFrontMm + setbackRearMm < ${project.sitePlot.plotDepthMm} mm.`,
    });
  }

  for (const msg of metrics.validationErrors) {
    const alreadyCovered = diagnostics.some((d) => d.severity === 'error' && d.message === msg);
    if (!alreadyCovered && !msg.includes('zero buildable plot envelope')) {
      diagnostics.push({
        severity: 'error',
        code: 'METRICS_VALIDATION_ERROR',
        field: 'project',
        message: msg,
        suggestedFix: 'Correct the referenced dimension or constraint to a positive finite value.',
      });
    }
  }

  if (!metrics.hasZeroBuildableArea && !metrics.footprintFitsSetbackEnvelope) {
    diagnostics.push({
      severity: 'warning',
      code: 'EXCEEDS_SETBACK_ENVELOPE',
      field: 'sitePlot',
      message: `Drawn building footprint (${metrics.totalWidthMm} × ${metrics.totalDepthMm} mm) exceeds buildable setback envelope (${metrics.buildableWidthMm} × ${metrics.buildableDepthMm} mm).`,
      suggestedFix: `Reduce setbacks or compact room layout so totalWidthMm <= ${metrics.buildableWidthMm} mm and totalDepthMm <= ${metrics.buildableDepthMm} mm.`,
    });
  }

  if (!metrics.farCompliant && project.sitePlot.maxPermissibleFar > 0) {
    diagnostics.push({
      severity: 'warning',
      code: 'FAR_EXCEEDED',
      field: 'buildingLevels.numFloors',
      message: `Drawn FAR (${metrics.achievedFar.toFixed(2)}) exceeds maxPermissibleFar (${project.sitePlot.maxPermissibleFar.toFixed(2)}).`,
      suggestedFix:
        'Reduce floor count or room built-up area, or update sitePlot.maxPermissibleFar to reflect local zoning.',
    });
  }

  if (!metrics.coverageCompliant && project.sitePlot.maxGroundCoveragePct > 0) {
    diagnostics.push({
      severity: 'warning',
      code: 'GROUND_COVERAGE_EXCEEDED',
      field: 'rooms',
      message: `Ground coverage (${metrics.groundCoveragePct.toFixed(1)}%) exceeds maxGroundCoveragePct (${project.sitePlot.maxGroundCoveragePct.toFixed(1)}%).`,
      suggestedFix:
        'Reduce ground-floor footprint or enlarge plot area to stay within allowable ground coverage.',
    });
  }

  if (boq.columnDensityWarning) {
    diagnostics.push({
      severity: 'warning',
      code: 'COLUMN_DENSITY_LOW',
      field: 'columnGrid.columns',
      message: boq.columnDensityWarning,
      suggestedFix:
        'Add intermediate structural columns at wall junctions so tributary area stays reasonable.',
    });
  }

  const valid = !diagnostics.some((d) => d.severity === 'error');
  return {
    valid,
    project,
    metrics,
    boq,
    joinery,
    diagnostics,
    disclaimer: PRO_ESTIMATE_DISCLAIMER,
  };
}
