import { expect, test } from './fixtures';

test.describe(
  'Stage 9: Render Export, Transparent PNG, Video Probe, Gallery & Photo Mode',
  { tag: '@webgl' },
  () => {
    test('opens Render & Photo Studio, captures Realistic still, enforces >64MP cap, saves Gallery & Bookmark', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.goto('#/pro/floor-plan', { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('canvas', { timeout: 15_000 });

      // Switch Floor Plan to Realistic mode first
      await page.getByRole('radio', { name: 'Realistic' }).click();
      await expect(page.getByRole('radio', { name: 'Realistic' })).toHaveAttribute(
        'aria-checked',
        'true'
      );

      // Open Render & Photo Studio
      await page.getByTestId('open-render-export').click();
      const modal = page.getByTestId('render-export-modal');
      await expect(modal).toBeVisible();

      // Check Custom resolution > 64 MP rejection
      await page.getByTestId('still-scale-custom').click();
      await page.getByLabel('Custom width pixels').fill('10000');
      await page.getByLabel('Custom height pixels').fill('8000');
      await expect(page.getByTestId('still-resolution-badge')).toContainText('64.0 MP maximum');
      await expect(page.getByTestId('render-still-start')).toBeDisabled();

      // Choose 1x Transparent PNG & Capture
      await page.getByTestId('still-scale-1x').click();
      await page.getByTestId('render-transparent-bg').check();
      await page.getByTestId('render-still-start').click();
      await expect(page.getByTestId('still-capture-preview')).toBeVisible({ timeout: 25_000 });

      // Switch to Turntable Video tab and verify codec probe or fallback notice
      await page.getByTestId('render-tab-video').click();
      const hasCodec = await page
        .getByTestId('video-codec-badge')
        .isVisible()
        .catch(() => false);
      const hasFallback = await page
        .getByTestId('video-unsupported-notice')
        .isVisible()
        .catch(() => false);
      expect(hasCodec || hasFallback).toBe(true);

      // Switch to Photo Mode, enable DOF & bookmark pose, then reset to defaults
      await page.getByTestId('render-tab-photo').click();
      await page.getByTestId('photo-dof-toggle').check();
      await page.getByTestId('photo-add-bookmark').click();
      await expect(page.getByText('Hero Angle')).toBeVisible();
      await page.getByTestId('photo-reset-defaults').click();

      // Switch to Gallery tab and verify saved entry + storage meter
      await page.getByTestId('render-tab-gallery').click();
      await expect(page.getByTestId('gallery-quota-meter')).toBeVisible();
      await expect(page.getByTestId('gallery-render-thumb')).toHaveCount(1);
      await expect(page.getByTestId('gallery-export-metadata')).toBeVisible();
    });
  }
);
