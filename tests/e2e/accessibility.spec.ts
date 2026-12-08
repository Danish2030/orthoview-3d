import fs from 'node:fs';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from './fixtures';

interface BaselineEntry {
  id: string;
  impact: string;
  surface: string;
  reason: string;
}

interface A11yBaseline {
  notes: string;
  allowed: BaselineEntry[];
}

const BASELINE_PATH = path.resolve(process.cwd(), 'tests', 'a11y-baseline.json');

function loadBaseline(): A11yBaseline {
  if (!fs.existsSync(BASELINE_PATH)) {
    return { notes: '', allowed: [] };
  }
  return JSON.parse(fs.readFileSync(BASELINE_PATH, 'utf8')) as A11yBaseline;
}

const SURFACES: Array<{ name: string; hash: string }> = [
  { name: 'landing', hash: '' },
  { name: 'academic-dashboard', hash: '#/dashboard' },
  { name: 'academic-studio', hash: '#/studio' },
  { name: 'pro-dashboard', hash: '#/pro' },
  { name: 'pro-floor-plan', hash: '#/pro/floor-plan' },
  { name: 'pro-column-grid', hash: '#/pro/column-grid' },
  { name: 'pro-staircase', hash: '#/pro/staircase' },
  { name: 'pro-elevation-section', hash: '#/pro/elevation-section' },
  { name: 'pro-mep-overlay', hash: '#/pro/mep-overlay' },
  { name: 'pro-site-far', hash: '#/pro/site-far' },
  { name: 'pro-boq-schedule', hash: '#/pro/boq-schedule' },
];

const THEMES = ['blueprint', 'paper'] as const;
const ACCENTS = ['mono', 'cyan'] as const;
const VIEWPORTS = [
  { label: 'mobile-390', width: 390, height: 844 },
  { label: 'desktop-1280', width: 1280, height: 800 },
] as const;

