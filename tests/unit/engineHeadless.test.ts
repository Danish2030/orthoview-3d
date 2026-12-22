// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  decodeProjectFromHash,
  encodeProjectToHash,
  generateBuildingExportPack,
  generateOrthographicSheet,
  getPresetById,
  listPresets,
  parseEngineeringQuestion,
  PRO_ESTIMATE_DISCLAIMER,
  ProPresetId,
  ProProjectState,
  tryDecodeProjectFromHash,
  validateAndMeasureProject,
} from '../../src/engine';

const PRO_PRESETS: ProPresetId[] = ['1bhk-compact', '2bhk-villa', '3bhk-duplex', 'commercial-shop'];

describe('Headless Node CAD Engine (src/engine)', () => {
  it('runs cleanly in Node with no browser DOM globals', () => {
    expect(typeof window).toBe('undefined');
    expect(typeof document).toBe('undefined');
    expect(typeof HTMLCanvasElement).toBe('undefined');
    expect(typeof process.versions.node).toBe('string');
  });

  it('lists presets and validates/exports all 4 Pro starter presets', () => {
    const proItems = listPresets('pro', true);
    expect(proItems.map((p) => p.id)).toEqual(PRO_PRESETS);

    for (const id of PRO_PRESETS) {
      const preset = getPresetById(id);
      expect(preset?.stream).toBe('pro');
      const project = preset?.payload as ProProjectState;
      expect(project).toBeDefined();

      const res = validateAndMeasureProject(project);
      expect(res.valid).toBe(true);
      expect(res.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
      expect(res.metrics.totalBuiltUpAreaSqM).toBeGreaterThan(20);
      expect(res.disclaimer).toBe(PRO_ESTIMATE_DISCLAIMER);

      const pack = generateBuildingExportPack(project, {
        formats: ['dxf', 'svg', 'csv', 'stl'],
        issueDate: '22/12/2026',
      });
      expect(pack.artifacts.dxf).toContain('$ACADVER\r\n1\r\nAC1009');
      expect(pack.artifacts.dxf).not.toContain('$INSUNITS');
      expect(pack.artifacts.svg).toContain('<svg');
      expect(pack.artifacts.csv).toContain('VECTORDESK PROFESSIONAL BILL OF QUANTITIES');
      expect(pack.artifacts.stl).toContain('solid ');
    }
  });

  it('parses engineering questions and generates A3 SVG/DXF/STL for Academic solids', () => {
    const parsed = parseEngineeringQuestion(
      'A hexagonal pyramid of base 50mm and height 60mm rests on a corner inclined 45 degrees to HP and 40 degrees to VP.'
    );
    expect(parsed.targetModule).toBe('orthographic');
    expect(parsed.solidType).toBe('hex-pyramid');

    for (const solidId of ['l-block', 'hex-pyramid'] as const) {
      const sheet = generateOrthographicSheet({
        solidType: solidId,
        formats: ['svg', 'dxf', 'stl'],
      });
      expect(sheet.artifacts.dxf).toContain('$ACADVER\n1\nAC1009');
      expect(sheet.artifacts.dxf).not.toContain('$INSUNITS');
      expect(sheet.artifacts.svg).toContain('<svg');
      expect(sheet.artifacts.stl).toContain('facet normal');
      expect(sheet.projectedBounds.front.width).toBeGreaterThan(0);
    }
  });

  it('emits structured diagnostic errors with suggestedFix for invalid Pro inputs', () => {
    const base = getPresetById('2bhk-villa')?.payload as ProProjectState;
    const invalid: ProProjectState = {
      ...base,
      buildingLevels: {
        ...base.buildingLevels,
        numFloors: 0,
      },
      sitePlot: {
        ...base.sitePlot,
        setbackFrontMm: -500,
      },
      rooms: [
        {
          ...base.rooms[0],
          width: 20000,
        },
      ],
    };

    const res = validateAndMeasureProject(invalid);
    expect(res.valid).toBe(false);
    const codes = res.diagnostics.filter((d) => d.severity === 'error').map((d) => d.code);
    expect(codes).toContain('NEGATIVE_SETBACK');
    expect(codes).toContain('INVALID_FLOOR_COUNT');
    expect(codes).toContain('ROOM_EXCEEDS_PLOT');
    for (const diag of res.diagnostics.filter((d) => d.severity === 'error')) {
      expect(diag.suggestedFix).toBeTruthy();
    }
  });

  it('encodes and decodes #project= hashes deterministically and safely rejects bad hashes', async () => {
    const base = getPresetById('2bhk-villa')?.payload as ProProjectState;
    const h1 = await encodeProjectToHash(base);
    const h2 = await encodeProjectToHash(base);
    expect(h1).toBe(h2);
    expect(h1.startsWith('#project=')).toBe(true);

    const decoded = await decodeProjectFromHash(h1);
    expect(decoded.name).toBe(base.name);
    expect(decoded.rooms.length).toBe(base.rooms.length);

    const bad = await tryDecodeProjectFromHash('#project=v1z.!!!notbase64!!!');
    expect(bad.ok).toBe(false);

    const oversized = await tryDecodeProjectFromHash(`#project=v1z.${'A'.repeat(70_000)}`);
    expect(oversized.ok).toBe(false);
  });
});
