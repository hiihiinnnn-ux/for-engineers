import { z } from 'zod';
import { body, checkOrigin, HttpError, privateJson, problem } from '@/server/http';
import { requireSession } from '@/server/auth/session';
import { enqueueWidget, flushWidgets, widgetPayload } from '@/server/widgets/publisher';

const command = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('flush') }),
  z.strictObject({ action: z.literal('queue'), scope: z.null(), payload: widgetPayload }),
]);

// Only a verified, signed-in Alsaf administrator may publish global widgets.
// The widget bearer credential is never accepted as browser authentication.
export async function POST(request: Request) {
  try {
    checkOrigin(request);
    const session = await requireSession();
    if (session.role !== 'admin' || !session.user.externalId || session.batchId !== null) {
      throw new HttpError(403, 'widget_scope_denied');
    }
    if (new URL(request.url).search) throw new HttpError(400, 'invalid_input');
    const input = await body(request, command, 8500);
    if (input.action === 'queue') await enqueueWidget(input.payload, null);
    else await flushWidgets();
    return privateJson({ ok: true });
  } catch (error) {
    return problem(error);
  }
}
