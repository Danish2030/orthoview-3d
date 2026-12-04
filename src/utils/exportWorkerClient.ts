import type * as THREE from 'three';
import { triggerTextDownload } from '../core/download';
import { extractNonIndexedPositions } from '../core/stlWriter';
import type { BoqRow } from './proExport';
import type { ProProjectState } from '../types/pro';
import {
  executeExportJob,
  ExportWorkerRequest,
  ExportWorkerResponse,
} from '../workers/exportWorkerJobs';

type PendingTask = {
  resolve: (value: string) => void;
  reject: (reason?: unknown) => void;
};

let workerInstance: Worker | null = null;
let workerFailedToInit = false;
let nextRequestId = 1;
const pending = new Map<number, PendingTask>();

function getWorker(): Worker | null {
  if (workerFailedToInit || typeof Worker === 'undefined') return null;
  if (workerInstance) return workerInstance;

  try {
    const w = new Worker(new URL('../workers/cadExport.worker.ts', import.meta.url), {
      type: 'module',
    });
    w.addEventListener('message', (event: MessageEvent<ExportWorkerResponse>) => {
      const msg = event.data;
      const task = pending.get(msg.id);
      if (!task) return;
      pending.delete(msg.id);
      if (msg.ok) {
        task.resolve(msg.result);
      } else {
        task.reject(new Error(msg.error));
      }
    });
    w.addEventListener('error', (err) => {
      workerFailedToInit = true;
      workerInstance = null;
      for (const [id, task] of pending.entries()) {
        pending.delete(id);
        task.reject(err);
      }
    });
    workerInstance = w;
    return w;
  } catch {
    workerFailedToInit = true;
    return null;
  }
}

async function runJob(req: ExportWorkerRequest, transfer: Transferable[] = []): Promise<string> {
  const worker = getWorker();
  if (!worker) {
    return executeExportJob(req);
  }
  return new Promise<string>((resolve, reject) => {
    pending.set(req.id, { resolve, reject });
    try {
      worker.postMessage(req, transfer);
    } catch {
      pending.delete(req.id);
      resolve(executeExportJob(req));
    }
  });
}

/**
 * Generates an ASCII STL string on the CAD export Web Worker (zero-copy Float32Array handoff),
 * falling back to synchronous execution when Web Workers are unavailable.
 */
export async function runStlExportAsync(
  geometry: THREE.BufferGeometry,
  solidName: string
): Promise<string> {
  const positions = extractNonIndexedPositions(geometry);
  const id = nextRequestId++;
  return runJob({ id, kind: 'stl', positions, solidName }, [positions.buffer]);
}

/**
 * Generates the layered AutoCAD R12 DXF string for a Pro project off the main thread.
 */
export async function runProDxfExportAsync(project: ProProjectState): Promise<string> {
  const id = nextRequestId++;
  return runJob({ id, kind: 'pro-dxf', project });
}

/**
 * Generates the BOQ & Joinery Schedule CSV string off the main thread.
 */
export async function runBoqCsvExportAsync(
  project: ProProjectState,
  boqRows?: BoqRow[]
): Promise<string> {
  const id = nextRequestId++;
  return runJob({ id, kind: 'boq-csv', project, boqRows });
}

/**
 * Generates Pro DXF off the main thread and downloads the resulting `.dxf` file.
 */
export async function exportProjectAsDxfAsync(project: ProProjectState): Promise<void> {
  const isImperial = project.unitSystem === 'imperial';
  const dxfContent = await runProDxfExportAsync(project);
  const safeName = project.name.toLowerCase().replace(/[^a-z0-9_-]/g, '_');
  triggerTextDownload(
    dxfContent,
    `${safeName}_vector_cad_${isImperial ? 'imperial' : 'metric'}.dxf`,
    'application/dxf'
  );
}

/**
 * Generates BOQ & Joinery Schedule CSV off the main thread and downloads the `.csv` file.
 */
export async function exportBoqAsCsvAsync(
  project: ProProjectState,
  boqRows?: BoqRow[]
): Promise<void> {
  const csvContent = await runBoqCsvExportAsync(project, boqRows);
  const safeName = project.name.toLowerCase().replace(/[^a-z0-9_-]/g, '_');
  triggerTextDownload(csvContent, `${safeName}_boq_schedule.csv`, 'text/csv;charset=utf-8;');
}
