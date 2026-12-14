import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { currentSession } from '@/server/auth/session';
import { database } from '@/server/db';
import { body, checkOrigin, HttpError, privateJson, problem } from '@/server/http';
import { attachmentSchema, formats, getCapabilities, mockStream, normalize, startInference, useMock, verifiedBytes, type Usage } from '@/server/research/gateway';

const message = z.strictObject({
  id: z.uuid().optional(), prompt: z.string().trim().min(1).max(10_000),
  language: z.enum(['ar', 'en']), attachment: attachmentSchema.optional(),
});

export async function GET(request: Request) {
  try {
    if (useMock()) return privateJson({ enabled: true, mock: true, formats: [] });
    const session = await currentSession();
    if (!session?.user.externalId) return privateJson({ enabled: false, formats: [] });
    const capabilities = await getCapabilities(request.signal);
    return privateJson({ enabled: true, mock: false, formats: formats(capabilities) });
  } catch {
    return privateJson({ enabled: false, formats: [] });
  }
}

export async function POST(request: Request) {
  const stop = new AbortController();
  const signal = AbortSignal.any([request.signal, stop.signal, AbortSignal.timeout(95_000)]);
  let release: ((answer: string, state: string, usage?: Usage | null) => Promise<void>) | undefined;
  try {
    checkOrigin(request);
    const mock = useMock();
    const input = await body(request, message, 1_430_000);
    const session = await currentSession();
    if (!mock && (!session?.user.externalId || !input.id)) throw new HttpError(401, 'session_required');
    if (input.id && !session) throw new HttpError(401, 'session_required');

    const cap = mock ? null : await getCapabilities(signal);
    if (input.attachment && !cap) throw new HttpError(415, 'attachment_unavailable');
    const bytes = input.attachment && cap ? verifiedBytes(input.attachment, cap) : undefined;
    let history: { role: 'user' | 'assistant'; content: string }[] = [];
    if (session && input.id) {
      const db = database()!, id = input.id, ownerId = session.userId, lease = randomUUID();
      await db.$transaction(async tx => {
        const found = await tx.conversation.findFirst({ where: { id, ownerId }, select: { id: true } });
        if (!found) throw new HttpError(404, 'conversation_not_found');
        const locked = await tx.conversation.updateMany({
          where: { id, ownerId, OR: [{ activeRun: null }, { activeUntil: { lt: new Date() } }] },
          data: { activeRun: lease, activeUntil: new Date(Date.now() + 115_000) },
        });
        if (!locked.count) throw new HttpError(409, 'research_in_progress');
        const past = await tx.researchMessage.findMany({ where: { conversationId: id, state: 'complete' }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 20 });
        history = past.reverse().map(m => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: m.text }));
        await tx.researchMessage.create({ data: { conversationId: id, role: 'user', text: input.prompt, state: 'complete' } });
        if (input.attachment && bytes) await tx.researchDocument.create({ data: {
          conversationId: id, name: input.attachment.name, mime: input.attachment.mime, bytes,
        } });
      });
      release = async (answer, state, usage) => {
        await db.$transaction(async tx => {
          const row = await tx.conversation.updateMany({ where: { id, ownerId, activeRun: lease }, data: { activeRun: null, activeUntil: null } });
          if (row.count) await tx.researchMessage.create({ data: {
            conversationId: id, role: 'assistant', text: answer, state, ...(usage ? { usage } : {}),
          } });
        });
      };
    }

    const upstream = mock ? mockStream(input.language) : await startInference(session!.user.externalId!, cap!, history, input.prompt, signal, input.attachment);
    const encoder = new TextEncoder();
    let cancelled = false, answer = '';
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        const send = (event: unknown) => {
          if (!cancelled && !request.signal.aborted) controller.enqueue(encoder.encode('data: ' + JSON.stringify(event) + '\n\n'));
        };
        try {
          for await (const event of normalize(upstream, signal)) {
            if (event.type === 'text') {
              if (answer.length + event.text.length > 100_000) throw new Error('Output exceeds local bounds');
              answer += event.text;
              send(event);
            } else {
              await release?.(answer, event.finish === 'stop' ? 'complete' : 'partial', event.usage);
              release = undefined;
              send(event);
            }
          }
        } catch {
          try { await release?.(answer, cancelled || request.signal.aborted ? 'cancelled' : 'partial'); } catch { /* Lease expires for recovery. */ }
          send({ type: 'error', code: 'stream_interrupted' });
        } finally {
          if (!cancelled) controller.close();
        }
      },
      cancel() { cancelled = true; stop.abort(); },
    });
    return new Response(stream, { headers: {
      'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store, no-transform', 'X-Accel-Buffering': 'no',
    } });
  } catch (error) {
    stop.abort();
    try { await release?.('', 'failed'); } catch { /* Lease expires for recovery. */ }
    return problem(error);
  }
}
