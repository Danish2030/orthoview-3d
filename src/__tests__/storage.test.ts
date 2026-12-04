import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  collectStorageBackup,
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
});
