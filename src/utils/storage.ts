export const STORAGE_KEYS = {
  USER: 'orthoview-user',
  QUESTIONS: 'orthoview-questions-v3',
  TITLE_BLOCK_META: 'orthoview-titleblock-meta',
  TITLE_BLOCK_OPTIONS: 'orthoview-titleblock-options',
  THEME: 'orthoview-theme',
  ACCENT: 'orthoview-accent',
  DAILY_SOLVED: 'orthoview-daily-solved',
  PRO_PROJECT: 'vectordesk-pro-project',
} as const;

export const CURRENT_STORAGE_SCHEMA_VERSION = 1;

export interface StorageSchemaStatus {
  status: 'missing' | 'corrupt' | 'legacy' | 'current' | 'future';
  schemaVersion: number | null;
}

interface VersionedEnvelope {
  __vdSchema: number;
  data: unknown;
}

function isVersionedEnvelope(val: unknown): val is VersionedEnvelope {
  return (
    typeof val === 'object' &&
    val !== null &&
    '__vdSchema' in val &&
    typeof (val as VersionedEnvelope).__vdSchema === 'number' &&
    'data' in val
  );
}

/**
 * Inspects a localStorage key's JSON envelope without throwing or mutating storage.
 */
export function inspectStorageSchema(key: string): StorageSchemaStatus {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return { status: 'missing', schemaVersion: null };
    const parsed: unknown = JSON.parse(raw);
    if (isVersionedEnvelope(parsed)) {
      if (parsed.__vdSchema > CURRENT_STORAGE_SCHEMA_VERSION) {
        return { status: 'future', schemaVersion: parsed.__vdSchema };
      }
      if (parsed.__vdSchema < CURRENT_STORAGE_SCHEMA_VERSION) {
        return { status: 'legacy', schemaVersion: parsed.__vdSchema };
      }
      return { status: 'current', schemaVersion: parsed.__vdSchema };
    }
    return { status: 'legacy', schemaVersion: 0 };
  } catch {
    return { status: 'corrupt', schemaVersion: null };
  }
}

export function isQuotaExceededError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { name?: string; code?: number };
  return (
    e.name === 'QuotaExceededError' ||
    e.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    e.code === 22 ||
    e.code === 1014
  );
}

export interface ReadStorageOptions<T> {
  validate?: (raw: unknown) => T;
  onFutureSchema?: (schemaVersion: number) => void;
}

/**
 * Reads JSON from localStorage cleanly, supporting both unwrapped legacy values
 * and versioned `{ __vdSchema, data }` envelopes without throwing on corrupt entries.
 */
export function readStorageJson<T>(key: string, fallback: T, options?: ReadStorageOptions<T>): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed: unknown = JSON.parse(raw);
    if (isVersionedEnvelope(parsed) && parsed.__vdSchema > CURRENT_STORAGE_SCHEMA_VERSION) {
      options?.onFutureSchema?.(parsed.__vdSchema);
      return fallback;
    }
    const payload = isVersionedEnvelope(parsed) ? parsed.data : parsed;
    if (options?.validate) {
      return options.validate(payload);
    }
    return payload as T;
  } catch {
    return fallback;
  }
}

export interface WriteStorageOptions {
  /** Wrap stored payload with schema version metadata when true. */
  wrapSchemaVersion?: boolean;
  /** Invoked when browser storage quota is exceeded instead of silently failing. */
  onQuotaExceeded?: (key: string) => void;
}

/**
 * Serializes JSON safely into localStorage and surfaces QuotaExceededError cleanly.
 */
export function writeStorageJson<T>(key: string, value: T, options?: WriteStorageOptions): boolean {
  try {
    const payload = options?.wrapSchemaVersion
      ? JSON.stringify({ __vdSchema: CURRENT_STORAGE_SCHEMA_VERSION, data: value })
      : JSON.stringify(value);
    localStorage.setItem(key, payload);
    return true;
  } catch (err) {
    if (isQuotaExceededError(err)) {
      options?.onQuotaExceeded?.(key);
    }
    return false;
  }
}

export function readStorageString(key: string, fallback: string): string {
  try {
    const raw = localStorage.getItem(key);
    return raw !== null ? raw : fallback;
  } catch {
    return fallback;
  }
}

export function writeStorageString(
  key: string,
  value: string,
  onQuotaExceeded?: (key: string) => void
): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch (err) {
    if (isQuotaExceededError(err)) {
      onQuotaExceeded?.(key);
    }
    return false;
  }
}

export function removeStorageKey(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // ignore storage access blocks
  }
}

/**
 * Clears all managed VectorDesk / OrthoView keys from localStorage cleanly.
 */
export function clearManagedStorage(): void {
  for (const key of Object.values(STORAGE_KEYS)) {
    removeStorageKey(key);
  }
}

/**
 * Snapshots all persisted VectorDesk & legacy OrthoView keys for backup/diagnostics.
 */
export function collectStorageBackup(): Record<string, unknown> {
  const backup: Record<string, unknown> = {};
  for (const key of Object.values(STORAGE_KEYS)) {
    try {
      const raw = localStorage.getItem(key);
      if (raw === null) continue;
      try {
        backup[key] = JSON.parse(raw);
      } catch {
        backup[key] = raw;
      }
    } catch {
      // skip blocked key
    }
  }
  return backup;
}
