import fs from 'node:fs';
import { expect, test } from '@playwright/test';

test.describe('VectorDesk Critical Smoke Flows', () => {
  test('Academic studio: landing navigation, WebGL canvas, section cut slider and DXF export', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        errors.push(msg.text());
      }
    });

    await page.goto('');
    await expect(page.getByRole('heading', { name: /Precision 3D/i })).toBeVisible();

    // Navigate from Landing -> Academic Studio
    await page.getByRole('button', { name: /Launch Academic Studio/i }).click();

    const canvas = page.locator('canvas').first();
    await expect(canvas).toBeVisible();

    // Toggle Section Cut plane & move slice slider
    await page.getByTitle('Section Cut Plane').click();
    await page.getByRole('button', { name: /^x$/i }).click();
    const sliceSlider = page.locator('input[type="range"][min="-100"][max="100"]');
    await expect(sliceSlider).toBeVisible();
    await sliceSlider.fill('25');

    // Open Export Modal & verify non-empty AutoCAD DXF download
    await page.getByRole('button', { name: /Export \/ DWG/i }).click();
    await expect(page.getByText(/Export AutoCAD Drawing Sheet/i)).toBeVisible();

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: /AutoCAD Native Vector CAD/i }).click(),
    ]);
    const filePath = await download.path();
    expect(filePath).toBeTruthy();
    if (filePath) {
      const content = fs.readFileSync(filePath, 'utf8');
      expect(content).toContain('$ACADVER');
      expect(content).toContain('EOF');
    }

    expect(errors).toEqual([]);
  });

  test('Pro Builders Hub: all 7 modules render, Undo/Redo works and Pro DXF export succeeds', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        errors.push(msg.text());
      }
    });

    await page.goto('');
    await page.getByRole('button', { name: /Open Pro Builders Hub/i }).click();

    await expect(
      page.getByRole('heading', { name: /Professional Drawing & Engineering Studios/i })
    ).toBeVisible();
    // Open Floor Plan Studio from Pro Dashboard card
    await page.getByRole('heading', { name: /Floor Plan/i }).first().click();
    await expect(page.locator('#pro-active-stage')).toBeVisible();

    const moduleNav = page.locator('nav').first();

    // Switch through all 7 Pro modules cleanly without crashing
    const tabs = ['Floor Plan', 'Column Grid', 'Staircase', 'Section', 'MEP', 'Site & FAR', 'BOQ'];
    for (const label of tabs) {
      await moduleNav
        .getByRole('button', { name: new RegExp(label, 'i') })
        .first()
        .click();
      await expect(page.locator('#pro-active-stage')).toBeVisible();
    }

    // Back to Floor Plan & trigger a starter template switch -> Undo -> Redo
    await moduleNav
      .getByRole('button', { name: /Floor Plan/i })
      .first()
      .click();
    await page.getByRole('button', { name: /1BHK/i }).first().click();
    await expect(page.getByText(/Compact Studio|Entry Sit-Out/i).first()).toBeVisible();

    const undoBtn = page.getByTitle(/Undo \(Ctrl\+Z\)/i);
    await expect(undoBtn).toBeEnabled();
    await undoBtn.click();
    await expect(page.getByText(/2BHK Villa|Master Bedroom|Living/i).first()).toBeVisible();

    const redoBtn = page.getByTitle(/Redo \(Ctrl\+Y\)/i);
    await expect(redoBtn).toBeEnabled();
    await redoBtn.click();
    await expect(page.getByText(/Compact Studio|Entry Sit-Out/i).first()).toBeVisible();

    // Export non-empty Pro DXF
    await page.getByRole('button', { name: /^Export$/i }).click();
    const [dxfDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: /AutoCAD \.DXF/i }).click(),
    ]);
    const dxfPath = await dxfDownload.path();
    expect(dxfPath).toBeTruthy();
    if (dxfPath) {
      const content = fs.readFileSync(dxfPath, 'utf8');
      expect(content).toContain('A-WALL');
      expect(content).toContain('EOF');
    }

    expect(errors).toEqual([]);
  });
});