test.describe('Task B.4: Multi-Theme, Multi-Accent & Responsive Accessibility Scan', () => {
  test.setTimeout(120_000);

  for (const theme of THEMES) {
    test(`scans all pages in ${theme} theme across 2 accents and 390/1280 viewports with zero new serious/critical violations`, async ({
      browser,
    }) => {
      const baseline = loadBaseline();
      let totalSeriousOrCritical = 0;
      let baselineMatched = 0;
      const newViolations: Array<{
        matrixKey: string;
        id: string;
        impact: string;
        description: string;
        nodes: string[];
      }> = [];

      for (const vp of VIEWPORTS) {
        for (const accent of ACCENTS) {
          const context = await browser.newContext({
            viewport: { width: vp.width, height: vp.height },
          });
          const page = await context.newPage();

          const runtimeErrors: string[] = [];
          await page.addInitScript(
            ({ t, a }: { t: string; a: string }) => {
              window.localStorage.setItem('orthoview-theme', t);
              window.localStorage.setItem('orthoview-accent', a);
              window.localStorage.setItem(
                'orthoview-user',
                JSON.stringify({
                  name: 'Alex Morgan',
                  email: '',
                  branch: 'Demo Profile',
                  initials: 'AM',
                  isDemo: true,
                })
              );
              document.addEventListener('securitypolicyviolation', (e) => {
                const w = window as unknown as { __vdCspViolations?: string[] };
                w.__vdCspViolations ??= [];
                w.__vdCspViolations.push(`${e.violatedDirective}: ${e.blockedURI}`);
              });
            },
            { t: theme, a: accent }
          );
          page.on('pageerror', (err) => runtimeErrors.push(err.message));
          page.on('console', (msg) => {
            if (msg.type() === 'error') runtimeErrors.push(msg.text());
          });

          await page.goto('', { waitUntil: 'domcontentloaded' });
          for (const surface of SURFACES) {
            await page.evaluate((h: string) => {
              window.location.hash = h;
            }, surface.hash || '#/');
            await page.waitForFunction(
              () => {
                const bodyText = document.body.innerText;
                if (
                  bodyText.includes('Loading Pro Builders Hub') ||
                  bodyText.includes('Loading Pro CAD Workspace') ||
                  bodyText.includes('Loading CAD Studio') ||
                  bodyText.includes('Loading Dashboard')
                ) {
                  return false;
                }
                const animated = Array.from(document.querySelectorAll('.animate-view-enter'));
                return animated.every(
                  (el) => Number.parseFloat(window.getComputedStyle(el).opacity || '1') >= 0.99
                );
              },
              { timeout: 10_000 }
            );
            await page.waitForTimeout(80);

            const results = await new AxeBuilder({ page }).analyze();
            const severe = results.violations.filter(
              (v) => v.impact === 'serious' || v.impact === 'critical'
            );

            for (const v of severe) {
              totalSeriousOrCritical += v.nodes.length;
              const isAllowed = baseline.allowed.some(
                (entry) =>
                  entry.id === v.id &&
                  (entry.surface === '*' || entry.surface === surface.name) &&
                  entry.impact === v.impact
              );
              if (isAllowed) {
                baselineMatched += v.nodes.length;
              } else {
                newViolations.push({
                  matrixKey: `${vp.label}/${theme}/${accent}/${surface.name}`,
                  id: v.id,
                  impact: v.impact || 'unknown',
                  description: v.description,
                  nodes: v.nodes.slice(0, 3).map((n) => n.target.join(' ')),
                });
              }
            }
          }

          const csp = await page
            .evaluate(
              () => (window as unknown as { __vdCspViolations?: string[] }).__vdCspViolations ?? []
            )
            .catch(() => [] as string[]);
          expect(runtimeErrors, `Errors on ${vp.label}/${theme}/${accent}`).toEqual([]);
          expect(csp, `CSP violations on ${vp.label}/${theme}/${accent}`).toEqual([]);
          await context.close();
        }
      }

      console.log(
        `[A11Y SUMMARY:${theme}] Scanned ${SURFACES.length * ACCENTS.length * VIEWPORTS.length} view states: ` +
          `totalSeriousOrCriticalNodes=${totalSeriousOrCritical}, baselineMatched=${baselineMatched}, newViolations=${newViolations.length}`
      );
      expect(newViolations, JSON.stringify(newViolations, null, 2)).toEqual([]);
    });

    test(
      `scans Stage 6 Interior, Furniture & Walkthrough active states in ${theme} theme across 390/1280 with zero violations`,
      { tag: '@webgl' },
      async ({ browser }) => {
        const baseline = loadBaseline();
        const newViolations: Array<{
          matrixKey: string;
          id: string;
          impact: string;
          description: string;
          nodes: string[];
        }> = [];
        let totalSeriousOrCritical = 0;
        let statesScanned = 0;

        for (const vp of VIEWPORTS) {
          const context = await browser.newContext({
            viewport: { width: vp.width, height: vp.height },
          });
          const page = await context.newPage();

          const runtimeErrors: string[] = [];
          await page.addInitScript(
            ({ t }: { t: string }) => {
              window.localStorage.setItem('orthoview-theme', t);
              window.localStorage.setItem('orthoview-accent', 'cyan');
              window.localStorage.setItem(
                'orthoview-user',
                JSON.stringify({
                  name: 'Alex Morgan',
                  email: '',
                  branch: 'Demo Profile',
                  initials: 'AM',
                  isDemo: true,
                })
              );
              document.addEventListener('securitypolicyviolation', (e) => {
                const w = window as unknown as { __vdCspViolations?: string[] };
                w.__vdCspViolations ??= [];
                w.__vdCspViolations.push(`${e.violatedDirective}: ${e.blockedURI}`);
              });
            },
            { t: theme }
          );
          page.on('pageerror', (err) => runtimeErrors.push(err.message));
          page.on('console', (msg) => {
            if (msg.type() === 'error') runtimeErrors.push(msg.text());
          });

          await page.goto('#/pro/floor-plan', { waitUntil: 'domcontentloaded' });
          await page.waitForSelector('canvas', { timeout: 15_000 });

          const openInspectorIfMobile = async () => {
            if (vp.width < 1024) {
              await page.getByRole('button', { name: 'Inspector' }).click();
            }
          };

          const runStageScan = async (stateName: string) => {
            await page.waitForTimeout(80);
            statesScanned += 1;
            const results = await new AxeBuilder({ page }).analyze();
            const severe = results.violations.filter(
              (v) => v.impact === 'serious' || v.impact === 'critical'
            );
            for (const v of severe) {
              totalSeriousOrCritical += v.nodes.length;
              const isAllowed = baseline.allowed.some(
                (entry) =>
                  entry.id === v.id &&
                  (entry.surface === '*' || entry.surface === stateName) &&
                  entry.impact === v.impact
              );
              if (!isAllowed) {
                newViolations.push({
                  matrixKey: `${vp.label}/${theme}/${stateName}`,
                  id: v.id,
                  impact: v.impact || 'unknown',
                  description: v.description,
                  nodes: v.nodes.slice(0, 3).map((n) => n.target.join(' ')),
                });
              }
            }
          };

          await openInspectorIfMobile();
          await page.getByTestId('inspector-tab-materials').click();
          await expect(page.getByTestId('material-picker')).toBeVisible();
          await runStageScan('materials-tab');

          await page.getByTestId('inspector-tab-exterior').click();
          await expect(page.getByTestId('exterior-controls')).toBeVisible();
          await runStageScan('exterior-tab');

          await page.getByTestId('inspector-tab-interior').click();
          await expect(page.getByTestId('interior-controls')).toBeVisible();
          await runStageScan('interior-tab-technical');

          await page.getByTestId('interior-switch-realistic').click();
          await expect(page.getByRole('radio', { name: 'Realistic' })).toHaveAttribute(
            'aria-checked',
            'true'
          );
          await page.getByTestId('interior-auto-furnish').click();
          await expect(page.getByTestId('placed-furniture-sofa-3seat').first()).toBeVisible();
          await page.getByTestId('rotate-furniture-sofa-3seat').first().click();
          await runStageScan('interior-tab-furniture-placed');

          if (vp.width < 1024) {
            await page.getByRole('button', { name: /Done/i }).click();
          }

          await page.getByTestId('viewport-walkthrough-toggle').click();
          await expect(page.getByTestId('walkthrough-hud')).toBeVisible();
          await expect(page.getByTestId('walk-step-forward')).toBeVisible();
          await runStageScan('walkthrough-active');

          const csp = await page
            .evaluate(
              () => (window as unknown as { __vdCspViolations?: string[] }).__vdCspViolations ?? []
            )
            .catch(() => [] as string[]);
          expect(runtimeErrors, `Errors on Stage 6 ${vp.label}/${theme}`).toEqual([]);
          expect(csp, `CSP violations on Stage 6 ${vp.label}/${theme}`).toEqual([]);
          await context.close();
        }

        console.log(
          `[A11Y STAGE6:${theme}] Scanned ${statesScanned} Stage 6 states across 390/1280: totalSeriousOrCritical=${totalSeriousOrCritical}, newViolations=${newViolations.length}`
        );
        expect(newViolations, JSON.stringify(newViolations, null, 2)).toEqual([]);
      }
    );
  }

  test('verifies A5 interactive canvas invariants and keyboard camera toolbar controls', async ({
    browser,
  }) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();

    const checkInteractiveCanvasSurface = async (urlHash: string, toolbarLabel: string) => {
      await page.goto(`${urlHash}`, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('canvas', { timeout: 15_000 });
      await page.waitForTimeout(200);

      const audit = await page.evaluate(() => {
        const regions = Array.from(
          document.querySelectorAll('[role="region"][tabindex="0"] canvas')
        );
        return regions.map((c) => {
          const descId = c.getAttribute('aria-describedby') || '';
          const descEl = descId ? document.getElementById(descId) : null;
          return {
            role: c.getAttribute('role'),
            ariaLabel: (c.getAttribute('aria-label') || '').trim(),
            hasValidDesc: Boolean(descEl && (descEl.textContent || '').trim().length > 15),
          };
        });
      });

      expect(audit.length).toBeGreaterThan(0);
      for (const item of audit) {
        expect(item.role).not.toBe('img');
        expect(item.ariaLabel.length).toBeGreaterThan(5);
        expect(item.hasValidDesc).toBe(true);
      }

      const toolbar = page.getByRole('toolbar', { name: toolbarLabel });
      await expect(toolbar).toBeVisible();
      const viewportRegion = page.locator('[role="region"][tabindex="0"]').first();
      await viewportRegion.focus();
      await page.keyboard.press('ArrowLeft');
      await page.keyboard.press('ArrowRight');
    };

    await checkInteractiveCanvasSurface('#/', 'Hero camera controls');
    await checkInteractiveCanvasSurface('#/studio/orthographic', '3D Camera controls');
    await context.close();
  });
});
