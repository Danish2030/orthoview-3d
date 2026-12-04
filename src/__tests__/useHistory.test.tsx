import React, { StrictMode } from 'react';
import { act, render, renderHook, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { createInitialHistoryState, historyReducer, useHistory } from '../hooks/useHistory';

describe('historyReducer & useHistory', () => {
  it('handles set, undo, redo, branch clearing, limit truncation and reset cleanly', () => {
    let state = createInitialHistoryState(0);
    state = historyReducer(state, { type: 'SET', next: 1, now: 1000 }, 3);
    state = historyReducer(state, { type: 'SET', next: 2, now: 2000 }, 3);
    state = historyReducer(state, { type: 'SET', next: 3, now: 3000 }, 3);
    state = historyReducer(state, { type: 'SET', next: 4, now: 4000 }, 3);

    expect(state.present).toBe(4);
    expect(state.past).toEqual([1, 2, 3]); // capped to limit=3

    state = historyReducer(state, { type: 'UNDO' }, 3);
    expect(state.present).toBe(3);
    expect(state.future).toEqual([4]);

    // Branching clears redo stack
    state = historyReducer(state, { type: 'SET', next: 99, now: 5000 }, 3);
    expect(state.present).toBe(99);
    expect(state.future).toEqual([]);

    state = historyReducer(state, { type: 'UNDO' }, 3);
    expect(state.present).toBe(3);
    state = historyReducer(state, { type: 'REDO' }, 3);
    expect(state.present).toBe(99);

    state = historyReducer(state, { type: 'RESET', next: 0 }, 3);
    expect(state.present).toBe(0);
    expect(state.past).toEqual([]);
    expect(state.future).toEqual([]);
  });

  it('coalesces continuous slider edits sharing a coalesceKey within the window', () => {
    let state = createInitialHistoryState({ width: 40 });
    state = historyReducer(
      state,
      { type: 'SET', next: { width: 42 }, options: { coalesceKey: 'dim-width' }, now: 1000 },
      40,
      350
    );
    state = historyReducer(
      state,
      { type: 'SET', next: { width: 45 }, options: { coalesceKey: 'dim-width' }, now: 1120 },
      40,
      350
    );
    state = historyReducer(
      state,
      { type: 'SET', next: { width: 52 }, options: { coalesceKey: 'dim-width' }, now: 1240 },
      40,
      350
    );

    expect(state.present.width).toBe(52);
    expect(state.past).toEqual([{ width: 40 }]);

    // After window elapses, next update starts a new undo step
    state = historyReducer(
      state,
      { type: 'SET', next: { width: 60 }, options: { coalesceKey: 'dim-width' }, now: 2000 },
      40,
      350
    );
    expect(state.past).toEqual([{ width: 40 }, { width: 52 }]);
  });

  it('skips redundant no-op updates', () => {
    const initial = createInitialHistoryState('alpha');
    const unchanged = historyReducer(initial, { type: 'SET', next: 'alpha', now: 100 });
    expect(unchanged).toBe(initial);
  });

  it('remains StrictMode-safe without duplicating undo entries', () => {
    const { result } = renderHook(() => useHistory(10), {
      wrapper: ({ children }) => <StrictMode>{children}</StrictMode>,
    });

    act(() => {
      result.current.set(20);
    });
    act(() => {
      result.current.set((prev) => prev + 5);
    });

    expect(result.current.present).toBe(25);
    expect(result.current.pastCount).toBe(2);

    act(() => {
      result.current.undo();
    });
    expect(result.current.present).toBe(20);
    expect(result.current.futureCount).toBe(1);

    act(() => {
      result.current.redo();
    });
    expect(result.current.present).toBe(25);
    expect(result.current.pastCount).toBe(2);
    expect(result.current.futureCount).toBe(0);
  });

  it('handles button interactions cleanly under StrictMode component render', () => {
    const CounterHistory: React.FC = () => {
      const h = useHistory(0);
      return (
        <div>
          <span data-testid="val">{h.present}</span>
          <button onClick={() => h.set((v) => v + 1)}>inc</button>
          <button onClick={h.undo} disabled={!h.canUndo}>
            undo
          </button>
          <button onClick={h.redo} disabled={!h.canRedo}>
            redo
          </button>
        </div>
      );
    };

    render(
      <StrictMode>
        <CounterHistory />
      </StrictMode>
    );

    act(() => {
      screen.getByText('inc').click();
    });
    act(() => {
      screen.getByText('inc').click();
    });
    expect(screen.getByTestId('val')).toHaveTextContent('2');

    act(() => {
      screen.getByText('undo').click();
    });
    expect(screen.getByTestId('val')).toHaveTextContent('1');

    act(() => {
      screen.getByText('redo').click();
    });
    expect(screen.getByTestId('val')).toHaveTextContent('2');
  });
});
