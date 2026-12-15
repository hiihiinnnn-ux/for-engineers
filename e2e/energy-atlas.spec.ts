import { expect, test } from '@playwright/test';

// Existing product scenarios have already chosen independent exploration.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('fe-guided-tour-v1', 'skipped'));
});
import { summarizeIrradiation } from '../src/engineering/energy-data.mjs';

test('Atlas presets, partial coverage, PV controls, export and Research handoff @mobile', async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: 'fe_language', value: 'en', url: baseURL! }]);
  const rows = [{ period: '2020-01', irradiation: 90.9, temperature: 11.5, wind: null }];
  const data = { provider: 'PVGIS', source: 'https://re.jrc.ec.europa.eu/api/v5_3/MRcalc',
    dataset: 'PVGIS-SARAH3 / ERA5', sourceUnits: 'kWh/m2/mo', year: 2020, latitude: 32.464, longitude: 44.420,
    resolution: 'monthly' as const, irradiationUnit: 'kWh/m²/month', retrievedAt: '2026-12-15T12:00:00.000Z', stale: true, rows };
  await page.route('**/api/atlas?*', route => route.fulfill({ json: { ...data, summary: summarizeIrradiation(data) } }));
  await page.goto('/?view=atlas');
  await page.getByRole('button', { name: 'Babylon · Hillah' }).click();
  await expect(page.getByLabel('Latitude')).toHaveValue('32.464');
  await expect(page.getByLabel('Longitude')).toHaveValue('44.42');
  await page.getByLabel('Year', { exact: true }).selectOption('2020');
  await page.getByLabel('Provider', { exact: true }).selectOption('pvgis');
  await page.getByRole('button', { name: 'Retrieve data' }).click();
  await expect(page.getByText('Showing stale cached data.', { exact: false })).toBeVisible();
  await expect(page.getByText('annual PV estimate are unavailable', { exact: false })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Monthly irradiation' })).toBeVisible();
  await page.getByRole('button', { name: /February.*missing data/ }).click();
  await expect(page.getByText('Missing data', { exact: true })).toBeVisible();
  await page.getByLabel('PV capacity (kWp)').fill('6');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export analysis' }).click();
  expect((await download).suggestedFilename()).toBe('energy-atlas-pvgis-2020.json');
  await page.getByRole('button', { name: 'Send to Research' }).click();
  await expect(page.getByRole('button', { name: 'Energy Atlas analysis' })).toBeVisible();
});
