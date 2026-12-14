import { createHash, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { body, HttpError, privateJson, problem } from '@/server/http';
import { hostId } from '@/server/auth/assertion';
import { enqueueWidget, flushWidgets, widgetPayload } from '@/server/widgets/publisher';

const command = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('flush') }),
  z.strictObject({ action: z.literal('queue'), scope: hostId.nullable(), payload: widgetPayload }),
]);
const digest = (text: string) => createHash('sha256').update(text).digest();

export async function POST(request: Request) {
  try {
    const token = process.env.FE_WIDGET_JOB_KEY;
    const url = new URL(request.url);
    if (process.env.FE_ENABLE_WIDGET !== '1' || !token || token.length < 32
      || token === process.env.ALSAF_WIDGET_KEY || token === process.env.MINI_APP_ENGINE_KEY
      || token === process.env.MINI_APP_SHARED_SECRET || process.env.NODE_ENV === 'production' && !process.env.APP_ORIGIN?.startsWith('https://')
      || !timingSafeEqual(digest(request.headers.get('authorization') ?? ''), digest('Bearer ' + token))) {
      throw new HttpError(404, 'unavailable');
    }
    if (url.search) throw new HttpError(400, 'invalid_input');
    const input = await body(request, command, 8500);
    if (input.action === 'queue') await enqueueWidget(input.payload, input.scope);
    else await flushWidgets();
    return privateJson({ ok: true });
  } catch (error) {
    return problem(error);
  }
}
