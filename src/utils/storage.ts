export const STORAGE_KEYS = {
  USER: 'orthoview-user',
  QUESTIONS: 'orthoview-questions-v3',
  TITLE_BLOCK_META: 'orthoview-titleblock-meta',
  TITLE_BLOCK_OPTIONS: 'orthoview-titleblock-options',
  THEME: 'orthoview-theme',
  ACCENT: 'orthoview-accent',
  DAILY_SOLVED: 'orthoview-daily-solved',
  PRO_PROJECT: 'vectordesk-pro-project',
  PRO_GALLERY: 'vectordesk-pro-gallery',
  GALLERY_META: 'vectordesk-gallery-meta',
  WORKSPACE_SETTINGS: 'vectordesk-workspace-settings',
} as const;

export const CURRENT_STORAGE_SCHEMA_VERSION = 1;

export const PRO_PROJECT_PRE_V1_BACKUP_KEY = `${STORAGE_KEYS.PRO_PROJECT}.backup-pre-v1`;
export const PRO_PROJECT_CORRUPT_BACKUP_PREFIX = `${STORAGE_KEYS.PRO_PROJECT}.backup-corrupt-`;
export const MAX_CORRUPT_BACKUPS = 3;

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
 * Lists stored corrupt Pro project backup keys sorted oldest-first.
 */
export function listCorruptBackupKeys(): string[] {
  const keys: Array<{ key: string; ts: number }> = [];
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (!k || !k.startsWith(PRO_PROJECT_CORRUPT_BACKUP_PREFIX)) continue;
      const suffix = Number(k.slice(PRO_PROJECT_CORRUPT_BACKUP_PREFIX.length));
      keys.push({ key: k, ts: Number.isFinite(suffix) ? suffix : 0 });
    }
  } catch {
    return [];
  }
  keys.sort((a, b) => (a.ts !== b.ts ? a.ts - b.ts : a.key.localeCompare(b.key)));
  return keys.map((item) => item.key);
}

/**
 * Preserves raw legacy Pro project string in `vectordesk-pro-project.backup-pre-v1`
 * prior to v1 migration. Never overwrites an existing pre-v1 backup and never throws on quota.
 */
export function backupPreV1ProProject(raw: string): boolean {
  if (!raw) return false;
  try {
    if (localStorage.getItem(PRO_PROJECT_PRE_V1_BACKUP_KEY) !== null) {
      return false;
    }
    localStorage.setItem(PRO_PROJECT_PRE_V1_BACKUP_KEY, raw);
    return true;
  } catch {
    // Quota or storage access errors writing recovery backups must never block app loading
    return false;
  }
}

/**
 * Preserves corrupt Pro project raw text under `vectordesk-pro-project.backup-corrupt-<ts>`,
 * retaining at most MAX_CORRUPT_BACKUPS copies. Never throws on quota.
 */
export function backupCorruptProProject(raw: string, nowMs = Date.now()): string | null {
  if (!raw) return null;
  try {
    const existing = listCorruptBackupKeys();
    const latestKey = existing[existing.length - 1];
    if (latestKey && localStorage.getItem(latestKey) === raw) {
      return latestKey;
    }

    // Prune oldest backups BEFORE writing the new snapshot to free quota cleanly
    const excessCount = existing.length - (MAX_CORRUPT_BACKUPS - 1);
    for (let i = 0; i < excessCount; i += 1) {
      removeStorageKey(existing[i]);
    }

    let ts = nowMs;
    while (localStorage.getItem(`${PRO_PROJECT_CORRUPT_BACKUP_PREFIX}${ts}`) !== null) {
      ts += 1;
    }
    const targetKey = `${PRO_PROJECT_CORRUPT_BACKUP_PREFIX}${ts}`;
    localStorage.setItem(targetKey, raw);
    return targetKey;
  } catch {
    // Quota or storage access errors writing recovery backups must never block app loading
    return null;
  }
}

/**
 * Snapshots all persisted VectorDesk & legacy OrthoView keys plus pre-v1/corrupt backups.
 */
export function collectStorageBackup(): Record<string, unknown> {
  const backup: Record<string, unknown> = {};
  const candidateKeys = new Set<string>(Object.values(STORAGE_KEYS));
  try {
    if (localStorage.getItem(PRO_PROJECT_PRE_V1_BACKUP_KEY) !== null) {
      candidateKeys.add(PRO_PROJECT_PRE_V1_BACKUP_KEY);
    }
  } catch {
    // ignore storage access blocks
  }
  for (const corruptKey of listCorruptBackupKeys()) {
    candidateKeys.add(corruptKey);
  }

  for (const key of candidateKeys) {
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
