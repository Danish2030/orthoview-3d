import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parse as parseCsv } from 'csv-parse/sync';
import DxfParser, { IDxf, IEntity } from 'dxf-parser';
import { expect, test } from './fixtures';

interface DxfPointLike {
  x?: number;
  y?: number;
  z?: number;
}

type ExtendedEntity = IEntity & {
  vertices?: DxfPointLike[];
  center?: DxfPointLike;
  startPoint?: DxfPointLike;
  endPoint?: DxfPointLike;
  position?: DxfPointLike;
  radius?: number;
  startAngle?: number;
  endAngle?: number;
  textHeight?: number;
};

interface EzdxfAuditResult {
  status: 'PASS' | 'FAIL' | 'SKIPPED';
  detail: string;
}

function tryOptionalEzdxfAudit(dxfPath: string): EzdxfAuditResult {
  const pythonBin = process.platform === 'win32' ? 'python' : 'python3';
  try {
    execFileSync(pythonBin, ['-c', 'import ezdxf'], { stdio: 'pipe', encoding: 'utf8' });
  } catch {
    return { status: 'SKIPPED', detail: 'Python module "ezdxf" is not installed' };
  }

  const pyScript = [
    'import sys, ezdxf',
    'doc = ezdxf.readfile(sys.argv[1])',
    'auditor = doc.audit()',
    'print(f"errors={len(auditor.errors)} fixes={len(auditor.fixes)}")',
    'sys.exit(1 if auditor.errors else 0)',
  ].join('; ');

  try {
    const out = execFileSync(pythonBin, ['-c', pyScript, dxfPath], {
      stdio: 'pipe',
      encoding: 'utf8',
    }).trim();
    return { status: 'PASS', detail: out };
  } catch (err) {
    return { status: 'FAIL', detail: String(err) };
  }
}

function assertDxfCoordinatesBounded(
  parsed: IDxf,
  bounds: { minX: number; maxX: number; minY: number; maxY: number }
): void {
  const checkPoint = (pt: DxfPointLike | undefined, label: string) => {
    if (!pt) return;
    if (pt.x !== undefined) {
      expect(Number.isFinite(pt.x), `Non-finite X on ${label}`).toBe(true);
      expect(pt.x, `X out of bounds on ${label}: ${pt.x}`).toBeGreaterThanOrEqual(bounds.minX);
      expect(pt.x, `X out of bounds on ${label}: ${pt.x}`).toBeLessThanOrEqual(bounds.maxX);
    }
    if (pt.y !== undefined) {
      expect(Number.isFinite(pt.y), `Non-finite Y on ${label}`).toBe(true);
      expect(pt.y, `Y out of bounds on ${label}: ${pt.y}`).toBeGreaterThanOrEqual(bounds.minY);
      expect(pt.y, `Y out of bounds on ${label}: ${pt.y}`).toBeLessThanOrEqual(bounds.maxY);
    }
    if (pt.z !== undefined) {
      expect(Number.isFinite(pt.z), `Non-finite Z on ${label}`).toBe(true);
    }
  };

  for (const rawEnt of parsed.entities) {
    const ent = rawEnt as ExtendedEntity;
    if (Array.isArray(ent.vertices)) {
      ent.vertices.forEach((v, i) => checkPoint(v, `${ent.type}.vertices[${i}]`));
    }
    checkPoint(ent.center, `${ent.type}.center`);
    checkPoint(ent.startPoint, `${ent.type}.startPoint`);
    checkPoint(ent.endPoint, `${ent.type}.endPoint`);
    checkPoint(ent.position, `${ent.type}.position`);
    if (ent.radius !== undefined) expect(Number.isFinite(ent.radius)).toBe(true);
    if (ent.startAngle !== undefined) expect(Number.isFinite(ent.startAngle)).toBe(true);
    if (ent.endAngle !== undefined) expect(Number.isFinite(ent.endAngle)).toBe(true);
  }
}

