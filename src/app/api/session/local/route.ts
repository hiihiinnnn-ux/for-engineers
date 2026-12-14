import { NextResponse } from 'next/server';
import { checkOrigin, problem } from '@/server/http';
import { createLocalSession, currentSession, setLocalSession } from '@/server/auth/session';

export async function POST(request: Request) {
  try {
    checkOrigin(request);
    const response = NextResponse.json({ ok: true });
    if (!(await currentSession())) setLocalSession(response, await createLocalSession(request));
    return response;
  } catch (error) {
    return problem(error);
  }
}
