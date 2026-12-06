import { expect, test } from './fixtures';

test.describe('Task B: Floor Plan, Site/FAR & BOQ Automated Manual Checklist', () => {
  test('multi-floor stair + lift void keeps ground coverage constant, deducts exact upper net clear area, and increases FAR/concrete/budget', async ({
    page,
  }) => {
    await page.goto('');
    await page.getByRole('button', { name: /Open Pro Builders Hub/i }).click();
    await page
      .getByRole('heading', { name: /Floor Plan/i })
      .first()
      .click();

    const nav = page.locator('nav').first();

    // Baseline 1F Site & FAR values
    await nav
      .getByRole('button', { name: /Site & FAR/i })
      .first()
      .click();
    const coverageLine1F = await page
      .locator('aside')
      .getByText(/Drawn Ground Coverage:/i)
      .locator('xpath=ancestor::div[1]')
      .innerText();
    const coveragePct1F = Number(coverageLine1F.match(/(\d+(?:\.\d+)?)%/)?.[1] ?? NaN);
    const farLine1F = await page
      .locator('aside')
      .getByText(/Drawn FAR:/i)
      .locator('xpath=ancestor::div[1]')
      .innerText();
    const far1F = Number(farLine1F.match(/(\d+(?:\.\d+)?)\s*\//)?.[1] ?? NaN);
    expect(coveragePct1F).toBeGreaterThan(0);
    expect(far1F).toBeGreaterThan(0);

    // Baseline 1F BOQ values
    await nav.getByRole('button', { name: /BOQ/i }).first().click();
    const slabText1F = await page
      .getByText('Slabs', { exact: true })
      .locator('xpath=ancestor::div[1]')
      .innerText();
    const slab1F = Number(slabText1F.match(/(\d+(?:\.\d+)?)\s*m/)?.[1] ?? NaN);
    const tilesText1F = await page
      .locator('tr', { hasText: /Flooring tiles/i })
      .first()
      .innerText();
    const tiles1F = Number(tilesText1F.match(/(\d[\d,]*)\s+₹/)?.[1]?.replace(/,/g, '') ?? NaN);
    expect(slab1F).toBeGreaterThan(0);
    expect(tiles1F).toBeGreaterThan(0);

    // Add 2nd floor in Section & Elevation
    await nav
      .getByRole('button', { name: /Section/i })
      .first()
      .click();
    await page.getByRole('button', { name: /G\s*\+\s*1/i }).click();

    // Return to Floor Plan: measure Floor 1 clear area, then add 3.6 + 2.25 m² voids on Floor 2
    await nav
      .getByRole('button', { name: /Floor Plan/i })
      .first()
      .click();
    const gClearText = await page
      .locator('aside')
      .getByText(/Net clear floor area/i)
      .locator('xpath=ancestor::div[1]')
      .innerText();
    const gClearSqM = Number(gClearText.match(/(\d+(?:\.\d+)?)\s*m²/)?.[1] ?? NaN);
    expect(gClearSqM).toBeGreaterThan(10);

    await page.getByRole('tab', { name: /Flr 2/i }).click();
    await page.locator('#fp-stair-void').fill('3.6');
    await page.locator('#fp-lift-void').fill('2.25');

    const flr2ClearText = await page
      .locator('aside')
      .getByText(/Net clear floor area/i)
      .locator('xpath=ancestor::div[1]')
      .innerText();
    const flr2ClearSqM = Number(flr2ClearText.match(/(\d+(?:\.\d+)?)\s*m²/)?.[1] ?? NaN);
    expect(gClearSqM - flr2ClearSqM).toBeCloseTo(5.85, 2);

    // Site & FAR after 2F + voids: ground coverage unchanged, FAR increased
    await nav
      .getByRole('button', { name: /Site & FAR/i })
      .first()
      .click();
    const coverageLine2F = await page
      .locator('aside')
      .getByText(/Drawn Ground Coverage:/i)
      .locator('xpath=ancestor::div[1]')
      .innerText();
    const coveragePct2F = Number(coverageLine2F.match(/(\d+(?:\.\d+)?)%/)?.[1] ?? NaN);
    const farLine2F = await page
      .locator('aside')
      .getByText(/Drawn FAR:/i)
      .locator('xpath=ancestor::div[1]')
      .innerText();
    const far2F = Number(farLine2F.match(/(\d+(?:\.\d+)?)\s*\//)?.[1] ?? NaN);

    expect(coveragePct2F).toBeCloseTo(coveragePct1F, 1);
    expect(far2F).toBeGreaterThan(far1F);

    // BOQ after 2F + voids: slab concrete & tiles strictly increase, zero negatives or NaN
    await nav.getByRole('button', { name: /BOQ/i }).first().click();
    const slabText2F = await page
      .getByText('Slabs', { exact: true })
      .locator('xpath=ancestor::div[1]')
      .innerText();
    const slab2F = Number(slabText2F.match(/(\d+(?:\.\d+)?)\s*m/)?.[1] ?? NaN);
    const tilesText2F = await page
      .locator('tr', { hasText: /Flooring tiles/i })
      .first()
      .innerText();
    const tiles2F = Number(tilesText2F.match(/(\d[\d,]*)\s+₹/)?.[1]?.replace(/,/g, '') ?? NaN);

    expect(slab2F).toBeGreaterThan(slab1F);
    expect(tiles2F).toBeGreaterThan(tiles1F);
    expect(await page.locator('body').innerText()).not.toMatch(
      /\bNaN\b|\bundefined\b|-\d+\.\d+\s*m²/
    );
  });

  test('verifies interactive hover + keyboard focus formula tooltips and required legal/bylaw notices in both themes', async ({
    page,
  }) => {
    await page.goto('#/pro/site-far');
    for (const theme of ['blueprint', 'paper'] as const) {
      await page.evaluate((t: string) => {
        window.localStorage.setItem('orthoview-theme', t);
        window.location.hash = '#/pro/site-far';
      }, theme);
      await page.reload();

      // Task B.3: Site/FAR notices, Fits dimensionally, and bylaw notes
      await expect(
        page.getByText('Estimate only. Verify against local rules and a qualified professional.')
      ).toBeVisible();
      await expect(page.locator('aside').getByText(/Fits dimensionally/i)).toBeVisible();
      await expect(page.getByText(/Porches, projections, and chajjas may count/i)).toBeVisible();
      await expect(page.getByText(/FAR rules vary locally/i)).toBeVisible();

      // Task B.2: Hover & keyboard focus tooltips in Site & FAR
      for (const metricPattern of [
        /Formula for Ground coverage:/i,
        /Formula for FAR:/i,
        /Formula for Built-up area:/i,
        /Formula for Net clear floor area:/i,
        /Formula for RERA-style carpet area:/i,
      ]) {
        const trigger = page.getByRole('button', { name: metricPattern }).first();
        await expect(trigger).toBeVisible();

        await trigger.hover();
        await expect(page.getByRole('tooltip')).toBeVisible();

        await trigger.focus();
        await expect(page.getByRole('tooltip')).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(page.getByRole('tooltip')).toBeHidden();
      }

      // Switch to BOQ: verify notice + all 6 concrete line tooltips on hover and focus
      await page.goto('#/pro/boq-schedule');
      await expect(
        page.getByText('Estimate only. Verify against local rules and a qualified professional.')
      ).toBeVisible();

      for (const concreteMetric of [
        'Footings concrete',
        'Columns (w/ pedestal) concrete',
        'Plinth Beams concrete',
        'Floor/Roof Beams concrete',
        'Slabs concrete',
        'Staircase concrete',
      ]) {
        const btn = page
          .getByRole('button', {
            name: new RegExp(`Formula for ${concreteMetric.replace(/[()]/g, '\\$&')}:`, 'i'),
          })
          .first();
        await expect(btn).toBeVisible();

        await btn.hover();
        const hoverTip = page.getByRole('tooltip');
        await expect(hoverTip).toBeVisible();
        await expect(hoverTip).toContainText(concreteMetric);

        await btn.focus();
        const focusTip = page.getByRole('tooltip');
        await expect(focusTip).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(page.getByRole('tooltip')).toBeHidden();
      }
    }
  });
});
