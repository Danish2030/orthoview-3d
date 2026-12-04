import { executeExportJob, ExportWorkerRequest, ExportWorkerResponse } from './exportWorkerJobs';

const workerGlobal = globalThis as unknown as {
  addEventListener: (
    type: 'message',
    listener: (event: MessageEvent<ExportWorkerRequest>) => void
  ) => void;
  postMessage: (message: ExportWorkerResponse) => void;
};

workerGlobal.addEventListener('message', (event: MessageEvent<ExportWorkerRequest>) => {
  const req = event.data;
  try {
    const result = executeExportJob(req);
    workerGlobal.postMessage({ id: req.id, ok: true, result });
  } catch (err) {
    workerGlobal.postMessage({
      id: req.id,
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    });
  }
});
