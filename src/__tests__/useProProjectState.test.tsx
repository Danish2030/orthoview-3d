import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import { PRO_AUTOSAVE_DEBOUNCE_MS, useProProjectState } from '../hooks/useProProjectState';
import { DEFAULT_PRO_PROJECT } from '../types/pro';
import {
  listCorruptBackupKeys,
  PRO_PROJECT_PRE_V1_BACKUP_KEY,
  STORAGE_KEYS,
} from '../utils/storage';

describe('useProProjectState', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('debounces autosave (~300 ms), exposes Saving.../Saved status, and flushes on pagehide & visibilitychange', () => {
    const { result } = renderHook(() => useProProjectState());
    expect(result.current.saveStatus).toBe('saved');

    act(() => {
      result.current.updateProProject({ ...DEFAULT_PRO_PROJECT, name: 'Draft 1' });
    });
    expect(result.current.saveStatus).toBe('saving');
    // Not written before debounce expires
    expect(localStorage.getItem(STORAGE_KEYS.PRO_PROJECT)).toBeNull();

    act(() => {
      vi.advanceTimersByTime(PRO_AUTOSAVE_DEBOUNCE_MS - 50);
    });
    expect(localStorage.getItem(STORAGE_KEYS.PRO_PROJECT)).toBeNull();

    act(() => {
      vi.advanceTimersByTime(60);
    });
    expect(result.current.saveStatus).toBe('saved');
    const persisted = JSON.parse(localStorage.getItem(STORAGE_KEYS.PRO_PROJECT) || '{}') as {
      __vdSchema?: number;
      data?: { name?: string };
    };
    expect(persisted.__vdSchema).toBe(1);
    expect(persisted.data?.name).toBe('Draft 1');

    // Immediate flush on pagehide
    act(() => {
      result.current.updateProProject({ ...DEFAULT_PRO_PROJECT, name: 'Flushed PageHide' });
    });
    expect(result.current.saveStatus).toBe('saving');
    act(() => {
      window.dispatchEvent(new Event('pagehide'));
    });
    expect(result.current.saveStatus).toBe('saved');
    expect(localStorage.getItem(STORAGE_KEYS.PRO_PROJECT)).toContain('Flushed PageHide');

    // Immediate flush on document visibilitychange -> hidden
    act(() => {
      result.current.updateProProject({ ...DEFAULT_PRO_PROJECT, name: 'Flushed Hidden' });
    });
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(result.current.saveStatus).toBe('saved');
    expect(localStorage.getItem(STORAGE_KEYS.PRO_PROJECT)).toContain('Flushed Hidden');
  });

  it('backs up corrupt JSON, blocks autosave until resetProProject, and preserves future schema payloads', () => {
    const rawCorrupt = '{broken:autosave_guard';
    localStorage.setItem(STORAGE_KEYS.PRO_PROJECT, rawCorrupt);

    const { result } = renderHook(() => useProProjectState());
    expect(result.current.corruptSchemaDetected).toBe(true);
    expect(result.current.saveStatus).toBe('blocked');
    const corruptKeys = listCorruptBackupKeys();
    expect(corruptKeys).toHaveLength(1);
    expect(localStorage.getItem(corruptKeys[0])).toBe(rawCorrupt);

    // Edits, timer elapsed, and pagehide MUST NOT overwrite raw corrupt key before user confirms reset
    act(() => {
      result.current.updateProProject({ ...DEFAULT_PRO_PROJECT, name: 'Temp Attempt' });
      vi.advanceTimersByTime(PRO_AUTOSAVE_DEBOUNCE_MS + 200);
      window.dispatchEvent(new Event('pagehide'));
    });
    expect(localStorage.getItem(STORAGE_KEYS.PRO_PROJECT)).toBe(rawCorrupt);
    expect(result.current.saveStatus).toBe('blocked');

    // Resetting clears recovery lock and persists v1 default
    act(() => {
      result.current.resetProProject();
    });
    expect(result.current.corruptSchemaDetected).toBe(false);
    expect(result.current.saveStatus).toBe('saved');
    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.PRO_PROJECT) || '{}').__vdSchema).toBe(1);

    // Future schema also blocks autosave across edits
    localStorage.clear();
    const rawFuture = JSON.stringify({ __vdSchema: 42, data: { name: 'Future v42' } });
    localStorage.setItem(STORAGE_KEYS.PRO_PROJECT, rawFuture);
    const futureHook = renderHook(() => useProProjectState());
    expect(futureHook.result.current.futureSchemaVersion).toBe(42);
    expect(futureHook.result.current.saveStatus).toBe('blocked');

    act(() => {
      futureHook.result.current.updateProProject({ ...DEFAULT_PRO_PROJECT, name: 'OverwriteTry' });
      vi.advanceTimersByTime(PRO_AUTOSAVE_DEBOUNCE_MS + 200);
      window.dispatchEvent(new Event('pagehide'));
    });
    expect(localStorage.getItem(STORAGE_KEYS.PRO_PROJECT)).toBe(rawFuture);
  });

  it('keeps legacy pre-v1 backup and invokes latest onQuotaExceeded callback safely even if callback identity changes', () => {
    const rawLegacy = JSON.stringify({ name: 'Legacy Hook Project' });
    localStorage.setItem(STORAGE_KEYS.PRO_PROJECT, rawLegacy);

    const firstSpy = vi.fn();
    const secondSpy = vi.fn();
    const { result, rerender, unmount } = renderHook(
      ({ cb }: { cb: (k: string) => void }) => useProProjectState(cb),
      { initialProps: { cb: firstSpy } }
    );

    expect(localStorage.getItem(PRO_PROJECT_PRE_V1_BACKUP_KEY)).toBe(rawLegacy);
    rerender({ cb: secondSpy });

    const storageTarget =
      typeof Storage !== 'undefined' && localStorage instanceof Storage
        ? Storage.prototype
        : localStorage;
    vi.spyOn(storageTarget, 'setItem').mockImplementation(() => {
      const err = new Error('Quota exceeded');
      err.name = 'QuotaExceededError';
      throw err;
    });

    act(() => {
      result.current.updateProProject({ ...DEFAULT_PRO_PROJECT, name: 'Too Big' });
    });
    act(() => {
      vi.advanceTimersByTime(PRO_AUTOSAVE_DEBOUNCE_MS + 50);
    });

    expect(result.current.saveStatus).toBe('error');
    expect(firstSpy).not.toHaveBeenCalled();
    expect(secondSpy).toHaveBeenCalledWith(STORAGE_KEYS.PRO_PROJECT);

    // Schedule another edit and verify unmount clears timer cleanly
    const clearSpy = vi.spyOn(globalThis, 'clearTimeout');
    act(() => {
      result.current.updateProProject({ ...DEFAULT_PRO_PROJECT, name: 'Unmount Pending' });
    });
    unmount();
    expect(clearSpy).toHaveBeenCalled();
  });
});
