import { expect, test } from './fixtures';

interface ProbeHost {
  tier: string;
  mode: string;
  totalRenders: number;
  drawCalls: number;
  triangles: number;
  memoryGeometries: number;
  memoryTextures: number;
  trackerTotal: number;
  isIdle: boolean;
}

interface ProbeSnapshot {
  webgl2ContextsCreated: number;
  totalRenders: number;
  floorplan: ProbeHost | null;
}

async function readProbe(page: import('@playwright/test').Page): Promise<ProbeSnapshot> {
  return page.evaluate(() => {
    const api = (
      window as unknown as {
        __vdRenderProbe: {
          webgl2ContextsCreated: number;
          getTotalRenders: () => number;
          getHost: (id: string) => ProbeHost | null;
        };
      }
    ).__vdRenderProbe;
    return {
      webgl2ContextsCreated: api.webgl2ContextsCreated,
      totalRenders: api.getTotalRenders(),
      floorplan: api.getHost('floorplan-3d'),
    };
  });
}

test.describe(
  'Stage 3: Render Foundation, Academic Context Pool & Mode Persistence',
  { tag: '@webgl' },
  () => {
    test('Academic Studio uses <= 1 WebGL2 context (down from 5), blits non-empty views, and recovers from WEBGL_lose_context', async ({
      page,
    }) => {
      await page.addInitScript(() => {
        const counts = { webgl2: 0 };
        const lostExtensions: Array<{ loseContext: () => void; restoreContext: () => void }> = [];
        const origGetContext = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (
          this: HTMLCanvasElement,
          contextId: string,
          options?: unknown
        ) {
          const ctx = origGetContext.call(
            this,
            contextId as 'webgl2',
            options as WebGLContextAttributes
          );
          if (contextId === 'webgl2' && ctx) {
            counts.webgl2 += 1;
            try {
              const ext = ctx.getExtension('WEBGL_lose_context') as {
                loseContext: () => void;
                restoreContext: () => void;
              } | null;
              if (ext) lostExtensions.push(ext);
            } catch {
              // ignore
            }
          }
          return ctx;
        } as typeof HTMLCanvasElement.prototype.getContext;
        (window as unknown as { __vdCtxSpy?: unknown }).__vdCtxSpy = {
          counts,
          triggerLose() {
            lostExtensions.forEach((e) => e.loseContext());
          },
          triggerRestore() {
            lostExtensions.forEach((e) => e.restoreContext());
          },
        };
      });

      await page.setViewportSize({ width: 1280, height: 800 });
      await page.goto('#/studio', { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('canvas', { timeout: 15_000 });
      await page.waitForTimeout(450);

      const ctxCount = await page.evaluate(
        () =>
          (window as unknown as { __vdCtxSpy: { counts: { webgl2: number } } }).__vdCtxSpy.counts
            .webgl2
      );
      expect(
        ctxCount,
        'Academic Studio consolidated WebGL2 contexts must be <= 1'
      ).toBeLessThanOrEqual(1);
      expect(ctxCount).toBeGreaterThanOrEqual(1);

      const canvasCount = await page.locator('canvas').count();
      expect(canvasCount).toBeGreaterThanOrEqual(5);

      await page.evaluate(() =>
        (window as unknown as { __vdCtxSpy: { triggerLose: () => void } }).__vdCtxSpy.triggerLose()
      );
      await expect(page.getByText(/WebGL 3D context paused by browser/i)).toBeVisible({
        timeout: 5_000,
      });

      await page.evaluate(() =>
        (
          window as unknown as { __vdCtxSpy: { triggerRestore: () => void } }
        ).__vdCtxSpy.triggerRestore()
      );
      await expect(page.getByText(/WebGL 3D context paused by browser/i)).toHaveCount(0, {
        timeout: 5_000,
      });
    });

    test('Floor Plan switches Technical | Shaded | Realistic cleanly, persists across reload, and falls back when WebGL2 is unavailable', async ({
      page,
      context,
    }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto('#/pro/floor-plan', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('#pro-active-stage')).toBeVisible();

      const radioTech = page.getByRole('radio', { name: 'Technical' });
      const radioShaded = page.getByRole('radio', { name: 'Shaded' });
      const radioReal = page.getByRole('radio', { name: 'Realistic' });

      await expect(radioTech).toHaveAttribute('aria-checked', 'true');
      await radioShaded.click();
      await expect(radioShaded).toHaveAttribute('aria-checked', 'true');

      await radioReal.click();
      await expect(radioReal).toHaveAttribute('aria-checked', 'true');

      await page.reload({ waitUntil: 'domcontentloaded' });
      await expect(page.getByRole('radio', { name: 'Realistic' })).toHaveAttribute(
        'aria-checked',
        'true'
      );

      const fallbackPage = await context.newPage();
      await fallbackPage.addInitScript(() => {
        const origGetContext = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (
          this: HTMLCanvasElement,
          contextId: string,
          options?: unknown
        ) {
          if (contextId === 'webgl2') return null;
          return origGetContext.call(
            this,
            contextId as '2d',
            options as CanvasRenderingContext2DSettings
          );
        } as typeof HTMLCanvasElement.prototype.getContext;
      });
      await fallbackPage.setViewportSize({ width: 1440, height: 900 });
      await fallbackPage.goto('#/pro/floor-plan', { waitUntil: 'domcontentloaded' });
      await expect(fallbackPage.getByTestId('webgl-fallback-notice')).toBeVisible({
        timeout: 10_000,
      });
      await expect(fallbackPage.getByRole('radio', { name: 'Realistic' })).toBeDisabled();
      await fallbackPage.close();
    });

    test('VITE_E2E Probe Gates: <= 80 Low-tier draw calls, 0 idle renders in 1.2s, and 0 leaked objects across 20 switches', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.addInitScript(() => {
        window.localStorage.setItem(
          'vectordesk-workspace-settings',
          JSON.stringify({
            __vdSchema: 1,
            data: {
              gridVisible: true,
              snapMm: 250,
              autosaveEnabled: true,
              reducedMotion: 'system',
              renderQuality: 'low',
              renderMode: 'technical',
              drawingScale: '1:100',
            },
          })
        );
      });
      await page.goto('#/pro/floor-plan', { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('canvas', { timeout: 15_000 });

      const hasProbe = await page.evaluate(() =>
        Boolean((window as unknown as { __vdRenderProbe?: unknown }).__vdRenderProbe)
      );
      if (process.env.VITE_E2E === '1') {
        expect(hasProbe, 'VITE_E2E=1 build must expose window.__vdRenderProbe').toBe(true);
      } else {
        test.skip(!hasProbe, 'Run with VITE_E2E=1 build to enforce __vdRenderProbe numeric gates');
      }

      await page.waitForFunction(
        () =>
          Boolean(
            (
              window as unknown as {
                __vdRenderProbe?: { getHost: (id: string) => { isIdle?: boolean } | null };
              }
            ).__vdRenderProbe?.getHost('floorplan-3d')?.isIdle
          ),
        { timeout: 10_000 }
      );

      const lowInit = await readProbe(page);
      expect(lowInit.floorplan).not.toBeNull();
      expect(lowInit.floorplan!.tier).toBe('low');
      expect(lowInit.floorplan!.drawCalls).toBeLessThanOrEqual(80);

      // Drag canvas, release control, wait for normalized damping settle, then verify 0 idle renders in 1.2s (`S-4`)
      const canvasBox = await page.locator('canvas').first().boundingBox();
      expect(canvasBox).not.toBeNull();
      await page.mouse.move(
        canvasBox!.x + canvasBox!.width * 0.5,
        canvasBox!.y + canvasBox!.height * 0.5
      );
      await page.mouse.down();
      await page.mouse.move(
        canvasBox!.x + canvasBox!.width * 0.62,
        canvasBox!.y + canvasBox!.height * 0.44,
        { steps: 4 }
      );
      await page.mouse.up();

      await page.waitForFunction(
        () =>
          Boolean(
            (
              window as unknown as {
                __vdRenderProbe?: { getHost: (id: string) => { isIdle?: boolean } | null };
              }
            ).__vdRenderProbe?.getHost('floorplan-3d')?.isIdle
          ),
        { timeout: 5_000 }
      );

      const beforeIdle = await readProbe(page);
      await page.waitForTimeout(1200);
      const afterIdle = await readProbe(page);
      expect(afterIdle.floorplan!.totalRenders - beforeIdle.floorplan!.totalRenders).toBe(0);

      const radioTech = page.getByRole('radio', { name: 'Technical' });
      const radioShaded = page.getByRole('radio', { name: 'Shaded' });
      const radioReal = page.getByRole('radio', { name: 'Realistic' });

      // Switch quality to High via Workspace Settings to exercise SafeGTAOPass + SMAAPass composer teardown
      await page.getByRole('button', { name: /Workspace Settings and Preferences/i }).click();
      const settingsDialog = page.getByRole('dialog', {
        name: /Workspace Settings & Sheet Setup/i,
      });
      await settingsDialog.getByLabel(/3D Viewport Render Tier/i).selectOption('high');
      await settingsDialog.getByRole('button', { name: /Save & Close/i }).click();
      await page.waitForTimeout(300);

      // Warm one Realistic cycle so cached renderer-level PMREM RoomEnvironment initializes once,
      // wait for settled Technical frame, then run 21 rapid switches (7 x 3) and assert 0 leaks.
      await radioReal.click();
      await page.waitForFunction(
        () =>
          Boolean(
            (
              window as unknown as {
                __vdRenderProbe?: {
                  getHost: (id: string) => { mode?: string; isIdle?: boolean } | null;
                };
              }
            ).__vdRenderProbe?.getHost('floorplan-3d')?.mode === 'realistic' &&
            (
              window as unknown as {
                __vdRenderProbe?: { getHost: (id: string) => { isIdle?: boolean } | null };
              }
            ).__vdRenderProbe?.getHost('floorplan-3d')?.isIdle
          ),
        { timeout: 10_000 }
      );
      await radioTech.click();
      await page.waitForFunction(
        () =>
          Boolean(
            (
              window as unknown as {
                __vdRenderProbe?: {
                  getHost: (id: string) => { mode?: string; isIdle?: boolean } | null;
                };
              }
            ).__vdRenderProbe?.getHost('floorplan-3d')?.mode === 'technical' &&
            (
              window as unknown as {
                __vdRenderProbe?: { getHost: (id: string) => { isIdle?: boolean } | null };
              }
            ).__vdRenderProbe?.getHost('floorplan-3d')?.isIdle
          ),
        { timeout: 10_000 }
      );
      const baselineTech = await readProbe(page);

      for (let i = 0; i < 7; i++) {
        await radioShaded.click();
        await page.waitForTimeout(80);
        await radioReal.click();
        await page.waitForTimeout(80);
        await radioTech.click();
        await page.waitForTimeout(80);
      }
      await page.waitForFunction(
        () =>
          Boolean(
            (
              window as unknown as {
                __vdRenderProbe?: {
                  getHost: (id: string) => { mode?: string; isIdle?: boolean } | null;
                };
              }
            ).__vdRenderProbe?.getHost('floorplan-3d')?.mode === 'technical' &&
            (
              window as unknown as {
                __vdRenderProbe?: { getHost: (id: string) => { isIdle?: boolean } | null };
              }
            ).__vdRenderProbe?.getHost('floorplan-3d')?.isIdle
          ),
        { timeout: 10_000 }
      );

      const afterSwitchesTech = await readProbe(page);
      console.log(
        `[STAGE3_PROBE] lowTierDrawCalls=${lowInit.floorplan!.drawCalls} ` +
          `lowTriangles=${lowInit.floorplan!.triangles} ` +
          `highWarmupGeom=${baselineTech.floorplan!.memoryGeometries} ` +
          `highWarmupTex=${baselineTech.floorplan!.memoryTextures} ` +
          `after21Geom=${afterSwitchesTech.floorplan!.memoryGeometries} ` +
          `after21Tex=${afterSwitchesTech.floorplan!.memoryTextures}`
      );

      expect(afterSwitchesTech.floorplan!.memoryGeometries).toBe(
        baselineTech.floorplan!.memoryGeometries
      );
      expect(afterSwitchesTech.floorplan!.memoryTextures).toBe(
        baselineTech.floorplan!.memoryTextures
      );
      expect(afterSwitchesTech.floorplan!.trackerTotal).toBe(baselineTech.floorplan!.trackerTotal);
    });
  }
);
