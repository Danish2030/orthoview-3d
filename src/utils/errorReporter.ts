import { APP_VERSION } from './appVersion';
import { collectStorageBackup } from './storage';

export type ErrorSource = 'error' | 'unhandledrejection' | 'boundary';

export interface CapturedErrorRecord {
  id: number;
  timestamp: string;
  source: ErrorSource;
  moduleName?: string;
  message: string;
  stack?: string;
  componentStack?: string;
}

const MAX_CAPTURED_ERRORS = 20;
const capturedErrors: CapturedErrorRecord[] = [];
const listeners = new Set<(record: CapturedErrorRecord) => void>();
let nextErrorId = 1;
let globalHandlersInstalled = false;

export function redactSensitiveUrlTokens(text: string): string {
  return text
    .replace(/(#?project=)[A-Za-z0-9_.=-]{8,}/gi, '$1[REDACTED]')
    .replace(/(Bearer\s+)[A-Za-z0-9._-]+/gi, '$1[REDACTED]')
    .replace(/(x-api-key['":=\s]+)[A-Za-z0-9._-]+/gi, '$1[REDACTED]');
}

export function recordCapturedError(
  input: Omit<CapturedErrorRecord, 'id' | 'timestamp'>
): CapturedErrorRecord {
  const entry: CapturedErrorRecord = {
    ...input,
    message: redactSensitiveUrlTokens(input.message),
    ...(input.stack ? { stack: redactSensitiveUrlTokens(input.stack) } : {}),
    ...(input.componentStack
      ? { componentStack: redactSensitiveUrlTokens(input.componentStack) }
      : {}),
    id: nextErrorId++,
    timestamp: new Date().toISOString(),
  };
  capturedErrors.unshift(entry);
  if (capturedErrors.length > MAX_CAPTURED_ERRORS) {
    capturedErrors.length = MAX_CAPTURED_ERRORS;
  }
  listeners.forEach((fn) => {
    try {
      fn(entry);
    } catch {
      // Never allow subscriber failures inside error reporting
    }
  });
  return entry;
}

export function getRecentErrors(): readonly CapturedErrorRecord[] {
  return capturedErrors;
}

export function clearRecentErrors(): void {
  capturedErrors.length = 0;
}

export function subscribeErrorReports(listener: (record: CapturedErrorRecord) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function redactUnknownValue(value: unknown, depth = 0): unknown {
  if (depth > 8 || value === null || value === undefined) return value;
  if (typeof value === 'string') return redactSensitiveUrlTokens(value);
  if (Array.isArray(value)) return value.map((item) => redactUnknownValue(item, depth + 1));
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = redactUnknownValue(v, depth + 1);
    }
    return out;
  }
  return value;
}

export function buildDiagnosticsReport(extra?: Record<string, unknown>): string {
  let storageBackup: Record<string, unknown> = {};
  try {
    storageBackup = collectStorageBackup();
  } catch {
    storageBackup = {};
  }
  const payload = {
    app: 'VectorDesk',
    version: APP_VERSION,
    timestamp: new Date().toISOString(),
    routeHash:
      typeof window !== 'undefined' ? redactSensitiveUrlTokens(window.location.hash || '#/') : '#/',
    viewport:
      typeof window !== 'undefined'
        ? { width: window.innerWidth, height: window.innerHeight }
        : null,
    userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : 'unknown',
    ...(extra ? { context: redactUnknownValue(extra) } : {}),
    storageBackup,
    recentErrors: capturedErrors,
  };
  return JSON.stringify(payload, null, 2);
}

/**
 * Installs idempotent global `error` and `unhandledrejection` handlers on `window`
 * so unexpected background exceptions surface to diagnostics and UI notifications.
 */
export function installGlobalErrorHandlers(): () => void {
  if (typeof window === 'undefined' || globalHandlersInstalled) {
    return () => undefined;
  }
  globalHandlersInstalled = true;

  const onWindowError = (event: ErrorEvent) => {
    const err = event.error instanceof Error ? event.error : null;
    recordCapturedError({
      source: 'error',
      message: err?.message || event.message || 'Unhandled script error',
      stack: err?.stack,
    });
  };

  const onUnhandledRejection = (event: PromiseRejectionEvent) => {
    const reason = event.reason;
    const message =
      reason instanceof Error
        ? reason.message
        : typeof reason === 'string'
          ? reason
          : 'Unhandled promise rejection';
    recordCapturedError({
      source: 'unhandledrejection',
      message,
      stack: reason instanceof Error ? reason.stack : undefined,
    });
  };

  window.addEventListener('error', onWindowError);
  window.addEventListener('unhandledrejection', onUnhandledRejection);

  return () => {
    window.removeEventListener('error', onWindowError);
    window.removeEventListener('unhandledrejection', onUnhandledRejection);
    globalHandlersInstalled = false;
  };
}
