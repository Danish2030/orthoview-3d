import { useCallback, useReducer } from 'react';

export interface HistoryOptions {
  /** Maximum number of past states retained on the undo stack (default: 40). */
  limit?: number;
  /** Time window (ms) within which updates sharing the same coalesceKey merge into one step (default: 350). */
  coalesceMs?: number;
}

export interface HistoryUpdateOptions {
  /** Key grouping rapid continuous updates (e.g. slider drags) into a single undoable step. */
  coalesceKey?: string;
}

export interface HistoryState<T> {
  past: T[];
  present: T;
  future: T[];
  lastPushTime: number;
  lastCoalesceKey?: string;
}

export type HistoryAction<T> =
  | { type: 'SET'; next: T | ((prev: T) => T); options?: HistoryUpdateOptions; now: number }
  | { type: 'UNDO' }
  | { type: 'REDO' }
  | { type: 'RESET'; next: T };

export function createInitialHistoryState<T>(initialPresent: T): HistoryState<T> {
  return {
    past: [],
    present: initialPresent,
    future: [],
    lastPushTime: 0,
    lastCoalesceKey: undefined,
  };
}

export function historyReducer<T>(
  state: HistoryState<T>,
  action: HistoryAction<T>,
  limit = 40,
  coalesceMs = 350
): HistoryState<T> {
  switch (action.type) {
    case 'SET': {
      const nextPresent =
        typeof action.next === 'function'
          ? (action.next as (prev: T) => T)(state.present)
          : action.next;

      if (Object.is(nextPresent, state.present)) {
        return state;
      }

      const key = action.options?.coalesceKey;
      const shouldCoalesce =
        Boolean(key) &&
        key === state.lastCoalesceKey &&
        state.past.length > 0 &&
        action.now - state.lastPushTime <= coalesceMs;

      if (shouldCoalesce) {
        return {
          ...state,
          present: nextPresent,
          future: [],
          lastPushTime: action.now,
        };
      }

      return {
        past: [...state.past.slice(-(Math.max(1, limit) - 1)), state.present],
        present: nextPresent,
        future: [],
        lastPushTime: action.now,
        lastCoalesceKey: key,
      };
    }

    case 'UNDO': {
      if (state.past.length === 0) return state;
      const previous = state.past[state.past.length - 1];
      return {
        past: state.past.slice(0, -1),
        present: previous,
        future: [state.present, ...state.future.slice(0, Math.max(1, limit) - 1)],
        lastPushTime: 0,
        lastCoalesceKey: undefined,
      };
    }

    case 'REDO': {
      if (state.future.length === 0) return state;
      const [nextPresent, ...restFuture] = state.future;
      return {
        past: [...state.past.slice(-(Math.max(1, limit) - 1)), state.present],
        present: nextPresent,
        future: restFuture,
        lastPushTime: 0,
        lastCoalesceKey: undefined,
      };
    }

    case 'RESET':
      return createInitialHistoryState(action.next);

    default:
      return state;
  }
}

export interface UseHistoryResult<T> {
  present: T;
  canUndo: boolean;
  canRedo: boolean;
  pastCount: number;
  futureCount: number;
  set: (next: T | ((prev: T) => T), options?: HistoryUpdateOptions) => void;
  undo: () => void;
  redo: () => void;
  reset: (next: T) => void;
}

export function useHistory<T>(
  initialPresent: T | (() => T),
  options: HistoryOptions = {}
): UseHistoryResult<T> {
  const limit = options.limit ?? 40;
  const coalesceMs = options.coalesceMs ?? 350;

  const [state, dispatch] = useReducer(
    (prev: HistoryState<T>, action: HistoryAction<T>) =>
      historyReducer(prev, action, limit, coalesceMs),
    initialPresent,
    (init) => createInitialHistoryState(typeof init === 'function' ? (init as () => T)() : init)
  );

  const set = useCallback((next: T | ((prev: T) => T), updateOpts?: HistoryUpdateOptions) => {
    dispatch({ type: 'SET', next, options: updateOpts, now: Date.now() });
  }, []);

  const undo = useCallback(() => {
    dispatch({ type: 'UNDO' });
  }, []);

  const redo = useCallback(() => {
    dispatch({ type: 'REDO' });
  }, []);

  const reset = useCallback((next: T) => {
    dispatch({ type: 'RESET', next });
  }, []);

  return {
    present: state.present,
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0,
    pastCount: state.past.length,
    futureCount: state.future.length,
    set,
    undo,
    redo,
    reset,
  };
}
