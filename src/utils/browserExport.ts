import {
  sanitizeDownloadFilename,
  triggerBlobDownload,
  triggerTextDownload,
} from '../core/download';
import { escapeXml, stripUnsafeSvgMarkup } from '../core/svgPrimitives';
import type { ProProjectState } from '../types/pro';
import {
  buildAcademicPrintHtml,
  buildAutoCADDXF,
  buildAutoCADSheetSVG,
  type ExportFormat,
  type SheetExportParams,
} from './exportDrawingSheet';
import { runStlExportAsync } from './exportWorkerClient';
import {
  type BoqRow,
  buildBoqCsv,
  buildGfcPrintHtml,
  buildGfcSheetSvg,
  buildProProjectDxf,
} from './proExport';

export function exportProjectAsDxf(project: ProProjectState): void {
  const isImperial = project.unitSystem === 'imperial';
  const dxfContent = buildProProjectDxf(project);
  const safeName =
    project.name
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '_')
      .replace(/^_+|_+$/g, '') || 'vectordesk_project';
  triggerTextDownload(
    dxfContent,
    sanitizeDownloadFilename(`${safeName}_vector_cad_${isImperial ? 'imperial' : 'metric'}.dxf`),
    'application/dxf'
  );
}

export function captureLiveProStageSvgMarkup(): string | undefined {
  if (typeof document === 'undefined') return undefined;
  const liveSvg = document.querySelector('#pro-active-stage svg') as SVGSVGElement | null;
  if (!liveSvg) return undefined;
  const vb = escapeXml(liveSvg.getAttribute('viewBox') || '0 0 1000 800');
  const clone = liveSvg.cloneNode(true) as SVGSVGElement;
  const serializedInner = stripUnsafeSvgMarkup(
    clone.innerHTML
      .replace(/currentColor/g, '#0f172a')
      .replace(/var\(--accent-hex\)/g, '#0284c7')
      .replace(/var\(--accent-soft\)/g, 'rgba(2,132,199,0.12)')
  );
  return `<svg viewBox="${vb}">${serializedInner}</svg>`;
}

/**
 * Downloads active GFC SVG Sheet directly.
 */
export function exportGfcSvgSheetFile(
  project: ProProjectState,
  innerSvgOrModule?: string,
  title?: string
): void {
  const sheetTitle =
    title ||
    (innerSvgOrModule && !innerSvgOrModule.trim().startsWith('<')
      ? innerSvgOrModule.toUpperCase().replace(/-/g, ' ')
      : 'GFC WORKING DRAWING');
  const resolvedInner =
    innerSvgOrModule && innerSvgOrModule.trim().startsWith('<')
      ? innerSvgOrModule
      : (captureLiveProStageSvgMarkup() ?? innerSvgOrModule ?? '');
  const fullSvg = buildGfcSheetSvg(project, resolvedInner, sheetTitle);
  const safeName =
    sheetTitle
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '_')
      .replace(/^_+|_+$/g, '') || 'vectordesk_sheet';
  triggerTextDownload(
    fullSvg,
    sanitizeDownloadFilename(`${safeName}_gfc_sheet.svg`),
    'image/svg+xml'
  );
}

export function exportBoqAsCsv(project: ProProjectState, boqRows?: BoqRow[]): void {
  const csvContent = buildBoqCsv(project, boqRows);
  const safeName =
    project.name
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '_')
      .replace(/^_+|_+$/g, '') || 'vectordesk_project';
  triggerTextDownload(
    csvContent,
    sanitizeDownloadFilename(`${safeName}_boq_schedule.csv`),
    'text/csv;charset=utf-8;'
  );
}

/**
 * Triggers print-ready GFC Sheet (.PDF via browser print) with exact page sizing & zero clipping.
 */
