import { createHash, randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';
import type { NextResponse } from 'next/server';
import { database } from '@/server/db';
import { HttpError } from '@/server/http';
import { verifyAssertion } from './assertion';

const cookieName = 'fe_workspace';
const localCookie = 'fe_local_profile';
const digest = (token: string) => createHash('sha256').update(token).digest('hex');
const createToken = () => randomBytes(32).toString('base64url');
const duration = 60 * 60;

export async function currentSession() {
  const token = (await cookies()).get(cookieName)?.value;
  const db = database();
  if (!token || !db || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  return db.session.findFirst({ where: { id: digest(token), expiresAt: { gt: new Date() } }, include: { user: true } });
}

export async function requireSession() {
  const session = await currentSession();
  if (!session) throw new HttpError(401, 'session_required');
  return session;
}

export function setSession(response: NextResponse, token: string, secure = true, maxAge = duration) {
  response.cookies.set(cookieName, token, { httpOnly: true, secure, sameSite: 'lax', path: '/', maxAge });
}

export async function endSession(response: NextResponse, id: string) {
  await database()?.session.deleteMany({ where: { id } });
  setSession(response, '', true, 0);
}

export async function exchange(token: string) {
  const id = process.env.MINI_APP_ID;
  const secret = process.env.MINI_APP_SHARED_SECRET;
  const db = database();
  if (!id || !secret || !db) throw new Error('Launch unavailable');
  const claims = await verifyAssertion(token, id, secret);
  const existing = (await cookies()).get(cookieName)?.value;
  const rawSession = createToken();
  const now = new Date();
  await db.$transaction(async tx => {
    await tx.consumedAssertion.deleteMany({ where: { retainUntil: { lt: now } } });
    await tx.consumedAssertion.create({ data: { id: claims.jti, retainUntil: new Date((claims.exp + 6) * 1000) } });
    const user = await tx.user.upsert({
      where: { externalId: claims.sub }, create: { externalId: claims.sub, name: claims.name }, update: { name: claims.name },
    });
    if (existing) await tx.session.deleteMany({ where: { id: digest(existing) } });
    await tx.auditEvent.create({ data: { userId: user.id, action: 'host_session_created' } });
    await tx.session.create({ data: {
      id: digest(rawSession), userId: user.id, expiresAt: new Date(now.getTime() + duration * 1000),
      role: claims.role, batchId: claims.batch_id, batchRole: claims.batch_role,
    } });
  });
  return rawSession;
}

export async function createLocalSession(request: Request) {
  const url = new URL(request.url);
  if (process.env.NODE_ENV !== 'development' || process.env.FE_LOCAL_SESSION !== '1'
      || !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) throw new HttpError(404, 'unavailable');
  const db = database();
  if (!db) throw new HttpError(503, 'storage_unavailable');
  const token = createToken();
  const saved = (await cookies()).get(localCookie)?.value;
  const profile = saved && /^[A-Za-z0-9_-]{43}$/.test(saved) ? saved : createToken();
  const localProfile = digest(profile);
  const session = { id: digest(token), expiresAt: new Date(Date.now() + duration * 1000) };
  await db.user.upsert({ where: { localProfile },
    create: { name: 'Local Engineer', localProfile, sessions: { create: session } },
    update: { sessions: { create: session } },
  });
  return { token, profile };
}

export function setLocalSession(response: NextResponse, session: { token: string; profile: string }) {
  setSession(response, session.token, false);
  response.cookies.set(localCookie, session.profile, { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * 30 });
}
