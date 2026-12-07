import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import {
  Badge,
  Button,
  CommandPalette,
  Drawer,
  EmptyState,
  IconButton,
  Modal,
  NumericInput,
  Panel,
  PanelHeader,
  Popover,
  Select,
  Slider,
  StatusBar,
  StatusBarItem,
  Tabs,
  Toolbar,
  parseNumericUnitInput,
} from '../components/ui';

describe('Design System: parseNumericUnitInput & NumericInput', () => {
  it('parses feet-inches formats cleanly to millimeters', () => {
    const r1 = parseNumericUnitInput(`10'6"`, 'ft-in');
    expect(r1).toEqual({ ok: true, value: 3200.4 });

    const r2 = parseNumericUnitInput(`10'-6"`, 'ft-in');
    expect(r2).toEqual({ ok: true, value: 3200.4 });

    const r3 = parseNumericUnitInput('10ft 6in', 'ft-in');
    expect(r3).toEqual({ ok: true, value: 3200.4 });

    const r4 = parseNumericUnitInput('6"', 'ft-in');
    expect(r4).toEqual({ ok: true, value: 152.4 });

    const r5 = parseNumericUnitInput('3.5m', 'ft-in');
    expect(r5).toEqual({ ok: true, value: 3500 });
  });

  it('rejects out-of-range and non-numeric input with explicit error instead of silent clamping', () => {
    const onChange = vi.fn();
    render(
      <NumericInput
        label="Wall Height"
        value={3000}
        min={2000}
        max={6000}
        unit="ft-in"
        onChange={onChange}
      />
    );

    const input = screen.getByLabelText('Wall Height') as HTMLInputElement;
    expect(input.value).toBe(`9'-10.11"`);

    // Enter valid 10'6" -> 3200.4 mm
    fireEvent.change(input, { target: { value: `10'6"` } });
    expect(onChange).toHaveBeenCalledWith(3200.4);
    expect(input).not.toHaveAttribute('aria-invalid', 'true');

    // Out-of-range 50'0" -> visible alert, does NOT commit clamped 6000
    onChange.mockClear();
    fireEvent.change(input, { target: { value: `50'0"` } });
    expect(onChange).not.toHaveBeenCalled();
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent(/at most/i);
    expect(input.value).toBe(`50'0"`);

    // Garbage input -> visible alert
    fireEvent.change(input, { target: { value: 'not a dimension' } });
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent(/valid length/i);
  });
});

describe('Design System: Accessibility & Keyboard Interactions', () => {
  it('supports Tabs ArrowRight / Home / End keyboard navigation', () => {
    const onChange = vi.fn();
    render(
      <Tabs
        ariaLabel="Studio streams"
        value="a"
        onChange={onChange}
        items={[
          { id: 'a', label: 'Model' },
          { id: 'b', label: 'Sheet' },
          { id: 'c', label: 'Export' },
        ]}
      />
    );

    const tabs = screen.getAllByRole('tab');
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true');

    fireEvent.keyDown(tabs[0], { key: 'ArrowRight' });
    expect(onChange).toHaveBeenCalledWith('b');

    fireEvent.keyDown(tabs[0], { key: 'End' });
    expect(onChange).toHaveBeenCalledWith('c');

    fireEvent.keyDown(tabs[0], { key: 'Home' });
    expect(onChange).toHaveBeenCalledWith('a');
  });

  it('filters and selects items in CommandPalette via keyboard', () => {
    const onClose = vi.fn();
    const runPlan = vi.fn();
    const runExport = vi.fn();
    render(
      <CommandPalette
        open
        onClose={onClose}
        items={[
          { id: 'plan', label: 'Open Floor Plan', category: 'Pro', onSelect: runPlan },
          { id: 'export', label: 'Export DXF Sheet', category: 'Export', onSelect: runExport },
        ]}
      />
    );

    const search = screen.getByRole('textbox', { name: 'Filter commands' });
    fireEvent.change(search, { target: { value: 'dxf' } });
    expect(screen.getAllByRole('option')).toHaveLength(1);

    fireEvent.keyDown(search, { key: 'Enter' });
    expect(onClose).toHaveBeenCalled();
    expect(runExport).toHaveBeenCalledTimes(1);
    expect(runPlan).not.toHaveBeenCalled();
  });

  it('renders accessible Dialog, Drawer, Select, Slider, Popover, Toolbar, StatusBar, and EmptyState', () => {
    const onCloseModal = vi.fn();
    const onSelect = vi.fn();
    const onSlide = vi.fn();
    render(
      <div>
        <Toolbar aria-label="Camera actions">
          <Button variant="accent" shortcut="R">
            Reset
          </Button>
          <IconButton aria-label="Zoom in">
            <span>+</span>
          </IconButton>
          <Badge tone="success">AA Pass</Badge>
        </Toolbar>
        <Panel>
          <PanelHeader title="Properties" subtitle="Door frame" />
          <Select
            label="Unit System"
            value="metric"
            onChange={onSelect}
            options={[
              { value: 'metric', label: 'Metric (mm / m)' },
              { value: 'imperial', label: 'Imperial (ft-in)' },
            ]}
          />
          <Slider label="Unfold Angle" min={0} max={90} value={45} unit="deg" onChange={onSlide} />
        </Panel>
        <Popover
          trigger={(props) => (
            <Button {...props} variant="outline">
              Options
            </Button>
          )}
        >
          <div>Popover content</div>
        </Popover>
        <Modal open onClose={onCloseModal} title="Inspect Modal">
          <EmptyState title="No layers" description="Add a wall to inspect layers." />
        </Modal>
        <Drawer open={false} onClose={() => {}} title="Hidden Drawer">
          Body
        </Drawer>
        <StatusBar>
          <StatusBarItem label="Snap" value="10 mm" />
        </StatusBar>
      </div>
    );

    expect(screen.getByRole('toolbar', { name: 'Camera actions' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Zoom in' })).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Inspect Modal' })).toBeInTheDocument();
    expect(screen.getByLabelText('Unit System')).toBeInTheDocument();
    expect(screen.getByLabelText('Unfold Angle')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Snap');

    fireEvent.click(screen.getByRole('button', { name: 'Close Inspect Modal' }));
    expect(onCloseModal).toHaveBeenCalled();
  });
});
