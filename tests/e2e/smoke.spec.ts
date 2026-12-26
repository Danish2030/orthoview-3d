import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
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
    await page
      .getByRole('heading', { name: /Floor Plan/i })
      .first()
      .click();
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

  test('Enforced vercel.json CSP allows WebGL, workers and fonts with zero violations', async ({
    page,
  }) => {
    const vercelCfg = JSON.parse(
      fs.readFileSync(path.join(process.cwd(), 'vercel.json'), 'utf8')
    ) as {
      headers?: Array<{ source: string; headers: Array<{ key: string; value: string }> }>;
    };
    const headerEntries = vercelCfg.headers?.find((rule) => rule.source === '/(.*)')?.headers ?? [];
    const headerRecord: Record<string, string> = {};
    for (const h of headerEntries) {
      headerRecord[h.key] = h.value;
    }

    await page.route('http://127.0.0.1:4173/**', async (route) => {
      const response = await route.fetch();
      await route.fulfill({
        response,
        headers: {
          ...response.headers(),
          ...headerRecord,
        },
      });
    });

    const cspViolations: string[] = [];
    const errors: string[] = [];
    await page.addInitScript(() => {
      document.addEventListener('securitypolicyviolation', (e) => {
        (window as unknown as { __cspViolations?: string[] }).__cspViolations ??= [];
        (window as unknown as { __cspViolations: string[] }).__cspViolations.push(
          `${e.violatedDirective}: ${e.blockedURI}`
        );
      });
    });
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        errors.push(msg.text());
      }
    });

    await page.goto('');
    await page.getByRole('button', { name: /Launch Academic Studio/i }).click();
    await expect(page.locator('canvas').first()).toBeVisible();

    await page.getByRole('button', { name: /Export \/ DWG/i }).click();
    await expect(page.getByText(/Export AutoCAD Drawing Sheet/i)).toBeVisible();
    const previewImg = page.locator('img[alt="Live A3 AutoCAD drawing sheet preview"]');
    await expect(previewImg).toBeVisible();
    await expect
      .poll(async () => previewImg.evaluate((el: HTMLImageElement) => el.naturalWidth))
      .toBeGreaterThan(0);
    await page
      .getByRole('dialog', { name: 'Export AutoCAD Drawing Sheet' })
      .getByRole('button', { name: 'Close export modal' })
      .click();

    await page.getByRole('button', { name: /Dashboard|Create Profile/i }).click();
    await page.getByRole('button', { name: /Continue as Guest/i }).click();
    await page
      .getByRole('button', { name: /Open Pro Dashboard|Builders CAD/i })
      .first()
      .click();
    await page
      .getByRole('heading', { name: /Floor Plan/i })
      .first()
      .click();

    await page.locator('nav').first().getByRole('button', { name: /BOQ/i }).first().click();
    const [csvDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: /Export CSV/i }).click(),
    ]);
    expect(await csvDownload.path()).toBeTruthy();

    const collected = await page.evaluate(
      () => (window as unknown as { __cspViolations?: string[] }).__cspViolations ?? []
    );
    cspViolations.push(...collected);

    expect(cspViolations).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('Shared #project= deep link opens Pro workspace without overwriting saved localStorage project', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    const sharedPayload = {
      name: 'Shared API Pavilion',
      sitePlot: { plotWidthMm: 15000, plotDepthMm: 20000, setbackFrontMm: 3000 },
      rooms: [{ id: 'sh-1', name: 'Pavilion Hall', x: 0, y: 0, width: 5000, depth: 4000 }],
    };
    const token = `v1z.${zlib.deflateRawSync(Buffer.from(JSON.stringify(sharedPayload), 'utf8')).toString('base64url')}`;

    await page.addInitScript(() => {
      localStorage.setItem(
        'vectordesk-pro-project',
        JSON.stringify({ __vdSchema: 1, data: { id: 'local-keep', name: 'MY_LOCAL_SAVED_PLAN' } })
      );
    });

    await page.goto(`#project=${token}`);
    await expect(page.locator('#pro-active-stage')).toBeVisible();
    await expect(page.getByText('Shared API Pavilion').first()).toBeVisible();
    await expect(page.getByText(/Loaded shared project/i)).toBeVisible();

    await page.waitForTimeout(500);
    const savedRaw = await page.evaluate(() => localStorage.getItem('vectordesk-pro-project'));
    expect(savedRaw).toContain('MY_LOCAL_SAVED_PLAN');
    expect(savedRaw).not.toContain('Shared API Pavilion');
    expect(errors).toEqual([]);
  });
});
