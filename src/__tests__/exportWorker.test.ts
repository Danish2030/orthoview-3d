import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { DEFAULT_PRO_PROJECT } from '../types/pro';
import { buildSTL } from '../utils/exportDrawingSheet';
import { buildBoqCsv, buildProProjectDxf } from '../utils/proExport';
import { extractNonIndexedPositions } from '../core/stlWriter';
import { executeExportJob } from '../workers/exportWorkerJobs';
import {
  runBoqCsvExportAsync,
  runProDxfExportAsync,
  runStlExportAsync,
} from '../utils/exportWorkerClient';

describe('CAD Export Worker & Jobs', () => {
  it('executeExportJob STL matches sync buildSTL byte-for-byte', async () => {
    const geom = new THREE.BoxGeometry(20, 30, 40);
    const expected = buildSTL(geom, 'Worker Prism');
    const positions = extractNonIndexedPositions(geom);
    const jobResult = executeExportJob({
      id: 1,
      kind: 'stl',
      positions,
      solidName: 'Worker Prism',
    });
    const asyncResult = await runStlExportAsync(geom, 'Worker Prism');

    expect(jobResult).toBe(expected);
    expect(asyncResult).toBe(expected);
    geom.dispose();
  });

  it('executeExportJob Pro DXF and BOQ CSV match sync generators identically', async () => {
    const expectedDxf = buildProProjectDxf(DEFAULT_PRO_PROJECT);
    const jobDxf = executeExportJob({
      id: 2,
      kind: 'pro-dxf',
      project: DEFAULT_PRO_PROJECT,
    });
    const asyncDxf = await runProDxfExportAsync(DEFAULT_PRO_PROJECT);

    expect(jobDxf).toBe(expectedDxf);
    expect(asyncDxf).toBe(expectedDxf);

    const expectedCsv = buildBoqCsv(DEFAULT_PRO_PROJECT);
    const jobCsv = executeExportJob({
      id: 3,
      kind: 'boq-csv',
      project: DEFAULT_PRO_PROJECT,
    });
    const asyncCsv = await runBoqCsvExportAsync(DEFAULT_PRO_PROJECT);

    expect(jobCsv).toBe(expectedCsv);
    expect(asyncCsv).toBe(expectedCsv);
  });
});
