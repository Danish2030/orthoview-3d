import { buildAsciiStlFromPositions } from '../core/stlPositions';
import { BoqRow, buildBoqCsv, buildProProjectDxf } from '../utils/proExport';
import { ProProjectState } from '../types/pro';

export type ExportWorkerRequest =
  | { id: number; kind: 'stl'; positions: Float32Array; solidName: string }
  | { id: number; kind: 'pro-dxf'; project: ProProjectState }
  | { id: number; kind: 'boq-csv'; project: ProProjectState; boqRows?: BoqRow[] };

export type ExportWorkerResponse =
  { id: number; ok: true; result: string } | { id: number; ok: false; error: string };

/**
 * Pure dispatcher shared between Web Worker execution and synchronous fallback.
 */
export function executeExportJob(req: ExportWorkerRequest): string {
  switch (req.kind) {
    case 'stl':
      return buildAsciiStlFromPositions(req.positions, req.solidName);
    case 'pro-dxf':
      return buildProProjectDxf(req.project);
    case 'boq-csv':
      return buildBoqCsv(req.project, req.boqRows);
  }
}