export function printGfcSheet(
  svgOrProject: string | ProProjectState,
  innerSvgOrModule?: string,
  title?: string
): void {
  let svgString = typeof svgOrProject === 'string' ? svgOrProject : '';
  let pageSize = 'A3 landscape';
  let docTitle = 'VectorDesk — GFC Sheet Print';

  if (typeof svgOrProject !== 'string') {
    const sheetTitle =
      title ||
      (innerSvgOrModule && !innerSvgOrModule.trim().startsWith('<')
        ? innerSvgOrModule.toUpperCase().replace(/-/g, ' ')
        : 'GFC PRINT SHEET');
    const resolvedInner =
      innerSvgOrModule && innerSvgOrModule.trim().startsWith('<')
        ? innerSvgOrModule
        : (captureLiveProStageSvgMarkup() ?? innerSvgOrModule ?? '');
    pageSize = `${svgOrProject.gfcMeta.sheetSize} landscape`;
    docTitle = `${svgOrProject.gfcMeta.projectTitle} — ${sheetTitle}`;
    svgString = buildGfcSheetSvg(svgOrProject, resolvedInner, sheetTitle);
  } else if (title) {
    docTitle = title;
  }

  const printWindow = window.open('', '_blank');
  if (!printWindow) return;
  try {
    printWindow.opener = null;
  } catch {
    // ignore read-only opener property in restrictive contexts
  }

  printWindow.document.write(buildGfcPrintHtml(svgString, pageSize, docTitle));
  printWindow.document.close();
  printWindow.focus();
  setTimeout(() => {
    printWindow.print();
  }, 300);
}

export async function exportSheetInFormat(
  format: ExportFormat,
  params: SheetExportParams
): Promise<void> {
  const safeName = params.solidName.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '') || 'solid';
  const baseFilename = sanitizeDownloadFilename(
    `VectorDesk_${safeName}_${params.dimensions.length}x${params.dimensions.width}x${params.dimensions.height}`,
    'VectorDesk_solid'
  ).replace(/\.[^.]+$/, '');

  if (format === 'dxf') {
    const dxf = buildAutoCADDXF(params);
    triggerBlobDownload(new Blob([dxf], { type: 'application/dxf' }), `${baseFilename}.dxf`);
    return;
  }

  if (format === 'stl') {
    const stl = await runStlExportAsync(params.geometry, params.solidName);
    triggerBlobDownload(new Blob([stl], { type: 'model/stl' }), `${baseFilename}.stl`);
    return;
  }

  const svgStr = buildAutoCADSheetSVG(params);

  if (format === 'svg') {
    triggerBlobDownload(
      new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' }),
      `${baseFilename}.svg`
    );
    return;
  }

  if (format === 'pdf') {
    const win = window.open('', '_blank', 'width=1200,height=850');
    if (win) {
      try {
        win.opener = null;
      } catch {
        // ignore read-only opener property in restrictive contexts
      }
      win.document.write(buildAcademicPrintHtml(svgStr, `${baseFilename} — A3 AutoCAD Sheet`));
      win.document.close();
      win.focus();
      setTimeout(() => {
        win.print();
      }, 250);
    } else {
      triggerBlobDownload(
        new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' }),
        `${baseFilename}.svg`
      );
    }
    return;
  }

  await new Promise<void>((resolve, reject) => {
    const img = new Image();
    const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);

    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 2400;
        canvas.height = 1697;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          canvas.toBlob((pngBlob) => {
            if (pngBlob) triggerBlobDownload(pngBlob, `${baseFilename}_AutoCAD_Sheet.png`);
            URL.revokeObjectURL(url);
            resolve();
          }, 'image/png');
        } else {
          URL.revokeObjectURL(url);
          resolve();
        }
      } catch (e) {
        URL.revokeObjectURL(url);
        reject(e);
      }
    };
    img.onerror = (e) => {
      URL.revokeObjectURL(url);
      reject(e);
    };
    img.src = url;
  });
}

export async function exportSheetAsPNG(params: SheetExportParams): Promise<void> {
  return exportSheetInFormat('png', params);
}
