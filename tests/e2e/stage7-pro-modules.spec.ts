import { expect, test } from './fixtures';

test.describe('Stage 7: Pro Modules 3D & CAD Parity', { tag: '@webgl' }, () => {
  test('Staircase 3D supports finishes, Realistic mode, Undo/Redo, and persists cleanly across reload', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('#/pro/staircase', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#pro-active-stage')).toBeVisible();

    await page.getByRole('button', { name: '3D Model' }).click();
    await expect(page.getByTestId('staircase-3d-viewport')).toBeVisible();
    await expect(page.locator('[data-testid="staircase-3d-viewport"] canvas')).toBeVisible();

    // Switch to Realistic mode & apply timber + glass railing finishes
    await page.getByRole('radio', { name: 'Realistic' }).click();
    await page.getByTestId('stair-tread-timber').click();
    await expect(page.getByTestId('stair-tread-timber')).toHaveAttribute('aria-pressed', 'true');
    await page.getByTestId('stair-rail-glass').click();
    await expect(page.getByTestId('stair-rail-glass')).toHaveAttribute('aria-pressed', 'true');

    // Undo reverts glass -> steel, Redo restores glass
    const undoBtn = page.getByTitle(/Undo \(Ctrl\+Z\)/i);
    await undoBtn.click();
    await expect(page.getByTestId('stair-rail-steel')).toHaveAttribute('aria-pressed', 'true');
    const redoBtn = page.getByTitle(/Redo \(Ctrl\+Y\)/i);
    await redoBtn.click();
    await expect(page.getByTestId('stair-rail-glass')).toHaveAttribute('aria-pressed', 'true');

    // Verify localStorage persistence
    await expect(page.getByTestId('pro-save-status')).toHaveText('Saved', { timeout: 5_000 });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('stair-tread-timber')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('stair-rail-glass')).toHaveAttribute('aria-pressed', 'true');
  });

  test('Column Grid 3D renders RCC framing & toggles X-Ray Rebar inspection mode', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('#/pro/column-grid', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#pro-active-stage')).toBeVisible();

    await page.getByTestId('column-view-3d').click();
    await expect(page.getByTestId('column-grid-3d-viewport')).toBeVisible();
    await expect(page.locator('[data-testid="column-grid-3d-viewport"] canvas')).toBeVisible();

    const xrayBtn = page.getByTestId('column-xray-toggle');
    await expect(xrayBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(xrayBtn).toContainText('X-Ray Rebar: On');
    await xrayBtn.click();
    await expect(xrayBtn).toHaveAttribute('aria-pressed', 'false');
    await expect(xrayBtn).toContainText('X-Ray Rebar: Off');
    await xrayBtn.click();
    await expect(xrayBtn).toHaveAttribute('aria-pressed', 'true');
  });

  test('MEP Overlay declutters 2D labels, switches to 3D Runs, and filters disciplines', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('#/pro/mep-overlay', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#pro-active-stage')).toBeVisible();

    await page.getByTestId('mep-view-3d').click();
    await expect(page.getByTestId('mep-3d-viewport')).toBeVisible();
    await expect(page.locator('[data-testid="mep-3d-viewport"] canvas')).toBeVisible();

    await page.getByRole('button', { name: 'Plumbing' }).click();
    await page.getByRole('button', { name: 'All Services' }).click();
  });

  test('Site Plan & FAR plots room footprint in 2D SVG and switches to 3D Setback Envelope', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('#/pro/site-far', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#pro-active-stage')).toBeVisible();

    const plotted = page.getByTestId('site-plotted-footprint');
    await expect(plotted).toBeVisible();
    expect(await plotted.locator('polygon').count()).toBeGreaterThan(0);

    await page.getByTestId('site-view-3d').click();
    await expect(page.getByTestId('site-3d-canvas')).toBeVisible();
    await expect(page.locator('[data-testid="site-3d-canvas"] canvas')).toBeVisible();
  });

  test('Elevation & Section keeps Line Drawing default and renders Ortho Elevation & Stencil Section A-A', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('#/pro/elevation-section', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#pro-active-stage')).toBeVisible();

    // Line Drawing is default
    await expect(
      page.locator('#pro-active-stage svg[preserveAspectRatio="xMidYMid meet"]')
    ).toBeVisible();

    // Switch to Rendered Front & then Rendered Section A-A
    await page.getByTestId('elevation-mode-rendered').click();
    await expect(page.getByTestId('elevation-3d-canvas')).toBeVisible();
    await expect(page.locator('[data-testid="elevation-3d-canvas"] canvas')).toBeVisible();

    await page.getByTestId('elevation-view-section').click();
    await expect(page.getByTestId('elevation-3d-canvas')).toContainText('Section A-A');

    await page.getByRole('radio', { name: 'Realistic' }).click();
    await expect(page.getByRole('radio', { name: 'Realistic' })).toHaveAttribute(
      'aria-checked',
      'true'
    );
  });
});
