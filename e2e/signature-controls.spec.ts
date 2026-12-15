import { expect, test } from '@playwright/test';

// Existing product scenarios have already chosen independent exploration.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('fe-guided-tour-v1', 'skipped'));
});

for (const [width, height] of [[360, 800], [390, 844], [430, 932]]) {
  for (const language of ['ar', 'en'] as const) {
    test('signature controls at ' + width + 'px in ' + language + ' @mobile', async ({ page, context, baseURL }) => {
      const ar = language === 'ar';
      await page.setViewportSize({ width, height });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await context.addCookies([{ name: 'fe_language', value: language, url: baseURL! }]);
      await page.goto('/');
      const intro = page.getByRole('dialog');
      await intro.getByRole('button', { name: ar ? 'ادخل مساحة العمل' : 'Enter Workspace' }).click();
      await expect(intro).toBeHidden();
      const start = page.getByRole('button', { name: ar ? 'ابدأ المحاكاة' : 'Start a simulation' });
      await expect(start).toBeVisible();
      const style = await start.evaluate(el => {
        const s = getComputedStyle(el);
        return { radius: parseFloat(s.borderTopLeftRadius), height: el.getBoundingClientRect().height,
          foreground: s.color, background: s.backgroundImage, transition: s.transitionDuration };
      });
      expect(style.radius).toBeGreaterThanOrEqual(22);
      expect(style.height).toBeGreaterThanOrEqual(44);
      expect(style.foreground).toBe('rgb(17, 23, 34)');
      expect(style.background).toContain('rgb(242, 245, 249)');
      expect(style.transition.split(',').every(value => parseFloat(value) === 0)).toBe(true);
      await start.focus();
      await expect(start).toBeFocused();
      await start.tap();
      await expect(page.getByRole('heading', { name: ar ? 'سخّر الشمس' : 'Solar Engineering Studio' })).toBeVisible();
      await expect(page.getByTestId('model-readout')).toBeVisible();
      await page.getByRole('navigation').getByRole('button', { name: ar ? 'الأبحاث' : 'Research', exact: true }).tap();
      await expect(page.getByRole('heading', { name: ar ? 'ابحث يا مهندسنا' : "Engineer's Research Studio" })).toBeVisible();
      const composer = page.locator('.research-composer');
      await expect(composer).toBeVisible();
      await expect(composer).toHaveCSS('border-top-left-radius', '22px');
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await expect(page.locator('html')).toHaveAttribute('dir', ar ? 'rtl' : 'ltr');
    });
  }
}
