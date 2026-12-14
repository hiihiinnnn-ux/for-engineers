import { expect, test, type Page } from '@playwright/test';
import { SignJWT } from 'jose';

async function open(page: Page, view = '') {
  await page.addInitScript(() => localStorage.setItem('fe-language', 'en'));
  await page.goto('/' + (view ? '?view=' + view : ''));
}

test('cinematic fallback runs through five acts and offers replay', async ({ page }) => {
  test.setTimeout(40_000);
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type, ...args) {
      if (type === 'webgl2') return null;
      return (getContext as (...a: unknown[]) => RenderingContext | null).apply(this, [type, ...args]);
    } as typeof getContext;
  });
  await open(page);
  const intro = page.getByRole('dialog', { name: 'For Engineers introduction' });
  await expect(intro.getByRole('button', { name: 'Skip Intro' })).toBeFocused();
  await expect(intro).toHaveAttribute('data-renderer', 'fallback');
  await expect(intro).toHaveAttribute('data-act', '1');
  await expect(intro.getByText('POWER THE WORLD')).toBeVisible({ timeout: 8000 });
  await expect(intro.getByText('ENGINEERING INTELLIGENCE')).toBeVisible({ timeout: 8000 });
  await expect(intro.getByText('ENGINEERING BEYOND LIMITS.', { exact: true })).toBeVisible({ timeout: 8000 });
  await intro.getByRole('button', { name: 'Enter Workspace' }).click({ timeout: 8000 });
  await expect(intro).toBeHidden();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('button', { name: 'Replay Intro' }).click();
  await expect(intro).toHaveAttribute('data-act', '1');
  await page.keyboard.press('Escape');
  await expect(intro).toBeHidden();
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Engineering Beyond Limits.' })).toBeVisible();
  await expect(intro).toBeHidden();
});

