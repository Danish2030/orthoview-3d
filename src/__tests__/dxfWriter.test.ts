import { describe, expect, it } from 'vitest';
import { DxfR12Writer } from '../core/dxfWriter';

describe('DxfR12Writer core primitive', () => {
  it('emits compliant AC1009 headers, layer states, LINE/ARC/TEXT entities and EOF', () => {
    const writer = new DxfR12Writer();
    writer.writeHeader({ insUnits: 4, measurement: 1, lunits: 2 });
    writer.beginTables();
    writer.writeLineTypesTable([{ name: 'CONTINUOUS', description: 'Solid line' }]);
    writer.writeLayersTable([
      { name: 'A-WALL', color: 4, isOn: true },
      { name: 'E-LITE', color: 5, isOn: false },
    ]);
    writer.endTables();
    writer.beginEntities();
    writer.addLine('A-WALL', 0, 0, 100, 0);
    writer.addArc('A-DOOR', 50, 50, 900, 270, 360);
    writer.addText('A-DIMS', 10, 20, 150, 'ROOM');

    const output = writer.finalize('\r\n');
    expect(output).toContain('$ACADVER\r\n1\r\nAC1009');
    expect(output).toContain('LAYER\r\n2\r\nA-WALL\r\n70\r\n0\r\n62\r\n4');
    expect(output).toContain('LAYER\r\n2\r\nE-LITE\r\n70\r\n0\r\n62\r\n-5');
    expect(output).toContain('0\r\nLINE\r\n8\r\nA-WALL');
    expect(output).toContain('0\r\nARC\r\n8\r\nA-DOOR');
    expect(output).toContain('0\r\nTEXT\r\n8\r\nA-DIMS');
    expect(output.endsWith('0\r\nENDSEC\r\n0\r\nEOF')).toBe(true);
  });
});
