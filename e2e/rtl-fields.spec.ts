import { expect, test } from '@playwright/test';

// Existing product scenarios have already chosen independent exploration.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('fe-guided-tour-v1', 'skipped'));
});

for (const width of [360, 390, 430]) {
  test('RTL numeric controls remain inside their tracks at ' + width + 'px @mobile', async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/?view=atlas');
    await expect(page.getByRole('heading', { name: 'اكتشف الطاقة' })).toBeVisible();
    const check = async () => {
      const result = await page.locator('.field-grid').evaluateAll(grids => grids.flatMap(grid => {
        const controls = [...grid.querySelectorAll('input[type=number], select')].filter(el => el.getClientRects().length);
        return controls.map(el => {
          const r = el.getBoundingClientRect(), field = el.closest('.field')!.getBoundingClientRect();
          return r.left >= field.left - 1 && r.right <= field.right + 1 && r.width > 0;
        });
      }));
      expect(result.length).toBeGreaterThan(0);
      expect(result.every(Boolean)).toBe(true);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width + 1);
    };
    await check();
    await page.goto('/?view=grid');
    const scenario = page.getByText('محاكاة توزيع الطاقة', { exact: true });
    await expect(scenario).toBeVisible();
    const open = await scenario.evaluate(el => el.closest('details')?.open);
    if (open === false) await scenario.click();
    await check();
  });
}
