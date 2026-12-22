import { randomUUID } from 'node:crypto';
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

function sanitizeFilename(name: string): string {
  const cleaned = name.replace(/[^a-zA-Z0-9._-]/g, '_');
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
    const safeName = sanitizeFilename(input.filename);
    const pathname = `${this.prefix}/${randomUUID()}-${safeName}`;
    const ttl = input.ttlSeconds ?? 3600;
    const expiresAt = new Date(Date.now() + ttl * 1000).toISOString();

    const bodyCopy = Buffer.from(raw);
    const response = await this.fetchFn(`https://blob.vercel-storage.com/${pathname}`, {
      method: 'PUT',
      headers: {
        authorization: `Bearer ${this.token}`,
        'x-api-version': '7',
        'x-content-type': input.contentType,
        'x-cache-control-max-age': String(ttl),
      },
      body: bodyCopy,
    });

    if (!response.ok) {
      const errBody = await response.text().catch(() => '');
      throw new Error(
        `Vercel Blob upload failed (${response.status}): ${errBody || response.statusText}`
      );
    }

    const payload = (await response.json()) as { url?: string; downloadUrl?: string };
    return {
      format: input.format,
      filename: safeName,
      contentType: input.contentType,
      sizeBytes,
      storageMode: 'vercel-blob',
      url: payload.url ?? payload.downloadUrl,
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
    const safeName = sanitizeFilename(input.filename);
    const ttl = input.ttlSeconds ?? 3600;
    const expiresAt = new Date(Date.now() + ttl * 1000).toISOString();

    if (sizeBytes > this.maxInlineBytes) {
      return {
        format: input.format,
        filename: safeName,
        contentType: input.contentType,
        sizeBytes,
        storageMode: 'inline-fallback',
        expiresAt,
        omittedReason: `Artifact size (${sizeBytes} B) exceeds inline fallback cap of ${this.maxInlineBytes} bytes. Configure BLOB_READ_WRITE_TOKEN for object-storage URLs.`,
      };
    }

    const b64 = Buffer.from(raw).toString('base64');
    return {
      format: input.format,
      filename: safeName,
      contentType: input.contentType,
      sizeBytes,
      storageMode: 'inline-fallback',
      url: `data:${input.contentType};base64,${b64}`,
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
