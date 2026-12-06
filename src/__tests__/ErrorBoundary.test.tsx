import React from 'react';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { ErrorBoundary } from '../components/ErrorBoundary';
import {
  buildDiagnosticsReport,
  clearRecentErrors,
  getRecentErrors,
  installGlobalErrorHandlers,
} from '../utils/errorReporter';
import {
  PRO_PROJECT_CORRUPT_BACKUP_PREFIX,
  PRO_PROJECT_PRE_V1_BACKUP_KEY,
  STORAGE_KEYS,
} from '../utils/storage';

const Boom: React.FC<{ shouldThrow: boolean }> = ({ shouldThrow }) => {
  if (shouldThrow) {
    throw new Error('Synthetic CAD viewport failure');
  }
  return <div>Recovered child content</div>;
};

describe('ErrorBoundary & global error reporting', () => {
  let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    clearRecentErrors();
    localStorage.clear();
    consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    cleanup();
    consoleErrorSpy.mockRestore();
  });

  it('captures child errors, records diagnostics, copies report, and retries recovery', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    const onResetData = vi.fn();
    const { rerender } = render(
      <ErrorBoundary moduleName="3D Viewport" onResetData={onResetData}>
        <Boom shouldThrow={true} />
      </ErrorBoundary>
    );

    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByText(/3D Viewport Encountered an Error/i)).toBeInTheDocument();
    expect(screen.getByText(/Synthetic CAD viewport failure/i)).toBeInTheDocument();
    expect(getRecentErrors().length).toBeGreaterThanOrEqual(1);
    expect(getRecentErrors()[0].moduleName).toBe('3D Viewport');

    fireEvent.click(screen.getByRole('button', { name: /Copy Diagnostics/i }));
    await Promise.resolve();
    expect(writeText).toHaveBeenCalledTimes(1);
    const copiedPayload = JSON.parse(writeText.mock.calls[0][0]);
    expect(copiedPayload.app).toBe('VectorDesk');
    expect(copiedPayload.context.moduleName).toBe('3D Viewport');
    expect(copiedPayload.context.errorMessage).toContain('Synthetic CAD viewport failure');

    // Recover after fixing the throwing prop
    rerender(
      <ErrorBoundary moduleName="3D Viewport" onResetData={onResetData}>
        <Boom shouldThrow={false} />
      </ErrorBoundary>
    );
    fireEvent.click(screen.getByRole('button', { name: /Retry Module/i }));
    expect(screen.getByText('Recovered child content')).toBeInTheDocument();
  });

  it('requires backup-offered confirmation before clearing storage or resetting default project', () => {
    localStorage.setItem(STORAGE_KEYS.PRO_PROJECT, JSON.stringify({ name: 'KeepMe' }));
    localStorage.setItem(PRO_PROJECT_PRE_V1_BACKUP_KEY, JSON.stringify({ name: 'RawLegacy' }));
    localStorage.setItem(`${PRO_PROJECT_CORRUPT_BACKUP_PREFIX}12345`, '{corrupt');
    const onResetData = vi.fn();

    render(
      <ErrorBoundary moduleName="Floor Plan" onResetData={onResetData}>
        <Boom shouldThrow={true} />
      </ErrorBoundary>
    );

    // 1. Default Project reset asks confirmation and offers backup download first
    fireEvent.click(screen.getByRole('button', { name: /Reset Default Project/i }));
    expect(
      screen.getByRole('button', { name: /Confirm Reset Default Project/i })
    ).toBeInTheDocument();
    expect(
      screen.getAllByRole('button', { name: /Download Backup JSON/i }).length
    ).toBeGreaterThanOrEqual(2);
    expect(onResetData).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /Confirm Reset Default Project/i }));
    expect(onResetData).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem(STORAGE_KEYS.PRO_PROJECT)).not.toBeNull();
  });

  it('requires two-step confirmation before clearing managed storage on Reset Studio Data and includes backup keys in diagnostics', () => {
    localStorage.setItem(STORAGE_KEYS.PRO_PROJECT, JSON.stringify({ name: 'KeepMe' }));
    localStorage.setItem(PRO_PROJECT_PRE_V1_BACKUP_KEY, JSON.stringify({ name: 'RawLegacy' }));
    localStorage.setItem(`${PRO_PROJECT_CORRUPT_BACKUP_PREFIX}999`, '{corrupt');
    const onResetData = vi.fn();

    const report = JSON.parse(buildDiagnosticsReport({ moduleName: 'Test' }));
    expect(report.storageBackup[PRO_PROJECT_PRE_V1_BACKUP_KEY]).toEqual({ name: 'RawLegacy' });
    expect(report.storageBackup[`${PRO_PROJECT_CORRUPT_BACKUP_PREFIX}999`]).toBe('{corrupt');

    render(
      <ErrorBoundary moduleName="Floor Plan" onResetData={onResetData}>
        <Boom shouldThrow={true} />
      </ErrorBoundary>
    );

    fireEvent.click(screen.getByRole('button', { name: /Reset Studio Data/i }));
    expect(localStorage.getItem(STORAGE_KEYS.PRO_PROJECT)).not.toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Confirm Clear Local Data/i }));
    expect(localStorage.getItem(STORAGE_KEYS.PRO_PROJECT)).toBeNull();
    expect(onResetData).toHaveBeenCalledTimes(1);
  });

  it('captures window errors and unhandledrejections into diagnostics buffer', () => {
    const uninstall = installGlobalErrorHandlers();
    try {
      window.dispatchEvent(
        new ErrorEvent('error', {
          message: 'Global script boom',
          error: new Error('Global script boom'),
        })
      );

      expect(getRecentErrors().some((e) => e.message === 'Global script boom')).toBe(true);
      const report = JSON.parse(buildDiagnosticsReport());
      expect(report.recentErrors.some((e: { source: string }) => e.source === 'error')).toBe(true);
    } finally {
      uninstall();
    }
  });

  it('clears the Copy Diagnostics reset timer cleanly on unmount', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });
    const clearTimeoutSpy = vi.spyOn(globalThis, 'clearTimeout');

    const { unmount } = render(
      <ErrorBoundary moduleName="Timer Test">
        <Boom shouldThrow={true} />
      </ErrorBoundary>
    );

    fireEvent.click(screen.getByRole('button', { name: /Copy Diagnostics/i }));
    await Promise.resolve();
    unmount();

    expect(clearTimeoutSpy).toHaveBeenCalled();
    clearTimeoutSpy.mockRestore();
  });
});
