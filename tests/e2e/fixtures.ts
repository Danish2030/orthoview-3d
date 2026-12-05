import { expect, test as base } from '@playwright/test';

interface GuardFixtures {
  guardErrors: void;
}

/**
 * Shared Playwright test fixture that fails any test automatically on
 * uncaught `pageerror`, `console.error`, or CSP `securitypolicyviolation` events.
 */
export const test = base.extend<GuardFixtures>({
  guardErrors: [
    async ({ page }, use) => {
      const errors: string[] = [];

      await page.addInitScript(() => {
        document.addEventListener('securitypolicyviolation', (e) => {
          const w = window as unknown as { __vdCspViolations?: string[] };
          w.__vdCspViolations ??= [];
          w.__vdCspViolations.push(`${e.violatedDirective}: ${e.blockedURI}`);
        });
      });

      const onPageError = (err: Error) => errors.push(`pageerror: ${err.message}`);
      const onConsole = (msg: import('@playwright/test').ConsoleMessage) => {
        if (msg.type() === 'error') {
          errors.push(`console.error: ${msg.text()}`);
        }
      };

      page.on('pageerror', onPageError);
      page.on('console', onConsole);

      await use();

      page.off('pageerror', onPageError);
      page.off('console', onConsole);

      const cspViolations = await page
        .evaluate(
          () => (window as unknown as { __vdCspViolations?: string[] }).__vdCspViolations ?? []
        )
        .catch(() => [] as string[]);

      for (const v of cspViolations) {
        errors.push(`csp: ${v}`);
      }

      expect(errors, 'Unexpected browser console.error, pageerror, or CSP violation').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
