export interface DxfHeaderOptions {
  acadVersion?: string;
  /**
   * AutoCAD R12 (`AC1009`) HEADER variables. `$INSUNITS` was introduced in
   * AutoCAD 2000 (`AC1015`) per the AutoCAD DXF Reference Specification and is
   * intentionally omitted here so `AC1009` outputs remain strict R12 compliant.
   */
  measurement: number;
  lunits: number;
}

export interface DxfLayerDef {
  name: string;
  color: number;
  lineType?: string;
  isOn?: boolean;
}

export interface DxfLineTypeDef {
  name: string;
  description: string;
  patternLengths?: number[];
}

const MAX_DXF_TEXT_LENGTH = 255;

function safeFixed(value: number, digits: number): string {
  return (Number.isFinite(value) ? value : 0).toFixed(digits);
}

/**
 * Collapses CR/LF line breaks to spaces, strips ASCII control characters, and caps
 * string length so untrusted text cannot forge additional DXF group codes (e.g. `0\nEOF`).
 */
export function sanitizeDxfText(text: string): string {
  return (
    text
      .replace(/[\r\n]+/g, ' ')
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u001f\u007f]/g, '')
      .slice(0, MAX_DXF_TEXT_LENGTH)
  );
}

/**
 * Shared AutoCAD R12 (`AC1009`) DXF primitive writer supporting headers, LTYPE & LAYER
 * tables, 2D `LINE`, `ARC`, `CIRCLE`, and `TEXT` entities with unit scaling.
 */
export class DxfR12Writer {
  private readonly lines: string[] = [];

  pushRaw(...tokens: string[]): void {
    this.lines.push(...tokens.map((t) => sanitizeDxfText(t)));
  }

  writeHeader(opts: DxfHeaderOptions): void {
    this.lines.push('0', 'SECTION', '2', 'HEADER');
    this.lines.push('9', '$ACADVER', '1', sanitizeDxfText(opts.acadVersion ?? 'AC1009'));
    this.lines.push('9', '$MEASUREMENT', '70', String(opts.measurement));
    this.lines.push('9', '$LUNITS', '70', String(opts.lunits));
    this.lines.push('0', 'ENDSEC');
  }

  beginTables(): void {
    this.lines.push('0', 'SECTION', '2', 'TABLES');
  }

  writeLineTypesTable(lineTypes: DxfLineTypeDef[]): void {
    this.lines.push('0', 'TABLE', '2', 'LTYPE', '70', String(lineTypes.length));
    for (const lt of lineTypes) {
      const pattern = lt.patternLengths ?? [];
      const totalLen = pattern.reduce((sum, len) => sum + Math.abs(len), 0);
      this.lines.push(
        '0',
        'LTYPE',
        '2',
        sanitizeDxfText(lt.name),
        '70',
        '0',
        '3',
        sanitizeDxfText(lt.description),
        '72',
        '65',
        '73',
        String(pattern.length),
        '40',
        safeFixed(totalLen, 1)
      );
      for (const segLen of pattern) {
        this.lines.push('49', String(segLen));
      }
    }
    this.lines.push('0', 'ENDTAB');
  }

  writeLayersTable(layers: DxfLayerDef[]): void {
    this.lines.push('0', 'TABLE', '2', 'LAYER', '70', String(layers.length));
    for (const layer of layers) {
      const colorCode = layer.isOn === false ? -Math.abs(layer.color) : Math.abs(layer.color);
      this.lines.push(
        '0',
        'LAYER',
        '2',
        sanitizeDxfText(layer.name),
        '70',
        '0',
        '62',
        String(colorCode),
        '6',
        sanitizeDxfText(layer.lineType ?? 'CONTINUOUS')
      );
    }
    this.lines.push('0', 'ENDTAB');
  }

  endTables(): void {
    this.lines.push('0', 'ENDSEC');
  }

  beginEntities(): void {
    this.lines.push('0', 'SECTION', '2', 'ENTITIES');
  }

  addLine(layer: string, x1: number, y1: number, x2: number, y2: number, lineType?: string): void {
    this.lines.push('0', 'LINE', '8', sanitizeDxfText(layer));
    if (lineType) this.lines.push('6', sanitizeDxfText(lineType));
    this.lines.push(
      '10',
      safeFixed(x1, 3),
      '20',
      safeFixed(y1, 3),
      '30',
      '0.0',
      '11',
      safeFixed(x2, 3),
      '21',
      safeFixed(y2, 3),
      '31',
      '0.0'
    );
  }

  addArc(
    layer: string,
    cx: number,
    cy: number,
    radius: number,
    startDeg: number,
    endDeg: number
  ): void {
    this.lines.push(
      '0',
      'ARC',
      '8',
      sanitizeDxfText(layer),
      '10',
      safeFixed(cx, 3),
      '20',
      safeFixed(cy, 3),
      '30',
      '0.0',
      '40',
      safeFixed(radius, 3),
      '50',
      safeFixed(startDeg, 1),
      '51',
      safeFixed(endDeg, 1)
    );
  }

  addText(layer: string, x: number, y: number, height: number, text: string): void {
    this.lines.push(
      '0',
      'TEXT',
      '8',
      sanitizeDxfText(layer),
      '10',
      safeFixed(x, 3),
      '20',
      safeFixed(y, 3),
      '30',
      '0.0',
      '40',
      safeFixed(height, 2),
      '1',
      sanitizeDxfText(text)
    );
  }

  finalize(lineEnding: '\r\n' | '\n' = '\r\n'): string {
    this.lines.push('0', 'ENDSEC', '0', 'EOF');
    return this.lines.join(lineEnding);
  }
}
