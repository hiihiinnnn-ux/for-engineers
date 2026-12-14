import { z } from 'zod';

export class HttpError extends Error {
  constructor(public status: number, public code: string, public retryAfter?: string) {
    super(code);
  }
}

export function problem(error: unknown) {
  const response = error instanceof HttpError ? error : error instanceof z.ZodError
    ? new HttpError(400, 'invalid_input') : new HttpError(503, 'service_unavailable');
  return Response.json({ error: response.code }, {
    status: response.status, headers: { 'Cache-Control': 'no-store', ...(response.retryAfter ? { 'Retry-After': response.retryAfter } : {}) },
  });
}

export function checkOrigin(request: Request) {
  const expected = process.env.APP_ORIGIN ?? (process.env.NODE_ENV === 'production' ? undefined : new URL(request.url).origin);
  if (!expected || request.headers.get('origin') !== expected) throw new HttpError(403, 'origin_denied');
}

export async function body<T>(request: Request, schema: z.ZodType<T>, limit = 50_000) {
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') throw new HttpError(415, 'json_required');
  const reader = request.body?.getReader();
  if (!reader) throw new HttpError(400, 'invalid_input');
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let raw = '', bytes = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > limit) {
        await reader.cancel();
        throw new HttpError(413, 'body_too_large');
      }
      raw += decoder.decode(value, { stream: true });
    }
    raw += decoder.decode();
    return schema.parse(JSON.parse(raw));
  } catch (error) {
    if (error instanceof HttpError || error instanceof z.ZodError) throw error;
    throw new HttpError(400, 'invalid_input');
  } finally {
    reader.releaseLock();
  }
}

export function privateJson(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}
