import { afterEach, expect, test, vi } from 'vitest';
import { SignJWT } from 'jose';
import { verifyAssertion } from '@/server/auth/assertion';
import { inferenceBody, formats, getCapabilities, mockStream, normalize, verifiedBytes } from '@/server/research/gateway';
import { readEvents } from '@/research/sse';
import { approvedScope, hashWidget, nextWidgetAttempt, widgetPayload } from '@/server/widgets/publisher';

const appId = '46469717-ef57-4f02-9aa1-346d69167cbc';
const user = 'eae1f160-6176-4bfb-be65-a9648ea3c301';
const batch = '2462ecf2-af51-4e62-a79e-a278944651fb';
const now = new Date('2026-12-14T12:00:00.000Z');
const iat = now.getTime() / 1000;
const secret = 'synthetic-signing-input-for-contract-tests-only';
const base = {
  iss: 'alsaf', typ: 'mini_app_sso', aud: appId, sub: user, id: user, jti: 'synthetic-jti',
  iat, exp: iat + 60, email: 'engineer@example.test', name: 'Fixture Engineer', avatar_url: null,
  role: 'student', batch_id: batch, batch_role: 'assistant',
};
function token(overrides: object = {}, alg = 'HS256', signedWith = secret) {
  return new SignJWT({ ...base, ...overrides }).setProtectedHeader({ alg }).sign(new TextEncoder().encode(signedWith));
}
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

test('accepts independent workspace identity and valid batch roles without giving faculty rights', async () => {
  expect(await verifyAssertion(await token(), appId, secret, now)).toMatchObject({ role: 'student', batch_role: 'assistant' });
  expect(await verifyAssertion(await token({ batch_id: null, batch_role: null }), appId, secret, now)).toMatchObject({ batch_id: null });
});
test.each([
  { sub: batch }, { batch_id: null }, { role: 'faculty' }, { role: 'admin' }, { batch_role: 'admin' }, { iss: 'elsewhere' },
  { aud: batch }, { aud: [appId] }, { typ: 'wrong' }, { exp: iat + 61 }, { iat: iat + 8, exp: iat + 68 }, { iat: iat - 70, exp: iat - 10 },
  { email: 'invalid' }, { jti: '' },
])('rejects invalid claims %j', async delta => {
  await expect(verifyAssertion(await token(delta), appId, secret, now)).rejects.toThrow();
});
test('rejects the wrong signature and algorithm', async () => {
  await expect(verifyAssertion(await token({}, 'HS256', 'another-signing-key'), appId, secret, now)).rejects.toThrow();
  await expect(verifyAssertion(await token({}, 'HS384'), appId, secret, now)).rejects.toThrow();
});

function frames(chunks: string[]) {
  const encoder = new TextEncoder();
  return new ReadableStream<Uint8Array>({ start(c) { for (const chunk of chunks) c.enqueue(encoder.encode(chunk)); c.close(); } });
}
test('assembles CRLF, split lines, comments and multiline data', async () => {
  const results = [];
  for await (const message of readEvents(frames([':he', 'artbeat\r', '\ndata: أول\r\ndata: ', 'ثان\r\n\r', '\n']))) results.push(message);
  expect(results).toEqual([{ event: 'message', data: 'أول\nثان' }]);
});
test('local mock emits incremental text and a terminal marker', async () => {
  const results = [];
  for await (const event of normalize(mockStream('en'), new AbortController().signal)) results.push(event);
  expect(results.map(event => event.type)).toEqual(['text', 'text', 'text', 'done']);
  expect(results.at(-1)).toEqual({ type: 'done', finish: 'stop', usage: null });
});
test('captures usage and completion reason', async () => {
  const results = [];
  const stream = frames(['data: {"choices":[{"finish_reason":"length"}],"usage":{"prompt_tokens":4,"completion_tokens":5,"total_tokens":9,"cost_usd":"0.000001"}}\n\ndata: [DONE]\n\n']);
  for await (const event of normalize(stream, new AbortController().signal)) results.push(event);
  expect(results[0]).toMatchObject({ finish: 'length', usage: { total_tokens: 9, cost_usd: '0.000001' } });
});
test.each(['event: error\ndata: {}\n\n', 'data: [DONE]\n\n', 'data: {"choices":[]}\n\n'])('rejects incomplete upstream streams', async input => {
  await expect(normalize(frames([input]), new AbortController().signal).next()).rejects.toThrow();
});
test('cancelling the browser reader releases upstream without yielding a fake terminal event', async () => {
  const abort = new AbortController();
  const cancel = vi.fn();
  const source = new ReadableStream<Uint8Array>({ cancel });
  const first = normalize(source, abort.signal).next();
  abort.abort();
  await expect(first).rejects.toThrow('Incomplete');
  expect(cancel).toHaveBeenCalledOnce();
});
test('honors capability limits and only sends supported fields', async () => {
  const reply = {
    app_id: appId, modalities: { text: true, image: false, document: true },
    limits: { outputTokens: 320, textBytes: 2000, imageBytes: 100, documentBytes: 500, documentTextBytes: 50 },
    max_request_bytes: 2000, max_attachments_per_request: 1, formats: { image: ['image/png'], document: ['text/plain', 'application/pdf'] },
    budget: { remaining_usd: 1 },
  };
  vi.stubEnv('FE_ENABLE_GATEWAY', '1'); vi.stubEnv('MINI_APP_ID', appId);
  vi.stubEnv('ALSAF_ENGINE_URL', 'https://gateway.example.test'); vi.stubEnv('MINI_APP_ENGINE_KEY', 'fixture');
  const fetcher = vi.fn(async () => Response.json(reply));
  vi.stubGlobal('fetch', fetcher);
  const capability = await getCapabilities(new AbortController().signal);
  expect(fetcher).toHaveBeenCalledWith(new URL('https://gateway.example.test/v1/capabilities'), expect.objectContaining({ headers: { Authorization: 'Bearer fixture' } }));
  expect(formats(capability)).toEqual(['text/plain', 'application/pdf']);
  const attachment = { name: 'test.txt', mime: 'text/plain' as const, data: 'dGVzdA==' };
  expect(verifiedBytes(attachment, capability)).toBe(4);
  const payload = JSON.parse(inferenceBody(appId, user, capability, [], 'Explain', attachment));
  expect(Object.keys(payload).sort()).toEqual(['app_id', 'max_tokens', 'messages', 'stream', 'user_id']);
  expect(payload).toMatchObject({ user_id: user, max_tokens: 320, stream: true });
  expect(() => verifiedBytes({ ...attachment, mime: 'image/png' }, capability)).toThrow();
});
test('the widget validates registered relative paths, canonically deduplicates, and respects retry timing', () => {
  const template = { widget_key: 'daily', batch_id: null, label: 'Engineering', headline: 'Study the energy balance',
    open_path: '/?view=grid', theme: { background: '#090C12' }, template_version: 1 };
  expect(widgetPayload.safeParse(template).success).toBe(true);
  expect(widgetPayload.safeParse({ ...template, open_path: '//other.test/?view=grid' }).success).toBe(false);
  expect(widgetPayload.safeParse({ ...template, open_path: '/%5cother.test?view=grid' }).success).toBe(false);
  expect(hashWidget({ a: 1, b: 2 })).toBe(hashWidget({ b: 2, a: 1 }));
  expect(nextWidgetAttempt(429, 0, false, '120', 0)?.getTime()).toBe(120_000);
  expect(nextWidgetAttempt(429, 0, true, '120', 0)).toBeNull();
  expect(nextWidgetAttempt(503, 2, false, null, 0)?.getTime()).toBe(600_000);
});

