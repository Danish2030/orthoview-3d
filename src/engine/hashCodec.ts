import { MAX_JSON_DEPTH, safeJsonParse } from '../core/jsonSafety';
import { ProProjectState, sanitizeProProject } from '../types/pro';

export const PROJECT_HASH_PREFIX = '#project=';
export const MAX_ENCODED_HASH_CHARS = 65_536;
export const MAX_DECOMPRESSED_JSON_BYTES = 262_144;

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder('utf-8', { fatal: true });

function canonicalizeValue(val: unknown): unknown {
  if (Array.isArray(val)) {
    return val.map(canonicalizeValue);
  }
  if (val && typeof val === 'object') {
    const record = val as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(record).sort()) {
      const entry = record[key];
      if (entry !== undefined) {
        sorted[key] = canonicalizeValue(entry);
      }
    }
    return sorted;
  }
  return val;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  const chunkSize = 8192;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    let chunkStr = '';
    for (let j = 0; j < slice.length; j += 1) {
      chunkStr += String.fromCharCode(slice[j]);
    }
    binary += chunkStr;
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(token: string, maxDecodedBytes: number): Uint8Array {
  if (!/^[A-Za-z0-9_-]+$/.test(token)) {
    throw new Error('Malformed base64url project payload.');
  }
  const estimatedDecodedBytes = Math.floor((token.length * 3) / 4);
  if (estimatedDecodedBytes > maxDecodedBytes) {
    throw new Error(`Encoded project payload exceeds ${maxDecodedBytes} byte limit.`);
  }
  const padLen = (4 - (token.length % 4)) % 4;
  const base64 = token.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat(padLen);
  const binary = atob(base64);
  if (binary.length > maxDecodedBytes) {
    throw new Error(`Decoded project payload exceeds ${maxDecodedBytes} byte limit.`);
  }
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function compressDeflateRaw(input: Uint8Array): Promise<Uint8Array> {
  const stream = new CompressionStream('deflate-raw');
  const writer = stream.writable.getWriter();
  const reader = stream.readable.getReader();

  const writePromise = (async () => {
    const bufferCopy = new Uint8Array(input.byteLength);
    bufferCopy.set(input);
    await writer.write(bufferCopy);
    await writer.close();
  })();

  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      totalBytes += value.byteLength;
      chunks.push(value);
    }
  }
  await writePromise;

  const out = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

async function decompressDeflateRawBounded(
  compressed: Uint8Array,
  maxOutputBytes: number
): Promise<Uint8Array> {
  if (typeof DecompressionStream !== 'function') {
    throw new Error('DecompressionStream is unavailable in this runtime.');
  }
  const stream = new DecompressionStream('deflate-raw');
  const writer = stream.writable.getWriter();
  const reader = stream.readable.getReader();

  const writePromise = (async () => {
    const bufferCopy = new Uint8Array(compressed.byteLength);
    bufferCopy.set(compressed);
    await writer.write(bufferCopy);
    await writer.close();
  })().catch(() => {
    // Ignore downstream close errors when reader aborts on oversized payloads
  });

  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      totalBytes += value.byteLength;
      if (totalBytes > maxOutputBytes) {
        await reader.cancel('Decompressed payload exceeds size cap.');
        throw new Error(`Decompressed project payload exceeds ${maxOutputBytes} byte limit.`);
      }
      chunks.push(value);
    }
  }
  await writePromise;

  const out = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

export function extractProjectHashToken(rawHashOrToken: string): string | null {
  const trimmed = rawHashOrToken.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith(PROJECT_HASH_PREFIX)) {
    return trimmed.slice(PROJECT_HASH_PREFIX.length);
  }
  const hashIdx = trimmed.indexOf('#project=');
  if (hashIdx >= 0) {
    return trimmed.slice(hashIdx + '#project='.length);
  }
  if (trimmed.startsWith('v1z.') || trimmed.startsWith('v1u.')) {
    return trimmed;
  }
  return null;
}

