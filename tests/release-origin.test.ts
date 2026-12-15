import { afterEach, expect, test, vi } from 'vitest';
import { appOrigin, checkOrigin } from '@/server/http';
const request = (origin = 'https://for-engineers-preview.vercel.app') => new Request('https://for-engineers-preview.vercel.app/api/workspace', { headers: { Origin: origin } });
afterEach(() => vi.unstubAllEnvs());
function preview() {
  vi.stubEnv('NODE_ENV', 'production'); vi.stubEnv('VERCEL_ENV', 'preview');
  vi.stubEnv('VERCEL_URL', 'for-engineers-preview.vercel.app'); vi.stubEnv('APP_ORIGIN', undefined);
}
test('accepts only the Vercel-assigned preview origin', () => {
  preview(); expect(appOrigin(request())).toBe('https://for-engineers-preview.vercel.app');
  expect(() => checkOrigin(request())).not.toThrow(); expect(() => checkOrigin(request('https://evil.example'))).toThrow('origin_denied');
});
test('production requires an explicit HTTPS canonical origin', () => {
  preview(); vi.stubEnv('VERCEL_ENV', 'production');
  expect(appOrigin(request())).toBeUndefined();
  vi.stubEnv('APP_ORIGIN', 'http://example.test'); expect(appOrigin(request())).toBeUndefined();
  vi.stubEnv('APP_ORIGIN', 'https://engineering.example.test'); expect(appOrigin(request())).toBe('https://engineering.example.test');
});
test('rejects paths and untrusted preview hostnames', () => {
  preview(); vi.stubEnv('VERCEL_URL', 'evil.example'); expect(appOrigin(request())).toBeUndefined();
  vi.stubEnv('APP_ORIGIN', 'https://engineering.example.test/path'); expect(appOrigin(request())).toBeUndefined();
});
