import { z } from 'zod';
import { requireSession } from '@/server/auth/session';
import { database } from '@/server/db';
import { body, checkOrigin, HttpError, privateJson, problem } from '@/server/http';
import { paperByDoi } from '@/server/research/providers';

const change = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('create'), title: z.string().trim().min(1).max(100), projectId: z.uuid().nullish() }),
  z.strictObject({ action: z.literal('note'), id: z.uuid(), note: z.string().max(8000) }),
  z.strictObject({ action: z.literal('bookmark'), id: z.uuid(), doi: z.string().regex(/^10\.\d{4,9}\/[^\s]+$/).max(350) }),
]);

export async function GET(request: Request) {
  try {
    const { userId: ownerId } = await requireSession();
    const db = database()!;
    const requested = new URL(request.url).searchParams.get('id');
    if (!requested) {
      return privateJson(await db.conversation.findMany({
        where: { ownerId }, select: { id: true, title: true, projectId: true, updatedAt: true },
        orderBy: { updatedAt: 'desc' }, take: 100,
      }));
    }
    const id = z.uuid().parse(requested);
    const conversation = await db.conversation.findFirst({
      where: { id, ownerId }, include: {
        messages: { orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 100 },
        documents: { orderBy: { createdAt: 'desc' }, take: 30 },
        references: { orderBy: { createdAt: 'desc' }, take: 50 },
      },
    });
    if (!conversation) throw new HttpError(404, 'conversation_not_found');
    const { activeRun, activeUntil, ownerId: _, messages, ...details } = conversation;
    return privateJson({ ...details, messages: messages.reverse() });
  } catch (error) {
    return problem(error);
  }
}

export async function POST(request: Request) {
  try {
    checkOrigin(request);
    const { userId: ownerId } = await requireSession();
    const input = await body(request, change);
    const db = database()!;
    if (input.action === 'create') {
      const created = await db.$transaction(async tx => {
        if (input.projectId && !await tx.project.findFirst({ where: { id: input.projectId, ownerId }, select: { id: true } })) {
          throw new HttpError(404, 'project_not_found');
        }
        return tx.conversation.create({ data: { ownerId, projectId: input.projectId, title: input.title } });
      });
      return privateJson({ id: created.id }, 201);
    }
    if (input.action === 'note') {
      const result = await db.conversation.updateMany({ where: { id: input.id, ownerId }, data: { note: input.note } });
      if (!result.count) throw new HttpError(404, 'conversation_not_found');
      return privateJson({ ok: true });
    }
    if (!await db.conversation.findFirst({ where: { id: input.id, ownerId }, select: { id: true } })) throw new HttpError(404, 'conversation_not_found');
    const item = await paperByDoi(input.doi, request.signal);
    await db.researchReference.upsert({
      where: { conversationId_doi: { conversationId: input.id, doi: item.doi.toLowerCase() } },
      create: { conversationId: input.id, doi: item.doi.toLowerCase(), metadata: item },
      update: { metadata: item },
    });
    return privateJson({ ok: true });
  } catch (error) {
    return problem(error);
  }
}
