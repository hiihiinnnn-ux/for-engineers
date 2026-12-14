import { NextResponse } from 'next/server';
import { z } from 'zod';
import { academicData } from '@/server/auth/academic';
import { endSession, requireSession } from '@/server/auth/session';
import { HttpError, privateJson, problem } from '@/server/http';

export async function GET(request: Request) {
  try {
    const view = z.enum(['subjects', 'schedule']).parse(new URL(request.url).searchParams.get('resource'));
    const session = await requireSession();
    if (!session.user.externalId) throw new HttpError(401, 'session_required');
    try {
      return privateJson(await academicData(view, session.user.externalId, request.signal));
    } catch (error) {
      if (!(error instanceof HttpError) || error.code !== 'host_reopen') throw error;
      const response = NextResponse.json({ error: 'host_reopen' }, { status: 403, headers: { 'Cache-Control': 'no-store' } });
      await endSession(response, session.id);
      return response;
    }
  } catch (error) {
    return problem(error);
  }
}
