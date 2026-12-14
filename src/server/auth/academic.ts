import { SignJWT } from 'jose';
import { z } from 'zod';
import { hostId } from './assertion';
import { HttpError } from '@/server/http';

const time = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/);
const subjectSchema = z.object({ subjects: z.array(z.object({ id: hostId, name: z.string(), active: z.literal(true) })).max(1500) });
const scheduleSchema = z.object({
  updated_at: z.string().optional(),
  entries: z.array(z.object({
    day: z.enum(['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']), start: time, end: time,
    subject_id: hostId, subject_name: z.string(), room: z.string().nullish(), teacher: z.string().nullish(),
    kind: z.enum(['lecture', 'lab', 'tutorial', 'other']), group: z.string().nullish(),
  })).max(1500),
});

export async function academicData(resource: 'subjects' | 'schedule', user: string, signal: AbortSignal) {
  const appId = process.env.MINI_APP_ID, secret = process.env.MINI_APP_SHARED_SECRET, base = process.env.HOST_API_URL;
  if (!appId || !secret || !base) throw new HttpError(503, 'host_unavailable');
  hostId.parse(appId); hostId.parse(user);
  const url = new URL(base.replace(/\/$/, '') + '/mini-apps/' + appId + '/users/' + user + '/' + resource);
  if (url.protocol !== 'https:' || url.username || url.password) throw new HttpError(503, 'host_unavailable');
  const token = await new SignJWT({ typ: 'mini_app_service' }).setProtectedHeader({ alg: 'HS256' })
    .setAudience('host').setIssuer(appId).setSubject(user).setIssuedAt().setExpirationTime('50s')
    .sign(new TextEncoder().encode(secret));
  const response = await fetch(url, {
    headers: { Authorization: 'Bearer ' + token }, redirect: 'error', cache: 'no-store',
    signal: AbortSignal.any([signal, AbortSignal.timeout(6000)]),
  });
  if (response.status === 403) throw new HttpError(403, 'host_reopen');
  if (!response.ok) throw new HttpError(503, 'host_unavailable');
  return (resource === 'subjects' ? subjectSchema : scheduleSchema).parse(await response.json());
}
