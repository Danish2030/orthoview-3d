/**
 * Shared browser download utilities for generated CAD files (.DXF, .SVG, .STL, .CSV, .PNG).
 */
export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function triggerTextDownload(
  content: string,
  filename: string,
  mimeType = 'text/plain;charset=utf-8;'
): void {
  triggerBlobDownload(new Blob([content], { type: mimeType }), filename);
}
