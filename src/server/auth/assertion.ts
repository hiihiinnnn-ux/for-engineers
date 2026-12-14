import { jwtVerify } from 'jose';
import { z } from 'zod';

const batchRole = z.enum(['representative', 'assistant', 'student']);
export const hostId = z.uuid();
const claimsSchema = z.object({
  typ: z.literal('mini_app_sso'), iss: z.literal('alsaf'), aud: hostId,
  sub: hostId, id: hostId, jti: z.string().regex(/^[A-Za-z0-9_-]{8,128}$/),
  iat: z.number().int().positive(), exp: z.number().int().positive(),
  name: z.string().trim().min(1).max(256), email: z.email().max(320),
  avatar_url: z.url({ protocol: /^https?$/ }).nullable(),
  role: z.enum(['admin', 'representative', 'student']),
  batch_id: hostId.nullable(), batch_role: batchRole.nullable(),
}).refine(c => c.id === c.sub && c.exp - c.iat === 60
  && (c.batch_id === null) === (c.batch_role === null)
  && (c.role !== 'admin' || c.batch_id === null));

export async function verifyAssertion(token: string, appId: string, secret: string, now = new Date()) {
  if (token.length > 8192) throw new Error('Invalid assertion');
  const { payload } = await jwtVerify(token, new TextEncoder().encode(secret), {
    algorithms: ['HS256'], issuer: 'alsaf', audience: appId, clockTolerance: 5, currentDate: now,
  });
  const claims = claimsSchema.parse(payload);
  if (claims.aud !== appId || claims.iat > Math.floor(now.getTime() / 1000) + 5) throw new Error('Invalid assertion');
  return claims;
}