test('runs solar, wind worker, battery and thermal calculations', async ({ page }) => {
  await open(page, 'solar');
  await expect(page.getByText('26.4', { exact: false }).first()).toBeVisible();
  await page.getByLabel('Panel count').fill('24');
  await page.getByRole('button', { name: 'Run calculation' }).click();
  await expect(page.locator('.metric').filter({ hasText: 'Daily energy' })).toContainText('52.8');
  await page.getByRole('button', { name: 'Wind Engineering Lab' }).click();
  await expect(page.getByRole('img', { name: 'Turbine output (kW) vs. wind speed (m/s)' })).toBeVisible();
  await page.getByRole('button', { name: 'Battery & Storage Lab' }).click();
  await expect(page.locator('.metric').filter({ hasText: 'Estimated runtime' })).toContainText('3.6');
  await page.getByText('Charging profile to full capacity').click();
  await expect(page.getByRole('img', { name: 'State of charge (%) vs. time (h)' })).toBeVisible();
  await page.getByRole('button', { name: 'Thermal Engineering Lab' }).click();
  await expect(page.getByText('400', { exact: false }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Send to Research' }).click();
  await expect(page.getByLabel('Engineering question')).toHaveValue(/heatFlowW/);
});

test('streams fixture Markdown and math, then supports cancellation', async ({ page }) => {
  await open(page, 'research');
  await expect(page.getByText('LOCAL MOCK MODE')).toBeVisible();
  await page.getByLabel('Engineering question').fill('Explain the energy equation.');
  await page.getByRole('button', { name: 'Send question' }).click();
  await expect(page.getByText('Local streaming fixture.')).toBeVisible();
  await expect(page.locator('.katex')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Stop streaming' })).toBeHidden();
  await page.getByLabel('Engineering question').fill('Compare input assumptions.');
  await page.getByRole('button', { name: 'Send question' }).click();
  await page.getByRole('button', { name: 'Stop streaming' }).click();
  await expect(page.getByText('Streaming stopped.')).toBeVisible();
});

test('editing grid components updates the connected-island balance', async ({ page }) => {
  await open(page, 'grid');
  await expect(page.getByRole('heading', { name: 'Grid Builder' })).toBeVisible();
  await page.getByLabel('Edit component').selectOption('load');
  await page.getByLabel('Power (kW)').fill('10');
  await expect(page.getByText('1.2', { exact: false }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Remove component' }).click();
  await expect(page.locator('.grid-editor').getByText('Load', { exact: true })).toHaveCount(0);
});

test('network failures appear honestly in Atlas and reference search', async ({ page }) => {
  await page.route('**/api/atlas?*', route => route.abort());
  await page.route('**/api/references?*', route => route.abort());
  await open(page, 'atlas');
  await page.getByRole('button', { name: 'Retrieve data' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Data for this location is unavailable' })).toBeVisible();
  await page.getByRole('button', { name: "Engineer's Research Studio" }).click();
  await page.getByLabel('Search references').fill('solar yield');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Reference service is currently unavailable' })).toBeVisible();
});

for (const width of [360, 390, 430]) {
  test('RTL and reduced motion at ' + width + 'px @mobile', async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('button', { name: 'ادخل مساحة العمل' })).toBeVisible();
    await dialog.getByRole('button', { name: 'تخطَّ المقدمة' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.getByRole('heading', { name: /هندسة تتجاوز/ })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.getByRole('navigation', { name: 'تنقل سريع' }).getByRole('button', { name: 'المزيد' }).click();
    const sideNav = page.getByRole('complementary', { name: 'التنقل في مساحة العمل' });
    await expect(sideNav.getByRole('button', { name: 'العودة إلى مركز القيادة' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(sideNav).toBeHidden();
    await page.getByRole('navigation', { name: 'تنقل سريع' }).getByRole('button', { name: 'المزيد' }).click();
    await sideNav.getByRole('button', { name: 'مختبر طاقة الرياح', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'مختبر طاقة الرياح' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}

test('local PostgreSQL preserves projects, designs, results and research history across reloads and isolates users', async ({ page, browser, baseURL }) => {
  test.skip(!process.env.FE_E2E_DATABASE_URL, 'Dedicated local test database not configured');
  await open(page, 'projects');
  await page.getByRole('button', { name: 'Start local development session' }).click();
  const project = 'Storage study ' + Date.now();
  await page.getByLabel('Project name').fill(project);
  await page.getByRole('button', { name: 'Create project' }).click();
  await expect(page.getByRole('heading', { name: project })).toBeVisible();
  const projectId: string = await page.evaluate(async () => (await (await fetch('/api/workspace')).json()).projects[0].id);
  await page.reload();
  await expect(page.getByRole('heading', { name: project })).toBeVisible();
  await page.getByRole('button', { name: 'Grid Builder' }).click();
  await page.getByLabel('Grid project').selectOption({ label: project });
  await page.getByRole('button', { name: 'Save grid' }).click();
  await expect(page.getByText('Grid design saved.')).toBeVisible();
  await page.getByRole('button', { name: 'Solar Engineering Studio' }).click();
  await page.getByLabel('Project', { exact: true }).selectOption({ label: project });
  await page.getByRole('button', { name: 'Save run' }).click();
  await expect(page.getByText('Run saved.')).toBeVisible();
  await page.getByRole('button', { name: "Engineer's Research Studio" }).click();
  await page.getByLabel('Conversation title').fill('System sizing');
  await page.getByLabel('Link to project').selectOption({ label: project });
  await page.getByRole('button', { name: 'New conversation' }).click();
  await expect(page.getByRole('heading', { name: 'System sizing' })).toBeVisible();
  await page.getByLabel('Engineering question').fill('Check my assumptions');
  await page.getByRole('button', { name: 'Send question' }).click();
  await expect(page.getByText('Local streaming fixture.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Stop streaming' })).toBeHidden();
  await page.getByLabel('Conversation notes').fill('Compare with a second day of weather.');
  await page.getByRole('button', { name: 'Save notes' }).click();
  await expect(page.getByText('Note saved.')).toBeVisible();
  const id: string = await page.evaluate(async () => (await (await fetch('/api/research')).json())[0].id);
  await page.reload();
  await page.getByRole('button', { name: 'System sizing', exact: true }).click();
  await expect(page.getByLabel('Conversation notes')).toHaveValue('Compare with a second day of weather.');
  await expect(page.getByText('Local streaming fixture.')).toBeVisible();
  const outsider = await browser.newPage({ baseURL });
  try {
    await open(outsider, 'projects');
    await outsider.getByRole('button', { name: 'Start local development session' }).click();
    await expect(outsider.getByLabel('Project name')).toBeVisible();
    expect(await outsider.evaluate(async id => (await fetch('/api/research?id=' + id)).status, id)).toBe(404);
    expect(await outsider.evaluate(async projectId => (await fetch('/api/research', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'create', title: 'Unauthorized', projectId }) })).status, projectId)).toBe(404);
  } finally { await outsider.close(); }
});

test('an invalid launch URL is cleaned before rendering', async ({ request }) => {
  const token = await new SignJWT({ fixture: true }).setProtectedHeader({ alg: 'HS256' }).sign(new TextEncoder().encode('fixture'));
  const response = await request.get('/?exchange_token=' + token, { maxRedirects: 0 });
  expect(response.status()).toBe(303);
  expect(response.headers().location).toMatch(/\?launch=reopen$/);
  expect(response.headers().location).not.toContain(token);
});
