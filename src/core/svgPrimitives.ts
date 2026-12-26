/**
 * Strips disallowed XML 1.0 control characters before escaping XML text entities.
 */
function stripInvalidXmlControlChars(str: string): string {
  // eslint-disable-next-line no-control-regex
  return str.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '');
}

/**
 * Escapes unsafe XML characters before embedding user labels into generated SVG sheets.
 */
export function escapeXml(str: string): string {
  return stripInvalidXmlControlChars(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Escapes unsafe HTML characters (including single quotes) for generated HTML documents.
 */
export function escapeHtml(str: string): string {
  return escapeXml(str).replace(/'/g, '&#39;');
}

/**
 * Removes dangerous executable tags, external link/embed tags, dangerous URI schemes,
 * unsafe CSS directives, and inline event handler attributes from SVG strings prior to
 * embedding in a print window HTML document.
 */
export function stripUnsafeSvgMarkup(svg: string): string {
  let current = stripInvalidXmlControlChars(svg);
  for (let pass = 0; pass < 3; pass += 1) {
    const next = current
      .replace(
        /<(script|foreignObject|iframe|object|embed|applet|animate|animateTransform|animateMotion|set|use)\b[^>]*>[\s\S]*?<\/\1>/gi,
        ''
      )
      .replace(
        /<(script|foreignObject|iframe|object|embed|applet|link|meta|base|animate|animateTransform|animateMotion|set|use)\b[^>]*\/?>/gi,
        ''
      )
      .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      .replace(
        /\b(?:xlink:href|href|src)\s*=\s*(?:"\s*(?:javascript|vbscript|data\s*:\s*(?:text\/html|image\/svg\+xml))[^"]*"|'\s*(?:javascript|vbscript|data\s*:\s*(?:text\/html|image\/svg\+xml))[^']*'|\s*(?:javascript|vbscript|data\s*:\s*(?:text\/html|image\/svg\+xml))[^\s>]*)/gi,
        ''
      )
      .replace(/@import\b[^;]*(?:;|$)/gi, '')
      .replace(/expression\s*\(/gi, 'blocked(');
    if (next === current) break;
    current = next;
  }
  return current;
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
