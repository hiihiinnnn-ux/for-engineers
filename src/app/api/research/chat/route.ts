import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { currentSession } from '@/server/auth/session';
import { database } from '@/server/db';
import { body, checkOrigin, HttpError, privateJson, problem } from '@/server/http';
import { attachmentSchema, formats, getCapabilities, mockStream, normalize, startInference, useMock, verifiedBytes, type Usage } from '@/server/research/gateway';
import { auditCitations, gridEvidence, normalizeDoi, prepareResearchTurn, type Paper } from '@core/research-intelligence';
import { dispatchScenario, modelDispatch } from '@/engineering/dispatch';
import { atlasHandoffSchema } from '@/engineering/atlas';
import { estimateHorizontalPV } from '@/engineering/energy-data.mjs';
import { atlas } from '@/server/energy/atlas';

const message = z.strictObject({
  id: z.uuid().optional(), prompt: z.string().trim().min(1).max(10_000),
  language: z.enum(['ar', 'en']), attachment: attachmentSchema.optional(),
  scenario: dispatchScenario.optional(),
  atlas: atlasHandoffSchema.optional(),
}).refine(input => !input.scenario || !input.atlas);

const bibliographicRecord = z.object({ title: z.string().max(1500), authors: z.array(z.string().max(300)).max(30),
  year: z.number().int().nullable(), retrievedAt: z.string().max(40).optional() });
type CitationReport = { references: ReturnType<typeof prepareResearchTurn>['references']; audit: ReturnType<typeof auditCitations> };

export async function GET(request: Request) {
  try {
    if (useMock()) return privateJson({ enabled: true, mock: true, formats: [] });
    const session = await currentSession();
    if (!session?.user.externalId) return privateJson({ enabled: false, formats: [], reason: 'session_required' });
    const capabilities = await getCapabilities(request.signal);
    return privateJson({ enabled: true, mock: false, formats: formats(capabilities) });
  } catch (error) {
    const reason = error instanceof HttpError && error.code.startsWith('gateway_') ? error.code : 'gateway_unavailable';
    // No prompts, tokens, account identifiers or upstream response bodies in logs.
    console.warn('[research-capabilities]', reason);
    return privateJson({ enabled: false, formats: [], reason });
  }
}

export async function POST(request: Request) {
  const stop = new AbortController();
  const signal = AbortSignal.any([request.signal, stop.signal, AbortSignal.timeout(95_000)]);
  let release: ((answer: string, state: string, usage?: Usage | null, citations?: CitationReport) => Promise<void>) | undefined;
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
    let simulation: ReturnType<typeof gridEvidence> | undefined;
    if (input.scenario) {
      try { simulation = gridEvidence(modelDispatch(input.scenario.design, input.scenario.settings)); }
      catch { throw new HttpError(400, 'invalid_scenario'); }
    }
    let historicalAtlas: object | undefined;
    if (input.atlas) {
      const { location, capacityKWp, performanceRatio } = input.atlas;
      const { rows: _, ...validated } = await atlas(location, signal);
      historicalAtlas = { ...validated, horizontalPV: estimateHorizontalPV(validated.summary, capacityKWp, performanceRatio),
        limitations: ['Historical horizontal irradiation, not live weather.', 'Incomplete periods have no totals or PV estimates.',
          'Horizontal-array screening only. No hourly wind generation or tilted-array yield.'] };
    }
    let evidencePapers: Paper[] = [];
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
        const references = await tx.researchReference.findMany({ where: { conversationId: id }, orderBy: { createdAt: 'desc' }, take: 6 });
        evidencePapers = references.flatMap(ref => {
          const metadata = bibliographicRecord.safeParse(ref.metadata);
          if (!metadata.success) return [];
          try {
            const doi = normalizeDoi(ref.doi);
            return [{ ...metadata.data, doi, provider: 'crossref' as const, evidence: 'metadata' as const,
              url: 'https://doi.org/' + doi.split('/').map(encodeURIComponent).join('/'), retrievedAt: metadata.data.retrievedAt ?? ref.createdAt.toISOString() }];
          } catch { return []; }
        });
        await tx.researchMessage.create({ data: { conversationId: id, role: 'user', text: input.prompt, state: 'complete' } });
        if (input.attachment && bytes) await tx.researchDocument.create({ data: {
          conversationId: id, name: input.attachment.name, mime: input.attachment.mime, bytes,
        } });
      });
      release = async (answer, state, usage, citations) => {
        await db.$transaction(async tx => {
          const row = await tx.conversation.updateMany({ where: { id, ownerId, activeRun: lease }, data: { activeRun: null, activeUntil: null } });
          if (row.count) await tx.researchMessage.create({ data: {
            conversationId: id, role: 'assistant', text: answer, state,
            ...(usage || citations ? { usage: { ...usage, ...(citations ? { citations } : {}) } } : {}),
          } });
        });
      };
    }

    const prepared = prepareResearchTurn({ question: input.prompt, language: input.language, papers: evidencePapers,
      simulation, atlas: historicalAtlas, maxQuestionChars: 10_000, maxContextChars: 29_000 });
    const upstream = mock ? mockStream(input.language) : await startInference(session!.user.externalId!, cap!, history, prepared.message.content, signal, input.attachment, true);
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
              const citations = { references: prepared.references, audit: auditCitations(answer, prepared.references.map(item => item.id)) };
              await release?.(answer, event.finish === 'stop' ? 'complete' : 'partial', event.usage, citations);
              release = undefined;
              send({ ...event, citations });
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
