import { expect, test } from '@playwright/test';

for (const language of ['ar', 'en'] as const) {
  test('signature controls remain rounded, accessible and functional at 390px ' + language, async ({ page }) => {
    await page.setViewportSize({width:390,height:844});
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.addInitScript(lang => localStorage.setItem('fe-language',lang),language);
    await page.goto('/');
    const intro = page.getByRole('dialog');
    await intro.getByRole('button',{name:language==='ar'?'ادخل مساحة العمل':'Enter Workspace'}).click();
    await expect(intro).toBeHidden();
    const start=page.getByRole('button',{name:language==='ar'?'ابدأ المحاكاة':'Start a simulation'});
    await expect(start).toBeVisible();
    const style=await start.evaluate(el=>{const s=getComputedStyle(el);return {radius:parseFloat(s.borderTopLeftRadius),height:el.getBoundingClientRect().height,foreground:s.color,transition:s.transitionDuration};});
    expect(style.radius).toBeGreaterThanOrEqual(22);
    expect(style.height).toBeGreaterThanOrEqual(44);
    expect(style.foreground).toBe('rgb(17, 23, 34)');
    expect(style.transition).toBe('0s');
    await start.focus();
    await expect(start).toBeFocused();
    await start.click();
    await expect(page.getByRole('button',{name:language==='ar'?'نفّذ الحساب':'Run calculation'}).or(page.locator('.laboratory-layout')).first()).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  });
}
