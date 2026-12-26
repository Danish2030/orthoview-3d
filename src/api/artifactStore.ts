import { randomBytes } from 'node:crypto';
import { INLINE_ARTIFACT_LIMIT_BYTES } from './schemas';

export type ArtifactStorageMode = 'vercel-blob' | 'inline-fallback';

export interface StoredArtifact {
  format: string;
  filename: string;
  contentType: string;
  sizeBytes: number;
  storageMode: ArtifactStorageMode;
  url?: string;
  expiresAt?: string;
  omittedReason?: string;
}

export interface ArtifactPutInput {
  format: string;
  bytes: Uint8Array | string;
  filename: string;
  contentType: string;
  ttlSeconds?: number;
}

export interface ArtifactStore {
  readonly mode: ArtifactStorageMode;
  put(input: ArtifactPutInput): Promise<StoredArtifact>;
}

function toUint8Array(data: Uint8Array | string): Uint8Array {
  if (typeof data === 'string') {
    return new Uint8Array(Buffer.from(data, 'utf8'));
  }
  return data;
}

const MAX_ARTIFACT_FILENAME_LENGTH = 100;
const ALLOWED_ARTIFACT_EXTENSIONS: Record<string, string> = {
  dxf: 'dxf',
  svg: 'svg',
  csv: 'csv',
  stl: 'stl',
};

const ALLOWED_ARTIFACT_CONTENT_TYPES: Record<string, string> = {
  dxf: 'application/dxf',
  svg: 'image/svg+xml',
  csv: 'text/csv; charset=utf-8',
  stl: 'model/stl',
};

export function resolveSafeArtifactContentType(
  format: string,
  requestedContentType: string
): string {
  const normalizedFormat = format.trim().toLowerCase();
  const expectedMime = ALLOWED_ARTIFACT_CONTENT_TYPES[normalizedFormat];
  if (!expectedMime) {
    throw new Error('Disallowed artifact format.');
  }
  const normalizedRequested = requestedContentType
    .trim()
    .toLowerCase()
    .replace(/\s*;\s*/g, '; ');
  if (normalizedRequested !== expectedMime) {
    throw new Error('Disallowed artifact content type.');
  }
  return expectedMime;
}

export function sanitizeFilename(name: string, format?: string): string {
  const leaf = name.split(/[\\/]/).pop() ?? '';
  let cleaned = leaf
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/\.{2,}/g, '_')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/^[._-]+/, '');

  const expectedExt = format ? ALLOWED_ARTIFACT_EXTENSIONS[format.toLowerCase()] : undefined;
  if (expectedExt) {
    const dotIndex = cleaned.lastIndexOf('.');
    const stemRaw = dotIndex > 0 ? cleaned.slice(0, dotIndex) : cleaned;
    const stem =
      stemRaw
        .replace(/[.]+/g, '_')
        .replace(/^[._-]+|[._-]+$/g, '')
        .slice(0, MAX_ARTIFACT_FILENAME_LENGTH - expectedExt.length - 1) || 'export';
    return `${stem}.${expectedExt}`;
  }

  cleaned = cleaned.slice(0, MAX_ARTIFACT_FILENAME_LENGTH).replace(/^[._-]+/, '');
  return cleaned || 'export.dat';
}

export class VercelBlobArtifactStore implements ArtifactStore {
  readonly mode: ArtifactStorageMode = 'vercel-blob';
  private readonly token: string;
  private readonly fetchFn: typeof fetch;
  private readonly prefix: string;

  constructor(token: string, fetchFn: typeof fetch = fetch, prefix = 'vectordesk-api-exports') {
    this.token = token;
    this.fetchFn = fetchFn;
    this.prefix = prefix.replace(/^\/+|\/+$/g, '');
  }

  async put(input: ArtifactPutInput): Promise<StoredArtifact> {
    const raw = toUint8Array(input.bytes);
    const sizeBytes = raw.byteLength;
    const safeContentType = resolveSafeArtifactContentType(input.format, input.contentType);
    const safeName = sanitizeFilename(input.filename, input.format);
    const randomPrefix = randomBytes(16).toString('hex');
    const pathname = `${this.prefix}/${randomPrefix}-${safeName}`;
    const ttl = input.ttlSeconds ?? 3600;
    const expiresAt = new Date(Date.now() + ttl * 1000).toISOString();

    const bodyCopy = Buffer.from(raw);
    const response = await this.fetchFn(`https://blob.vercel-storage.com/${pathname}`, {
      method: 'PUT',
      headers: {
        authorization: `Bearer ${this.token}`,
        'x-api-version': '7',
        'x-content-type': safeContentType,
        'x-content-disposition': `attachment; filename="${safeName}"`,
        'x-cache-control-max-age': String(ttl),
      },
      body: bodyCopy,
      signal: AbortSignal.timeout(15_000),
    });

    if (!response.ok) {
      await response.body?.cancel().catch(() => {});
      throw new Error('Upstream artifact storage upload failed.');
    }

    const payload = (await response.json()) as { url?: string; downloadUrl?: string };
    return {
      format: input.format,
      filename: safeName,
      contentType: safeContentType,
      sizeBytes,
      storageMode: 'vercel-blob',
      url: payload.downloadUrl ?? payload.url,
      expiresAt,
    };
  }
}

export class InlineFallbackArtifactStore implements ArtifactStore {
  readonly mode: ArtifactStorageMode = 'inline-fallback';
  private readonly maxInlineBytes: number;

  constructor(maxInlineBytes = INLINE_ARTIFACT_LIMIT_BYTES) {
    this.maxInlineBytes = maxInlineBytes;
  }

  async put(input: ArtifactPutInput): Promise<StoredArtifact> {
    const raw = toUint8Array(input.bytes);
    const sizeBytes = raw.byteLength;
    const safeContentType = resolveSafeArtifactContentType(input.format, input.contentType);
    const safeName = sanitizeFilename(input.filename, input.format);
    const ttl = input.ttlSeconds ?? 3600;
    const expiresAt = new Date(Date.now() + ttl * 1000).toISOString();

    if (sizeBytes > this.maxInlineBytes) {
      return {
        format: input.format,
        filename: safeName,
        contentType: safeContentType,
        sizeBytes,
        storageMode: 'inline-fallback',
        expiresAt,
        omittedReason: `Artifact size (${sizeBytes} B) exceeds inline fallback cap of ${this.maxInlineBytes} bytes. Enable object storage for large exports.`,
      };
    }

    const b64 = Buffer.from(raw).toString('base64');
    const dataUrlMime = safeContentType.replace(/;\s+/g, ';');
    return {
      format: input.format,
      filename: safeName,
      contentType: safeContentType,
      sizeBytes,
      storageMode: 'inline-fallback',
      url: `data:${dataUrlMime};base64,${b64}`,
      expiresAt,
    };
  }
}

export function createArtifactStore(
  delivery: 'auto' | 'inline' = 'auto',
  env: { BLOB_READ_WRITE_TOKEN?: string } = process.env
): ArtifactStore {
  const token = env.BLOB_READ_WRITE_TOKEN?.trim();
  if (delivery !== 'inline' && token) {
    return new VercelBlobArtifactStore(token);
  }
  return new InlineFallbackArtifactStore(INLINE_ARTIFACT_LIMIT_BYTES);
}
