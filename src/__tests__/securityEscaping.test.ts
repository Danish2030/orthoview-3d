import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { formatCsvRow, sanitizeCsvCell } from '../core/csv';
import { DxfR12Writer, sanitizeDxfText } from '../core/dxfWriter';
import {
  escapeHtml,
  escapeXml,
  sanitizeSvgColor,
  stripUnsafeSvgMarkup,
} from '../core/svgPrimitives';
import { DEFAULT_PRO_PROJECT } from '../types/pro';
import {
  buildAcademicPrintHtml,
  buildAutoCADDXF,
  buildAutoCADSheetSVG,
} from '../utils/exportDrawingSheet';
import { buildBoqCsv, buildGfcPrintHtml, buildGfcSheetSvg } from '../utils/proExport';

const HOSTILE_XSS = `<script>alert("xss")</script>' onclick="evil()" &`;
const HOSTILE_DXF = `Living Room\r\n0\r\nEOF\n0\nTEXT\x07\x00`;

describe('Output Escaping & Injection Defenses', () => {
  it('escapes XML, HTML, color tokens, and strips script tags from SVG payloads', () => {
    expect(escapeXml('<>"&')).toBe('&lt;&gt;&quot;&amp;');
    expect(escapeHtml(`'<>&"`)).toBe('&#39;&lt;&gt;&amp;&quot;');
    expect(sanitizeSvgColor('#38bdf8')).toBe('#38bdf8');
    expect(sanitizeSvgColor('#fff" onload="alert(1)', '#000000')).toBe('#000000');
    expect(
      stripUnsafeSvgMarkup(
        '<svg><rect onload="x()"/><script>alert(1)</script><text>OK</text></svg>'
      )
    ).toBe('<svg><rect/><text>OK</text></svg>');
  });

  it('escapes hostile user fields in Academic SVG & PDF Print HTML outputs', () => {
    const geom = new THREE.BoxGeometry(40, 40, 40);
    try {
      const svg = buildAutoCADSheetSVG({
        geometry: geom,
        solidName: HOSTILE_XSS,
        dimensions: { length: 40, width: 40, height: 40 },
        rotation: { x: 0, y: 0, z: 0 },
        sideViewMode: 'left',
        titleBlockMeta: {
          name: HOSTILE_XSS,
          className: `CS<script>`,
          rollNo: `1"2`,
          dwgNo: `D&1`,
          date: `01/01/2026<x>`,
          scale: `1:1"`,
          grade: `A+`,
          valuedBy: `Prof<img src=x onerror=1>`,
        },
        titleBlockOptions: {
          enabled: true,
          dividerStyle: 'dotted',
          showUnitsNote: true,
          lineColors: {
            visible: '#000" onload="alert(1)',
            hidden: '#000000',
            centerline: '#000000',
            dimensions: '#000000',
            isometric: '#000000',
            border: '#000000',
            dividers: '#333333',
          },
          fields: {
            name: true,
            title: true,
            className: true,
            rollNo: true,
            dwgNo: true,
            date: true,
            grade: true,
            valuedBy: true,
            scale: true,
            projectionSymbol: true,
          },
        },
      });

      expect(svg).not.toContain('<script>');
      expect(svg).not.toContain('onload="alert(1)"');
      expect(svg).toContain('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');

      const html = buildAcademicPrintHtml(
        '<svg><script>alert(1)</script><text>OK</text></svg>',
        '</title><script>alert(1)</script>'
      );
      expect(html).toContain('<title>&lt;/title&gt;&lt;script&gt;alert(1)&lt;/script&gt;</title>');
      expect(html).not.toContain('<svg><script>');
      expect(html).toContain('<svg><text>OK</text></svg>');
    } finally {
      geom.dispose();
    }
  });

  it('escapes hostile project, room, title block, and HTML title strings in Pro GFC outputs', () => {
    const poisoned = {
      ...DEFAULT_PRO_PROJECT,
      name: HOSTILE_XSS,
      gfcMeta: {
        ...DEFAULT_PRO_PROJECT.gfcMeta,
        projectTitle: HOSTILE_XSS,
        clientName: `<img src=x onerror=alert(1)>`,
        architectName: `"Studio & Partners"`,
        contractorName: `<svg onload=alert(1)>`,
        drawingNo: `A<1>`,
      },
      rooms: [
        {
          ...DEFAULT_PRO_PROJECT.rooms[0],
          name: HOSTILE_XSS,
        },
      ],
    };

    const gfcSvg = buildGfcSheetSvg(poisoned, '', 'SHEET <script>alert(1)</script>', '01/01<2>');
    expect(gfcSvg).not.toContain('<script>');
    expect(gfcSvg).not.toContain('<img ');
    expect(gfcSvg).toContain('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
    expect(gfcSvg).toContain('&lt;img src=x onerror=alert(1)&gt;');

    const html = buildGfcPrintHtml(
      gfcSvg,
      'A3 landscape; } body { background:red',
      `</title><script>alert('xss')</script>`
    );
    expect(html).toContain(
      '<title>&lt;/title&gt;&lt;script&gt;alert(&#39;xss&#39;)&lt;/script&gt;</title>'
    );
    expect(html).toContain('@page { size: A3 landscape; margin: 0; }');
  });

  it('neutralizes DXF group-code newline and control-char injections', () => {
    expect(sanitizeDxfText(HOSTILE_DXF)).toBe('Living Room 0 EOF 0 TEXT');

    const writer = new DxfR12Writer();
    writer.writeHeader({ insUnits: 4, measurement: 1, lunits: 2 });
    writer.beginEntities();
    writer.addText('A-DIMS', 10, 20, 100, HOSTILE_DXF);
    const rawDxf = writer.finalize('\n');
    const tokens = rawDxf.split('\n');
    // Only the final two tokens should be '0', 'EOF'
    const eofCount = tokens.filter((t) => t === 'EOF').length;
    expect(eofCount).toBe(1);

    const geom = new THREE.BoxGeometry(40, 40, 40);
    try {
      const acadDxf = buildAutoCADDXF({
        geometry: geom,
        solidName: `Cube\r\n0\r\nEOF`,
        dimensions: { length: 40, width: 40, height: 40 },
        rotation: { x: 0, y: 0, z: 0 },
        sideViewMode: 'left',
        titleBlockMeta: {
          name: `Student\n0\nSECTION`,
          className: 'A',
          rollNo: '1',
          dwgNo: '1',
          date: '01/01/2026',
          scale: '1:1',
          grade: '',
          valuedBy: '',
        },
      });
      const acadEofCount = acadDxf.split('\n').filter((line) => line === 'EOF').length;
      expect(acadEofCount).toBe(1);
    } finally {
      geom.dispose();
    }
  });

  it('escapes quotes/commas/newlines and blocks CSV formula injection in BOQ CSV', () => {
    expect(sanitizeCsvCell(`A, "B"\nC`)).toBe(`"A, ""B""\nC"`);
    expect(sanitizeCsvCell(`=cmd|'/C calc'!A0`)).toBe(`"'=cmd|'/C calc'!A0"`);
    expect(sanitizeCsvCell(`+SUM(A1:A2)`)).toBe(`"'+SUM(A1:A2)"`);
    expect(sanitizeCsvCell(`-1+1`)).toBe(`"'-1+1"`);
    expect(sanitizeCsvCell(`@SUM(1,2)`)).toBe(`"'@SUM(1,2)"`);
    expect(sanitizeCsvCell(`\t=1+1`)).toBe(`"'\t=1+1"`);
    expect(sanitizeCsvCell(42.5)).toBe('42.5');
    expect(formatCsvRow(['Name', '=1+1', 10])).toBe(`"Name","'=1+1",10`);

    const poisonedProject = {
      ...DEFAULT_PRO_PROJECT,
      gfcMeta: {
        ...DEFAULT_PRO_PROJECT.gfcMeta,
        projectTitle: `=HYPERLINK("http://evil.example","Click"), "VIP"`,
        clientName: `+cmd|' /C calc'!A0`,
      },
      rooms: [
        {
          ...DEFAULT_PRO_PROJECT.rooms[0],
          doors: [
            {
              ...DEFAULT_PRO_PROJECT.rooms[0].doors[0],
              tag: `@D1,"Main"\nHall`,
            },
          ],
        },
      ],
    };

    const csv = buildBoqCsv(poisonedProject, undefined, '04/12/2026');
    expect(csv).toContain(`"Project:","'=HYPERLINK(""http://evil.example"",""Click""), ""VIP"""`);
    expect(csv).toContain(`"Client:","'+cmd|' /C calc'!A0"`);
    expect(csv).toContain(`"'@D1,""Main""\nHall"`);
  });
});
