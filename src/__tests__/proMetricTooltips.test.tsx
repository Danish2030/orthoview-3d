import { describe, expect, it, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { DEFAULT_PRO_PROJECT } from '../types/pro';
import { ProDashboard } from '../components/pro/ProDashboard';
import { FloorPlanStudio } from '../components/pro/FloorPlanStudio';
import { SitePlanFarStudio } from '../components/pro/SitePlanFarStudio';
import { BoqScheduleStudio } from '../components/pro/BoqScheduleStudio';

describe('Phase B.2 Commit 5: Net clear floor area, RERA-style carpet estimate, and formula tooltips', () => {
  afterEach(() => {
    cleanup();
  });

  const activeLayers = DEFAULT_PRO_PROJECT.layers.map((l) => l.id);

  it('renders both Net clear floor area and RERA-style carpet area with estimate disclaimer and accessible formula tooltips in ProDashboard', () => {
    render(
      <ProDashboard
        project={DEFAULT_PRO_PROJECT}
        onUpdateProject={vi.fn()}
        theme="blueprint"
        onToggleTheme={vi.fn()}
        accentId="mono"
        onSelectAccent={vi.fn()}
        onOpenModule={vi.fn()}
      />
    );

    expect(screen.getByText(/Net clear floor area/i)).toBeTruthy();
    expect(
      screen.getByText(/RERA-style carpet area \(clear area \+ internal partition footprint\)/i)
    ).toBeTruthy();
    expect(screen.getByText(/Estimate for non-apartment buildings/i)).toBeTruthy();

    expect(screen.getByRole('button', { name: /Formula for Built-up area:/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Formula for Net clear floor area:/i })).toBeTruthy();
    expect(
      screen.getByRole('button', { name: /Formula for RERA-style carpet area:/i })
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: /Formula for FAR:/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Formula for Ground coverage:/i })).toBeTruthy();
  });

  it('renders both metrics and accessible formula tooltips across FloorPlanStudio, SitePlanFarStudio, and BoqScheduleStudio', () => {
    const noop = vi.fn();

    render(
      <FloorPlanStudio
        project={DEFAULT_PRO_PROJECT}
        onUpdateProject={noop}
        theme="paper"
        accentId="cyan"
        activeLayers={activeLayers}
      />
    );
    expect(screen.getAllByText(/Net clear/i).length).toBeGreaterThan(0);
    expect(
      screen.getByText(/RERA-style carpet area \(clear area \+ internal partition footprint\)/i)
    ).toBeTruthy();
    expect(
      screen.getAllByRole('button', { name: /Formula for Net clear floor area:/i }).length
    ).toBeGreaterThan(0);
    expect(
      screen.getAllByRole('button', { name: /Formula for RERA-style carpet area:/i }).length
    ).toBeGreaterThan(0);
    expect(
      screen.getAllByRole('button', { name: /Formula for Built-up area:/i }).length
    ).toBeGreaterThan(0);
    cleanup();

    render(
      <SitePlanFarStudio
        project={DEFAULT_PRO_PROJECT}
        onUpdateProject={noop}
        theme="paper"
        accentId="cyan"
        activeLayers={activeLayers}
      />
    );
    expect(screen.getByText(/Net clear floor area:/i)).toBeTruthy();
    expect(
      screen.getByText(/RERA-style carpet area \(clear area \+ internal partition footprint\):/i)
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: /Formula for Ground coverage:/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Formula for FAR:/i })).toBeTruthy();
    cleanup();

    render(
      <BoqScheduleStudio
        project={DEFAULT_PRO_PROJECT}
        onUpdateProject={noop}
        theme="paper"
        accentId="cyan"
        activeLayers={activeLayers}
      />
    );
    expect(screen.getByText(/Net clear floor area:/i)).toBeTruthy();
    expect(
      screen.getByText(/RERA-style carpet area \(clear area \+ internal partition footprint\):/i)
    ).toBeTruthy();
    expect(screen.getByText(/Estimate for non-apartment buildings/i)).toBeTruthy();

    for (const metricName of [
      'Footings concrete',
      'Columns (w/ pedestal) concrete',
      'Plinth Beams concrete',
      'Floor/Roof Beams concrete',
      'Slabs concrete',
      'Staircase concrete',
    ]) {
      const btn = screen.getByRole('button', {
        name: new RegExp(`Formula for ${metricName.replace(/[()]/g, '\\$&')}:`, 'i'),
      });
      fireEvent.focus(btn);
      const tooltip = screen.getByRole('tooltip');
      expect(tooltip.textContent).toContain(metricName);
      fireEvent.blur(btn);
      expect(screen.queryByRole('tooltip')).toBeNull();

      fireEvent.mouseEnter(btn);
      expect(screen.getByRole('tooltip').textContent).toContain(metricName);
      fireEvent.mouseLeave(btn);
      expect(screen.queryByRole('tooltip')).toBeNull();
    }
  });
});