test('widget publishing is limited to global non-personal scope', () => {
  expect(approvedScope(null)).toBe(true);
  expect(approvedScope(batch)).toBe(false);
});

test('read-only capability lookup retries a transient upstream failure', async () => {
  vi.stubEnv('FE_ENABLE_GATEWAY', '1'); vi.stubEnv('MINI_APP_ID', appId);
  vi.stubEnv('ALSAF_ENGINE_URL', 'https://gateway.example.test'); vi.stubEnv('MINI_APP_ENGINE_KEY', 'fixture');
  const reply = { app_id: appId, modalities: { text: true, image: false, document: false },
    limits: { outputTokens: 512, textBytes: 4000, imageBytes: 0, documentBytes: 0, documentTextBytes: 0 },
    max_request_bytes: 8000, max_attachments_per_request: 0, formats: {}, budget: { remaining_usd: 1 } };
  const fetcher = vi.fn().mockResolvedValueOnce(new Response(null, { status: 503 })).mockResolvedValueOnce(Response.json(reply));
  vi.stubGlobal('fetch', fetcher);
  await expect(getCapabilities(new AbortController().signal)).resolves.toMatchObject({ app_id: appId });
  expect(fetcher).toHaveBeenCalledTimes(2);
});
test('capability lookup does not retry rejected credentials', async () => {
  vi.stubEnv('FE_ENABLE_GATEWAY', '1'); vi.stubEnv('MINI_APP_ID', appId);
  vi.stubEnv('ALSAF_ENGINE_URL', 'https://gateway.example.test'); vi.stubEnv('MINI_APP_ENGINE_KEY', 'fixture');
  const fetcher = vi.fn().mockResolvedValue(new Response(null, { status: 403 }));
  vi.stubGlobal('fetch', fetcher);
  await expect(getCapabilities(new AbortController().signal)).rejects.toMatchObject({ code: 'gateway_access_denied' });
  expect(fetcher).toHaveBeenCalledTimes(1);
});

test('engineering responses respect the gateway ceiling up to 2048 output tokens', async () => {
  vi.stubEnv('FE_ENABLE_GATEWAY', '1'); vi.stubEnv('MINI_APP_ID', appId);
  vi.stubEnv('ALSAF_ENGINE_URL', 'https://gateway.example.test'); vi.stubEnv('MINI_APP_ENGINE_KEY', 'fixture');
  const reply = { app_id: appId, modalities: { text: true, image: false, document: false },
    limits: { outputTokens: 4096, textBytes: 8000, imageBytes: 0, documentBytes: 0, documentTextBytes: 0 },
    max_request_bytes: 12000, max_attachments_per_request: 0, formats: {}, budget: { remaining_usd: 1 } };
  vi.stubGlobal('fetch', vi.fn(async () => Response.json(reply)));
  const capability = await getCapabilities(new AbortController().signal);
  expect(JSON.parse(inferenceBody(appId, user, capability, [], 'Explain')).max_tokens).toBe(2048);
});

test('default discovery widget uses minimal host v1 fields without duplicate service identity', async () => {
  const { discoveryWidget } = await import('@/server/widgets/default');
  expect(widgetPayload.safeParse(discoveryWidget).success).toBe(true);
  expect(discoveryWidget.batch_id).toBeNull();
  expect(discoveryWidget.template_version).toBe(1);
  expect(discoveryWidget.label).toBe('المختبرات');
  expect(discoveryWidget.actions).toBeUndefined();
  expect(discoveryWidget.open_path).toBeUndefined();
});
