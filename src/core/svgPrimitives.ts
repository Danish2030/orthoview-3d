/**
 * Escapes unsafe XML characters before embedding user labels into generated SVG sheets.
 */
export function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Escapes unsafe HTML characters (including single quotes) for generated HTML documents.
 */
export function escapeHtml(str: string): string {
  return escapeXml(str).replace(/'/g, '&#39;');
}

/**
 * Removes dangerous executable tags and inline event handler attributes from SVG strings
 * prior to embedding in a print window HTML document.
 */
export function stripUnsafeSvgMarkup(svg: string): string {
  return svg
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
}

const SAFE_HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;

/**
 * Restricts stroke/fill color values to valid hex codes or safe keywords so malformed
 * persisted color preferences cannot inject SVG attributes.
 */
export function sanitizeSvgColor(value: string | undefined, fallback = '#000000'): string {
  if (!value) return fallback;
  const trimmed = value.trim();
  if (SAFE_HEX_COLOR_RE.test(trimmed)) return trimmed;
  if (trimmed === 'none' || trimmed === 'currentColor' || trimmed === 'transparent') {
    return trimmed;
  }
  return fallback;
}
