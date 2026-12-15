import { z } from 'zod';
import { requireSession } from '@/server/auth/session';
import { body, checkOrigin, HttpError, privateJson, problem } from '@/server/http';
import { database } from '@/server/db';
import { enqueueWidget, flushWidgets } from '@/server/widgets/publisher';
import { discoveryKey, discoveryWidget } from '@/server/widgets/default';

// No caller-controlled payload, destination, key, or scope. The service itself
// publishes one preapproved public discovery template using its widget credential.
export async function POST(request: Request) {
  try {
    checkOrigin(request);
    const session = await requireSession();
    if (!session.user.externalId) throw new HttpError(403, 'widget_scope_denied');
    await body(request, z.strictObject({}), 32);
    await enqueueWidget(discoveryWidget, null);
    await flushWidgets(discoveryKey);
    const row = await database()!.widgetPublication.findUnique({
      where: { key: discoveryKey },
      select: { sentHash: true, desiredHash: true, lastStatus: true, terminal: true },
    });
    return privateJson({ published: Boolean(row?.sentHash && row.sentHash === row.desiredHash), status: row?.lastStatus ?? null });
  } catch (error) {
    // Only an internal, non-sensitive error code is logged.
    console.warn('[widget-discovery]', error instanceof HttpError ? error.code : 'service_unavailable');
    return problem(error);
  }
}
