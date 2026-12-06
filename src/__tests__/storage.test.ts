import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  backupCorruptProProject,
  backupPreV1ProProject,
  collectStorageBackup,
  CURRENT_STORAGE_SCHEMA_VERSION,
  inspectStorageSchema,
  listCorruptBackupKeys,
  MAX_CORRUPT_BACKUPS,
  PRO_PROJECT_CORRUPT_BACKUP_PREFIX,
  PRO_PROJECT_PRE_V1_BACKUP_KEY,
  readStorageJson,
  removeStorageKey,
  STORAGE_KEYS,
  writeStorageJson,
} from '../utils/storage';

describe('storage helper', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('reads legacy unwrapped JSON and versioned JSON envelopes transparently', () => {
    localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify({ name: 'Alex', initials: 'A' }));
    const legacy = readStorageJson<{ name: string; initials: string } | null>(
      STORAGE_KEYS.USER,
      null
    );
    expect(legacy).toEqual({ name: 'Alex', initials: 'A' });

    writeStorageJson('custom-key', { count: 42 }, { wrapSchemaVersion: true });
    const unwrapped = readStorageJson('custom-key', { count: 0 });
    expect(unwrapped).toEqual({ count: 42 });
  });

  it('recovers gracefully from corrupt JSON and supports custom validators', () => {
    localStorage.setItem(STORAGE_KEYS.PRO_PROJECT, '{not valid json');
    expect(readStorageJson(STORAGE_KEYS.PRO_PROJECT, { ok: true })).toEqual({ ok: true });

    localStorage.setItem('validated', JSON.stringify({ n: -5 }));
    const validated = readStorageJson(
      'validated',
      { n: 10 },
      {
        validate: (raw) => {
          const v = raw as { n?: number };
          return { n: typeof v?.n === 'number' && v.n > 0 ? v.n : 10 };
        },
      }
    );
    expect(validated).toEqual({ n: 10 });
  });

  it('notifies onQuotaExceeded when localStorage throws QuotaExceededError', () => {
    const onQuotaExceeded = vi.fn();
    const storageTarget =
      typeof Storage !== 'undefined' && localStorage instanceof Storage
        ? Storage.prototype
        : localStorage;
    const setItemSpy = vi.spyOn(storageTarget, 'setItem').mockImplementation(() => {
      const err = new Error('Quota exceeded');
      err.name = 'QuotaExceededError';
      throw err;
    });

    const ok = writeStorageJson(STORAGE_KEYS.PRO_PROJECT, { huge: true }, { onQuotaExceeded });
    expect(ok).toBe(false);
    expect(onQuotaExceeded).toHaveBeenCalledWith(STORAGE_KEYS.PRO_PROJECT);

    setItemSpy.mockRestore();
  });

  it('collects existing VectorDesk keys for backup and removes keys cleanly', () => {
    localStorage.setItem(STORAGE_KEYS.THEME, 'blueprint');
    writeStorageJson(STORAGE_KEYS.USER, { name: 'Tester' });

    const backup = collectStorageBackup();
    expect(backup[STORAGE_KEYS.THEME]).toBe('blueprint');
    expect(backup[STORAGE_KEYS.USER]).toEqual({ name: 'Tester' });

    removeStorageKey(STORAGE_KEYS.USER);
    expect(localStorage.getItem(STORAGE_KEYS.USER)).toBeNull();
  });

  it('detects legacy, current, corrupt, missing, and future schema versions without crashing', () => {
    expect(inspectStorageSchema('missing-key')).toEqual({ status: 'missing', schemaVersion: null });

    localStorage.setItem('bad-key', '{corrupt');
    expect(inspectStorageSchema('bad-key')).toEqual({ status: 'corrupt', schemaVersion: null });

    localStorage.setItem('legacy-key', JSON.stringify({ legacy: true }));
    expect(inspectStorageSchema('legacy-key')).toEqual({ status: 'legacy', schemaVersion: 0 });

    writeStorageJson('current-key', { ok: true }, { wrapSchemaVersion: true });
    expect(inspectStorageSchema('current-key')).toEqual({
      status: 'current',
      schemaVersion: CURRENT_STORAGE_SCHEMA_VERSION,
    });

    const onFutureSchema = vi.fn();
    localStorage.setItem(
      STORAGE_KEYS.PRO_PROJECT,
      JSON.stringify({ __vdSchema: CURRENT_STORAGE_SCHEMA_VERSION + 5, data: { name: 'Future' } })
    );
    expect(inspectStorageSchema(STORAGE_KEYS.PRO_PROJECT)).toEqual({
      status: 'future',
      schemaVersion: CURRENT_STORAGE_SCHEMA_VERSION + 5,
    });
    const result = readStorageJson(
      STORAGE_KEYS.PRO_PROJECT,
      { name: 'Fallback' },
      { onFutureSchema }
    );
    expect(result).toEqual({ name: 'Fallback' });
    expect(onFutureSchema).toHaveBeenCalledWith(CURRENT_STORAGE_SCHEMA_VERSION + 5);
  });

  it('keeps pre-v1 raw backup immutable, prunes corrupt backups to 3, includes backups in collectStorageBackup, and ignores backup quota errors', () => {
    const rawLegacy = JSON.stringify({ name: 'Original Legacy Villa', unitSystem: 'metric' });
    expect(backupPreV1ProProject(rawLegacy)).toBe(true);
    expect(localStorage.getItem(PRO_PROJECT_PRE_V1_BACKUP_KEY)).toBe(rawLegacy);

    // Must never overwrite an existing pre-v1 backup
    expect(backupPreV1ProProject('{"name":"Overwritten?"}')).toBe(false);
    expect(localStorage.getItem(PRO_PROJECT_PRE_V1_BACKUP_KEY)).toBe(rawLegacy);

    // Keep at most MAX_CORRUPT_BACKUPS (3), pruning oldest first
    const key1 = backupCorruptProProject('{bad-1', 1000);
    const key2 = backupCorruptProProject('{bad-2', 2000);
    const key3 = backupCorruptProProject('{bad-3', 3000);
    const key4 = backupCorruptProProject('{bad-4', 4000);
    expect([key1, key2, key3, key4].every(Boolean)).toBe(true);

    const remainingKeys = listCorruptBackupKeys();
    expect(remainingKeys).toHaveLength(MAX_CORRUPT_BACKUPS);
    expect(remainingKeys).toEqual([
      `${PRO_PROJECT_CORRUPT_BACKUP_PREFIX}2000`,
      `${PRO_PROJECT_CORRUPT_BACKUP_PREFIX}3000`,
      `${PRO_PROJECT_CORRUPT_BACKUP_PREFIX}4000`,
    ]);
    expect(localStorage.getItem(`${PRO_PROJECT_CORRUPT_BACKUP_PREFIX}1000`)).toBeNull();

    const backup = collectStorageBackup();
    expect(backup[PRO_PROJECT_PRE_V1_BACKUP_KEY]).toEqual(JSON.parse(rawLegacy));
    expect(backup[`${PRO_PROJECT_CORRUPT_BACKUP_PREFIX}4000`]).toBe('{bad-4');

    // Quota errors while writing backups must return cleanly without throwing
    const storageTarget =
      typeof Storage !== 'undefined' && localStorage instanceof Storage
        ? Storage.prototype
        : localStorage;
    const setSpy = vi.spyOn(storageTarget, 'setItem').mockImplementation(() => {
      const err = new Error('Quota exceeded');
      err.name = 'QuotaExceededError';
      throw err;
    });
    expect(backupCorruptProProject('{bad-5', 5000)).toBeNull();
    localStorage.removeItem(PRO_PROJECT_PRE_V1_BACKUP_KEY);
    setSpy.mockRestore();

    vi.spyOn(storageTarget, 'setItem').mockImplementation(() => {
      const err = new Error('Quota exceeded');
      err.name = 'QuotaExceededError';
      throw err;
    });
    expect(backupPreV1ProProject(rawLegacy)).toBe(false);
    setSpy.mockRestore();
  });
});
