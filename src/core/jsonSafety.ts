export const MAX_JSON_DEPTH = 32;

export const FORBIDDEN_JSON_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * Performs a zero-recursion linear scan of raw JSON text to reject deeply nested payloads
 * (`> maxDepth`) before `JSON.parse` allocates deep call stacks.
 */
export function assertSafeJsonDepth(rawJson: string, maxDepth = MAX_JSON_DEPTH): boolean {
  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = 0; i < rawJson.length; i += 1) {
    const ch = rawJson.charCodeAt(i);
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === 92 /* \ */) {
        escaped = true;
      } else if (ch === 34 /* " */) {
        inString = false;
      }
      continue;
    }

    if (ch === 34 /* " */) {
      inString = true;
    } else if (ch === 123 /* { */ || ch === 91 /* [ */) {
      depth += 1;
      if (depth > maxDepth) {
        return false;
      }
    } else if (ch === 125 /* } */ || ch === 93 /* ] */) {
      depth = Math.max(0, depth - 1);
    }
  }
  return true;
}

/**
 * Recursively strips prototype-polluting keys (`__proto__`, `constructor`, `prototype`)
 * and verifies maximum object/array depth (`<= maxDepth`). Returns `null` if depth exceeded.
 */
export function sanitizeParsedJsonTree(
  value: unknown,
  maxDepth = MAX_JSON_DEPTH,
  currentDepth = 0
): { ok: true; value: unknown } | { ok: false; reason: 'depth' } {
  if (value === null || typeof value !== 'object') {
    return { ok: true, value };
  }
  if (currentDepth >= maxDepth) {
    return { ok: false, reason: 'depth' };
  }

  if (Array.isArray(value)) {
    const out: unknown[] = [];
    for (let i = 0; i < value.length; i += 1) {
      const child = sanitizeParsedJsonTree(value[i], maxDepth, currentDepth + 1);
      if (!child.ok) return child;
      out.push(child.value);
    }
    return { ok: true, value: out };
  }

  const record = value as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(record)) {
    if (FORBIDDEN_JSON_KEYS.has(key)) continue;
    const child = sanitizeParsedJsonTree(record[key], maxDepth, currentDepth + 1);
    if (!child.ok) return child;
    out[key] = child.value;
  }
  return { ok: true, value: out };
}

/**
 * Parses JSON strictly enforcing maximum nesting depth (`maxDepth`) and stripping
 * `__proto__`, `constructor`, and `prototype` keys cleanly.
 */
export function safeJsonParse(
  rawJson: string,
  maxDepth = MAX_JSON_DEPTH
): { ok: true; value: unknown } | { ok: false; reason: 'depth' | 'syntax' } {
  if (!assertSafeJsonDepth(rawJson, maxDepth)) {
    return { ok: false, reason: 'depth' };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, reason: 'syntax' };
  }
  const clean = sanitizeParsedJsonTree(parsed, maxDepth, 0);
  if (!clean.ok) {
    return { ok: false, reason: 'depth' };
  }
  return clean;
}
