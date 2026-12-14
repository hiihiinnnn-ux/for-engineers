import { z } from 'zod';
import { calculate, labName } from '@/engineering/labs';
import { gridSchema } from '@/engineering/grid';
import { requireSession } from '@/server/auth/session';
import { database } from '@/server/db';
import { body, checkOrigin, HttpError, privateJson, problem } from '@/server/http';

const projectId = z.uuid();
const mutation = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('project'), name: z.string().trim().min(1).max(100) }),
  z.strictObject({ action: z.literal('run'), projectId: projectId.nullish(), model: labName, values: z.record(z.string(), z.number()) }),
  z.strictObject({ action: z.literal('grid'), projectId, design: gridSchema }),
  z.strictObject({ action: z.literal('preference'), language: z.enum(['ar', 'en']) }),
]);

export async function GET() {
  try {
    const { userId: ownerId } = await requireSession();
    const db = database()!;
    const [projects, runs, preference] = await Promise.all([
      db.project.findMany({ where: { ownerId }, include: { grid: true }, orderBy: { createdAt: 'desc' }, take: 100 }),
      db.simulationRun.findMany({ where: { ownerId }, orderBy: { createdAt: 'desc' }, take: 100 }),
      db.userPreference.findUnique({ where: { userId: ownerId } }),
    ]);
    return privateJson({ projects, runs, preference });
  } catch (error) {
    return problem(error);
  }
}

export async function POST(request: Request) {
  try {
    checkOrigin(request);
    const { userId: ownerId } = await requireSession();
    const input = await body(request, mutation);
    const db = database()!;
    const result = await db.$transaction(async tx => {
      if (input.action === 'preference') {
        return tx.userPreference.upsert({
          where: { userId: ownerId }, create: { userId: ownerId, language: input.language }, update: { language: input.language },
        });
      }
      if (input.action === 'project') {
        return tx.project.create({ data: { ownerId, name: input.name, revisions: { create: { snapshot: { name: input.name } } } } });
      }
      if (input.projectId && !await tx.project.findFirst({ where: { id: input.projectId, ownerId }, select: { id: true } })) {
        throw new HttpError(404, 'project_not_found');
      }
      if (input.action === 'grid') {
        const { design } = input;
        const grid = await tx.gridConfiguration.upsert({
          where: { projectId: input.projectId }, create: { projectId: input.projectId, design }, update: { design },
        });
        await tx.projectRevision.create({ data: { projectId: input.projectId, snapshot: { grid: design } } });
        return grid;
      }
      let outputs;
      try {
        outputs = calculate(input.model, input.values);
      } catch {
        throw new HttpError(400, 'invalid_simulation');
      }
      return tx.simulationRun.create({ data: {
        ownerId, projectId: input.projectId, model: input.model, version: 1, inputs: input.values, outputs,
      } });
    });
    return privateJson(result, 201);
  } catch (error) {
    return problem(error);
  }
}
