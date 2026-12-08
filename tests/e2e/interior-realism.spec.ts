import { expect, test } from './fixtures';

test.describe(
  'Stage 6: Interior Realism, Furniture Placement & First-Person Walkthrough',
  { tag: '@webgl' },
  () => {
    test('configures room finishes, auto-furnishes & edits furniture with Undo/Redo, runs walkthrough stepper & persists', async ({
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

      await page.getByRole('radio', { name: 'Realistic' }).click();
      await expect(page.getByRole('radio', { name: 'Realistic' })).toHaveAttribute(
        'aria-checked',
        'true'
      );

      await page.getByTestId('inspector-tab-interior').click();
      await expect(page.getByTestId('interior-controls')).toBeVisible();

      await expect(page.getByTestId('interior-room-select')).toHaveValue('room-2');

      await page.getByTestId('interior-floor-finish-select').selectOption('timber-floor');
      await expect(page.getByTestId('interior-floor-finish-select')).toHaveValue('timber-floor');

      await page.getByTestId('interior-auto-furnish').click();
      await expect(page.getByTestId('placed-furniture-sofa-3seat').first()).toBeVisible();

      const beforeRotateText = await page
        .getByTestId('placed-furniture-sofa-3seat')
        .first()
        .textContent();
      await page.getByTestId('rotate-furniture-sofa-3seat').first().click();
      const afterRotateText = await page
        .getByTestId('placed-furniture-sofa-3seat')
        .first()
        .textContent();
      expect(afterRotateText).not.toEqual(beforeRotateText);

      const undoBtn = page.getByTitle(/Undo \(Ctrl\+Z\)/i);
      await expect(undoBtn).toBeEnabled();
      await undoBtn.click();
      await expect(page.getByTestId('placed-furniture-sofa-3seat').first()).toHaveText(
        beforeRotateText || ''
      );

      const redoBtn = page.getByTitle(/Redo \(Ctrl\+Y\)/i);
      await expect(redoBtn).toBeEnabled();
      await redoBtn.click();
      await expect(page.getByTestId('placed-furniture-sofa-3seat').first()).toHaveText(
        afterRotateText || ''
      );

      await expect(page.getByTestId('pro-save-status')).toHaveText('Saved', { timeout: 5_000 });
      const stored = await page.evaluate(() =>
        JSON.parse(window.localStorage.getItem('vectordesk-pro-project') || '{}')
      );
      expect(stored.__vdSchema).toBe(1);
      expect(Array.isArray(stored.data?.render?.interior?.furniture)).toBe(true);
      expect(stored.data?.render?.interior?.furniture.length).toBeGreaterThan(0);

      await page.getByTestId('interior-walkthrough-toggle').click();
      await expect(page.getByTestId('walkthrough-hud')).toBeVisible();

      const stepForwardBtn = page.getByTestId('walk-step-forward');
      const stepBox = await stepForwardBtn.boundingBox();
      expect(stepBox?.width ?? 0).toBeGreaterThanOrEqual(44);
      expect(stepBox?.height ?? 0).toBeGreaterThanOrEqual(44);

      const poseBefore = await page.getByTestId('walkthrough-pose-readout').textContent();
      await page.getByTestId('walk-turn-left').click();
      await stepForwardBtn.click();
      const poseAfter = await page.getByTestId('walkthrough-pose-readout').textContent();
      expect(poseAfter).not.toEqual(poseBefore);

      await page.keyboard.press('Escape');
      await expect(page.getByTestId('walkthrough-hud')).toHaveCount(0);

      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.getByTestId('inspector-tab-interior').click();
      await expect(page.getByTestId('interior-floor-finish-select')).toHaveValue('timber-floor');
      await expect(page.getByTestId('placed-furniture-sofa-3seat').first()).toBeVisible();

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
