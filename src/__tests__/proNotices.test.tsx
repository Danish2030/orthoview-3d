import { describe, expect, it, afterEach, vi } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { DEFAULT_PRO_PROJECT } from '../types/pro';
import { SitePlanFarStudio } from '../components/pro/SitePlanFarStudio';
import { BoqScheduleStudio } from '../components/pro/BoqScheduleStudio';

const NOTICE_TEXT = 'Estimate only. Verify against local rules and a qualified professional.';

describe('Phase B.2 Commit 6: Estimate and regulatory verification notices', () => {
  afterEach(() => {
    cleanup();
  });

  const activeLayers = DEFAULT_PRO_PROJECT.layers.map((l) => l.id);

  it('renders the estimate and regulatory verification notice in SitePlanFarStudio', () => {
    render(
      <SitePlanFarStudio
        project={DEFAULT_PRO_PROJECT}
        onUpdateProject={vi.fn()}
        theme="paper"
        accentId="mono"
        activeLayers={activeLayers}
      />
    );

    expect(screen.getByText(NOTICE_TEXT)).toBeTruthy();
  });

  it('renders the estimate and engineering verification notice in BoqScheduleStudio', () => {
    render(
      <BoqScheduleStudio
        project={DEFAULT_PRO_PROJECT}
        onUpdateProject={vi.fn()}
        theme="blueprint"
        accentId="cyan"
        activeLayers={activeLayers}
      />
    );

    expect(screen.getByText(NOTICE_TEXT)).toBeTruthy();
    expect(screen.getByText(/Concrete Breakdown & Structural Heuristics/i)).toBeTruthy();
    expect(screen.getByText(/1500 mm foundation pedestal heuristic/i)).toBeTruthy();
  });
});
