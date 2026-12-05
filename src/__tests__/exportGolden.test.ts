import { describe, expect, it } from 'vitest';
import { DEFAULT_TITLE_BLOCK_OPTIONS, LINE_COLOR_PRESETS, TitleBlockMeta } from '../types';
import { DEFAULT_PRO_PROJECT } from '../types/pro';
import {
  buildAutoCADDXF,
  buildAutoCADSheetSVG,
  buildSTL,
  hexToAci,
  SheetExportParams,
} from '../utils/exportDrawingSheet';
import { createSolidGeometry } from '../utils/geometryGenerators';
import { buildBoqCsv, buildGfcSheetSvg, buildProProjectDxf } from '../utils/proExport';

const FIXED_META: TitleBlockMeta = {
  name: 'Student Name',
  className: 'Section A',
  rollNo: '01',
  dwgNo: 'EXP-01',
  date: '04/12/2026',
  scale: '1:1',
  grade: '',
  valuedBy: '',
};

describe('exportDrawingSheet & proExport golden snapshots', () => {
  it('maps CAD palette colors cleanly to AutoCAD ACI indices', () => {
    expect(hexToAci('#000000')).toBe(7);
    expect(hexToAci('#dc2626')).toBe(1);
    expect(hexToAci('#00ff00')).toBe(3);
    expect(hexToAci('#0000ff')).toBe(5);
  });

  it('produces valid deterministic AutoCAD R12 DXF and SVG for Academic Stepped L-Block', () => {
    const geom = createSolidGeometry('l-block', { length: 60, width: 40, height: 50 });
    const params: SheetExportParams = {
      geometry: geom,
      solidName: 'Stepped L-Block (Machined)',
      dimensions: { length: 60, width: 40, height: 50 },
      rotation: { x: 0, y: 0, z: 0 },
      sideViewMode: 'left',
      titleBlockMeta: FIXED_META,
      titleBlockOptions: {
        ...DEFAULT_TITLE_BLOCK_OPTIONS,
        lineColors: LINE_COLOR_PRESETS[1].colors,
      },
      showMiterLine: true,
      showProjectors: true,
    };

    const dxf = buildAutoCADDXF(params);
    expect(dxf).toContain('$ACADVER\n1\nAC1009');
    expect(dxf).not.toContain('$INSUNITS');
    expect(dxf).toContain('$MEASUREMENT\n70\n1');
    expect(dxf).toContain('$LUNITS\n70\n2');
    expect(dxf).toContain('EOF');
    expect(dxf).not.toContain('NaN');
    expect(dxf).toMatchSnapshot();

    const svg = buildAutoCADSheetSVG(params);
    expect(svg).toContain('<svg');
    expect(svg).toContain('STEPPED L-BLOCK');
    expect(svg).not.toContain('NaN');
    expect(svg).toMatchSnapshot();

    geom.dispose();
  });

  it('produces deterministic ASCII STL for Square Prism', () => {
    const geom = createSolidGeometry('square-prism', { length: 30, width: 30, height: 70 });
    const stl = buildSTL(geom, 'Square Prism');
    expect(stl.startsWith('solid ')).toBe(true);
    expect(stl.trimEnd().endsWith('endsolid Square_Prism')).toBe(true);
    expect(stl).toContain('facet normal');
    expect(stl).not.toContain('NaN');
    expect(stl).toMatchSnapshot();
    geom.dispose();
  });

  it('produces valid unit-aware DXF (Metric and Imperial), GFC SVG and BOQ CSV for Pro project', () => {
    const dxfMetric = buildProProjectDxf({ ...DEFAULT_PRO_PROJECT, unitSystem: 'metric' });
    expect(dxfMetric).toContain('A-WALL');
    expect(dxfMetric).toContain('A-DOOR');
    expect(dxfMetric).toContain('S-COLS');
    expect(dxfMetric).not.toContain('NaN');
    expect(dxfMetric).toMatchSnapshot();

    const dxfImperial = buildProProjectDxf({ ...DEFAULT_PRO_PROJECT, unitSystem: 'imperial' });
    expect(dxfImperial).toContain('$ACADVER\r\n1\r\nAC1009');
    expect(dxfImperial).not.toContain('$INSUNITS');
    expect(dxfImperial).toContain('$MEASUREMENT\r\n70\r\n0');
    expect(dxfImperial).toContain('$LUNITS\r\n70\r\n4');
    expect(dxfImperial).not.toContain('NaN');
    expect(dxfImperial).toMatchSnapshot();

    const gfcSvg = buildGfcSheetSvg(DEFAULT_PRO_PROJECT, '', 'FLOOR PLAN', '04/12/2026');
    expect(gfcSvg).toContain('<svg');
    expect(gfcSvg).toContain(DEFAULT_PRO_PROJECT.gfcMeta.projectTitle);
    expect(gfcSvg).not.toContain('NaN');
    expect(gfcSvg).toMatchSnapshot();

    const csv = buildBoqCsv(DEFAULT_PRO_PROJECT, undefined, '04/12/2026');
    expect(csv).toContain('VECTORDESK PROFESSIONAL BILL OF QUANTITIES (BOQ)');
    expect(csv).toContain('DOOR & WINDOW JOINERY SCHEDULE');
    expect(csv).not.toContain('NaN');
    expect(csv).toMatchSnapshot();
  });
});
