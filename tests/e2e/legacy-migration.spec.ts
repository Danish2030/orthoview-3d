import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';

interface LegacyFixtureFile {
  tag: string;
  gitRef: string;
  gitCommit: string;
  storage: Record<string, string>;
}

const FIXTURES_DIR = path.resolve(process.cwd(), 'tests', 'fixtures', 'legacy');

function getLegacyFixtureFiles(): Array<{ fileName: string; payload: LegacyFixtureFile }> {
  if (!fs.existsSync(FIXTURES_DIR)) return [];
  return fs
    .readdirSync(FIXTURES_DIR)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((fileName) => ({
      fileName,
      payload: JSON.parse(
        fs.readFileSync(path.join(FIXTURES_DIR, fileName), 'utf8')
      ) as LegacyFixtureFile,
    }));
}

async function attachErrorAndCspGuards(page: import('@playwright/test').Page) {
  const errors: string[] = [];
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) => {
      const w = window as unknown as { __vdCspViolations?: string[] };
      w.__vdCspViolations ??= [];
      w.__vdCspViolations.push(`${e.violatedDirective}: ${e.blockedURI}`);
    });
  });
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      errors.push(`console.error: ${msg.text()}`);
    }
  });
  return async () => {
    const csp = await page
      .evaluate(
        () => (window as unknown as { __vdCspViolations?: string[] }).__vdCspViolations ?? []
      )
      .catch(() => []);
    return [...errors, ...csp.map((c) => `csp: ${c}`)];
  };
}

