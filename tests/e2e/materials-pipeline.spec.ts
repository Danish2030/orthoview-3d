import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from './fixtures';

test.describe(
  'Stage 4: Materials Pipeline, MaterialPicker, Undo/Redo, CSP & Fallback',
  { tag: '@webgl' },
  () => {
    test('MaterialPicker assigns per-surface PBR materials, supports undo/redo & paint tint, and persists across reload', async ({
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

      // Switch viewport to Realistic mode
      await page.getByRole('radio', { name: 'Realistic' }).click();
      await expect(page.getByRole('radio', { name: 'Realistic' })).toHaveAttribute(
        'aria-checked',
        'true'
      );

      // Switch Right Inspector to Materials tab
      await page.getByTestId('inspector-tab-materials').click();
      await expect(page.getByTestId('material-picker')).toBeVisible();

      // Assign Kiln Clay Brick to Exterior Walls
      await page.getByTestId('material-option-brick-clay').click();
      await expect(page.getByTestId('material-option-brick-clay')).toHaveAttribute(
        'aria-pressed',
        'true'
      );

      // Switch surface to Floor Slabs -> assign Seasoned Oak Plank
      await page.getByTestId('material-surface-floor-slab').click();
      await page.getByTestId('material-option-timber-floor').click();
      await expect(page.getByTestId('material-option-timber-floor')).toHaveAttribute(
        'aria-pressed',
        'true'
      );

      // Undo should revert floor-slab override while keeping Undo/Redo responsive
      const undoBtn = page.getByTitle(/Undo \(Ctrl\+Z\)/i);
      await expect(undoBtn).toBeEnabled();
      await undoBtn.click();
      await expect(page.getByTestId('material-option-tile-porcelain')).toHaveAttribute(
        'aria-pressed',
        'true'
      );

      // Redo restores timber-floor
      const redoBtn = page.getByTitle(/Redo \(Ctrl\+Y\)/i);
      await expect(redoBtn).toBeEnabled();
      await redoBtn.click();
      await expect(page.getByTestId('material-option-timber-floor')).toHaveAttribute(
        'aria-pressed',
        'true'
      );

      // Wait for debounced autosave and reload to verify persistence in __vdSchema = 1
      await expect(page.getByTestId('pro-save-status')).toHaveText('Saved', { timeout: 5_000 });

      const stored = await page.evaluate(() =>
        JSON.parse(window.localStorage.getItem('vectordesk-pro-project') || '{}')
      );
      expect(stored.__vdSchema).toBe(1);
      expect(stored.data?.render?.materials).toEqual({
        'exterior-wall': 'brick-clay',
        'floor-slab': 'timber-floor',
      });

      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.getByTestId('inspector-tab-materials').click();
      await expect(page.getByTestId('material-option-brick-clay')).toHaveAttribute(
        'aria-pressed',
        'true'
      );
      await page.getByTestId('material-surface-floor-slab').click();
      await expect(page.getByTestId('material-option-timber-floor')).toHaveAttribute(
        'aria-pressed',
        'true'
      );

      expect(errors).toEqual([]);
    });

    test('Realistic PBR workflow enforces vercel.json CSP cleanly and degrades with toast on texture load error', async ({
      page,
    }) => {
      const vercelCfg = JSON.parse(
        fs.readFileSync(path.join(process.cwd(), 'vercel.json'), 'utf8')
      ) as {
        headers?: Array<{ source: string; headers: Array<{ key: string; value: string }> }>;
      };
      const headerEntries =
        vercelCfg.headers?.find((rule) => rule.source === '/(.*)')?.headers ?? [];
      const headerRecord: Record<string, string> = {};
      for (const h of headerEntries) {
        headerRecord[h.key] = h.value;
      }
      expect(headerRecord['Content-Security-Policy']).toContain("'wasm-unsafe-eval'");
      expect(headerRecord['Content-Security-Policy']).not.toContain("'unsafe-eval'");

      // Intercept local preview responses cleanly with vercel.json headers, plus simulate invalid manifest payload (HTTP 200 keeps Chromium console clean while parseMaterialsManifest rejects safely)
      await page.route('**/*', async (route) => {
        const url = route.request().url();
        if (url.includes('render-pack/materials/manifest.json')) {
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: '{"version":999,"totalBytes":99999999,"materials":[]}',
            headers: { ...headerRecord },
          });
          return;
        }
        if (url.startsWith('http://127.0.0.1:')) {
          const response = await route.fetch();
          await route.fulfill({
            response,
            headers: {
              ...response.headers(),
              ...headerRecord,
            },
          });
          return;
        }
        await route.continue();
      });

      const pageErrors: string[] = [];
      const cspViolations: string[] = [];
      await page.addInitScript(() => {
        document.addEventListener('securitypolicyviolation', (e) => {
          (window as unknown as { __stage4Csp?: string[] }).__stage4Csp ??= [];
          (window as unknown as { __stage4Csp: string[] }).__stage4Csp.push(
            `${e.violatedDirective}: ${e.blockedURI}`
          );
        });
      });
      page.on('pageerror', (err) => pageErrors.push(err.message));

      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto('#/pro/floor-plan', { waitUntil: 'domcontentloaded' });
      await page.getByRole('radio', { name: 'Realistic' }).click();

      // Non-blocking fallback toast notifies user while procedural PBR canvas continues rendering
      await expect(page.getByText(/Offline procedural material active/i)).toBeVisible({
        timeout: 5_000,
      });
      const canvasBox = await page.locator('canvas').first().boundingBox();
      expect(canvasBox?.width ?? 0).toBeGreaterThan(200);
      expect(canvasBox?.height ?? 0).toBeGreaterThan(200);

      const violations = await page.evaluate(
        () => (window as unknown as { __stage4Csp?: string[] }).__stage4Csp ?? []
      );
      expect([...pageErrors, ...violations, ...cspViolations]).toEqual([]);
    });
  }
);