/**
 * Deterministically serializes and encodes a Pro project into a size-capped `#project=...` hash fragment.
 * Uses native `CompressionStream('deflate-raw')` (`v1z.`) when available, with `v1u.` fallback.
 */
export async function encodeProjectToHash(rawProject: unknown): Promise<string> {
  const sanitized = sanitizeProProject(rawProject);
  const canonical = canonicalizeValue(sanitized);
  const jsonBytes = textEncoder.encode(JSON.stringify(canonical));
  if (jsonBytes.byteLength > MAX_DECOMPRESSED_JSON_BYTES) {
    throw new Error(
      `Project JSON (${jsonBytes.byteLength} B) exceeds ${MAX_DECOMPRESSED_JSON_BYTES} B hash limit.`
    );
  }

  let token: string;
  if (typeof CompressionStream === 'function') {
    const deflated = await compressDeflateRaw(jsonBytes);
    token = `v1z.${bytesToBase64Url(deflated)}`;
  } else {
    token = `v1u.${bytesToBase64Url(jsonBytes)}`;
  }

  const fragment = `${PROJECT_HASH_PREFIX}${token}`;
  if (fragment.length > MAX_ENCODED_HASH_CHARS) {
    throw new Error(
      `Encoded project hash (${fragment.length} chars) exceeds ${MAX_ENCODED_HASH_CHARS} char limit.`
    );
  }
  return fragment;
}

/**
 * Decodes a `#project=...` hash fragment (or raw `v1z.`/`v1u.` token), enforces byte limits,
 * and returns a strictly sanitized `ProProjectState`.
 */
export async function decodeProjectFromHash(rawHashOrToken: string): Promise<ProProjectState> {
  const token = extractProjectHashToken(rawHashOrToken);
  if (!token) {
    throw new Error('Missing or unrecognized #project= hash payload.');
  }
  if (token.length + PROJECT_HASH_PREFIX.length > MAX_ENCODED_HASH_CHARS) {
    throw new Error(`Project hash exceeds ${MAX_ENCODED_HASH_CHARS} character limit.`);
  }

  let jsonBytes: Uint8Array;
  if (token.startsWith('v1z.')) {
    const compressed = base64UrlToBytes(token.slice(4), MAX_ENCODED_HASH_CHARS);
    jsonBytes = await decompressDeflateRawBounded(compressed, MAX_DECOMPRESSED_JSON_BYTES);
  } else if (token.startsWith('v1u.')) {
    jsonBytes = base64UrlToBytes(token.slice(4), MAX_DECOMPRESSED_JSON_BYTES);
  } else {
    throw new Error('Unsupported project hash codec version.');
  }

  const jsonText = textDecoder.decode(jsonBytes);
  const parsedResult = safeJsonParse(jsonText, MAX_JSON_DEPTH);
  if (!parsedResult.ok) {
    throw new Error(
      parsedResult.reason === 'depth'
        ? `Project payload exceeds maximum JSON nesting depth (${MAX_JSON_DEPTH}).`
        : 'Malformed JSON in project hash payload.'
    );
  }
  const parsed = parsedResult.value;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Decoded project hash payload must be a JSON object.');
  }
  return sanitizeProProject(parsed);
}

export async function tryDecodeProjectFromHash(
  rawHashOrToken: string
): Promise<{ ok: true; project: ProProjectState } | { ok: false; error: string }> {
  try {
    const project = await decodeProjectFromHash(rawHashOrToken);
    return { ok: true, project };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to decode project link.',
    };
  }
}

export function buildViewerProjectUrl(publicBaseUrl: string, encodedHash: string): string {
  const normalizedBase = publicBaseUrl.replace(/\/+$/, '').replace(/#.*$/, '');
  const hash = encodedHash.startsWith('#') ? encodedHash : `#${encodedHash}`;
  return `${normalizedBase}/${hash}`;
}
