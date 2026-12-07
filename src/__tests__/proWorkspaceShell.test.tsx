import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, render, screen, fireEvent } from '@testing-library/react';
import { DEFAULT_PRO_PROJECT } from '../types/pro';
import { DEFAULT_WORKSPACE_SETTINGS } from '../utils/workspaceSettings';
import { ViewportRenderModeControl } from '../components/pro/ViewportRenderModeControl';
import { ProWorkspaceShell } from '../components/pro/ProWorkspaceShell';
import { ProSettingsModal } from '../components/pro/ProSettingsModal';

describe('Stage 2: ProWorkspaceShell, A3 Render Mode Switch & ProSettingsModal', () => {
  afterEach(() => {
    cleanup();
  });
  beforeEach(() => {
    // Ensure jsdom tests desktop layout deterministically
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: true,
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
  });

  it('A3 (Stage 3): exposes Technical, Shaded, and Realistic radio buttons and switches modes cleanly', () => {
    const onChange = vi.fn();
    render(<ViewportRenderModeControl value="technical" onChange={onChange} />);

    const group = screen.getByRole('radiogroup', { name: /Viewport render mode/i });
    expect(group).toBeInTheDocument();

    const technicalBtn = screen.getByRole('radio', { name: 'Technical' });
    const shadedBtn = screen.getByRole('radio', { name: 'Shaded' });
    const realisticBtn = screen.getByRole('radio', { name: 'Realistic' });

    expect(technicalBtn).toHaveAttribute('aria-checked', 'true');
    expect(shadedBtn).toHaveAttribute('aria-checked', 'false');
    expect(realisticBtn).toHaveAttribute('aria-checked', 'false');

    fireEvent.click(shadedBtn);
    expect(onChange).toHaveBeenCalledWith('shaded');
    fireEvent.click(realisticBtn);
    expect(onChange).toHaveBeenCalledWith('realistic');
  });

  it('A15: disables Shaded and Realistic cleanly when WebGL2 fallback is supplied', () => {
    render(
      <ViewportRenderModeControl
        value="technical"
        disabledModes={['shaded', 'realistic']}
        fallbackReason="WebGL2 unavailable"
      />
    );
    expect(screen.getByRole('radio', { name: 'Technical' })).not.toBeDisabled();
    expect(screen.getByRole('radio', { name: 'Shaded' })).toBeDisabled();
    expect(screen.getByRole('radio', { name: 'Realistic' })).toBeDisabled();
  });

  it('renders shell tool palette, status bar telemetry, and toggles Grid & Snap settings', () => {
    const onUpdateSettings = vi.fn();
    render(
      <ProWorkspaceShell
        moduleTitle="Floor Plan"
        inspectorTitle="Room Inspector"
        inspectorCloseLabel="Close Room Inspector"
        isDark={false}
        unitSystem="metric"
        settings={DEFAULT_WORKSPACE_SETTINGS}
        onUpdateSettings={onUpdateSettings}
        zoom={1}
        cursorCoord={{ x: 1500, y: 2000 }}
        inspectorContent={<div>Inspector Details</div>}
        isInspectorOpenMobile={false}
        onSetInspectorOpenMobile={vi.fn()}
      >
        <div>Viewport Canvas</div>
      </ProWorkspaceShell>
    );

    expect(screen.getByTestId('pro-left-tool-palette')).toBeInTheDocument();
    expect(screen.getByTestId('pro-status-bar')).toBeInTheDocument();
    expect(screen.getByText(/1\.50 m/)).toBeInTheDocument();
    expect(screen.getByText('100%')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Technical' })).toHaveAttribute(
      'aria-checked',
      'true'
    );
    expect(screen.getByRole('radio', { name: 'Shaded' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Realistic' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('radio', { name: 'Realistic' }));
    expect(onUpdateSettings).toHaveBeenCalledWith({ renderMode: 'realistic' });

    // Status bar grid button toggles gridVisible
    fireEvent.click(screen.getByRole('button', { name: /Grid On/i }));
    expect(onUpdateSettings).toHaveBeenCalledWith({ gridVisible: false });

    // Status bar snap button cycles from 250 -> 500
    fireEvent.click(screen.getByRole('button', { name: /Snap 250 mm/i }));
    expect(onUpdateSettings).toHaveBeenCalledWith({ snapMm: 500 });
  });

  it('navigates ProSettingsModal tabs and preserves GFC Project Title editing', () => {
    const onUpdateProject = vi.fn();
    const onUpdateSettings = vi.fn();
    render(
      <ProSettingsModal
        open={true}
        onClose={vi.fn()}
        initialTab="workspace"
        project={DEFAULT_PRO_PROJECT}
        onUpdateProject={onUpdateProject}
        theme="paper"
        onToggleTheme={vi.fn()}
        accentId="mono"
        onSelectAccent={vi.fn()}
        settings={DEFAULT_WORKSPACE_SETTINGS}
        onUpdateSettings={onUpdateSettings}
        onResetSettings={vi.fn()}
      />
    );

    expect(screen.getByText('Measurement Units')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Snap Interval/i), { target: { value: '100' } });
    expect(onUpdateSettings).toHaveBeenCalledWith({ snapMm: 100 });

    fireEvent.click(screen.getByRole('tab', { name: /GFC Title Block/i }));
    const titleInput = screen.getByLabelText('Project Title') as HTMLInputElement;
    expect(titleInput.value).toBe(DEFAULT_PRO_PROJECT.gfcMeta.projectTitle);

    fireEvent.change(titleInput, { target: { value: 'Updated Villa GFC' } });
    expect(onUpdateProject).toHaveBeenCalledWith(
      expect.objectContaining({
        gfcMeta: expect.objectContaining({ projectTitle: 'Updated Villa GFC' }),
      })
    );
  });
});