function validateDxfDocument(
  rawDxf: string,
  opts: {
    expectedLayers: string[];
    bounds: { minX: number; maxX: number; minY: number; maxY: number };
    label: string;
  }
): IDxf {
  expect(rawDxf).toMatch(/9\r?\n\$ACADVER\r?\n1\r?\nAC1009/);
  expect(rawDxf).not.toContain('$INSUNITS');
  expect(rawDxf).toMatch(/0\r?\nSECTION\r?\n2\r?\nHEADER/);
  expect(rawDxf).toMatch(/0\r?\nSECTION\r?\n2\r?\nTABLES/);
  expect(rawDxf).toMatch(/0\r?\nSECTION\r?\n2\r?\nENTITIES/);
  expect(rawDxf).toMatch(/0\r?\nEOF\s*$/);

  const parser = new DxfParser();
  const parsed = parser.parseSync(rawDxf);
  expect(parsed).toBeTruthy();
  if (!parsed) throw new Error(`${opts.label}: dxf-parser returned null`);

  expect(parsed.header?.$ACADVER).toBe('AC1009');
  expect(parsed.header?.$INSUNITS).toBeUndefined();
  expect(parsed.entities.length).toBeGreaterThan(0);

  const tableLayers = Object.keys(parsed.tables?.layer?.layers ?? {});
  for (const layerName of opts.expectedLayers) {
    expect(tableLayers, `${opts.label} missing DXF layer ${layerName}`).toContain(layerName);
  }

  assertDxfCoordinatesBounded(parsed, opts.bounds);

  const tmpDxf = path.join(os.tmpdir(), `vectordesk-check-${Date.now()}.dxf`);
  fs.writeFileSync(tmpDxf, rawDxf, 'utf8');
  try {
    const ezdxfRes = tryOptionalEzdxfAudit(tmpDxf);
    console.log(
      `[EXPORT-VALIDATION] ${opts.label} ezdxf audit: ${ezdxfRes.status} (${ezdxfRes.detail})`
    );
    expect(ezdxfRes.status).not.toBe('FAIL');
  } finally {
    fs.rmSync(tmpDxf, { force: true });
  }

  return parsed;
}

async function assertSvgOrHtmlSafeAndWellFormed(
  page: import('@playwright/test').Page,
  markup: string,
  mode: 'xml' | 'html'
) {
  const inspection = await page.evaluate(
    ({ src, parseMode }: { src: string; parseMode: 'xml' | 'html' }) => {
      const parser = new DOMParser();
      const doc = parser.parseFromString(src, parseMode === 'xml' ? 'image/svg+xml' : 'text/html');
      const parseError = doc.querySelector('parsererror')?.textContent ?? null;
      const scripts = doc.querySelectorAll('script').length;
      const inlineHandlers: string[] = [];
      const externalUrls: string[] = [];

      const allElements = doc.querySelectorAll('*');
      allElements.forEach((el) => {
        for (const attr of Array.from(el.attributes)) {
          const name = attr.name.toLowerCase();
          const val = attr.value.trim();
          if (name.startsWith('on')) {
            inlineHandlers.push(`${el.tagName}[${name}]`);
          }
          if (
            (name === 'href' || name === 'xlink:href' || name === 'src') &&
            /^https?:\/\//i.test(val)
          ) {
            externalUrls.push(`${el.tagName}[${name}]=${val}`);
          }
        }
      });

      return { parseError, scripts, inlineHandlers, externalUrls };
    },
    { src: markup, parseMode: mode }
  );

  expect(inspection.parseError, `${mode} parseError`).toBeNull();
  expect(inspection.scripts, `<script> elements found in ${mode}`).toBe(0);
  expect(inspection.inlineHandlers, `Inline on* handlers found in ${mode}`).toEqual([]);
  expect(inspection.externalUrls, `External URLs found in ${mode}`).toEqual([]);
}

