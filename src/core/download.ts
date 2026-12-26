const MAX_DOWNLOAD_FILENAME_LENGTH = 100;

export function sanitizeDownloadFilename(
  filename: string,
  fallback = 'vectordesk_export.dat'
): string {
  const leaf = filename.split(/[\\/]/).pop() ?? '';
  const cleaned = leaf
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/\.{2,}/g, '_')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/^[._-]+/, '');
  if (!cleaned) return fallback;
  if (cleaned.length <= MAX_DOWNLOAD_FILENAME_LENGTH) return cleaned;
  const lastDot = cleaned.lastIndexOf('.');
  if (lastDot > 0 && cleaned.length - lastDot <= 10) {
    const ext = cleaned.slice(lastDot);
    const stem = cleaned.slice(0, MAX_DOWNLOAD_FILENAME_LENGTH - ext.length).replace(/[._-]+$/, '');
    return `${stem || 'export'}${ext}`;
  }
  return cleaned.slice(0, MAX_DOWNLOAD_FILENAME_LENGTH);
}

/**
 * Shared browser download utilities for generated CAD files (.DXF, .SVG, .STL, .CSV, .PNG).
 */
export function triggerBlobDownload(blob: Blob, filename: string): void {
  const safeFilename = sanitizeDownloadFilename(filename);
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = safeFilename;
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
