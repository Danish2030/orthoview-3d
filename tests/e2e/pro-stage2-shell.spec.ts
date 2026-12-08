import { expect, test } from './fixtures';

const PRO_MODULE_ROUTES = [
  { hash: '#/pro/floor-plan', label: 'Floor Plan' },
  { hash: '#/pro/column-grid', label: 'Column Grid' },
  { hash: '#/pro/staircase', label: 'Staircase' },
  { hash: '#/pro/elevation-section', label: 'Elevation & Section' },
  { hash: '#/pro/mep-overlay', label: 'MEP Overlay' },
  { hash: '#/pro/site-far', label: 'Site & FAR' },
  { hash: '#/pro/boq-schedule', label: 'BOQ & Schedules' },
];

test.describe(
  'Stage 2+ Pro Workstation Shell, Command Palette, Settings, Gallery & Responsive',
  { tag: '@webgl' },
  () => {
    test('renders Pro shell chrome across all 7 modules with Stage 3 render mode switch (Technical default) and zero errors', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1440, height: 900 });

      for (const mod of PRO_MODULE_ROUTES) {
        await page.goto(mod.hash);
        await expect(page.locator('#pro-active-stage')).toBeVisible();
        await expect(page.getByTestId('pro-left-tool-palette')).toBeVisible();
        await expect(page.getByTestId('pro-status-bar')).toBeVisible();

        const renderSwitch = page.getByTestId('viewport-render-mode-control');
        await expect(renderSwitch).toBeVisible();
        await expect(renderSwitch.getByRole('radio', { name: 'Technical' })).toHaveAttribute(
          'aria-checked',
          'true'
        );
        await expect(renderSwitch.getByRole('radio', { name: 'Shaded' })).toBeVisible();
        await expect(renderSwitch.getByRole('radio', { name: 'Realistic' })).toBeVisible();

        // Desktop right inspector <aside> visible by default
        await expect(page.locator('aside')).toBeVisible();

        const overflowPx = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth
        );
        expect(overflowPx, `Horizontal overflow on 1440px ${mod.label}`).toBeLessThanOrEqual(1);
      }
    });

    test('supports Command Palette (Ctrl+K), Shortcut Sheet (?), Grid toggle, and persisted Workspace Settings', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto('#/pro/floor-plan');
      await expect(page.locator('#pro-active-stage')).toBeVisible();

      // Open Command Palette with Ctrl+K and switch to BOQ module
      await page.keyboard.press('Control+k');
      const paletteDialog = page.getByRole('dialog', { name: /Command Palette/i });
      await expect(paletteDialog).toBeVisible();
      await page.getByLabel('Filter commands').fill('BOQ');
      await page.getByRole('button', { name: /Open BOQ & Joinery Schedule/i }).click();
      await expect(page.getByRole('heading', { name: /Bill of Quantities/i })).toBeVisible();

      // Toggle Keyboard Shortcuts sheet via '?' key and dismiss via Escape
      await page.keyboard.press('Shift+/');
      await expect(
        page.getByRole('dialog', { name: /VectorDesk Keyboard Shortcuts/i })
      ).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(
        page.getByRole('dialog', { name: /VectorDesk Keyboard Shortcuts/i })
      ).toHaveCount(0);

      // Open Workspace Settings, disable grid + set Reduced Motion, verify persistence after reload
      await page.getByRole('button', { name: /Workspace Settings and Preferences/i }).click();
      const settingsDialog = page.getByRole('dialog', {
        name: /Workspace Settings & Sheet Setup/i,
      });
      await expect(settingsDialog).toBeVisible();

      await settingsDialog.getByRole('button', { name: /Grid: Visible/i }).click();
      await settingsDialog.getByLabel(/Reduced Motion Preference/i).selectOption('reduce');
      await settingsDialog.getByRole('button', { name: /Save & Close/i }).click();

      await page.reload();
      await expect(page.locator('[data-grid-visible="false"]')).toBeVisible();
      const motionAttr = await page.evaluate(() => document.documentElement.dataset.motion);
      expect(motionAttr).toBe('reduce');
    });

    test('ProDashboard Project Gallery renders real SVG geometry thumbnails and switches projects', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto('#/pro');

      const gallery = page.getByRole('region', { name: 'Project Gallery' });
      await expect(gallery).toBeVisible();

      const thumbImgs = gallery.locator('svg[role="img"]');
      expect(await thumbImgs.count()).toBeGreaterThanOrEqual(3);

      const firstThumbRects = await thumbImgs.first().locator('rect').count();
      expect(firstThumbRects).toBeGreaterThan(5);

      // Create a new Commercial Shopfront project from preset pill
      await gallery.getByRole('button', { name: 'Shop', exact: true }).click();
      await expect(page.getByText('Commercial Shopfront').first()).toBeVisible();

      // Launch Studio from active Shop project and verify stage loads
      await gallery.locator('article').first().getByRole('button', { name: 'Open Studio' }).click();
      await expect(page.locator('#pro-active-stage')).toBeVisible();
    });

    for (const vp of [
      { name: 'mobile-390', width: 390, height: 844 },
      { name: 'tablet-768', width: 768, height: 1024 },
    ]) {
      test(`zero horizontal overflow across ProDashboard and all 7 modules at ${vp.name}`, async ({
        page,
      }) => {
        await page.setViewportSize({ width: vp.width, height: vp.height });

        await page.goto('#/pro');
        await expect(page.getByRole('region', { name: 'Project Gallery' })).toBeVisible();
        const dashOverflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth
        );
        expect(dashOverflow, `Overflow on ProDashboard @ ${vp.name}`).toBeLessThanOrEqual(1);

        for (const mod of PRO_MODULE_ROUTES) {
          await page.goto(mod.hash);
          await expect(page.locator('#pro-active-stage')).toBeVisible();
          await expect(page.getByTestId('pro-compact-tool-palette')).toBeVisible();
          await expect(page.getByTestId('pro-status-bar')).toBeVisible();

          const overflowPx = await page.evaluate(
            () => document.documentElement.scrollWidth - document.documentElement.clientWidth
          );
          expect(
            overflowPx,
            `Horizontal overflow on ${mod.label} @ ${vp.name}`
          ).toBeLessThanOrEqual(1);

          // Verify responsive mobile BottomSheet / tablet Drawer inspector opens & closes cleanly
          await page.getByRole('button', { name: 'Inspector' }).click();
          await expect(page.getByRole('dialog')).toBeVisible();
          await page.keyboard.press('Escape');
          await expect(page.getByRole('dialog')).toHaveCount(0);
        }
      });
    }
  }
);