test.describe('Task A: Legacy-Data Migration & Storage Resilience E2E', () => {
  const fixtures = getLegacyFixtureFiles();

  test('requires at least 3 captured legacy fixtures', () => {
    expect(fixtures.length).toBeGreaterThanOrEqual(3);
  });

  for (const { fileName, payload } of fixtures) {
    test(`migrates ${fileName}, renders Pro Dashboard / Site & FAR / BOQ without NaN, and survives reload`, async ({
      page,
    }) => {
      const collectErrors = await attachErrorAndCspGuards(page);
      const rawPro = JSON.parse(payload.storage['vectordesk-pro-project'] || '{}') as {
        name?: string;
        sitePlot?: { plotWidthMm?: number };
        buildingLevels?: { plinthHeightMm?: number };
      };

      // Seed legacy storage ONLY on initial boot before navigation so reload verifies persisted v1 storage
      await page.addInitScript((entries: Record<string, string>) => {
        if (!window.sessionStorage.getItem('__vd_legacy_seeded')) {
          window.localStorage.clear();
          for (const [k, v] of Object.entries(entries)) {
            window.localStorage.setItem(k, v);
          }
          window.sessionStorage.setItem('__vd_legacy_seeded', '1');
        }
      }, payload.storage);

      await page.goto('');
      await page.getByRole('button', { name: /Open Pro Builders Hub/i }).click();
      await expect(
        page.getByRole('heading', { name: /Professional Drawing & Engineering Studios/i })
      ).toBeVisible();

      if (rawPro.name) {
        await expect(page.getByText(rawPro.name).first()).toBeVisible();
      }

      const dashboardText = await page.locator('body').innerText();
      expect(dashboardText).not.toMatch(/\bNaN\b|\bundefined\b|\bInfinity\b/);

      // Stored envelope in localStorage is upgraded to __vdSchema v1 AND raw pre-v1 backup preserved
      const storedEnvelope = await page.evaluate(() =>
        JSON.parse(window.localStorage.getItem('vectordesk-pro-project') || '{}')
      );
      expect(storedEnvelope.__vdSchema).toBe(1);
      expect(storedEnvelope.data?.name).toBe(rawPro.name);

      const preV1Backup = await page.evaluate(() =>
        window.localStorage.getItem('vectordesk-pro-project.backup-pre-v1')
      );
      expect(preV1Backup).toBe(payload.storage['vectordesk-pro-project']);
      await expect(page.getByTestId('pro-save-status')).toHaveText('Saved');

      // Navigate into Pro Workspace -> Site & FAR & BOQ
      await page
        .getByRole('heading', { name: /Floor Plan/i })
        .first()
        .click();
      const nav = page.locator('nav').first();

      await nav
        .getByRole('button', { name: /Site & FAR/i })
        .first()
        .click();
      await expect(page.getByText(/Estimate only\. Verify against local rules/i)).toBeVisible();
      const siteText = await page.locator('body').innerText();
      expect(siteText).not.toMatch(/\bNaN\b|\bundefined\b|\bInfinity\b/);

      await nav.getByRole('button', { name: /BOQ/i }).first().click();
      await expect(page.getByText(/Bill of Quantities \(Material Estimate\)/i)).toBeVisible();
      const boqText = await page.locator('body').innerText();
      expect(boqText).not.toMatch(/\bNaN\b|\bundefined\b|\bInfinity\b/);

      // Reload page while preserving URL hash (#/pro/boq-schedule -> remains in Pro Workspace BOQ)
      await page.reload();
      await expect(page.getByText(/Bill of Quantities \(Material Estimate\)/i)).toBeVisible();
      const reloadedBoqText = await page.locator('body').innerText();
      expect(reloadedBoqText).not.toMatch(/\bNaN\b|\bundefined\b|\bInfinity\b/);

      // Check localStorage still holds the migrated project (not reset to defaults)
      const persistedAfterReload = await page.evaluate(() =>
        JSON.parse(window.localStorage.getItem('vectordesk-pro-project') || '{}')
      );
      expect(persistedAfterReload.__vdSchema).toBe(1);
      expect(persistedAfterReload.data?.name).toBe(rawPro.name);

      await nav
        .getByRole('button', { name: /Site & FAR/i })
        .first()
        .click();
      const plotWidthInput = page
        .locator('label', { hasText: /Plot Width/i })
        .first()
        .locator('..')
        .locator('input[type="number"]')
        .first();
      if (rawPro.sitePlot?.plotWidthMm !== undefined) {
        await expect(plotWidthInput).toHaveValue(String(rawPro.sitePlot.plotWidthMm));
      }

      // Return to Pro Dashboard and confirm preserved project name is rendered in UI
      await page
        .getByRole('button', { name: /Pro Hub/i })
        .first()
        .click();
      await expect(
        page.getByRole('heading', { name: /Professional Drawing & Engineering Studios/i })
      ).toBeVisible();
      if (rawPro.name) {
        await expect(page.getByText(rawPro.name).first()).toBeVisible();
      }

      expect(await collectErrors()).toEqual([]);
    });
  }

  test('handles empty storage, corrupted JSON, future schema backup/reset, and quota-exceeded cleanly', async ({
    page,
  }) => {
    const collectErrors = await attachErrorAndCspGuards(page);

    // 1. Empty storage: fresh browser context starts with 0 localStorage keys and hydrates cleanly
    await page.addInitScript(() => {
      const w = window as unknown as { __vdHadInitialStorage?: number };
      if (w.__vdHadInitialStorage === undefined) {
        w.__vdHadInitialStorage = window.localStorage.length;
      }
    });
    await page.goto('');
    const initialLen = await page.evaluate(
      () => (window as unknown as { __vdHadInitialStorage?: number }).__vdHadInitialStorage
    );
    expect(initialLen).toBe(0);
    await page.getByRole('button', { name: /Open Pro Builders Hub/i }).click();
    await expect(
      page.getByRole('heading', { name: /Professional Drawing & Engineering Studios/i })
    ).toBeVisible();
    expect(await page.locator('body').innerText()).not.toMatch(
      /\bNaN\b|\bundefined\b|\bInfinity\b/
    );

    // 2. Corrupted JSON in vectordesk-pro-project: backs up raw text, blocks autosave, shows recovery banner
    await page.evaluate(() => {
      window.localStorage.setItem('vectordesk-pro-project', '{broken:json');
    });
    await page.reload();
    await expect(
      page.getByRole('heading', { name: /Professional Drawing & Engineering Studios/i })
    ).toBeVisible();
    await expect(page.getByText(/Sunrise Villa/i).first()).toBeVisible();
    await expect(page.getByTestId('pro-save-status')).toHaveText('Recovery mode');
    await page.waitForTimeout(450);

    const corruptStorageState = await page.evaluate(() => {
      const corruptKeys = Object.keys(window.localStorage).filter((k) =>
        k.startsWith('vectordesk-pro-project.backup-corrupt-')
      );
      return {
        primary: window.localStorage.getItem('vectordesk-pro-project'),
        corruptKeys,
        latestBackup: corruptKeys.length > 0 ? window.localStorage.getItem(corruptKeys[0]) : null,
      };
    });
    expect(corruptStorageState.primary).toBe('{broken:json');
    expect(corruptStorageState.corruptKeys.length).toBeGreaterThanOrEqual(1);
    expect(corruptStorageState.latestBackup).toBe('{broken:json');

    const corruptAlert = page
      .getByRole('alert')
      .filter({ hasText: /Corrupted Saved Project Data Detected/i });
    await expect(corruptAlert).toBeVisible();
    await corruptAlert.getByRole('button', { name: /^Start Fresh$/i }).click();
    await expect(corruptAlert.getByRole('button', { name: /Confirm Start Fresh/i })).toBeVisible();
    const [corruptBackupDl] = await Promise.all([
      page.waitForEvent('download'),
      corruptAlert.getByRole('button', { name: /Download Backup JSON/i }).click(),
    ]);
    const corruptBackupPath = await corruptBackupDl.path();
    expect(corruptBackupPath).toBeTruthy();
    if (corruptBackupPath) {
      const jsonText = fs.readFileSync(corruptBackupPath, 'utf8');
      expect(jsonText).toContain('vectordesk-pro-project.backup-corrupt-');
      expect(jsonText).toContain('{broken:json');
    }
    await corruptAlert.getByRole('button', { name: /Confirm Start Fresh/i }).click();
    await expect(corruptAlert).toBeHidden();
    expect(await page.locator('body').innerText()).not.toMatch(
      /\bNaN\b|\bundefined\b|\bInfinity\b/
    );

    // 3. Future schema version (__vdSchema: 99): must not crash and must offer backup download & confirmed reset
    await page.evaluate(() => {
      window.localStorage.setItem(
        'vectordesk-pro-project',
        JSON.stringify({
          __vdSchema: 99,
          data: { name: 'Future Tower v99', unitSystem: 'imperial' },
        })
      );
    });
    await page.reload();
    const alertBox = page.getByRole('alert').filter({ hasText: /Newer Saved Data Detected/i });
    await expect(alertBox).toBeVisible();
    await expect(page.getByTestId('pro-save-status')).toHaveText('Recovery mode');

    const [backupDownload] = await Promise.all([
      page.waitForEvent('download'),
      alertBox.getByRole('button', { name: /Download Backup JSON/i }).click(),
    ]);
    const backupPath = await backupDownload.path();
    expect(backupPath).toBeTruthy();
    if (backupPath) {
      const backupText = fs.readFileSync(backupPath, 'utf8');
      expect(backupText).toContain('Future Tower v99');
      expect(backupText).toContain('99');
    }

    await alertBox.getByRole('button', { name: /^Start Fresh$/i }).click();
    await alertBox.getByRole('button', { name: /Confirm Start Fresh/i }).click();
    await expect(alertBox).toBeHidden();
    await expect(page.getByTestId('pro-save-status')).toHaveText('Saved');

    // Pro Dashboard Reset button offers backup download first and confirmation before resetting
    await page.getByRole('button', { name: /Reset Pro project/i }).click();
    const resetDialog = page.getByRole('dialog');
    await expect(resetDialog.getByRole('button', { name: /Download Backup JSON/i })).toBeVisible();
    await expect(resetDialog.getByRole('button', { name: /Confirm Reset Project/i })).toBeVisible();
    await resetDialog.getByRole('button', { name: /^Cancel$/i }).click();
    await expect(resetDialog).toBeHidden();
    const postReset = await page.evaluate(() =>
      JSON.parse(window.localStorage.getItem('vectordesk-pro-project') || '{}')
    );
    expect(postReset.__vdSchema).toBe(1);

    // 4. QuotaExceededError on subsequent save surfaces toast cleanly without crash
    await page.evaluate(() => {
      const orig = Storage.prototype.setItem;
      Storage.prototype.setItem = function patchedSetItem(k: string, v: string) {
        if (k === 'vectordesk-pro-project') {
          const err = new DOMException('Quota exceeded', 'QuotaExceededError');
          throw err;
        }
        return orig.call(this, k, v);
      };
    });
    await page
      .getByRole('heading', { name: /Floor Plan/i })
      .first()
      .click();
    await page
      .getByRole('button', { name: /^1BHK$/i })
      .first()
      .click();
    await expect(page.getByText(/Browser storage full/i)).toBeVisible();
    await expect(page.getByTestId('pro-save-status')).toHaveText('Save failed');

    expect(await collectErrors()).toEqual([]);
  });
});
