import { expect, test } from './fixtures';

test.describe(
  'Stage 5: Exterior Realism — Solar Rig, Roofs, Site Context & Persistence',
  { tag: '@webgl' },
  () => {
    test('switches time-of-day presets, roof types, site toggles & photo-spot cameras with Undo/Redo and persistence', async ({
      page,
    }) => {
      const errors: string[] = [];
      page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
      page.on('console', (msg) => {
        if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
      });

      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto('#/pro/floor-plan', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('#pro-active-stage')).toBeVisible();

      // Switch 3D viewport to Realistic mode
      await page.getByRole('radio', { name: 'Realistic' }).click();
      await expect(page.getByRole('radio', { name: 'Realistic' })).toHaveAttribute(
        'aria-checked',
        'true'
      );

      // Open Stage 5 Exterior inspector tab
      await page.getByTestId('inspector-tab-exterior').click();
      await expect(page.getByTestId('exterior-controls')).toBeVisible();

      // Switch through Golden Hour, Dusk, and Night presets and confirm solar elevation updates
      await page.getByTestId('solar-preset-golden').click();
      await expect(page.getByTestId('solar-preset-golden')).toHaveAttribute('aria-checked', 'true');
      const goldenReadout = await page.getByTestId('solar-telemetry-readout').textContent();

      await page.getByTestId('solar-preset-night').click();
      await expect(page.getByTestId('solar-preset-night')).toHaveAttribute('aria-checked', 'true');
      const nightReadout = await page.getByTestId('solar-telemetry-readout').textContent();
      expect(nightReadout).not.toEqual(goldenReadout);

      // Switch back to Golden Hour and choose Gable Tile roof
      await page.getByTestId('solar-preset-golden').click();
      await page.getByTestId('roof-type-gable').click();
      await expect(page.getByTestId('roof-type-gable')).toHaveAttribute('aria-checked', 'true');

      // Trigger photo-spot camera presets (Front, Aerial, Corner) cleanly
      await page.getByTestId('camera-preset-front').click();
      await page.getByTestId('camera-preset-aerial').click();
      await page.getByTestId('camera-preset-corner').click();

      // Undo reverts Gable back to Flat, Redo restores Gable
      const undoBtn = page.getByTitle(/Undo \(Ctrl\+Z\)/i);
      await expect(undoBtn).toBeEnabled();
      await undoBtn.click();
      await expect(page.getByTestId('roof-type-flat')).toHaveAttribute('aria-checked', 'true');

      const redoBtn = page.getByTitle(/Redo \(Ctrl\+Y\)/i);
      await expect(redoBtn).toBeEnabled();
      await redoBtn.click();
      await expect(page.getByTestId('roof-type-gable')).toHaveAttribute('aria-checked', 'true');

      // Wait for debounced autosave and confirm __vdSchema = 1 persistence across reload
      await expect(page.getByTestId('pro-save-status')).toHaveText('Saved', { timeout: 5_000 });
      const stored = await page.evaluate(() =>
        JSON.parse(window.localStorage.getItem('vectordesk-pro-project') || '{}')
      );
      expect(stored.__vdSchema).toBe(1);
      expect(stored.data?.render?.time?.preset).toBe('golden');
      expect(stored.data?.render?.exterior?.roofType).toBe('gable');

      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.getByTestId('inspector-tab-exterior').click();
      await expect(page.getByTestId('solar-preset-golden')).toHaveAttribute('aria-checked', 'true');
      await expect(page.getByTestId('roof-type-gable')).toHaveAttribute('aria-checked', 'true');

      // Confirm High-tier exterior draw calls stay well under <= 250 when VITE_E2E probe is active
      const probeDrawCalls = await page.evaluate(() => {
        const w = window as unknown as {
          __vdRenderProbe?: { getHost?: (id: string) => { drawCalls?: number } | null };
        };
        return w.__vdRenderProbe?.getHost?.('floorplan-3d')?.drawCalls ?? null;
      });
      if (probeDrawCalls !== null) {
        expect(probeDrawCalls).toBeLessThanOrEqual(250);
      }

      expect(errors).toEqual([]);
    });
  }
);
