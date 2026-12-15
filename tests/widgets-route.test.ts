import { afterEach, expect, test, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ requireSession: vi.fn(), enqueue: vi.fn(), flush: vi.fn() }));
vi.mock('@/server/auth/session', () => ({ requireSession: mocks.requireSession }));
vi.mock('@/server/widgets/publisher', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/server/widgets/publisher')>(),
  enqueueWidget: mocks.enqueue, flushWidgets: mocks.flush,
}));
import { POST } from '@/app/api/internal/widgets/route';
const origin = 'https://for-engineers.example.test';
function request(input: unknown, requestOrigin = origin) {
  return new Request(origin + '/api/internal/widgets', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: requestOrigin },
    body: JSON.stringify(input),
  });
}
const admin = { role: 'admin', batchId: null, user: { externalId: 'host-user' } };
const payload = { widget_key: 'daily', batch_id: null, label: 'Engineering', headline: 'Explore the labs', theme: { background: '#090C12' }, template_version: 1 };
afterEach(() => { vi.resetAllMocks(); vi.unstubAllEnvs(); });
test('rejects cross-origin operations before loading a session', async () => {
  vi.stubEnv('APP_ORIGIN', origin);
  expect((await POST(request({ action: 'flush' }, 'https://other.example.test'))).status).toBe(403);
  expect(mocks.requireSession).not.toHaveBeenCalled();
});
test('denies student and local profiles', async () => {
  vi.stubEnv('APP_ORIGIN', origin);
  for (const session of [{ ...admin, role: 'student' }, { ...admin, user: { externalId: null } }]) {
    mocks.requireSession.mockResolvedValue(session);
    expect((await POST(request({ action: 'flush' }))).status).toBe(403);
  }
  expect(mocks.flush).not.toHaveBeenCalled();
});
test('verified admin can queue global widgets and flush the outbox', async () => {
  vi.stubEnv('APP_ORIGIN', origin);
  mocks.requireSession.mockResolvedValue(admin);
  expect((await POST(request({ action: 'queue', scope: null, payload }))).status).toBe(200);
  expect(mocks.enqueue).toHaveBeenCalledWith(payload, null);
  expect((await POST(request({ action: 'flush' }))).status).toBe(200);
  expect(mocks.flush).toHaveBeenCalledOnce();
  expect((await POST(request({ action: 'queue', scope: 'batch', payload }))).status).toBe(400);
});
