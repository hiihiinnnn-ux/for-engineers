import { NextRequest, NextResponse } from 'next/server';
import { exchange, setSession } from '@/server/auth/session';
import { appOrigin } from '@/server/http';

export async function GET(request: NextRequest) {
  const origin = appOrigin(request);
  const target = new URL('/', origin && origin.startsWith('https://') ? origin : request.nextUrl.origin);
  const headers = { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' };
  try {
    const tokens = request.nextUrl.searchParams.getAll('exchange_token');
    if (tokens.length !== 1 || !tokens[0] || !process.env.APP_ORIGIN || !origin || !origin.startsWith('https://')) throw new Error('Invalid launch');
    const session = await exchange(tokens[0]);
    const next = request.nextUrl.searchParams.get('view');
    if (next && ['solar', 'wind', 'battery', 'grid', 'research', 'atlas', 'thermal', 'projects', 'results', 'settings'].includes(next)) {
      target.searchParams.set('view', next);
    }
    const response = NextResponse.redirect(target, { status: 303, headers });
    setSession(response, session);
    return response;
  } catch {
    target.searchParams.set('launch', 'reopen');
    return NextResponse.redirect(target, { status: 303, headers });
  }
}
