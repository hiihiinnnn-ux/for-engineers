import { expect, test } from '@playwright/test';

// Existing product scenarios have already chosen independent exploration.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('fe-guided-tour-v1', 'skipped'));
});
import { SignJWT } from 'jose';
import { randomUUID } from 'node:crypto';

test('a synthetic signed launch consumes the assertion once and rotates the session on reopening', async ({ request }) => {
  test.skip(!process.env.FE_E2E_DATABASE_URL, 'Dedicated local test database not configured');
  const url = 'http://localhost:3112';
  const sub = randomUUID(), audience = 'b7b69a36-7b79-41ef-bfce-c94e0cc7951d';
  const secret = new TextEncoder().encode('synthetic-signing-input-for-browser-tests-only');
  const assertion = (name: string) => new SignJWT({
    id: sub, email: 'fixture@example.test', name, avatar_url: null, role: 'student', batch_id: null, batch_role: null, typ: 'mini_app_sso',
  }).setProtectedHeader({ alg: 'HS256' }).setIssuer('alsaf').setAudience(audience).setSubject(sub)
    .setJti(randomUUID()).setIssuedAt().setExpirationTime('60s').sign(secret);
  const raw = await assertion('Fixture Engineer');
  const launch = (token: string, cookie?: string) => request.get(url + '/?view=solar&exchange_token=' + encodeURIComponent(token), {
    maxRedirects: 0, headers: cookie ? { Cookie: cookie } : undefined,
  });
  const [a, b] = await Promise.all([launch(raw), launch(raw)]);
  const successful = [a, b].find(r => r.headers()['set-cookie'])!;
  const denied = [a, b].find(r => !r.headers()['set-cookie'])!;
  expect(successful.status()).toBe(303);
  expect(successful.headers().location).toBe('https://app.example.test/?view=solar');
  expect(denied.headers().location).toBe('https://app.example.test/?launch=reopen');
  const issued = successful.headers()['set-cookie'];
  expect(issued).toContain('HttpOnly');
  expect(issued).toContain('Secure');
  expect(issued).toContain('SameSite=lax');
  const cookie = issued.split(';')[0];
  const session = (authorization: string) => request.get(url + '/api/session', { headers: { Cookie: authorization } });
  expect(await (await session(cookie)).json()).toMatchObject({ name: 'Fixture Engineer', authenticated: true });
  const rotated = await launch(await assertion('Updated Engineer'), cookie);
  const fresh = rotated.headers()['set-cookie'].split(';')[0];
  expect(fresh).not.toBe(cookie);
  expect(await (await session(cookie)).json()).toMatchObject({ authenticated: false });
  expect(await (await session(fresh)).json()).toMatchObject({ name: 'Updated Engineer', authenticated: true });
});