test.describe('Task C: Automated Export Validation (DXF, CSV, SVG, Print HTML/Popup)', () => {
  test('validates Academic DXF and SVG exports via dxf-parser and XML DOMParser', async ({
    page,
  }) => {
    await page.goto('#/studio');
    await page.getByRole('button', { name: /Export \/ DWG/i }).click();
    await expect(page.getByText(/Export AutoCAD Drawing Sheet/i)).toBeVisible();

    const [dxfDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: /AutoCAD Native Vector CAD/i }).click(),
    ]);
    const dxfPath = await dxfDownload.path();
    expect(dxfPath).toBeTruthy();
    const dxfText = fs.readFileSync(dxfPath as string, 'utf8');

    const parsedDxf = validateDxfDocument(dxfText, {
      expectedLayers: ['VISIBLE', 'HIDDEN', 'CENTER', 'ISOMETRIC', 'BORDER', 'TITLEBLOCK', 'TEXT'],
      bounds: { minX: -5, maxX: 430, minY: -5, maxY: 310 },
      label: 'Academic-A3-DXF',
    });
    expect(parsedDxf.entities.length).toBeGreaterThan(20);

    const [svgDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: /Scalable Vector Drawing \(SVG\)/i }).click(),
    ]);
    const svgPath = await svgDownload.path();
    expect(svgPath).toBeTruthy();
    const svgText = fs.readFileSync(svgPath as string, 'utf8');
    await assertSvgOrHtmlSafeAndWellFormed(page, svgText, 'xml');
  });

  test('validates Pro DXF exports in Metric (mm) and Imperial (inches) including exact wall lengths', async ({
    page,
  }) => {
    await page.goto('#/pro/floor-plan');
    await expect(page.locator('#pro-active-stage')).toBeVisible();

    // 1. Metric Pro DXF
    await page.getByRole('button', { name: /^Export$/i }).click();
    const [metricDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: /AutoCAD \.DXF/i }).click(),
    ]);
    const metricPath = await metricDownload.path();
    expect(metricPath).toBeTruthy();
    const metricDxf = fs.readFileSync(metricPath as string, 'utf8');
    const parsedMetric = validateDxfDocument(metricDxf, {
      expectedLayers: ['A-WALL', 'A-DOOR', 'S-COLS', 'E-LITE', 'P-PIPE', 'M-HVAC', 'A-DIMS'],
      bounds: { minX: -5000, maxX: 30000, minY: -5000, maxY: 30000 },
      label: 'Pro-Metric-DXF',
    });

    const metricWallLines = parsedMetric.entities.filter(
      (e) => e.layer === 'A-WALL' && e.type === 'LINE'
    ) as ExtendedEntity[];
    expect(metricWallLines.length).toBeGreaterThan(0);
    const metricLengths = metricWallLines.map((e) => {
      const verts = e.vertices ?? [];
      return Math.hypot(
        (verts[1]?.x ?? 0) - (verts[0]?.x ?? 0),
        (verts[1]?.y ?? 0) - (verts[0]?.y ?? 0)
      );
    });
    // Default 2BHK project has 230 mm exterior wall thickness spans and 4040 mm continuous wall span
    expect(metricLengths.some((len) => Math.abs(len - 230) < 0.05)).toBe(true);
    expect(metricLengths.some((len) => Math.abs(len - 4040) < 0.5)).toBe(true);

    // 2. Toggle to Imperial (inches) and export Pro Imperial DXF
    await page.locator('button[title*="Click to switch"]').first().click();
    await page.getByRole('button', { name: /^Export$/i }).click();
    const [impDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: /AutoCAD \.DXF/i }).click(),
    ]);
    const impPath = await impDownload.path();
    expect(impPath).toBeTruthy();
    const impDxf = fs.readFileSync(impPath as string, 'utf8');
    const parsedImp = validateDxfDocument(impDxf, {
      expectedLayers: ['A-WALL', 'A-DOOR', 'S-COLS', 'E-LITE', 'P-PIPE', 'M-HVAC', 'A-DIMS'],
      bounds: { minX: -250, maxX: 1200, minY: -250, maxY: 1200 },
      label: 'Pro-Imperial-DXF',
    });

    const impWallLines = parsedImp.entities.filter(
      (e) => e.layer === 'A-WALL' && e.type === 'LINE'
    ) as ExtendedEntity[];
    const impLengths = impWallLines.map((e) => {
      const verts = e.vertices ?? [];
      return Math.hypot(
        (verts[1]?.x ?? 0) - (verts[0]?.x ?? 0),
        (verts[1]?.y ?? 0) - (verts[0]?.y ?? 0)
      );
    });
    expect(impLengths.some((len) => Math.abs(len - 230 / 25.4) < 0.05)).toBe(true);
    expect(impLengths.some((len) => Math.abs(len - 4040 / 25.4) < 0.1)).toBe(true);
  });

  test('validates BOQ CSV parsing, quoting, formula-injection escaping, area decimals, hostile SVG/HTML escaping, and Print popup', async ({
    page,
  }) => {
    // Intercept window.open -> after document.close() replace print() to record opener call without native print dialog blocking
    await page.addInitScript(() => {
      const origOpen = window.open;
      const w = window as unknown as { __vdPrintPopupCalls?: number };
      w.__vdPrintPopupCalls = 0;

      window.open = function patchedOpen(...args: Parameters<typeof window.open>) {
        const popup = origOpen.apply(window, args);
        if (popup) {
          try {
            const origClose = popup.document.close.bind(popup.document);
            popup.document.close = function patchedClose() {
              origClose();
              popup.print = () => {
                w.__vdPrintPopupCalls = (w.__vdPrintPopupCalls ?? 0) + 1;
              };
            };
          } catch {
            // ignore
          }
        }
        return popup;
      };
    });

    await page.goto('#/pro/floor-plan');
    await expect(page.locator('#pro-active-stage')).toBeVisible();

    // Inject hostile strings through real UI (Room Label + GFC Sheet Settings)
    const hostileRoom = 'Hall <script>alert(1)</script> "Main"\nLine2';
    const hostileClient = '=CMD("calc") & "Owner" <img src=x onerror=alert(9)>';
    const hostileTitle = 'Tower +1@2 <script>evil()</script> "GFC"';

    await page.getByLabel('Room Label').fill(hostileRoom);
    await page.getByTitle('GFC Sheet & Title Block Settings').click();
    await page.getByLabel('Project Title').fill(hostileTitle);
    await page.getByLabel('Client Name').fill(hostileClient);
    await page
      .getByRole('button', { name: /^Save & Close$/i })
      .first()
      .click();

    // 1. Validate BOQ CSV download with csv-parse/sync
    await page.getByRole('button', { name: /^Export$/i }).click();
    const [csvDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: /BOQ & Schedules \(\.CSV\)/i }).click(),
    ]);
    const csvPath = await csvDownload.path();
    expect(csvPath).toBeTruthy();
    const csvText = fs.readFileSync(csvPath as string, 'utf8');

    const records = parseCsv(csvText, { relax_column_count: true }) as string[][];
    expect(records.length).toBeGreaterThan(15);

    // Every cell across entire CSV must not start with unescaped spreadsheet formula chars unless plain negative number
    for (let r = 0; r < records.length; r++) {
      for (let c = 0; c < records[r].length; c++) {
        const cell = records[r][c];
        if (/^[=+\-@]/.test(cell)) {
          expect(
            /^-?\d+(\.\d+)?$/.test(cell.trim()),
            `Formula-injection risk cell at row ${r} col ${c}: ${JSON.stringify(cell)}`
          ).toBe(true);
        }
      }
    }

    // Check section column counts strictly & verify package amount sum vs grand total & 2-decimal area rows
    const boqHeaderIdx = records.findIndex((r) => r[0] === 'Item No');
    const boqTotalIdx = records.findIndex((r) =>
      (r[1] ?? '').includes('ESTIMATED GRAND TOTAL (EXCL. TAX)')
    );
    expect(boqHeaderIdx).toBeGreaterThan(-1);
    expect(boqTotalIdx).toBeGreaterThan(boqHeaderIdx);

    let lineAmountSum = 0;
    for (let i = boqHeaderIdx; i <= boqTotalIdx; i++) {
      expect(records[i].length, `Inconsistent column count at BOQ row ${i}`).toBe(6);
      if (i > boqHeaderIdx && i < boqTotalIdx) {
        const unit = records[i][2];
        const qtyStr = records[i][3];
        if (unit === 'm²' || unit === 'sq.ft') {
          expect(qtyStr).toMatch(/^\d+\.\d{2}$/);
        }
        lineAmountSum += Number(records[i][5]);
      }
    }
    const reportedGrandTotal = Number(records[boqTotalIdx][5]);
    expect(Math.abs(reportedGrandTotal - lineAmountSum)).toBeLessThanOrEqual(0.05);

    const concreteHdrIdx = records.findIndex((r) => r[0] === 'Element' && r[1] === 'Volume (m3)');
    expect(concreteHdrIdx).toBeGreaterThan(-1);
    for (let i = concreteHdrIdx; i <= concreteHdrIdx + 6; i++) {
      expect(records[i].length).toBe(3);
    }

    const joineryHdrIdx = records.findIndex((r) => r[0] === 'Tag' && r[1] === 'Opening Type');
    expect(joineryHdrIdx).toBeGreaterThan(-1);
    for (let i = joineryHdrIdx; i < records.length; i++) {
      if (records[i].length === 1 && records[i][0] === '') continue;
      expect(records[i].length).toBe(7);
    }

    // 2. Validate GFC SVG download with hostile project/room strings (well-formed XML + escaped + zero scripts/handlers/external URLs)
    await page.getByRole('button', { name: /^Export$/i }).click();
    const [gfcSvgDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: /GFC Drawing Sheet \(\.SVG\)/i }).click(),
    ]);
    const gfcSvgPath = await gfcSvgDownload.path();
    expect(gfcSvgPath).toBeTruthy();
    const gfcSvgText = fs.readFileSync(gfcSvgPath as string, 'utf8');

    await assertSvgOrHtmlSafeAndWellFormed(page, gfcSvgText, 'xml');
    expect(gfcSvgText).not.toContain('<script>');
    expect(gfcSvgText).not.toContain('<img src=x');
    expect(gfcSvgText).toContain('&lt;script&gt;');

    // 3. Validate Print GFC Sheet popup opens cleanly, has zero inline scripts, valid HTML/SVG, and opener invokes print()
    await page.getByRole('button', { name: /^Export$/i }).click();
    const [popup] = await Promise.all([
      page.waitForEvent('popup'),
      page.getByRole('button', { name: /Print GFC Sheet/i }).click(),
    ]);
    await popup.waitForLoadState('domcontentloaded');
    const popupHtml = await popup.content();

    await assertSvgOrHtmlSafeAndWellFormed(page, popupHtml, 'html');
    expect(await popup.locator('script').count()).toBe(0);
    expect(await popup.locator('svg').count()).toBeGreaterThan(0);
    expect(popupHtml).not.toContain('<img src=x');

    await expect
      .poll(async () =>
        page.evaluate(
          () => (window as unknown as { __vdPrintPopupCalls?: number }).__vdPrintPopupCalls ?? 0
        )
      )
      .toBeGreaterThanOrEqual(1);

    await popup.close();
  });
});
