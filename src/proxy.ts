import { NextRequest, NextResponse } from 'next/server';

export function proxy(request: NextRequest) {
  if (!request.nextUrl.searchParams.has('exchange_token')) return NextResponse.next();
  const url = request.nextUrl.clone();
  url.pathname = '/api/session/launch';
  return NextResponse.rewrite(url);
}

export const config = { matcher: '/' };
