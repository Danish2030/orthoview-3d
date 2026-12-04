import React, { useState } from 'react';
import { describe, expect, it, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { useFocusTrap } from '../hooks/useFocusTrap';

const ModalHarness: React.FC = () => {
  const [open, setOpen] = useState(false);
  const dialogRef = useFocusTrap(open, () => setOpen(false));

  return (
    <div>
      <button type="button" onClick={() => setOpen(true)}>
        Open Dialog
      </button>
      {open && (
        <div ref={dialogRef} role="dialog" aria-modal="true" tabIndex={-1}>
          <button type="button">First</button>
          <button type="button">Last</button>
        </div>
      )}
    </div>
  );
};

describe('useFocusTrap', () => {
  afterEach(() => {
    cleanup();
  });

  it('cycles Tab focus inside modal and restores trigger focus on Escape', async () => {
    render(<ModalHarness />);
    const trigger = screen.getByRole('button', { name: 'Open Dialog' });
    trigger.focus();

    fireEvent.click(trigger);
    await act(async () => {
      await new Promise((r) => setTimeout(r, 25));
    });

    const first = screen.getByRole('button', { name: 'First' });
    const last = screen.getByRole('button', { name: 'Last' });

    expect(document.activeElement).toBe(first);

    last.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement).toBe(first);

    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(last);

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });
});
