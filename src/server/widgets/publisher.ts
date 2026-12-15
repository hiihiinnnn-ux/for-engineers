import { createHash } from 'node:crypto';
import { z } from 'zod';
import { hostId } from '@/server/auth/assertion';
import { database } from '@/server/db';
import { HttpError } from '@/server/http';

const label = (max: number) => z.string().trim().min(1).max(max).regex(/^[^<>\p{Cc}\p{Cf}]+$/u);
const relative = z.string().min(1).max(199).refine(value => {
  try {
    const decoded = decodeURIComponent(value);
    if (!/^\/(?!\/)[^:\\\s]*$/.test(decoded) || /[%\p{Cc}]/u.test(decoded)) return false;
    const url = new URL(decoded, 'https://workspace.invalid');
    return url.origin === 'https://workspace.invalid' && url.pathname === '/' && /^[a-z]+$/.test(url.searchParams.get('view') ?? '');
  } catch { return false; }
});
const hex = z.string().regex(/^#[a-fA-F0-9]{6}$/);
export const widgetPayload = z.strictObject({
  widget_key: z.string().regex(/^[a-z0-9-]{1,40}$/),
  batch_id: hostId.nullable(),
  label: label(24), headline: label(80),
  metric: z.strictObject({ value: label(8), caption: label(30) }).optional(),
  rows: z.array(z.strictObject({ lead: label(30), text: label(30), value: label(30), highlight: z.boolean().optional() })).max(3).optional(),
  actions: z.array(z.strictObject({ label: label(16), path: relative, style: z.enum(['primary', 'secondary']) })).max(2).optional(),
  open_path: relative.optional(),
  theme: z.strictObject({ background: hex, text: hex.optional(), accent: hex.optional() }),
  template_version: z.literal(1),
  expires_at: z.iso.datetime({ offset: true }).optional(),
}).refine(payload => (payload.rows?.filter(r => r.highlight).length ?? 0) <= 1
  && (payload.actions?.filter(r => r.style === 'primary').length ?? 0) <= 1);

function stable(input: unknown): unknown {
  if (Array.isArray(input)) return input.map(stable);
  if (!input || typeof input !== 'object') return input;
  return Object.fromEntries(Object.entries(input).sort(([a], [b]) => a.localeCompare(b)).map(([key, value]) => [key, stable(value)]));
}

export function hashWidget(value: unknown) {
  return createHash('sha256').update(JSON.stringify(stable(value))).digest('hex');
}

function publisher() {
  const token = process.env.ALSAF_WIDGET_KEY, appId = process.env.MINI_APP_ID, base = process.env.HOST_API_URL;
  if (!token?.startsWith('alsaf_wk_') || !base || !appId
    || token === process.env.MINI_APP_ENGINE_KEY || token === process.env.MINI_APP_SHARED_SECRET) throw new HttpError(503, 'widget_unavailable');
  const url = new URL(base.replace(/\/$/, '') + '/mini-apps/' + hostId.parse(appId) + '/widgets');
  if (url.protocol !== 'https:' || url.username || url.password) throw new HttpError(503, 'widget_unavailable');
  return { token, url };
}

function validate(input: unknown, now = Date.now()) {
  const payload = widgetPayload.parse(input);
  const expiry = payload.expires_at ? Date.parse(payload.expires_at) : null;
  if (expiry !== null && (expiry <= now || expiry > now + 2_592_000_000) || Buffer.byteLength(JSON.stringify(payload)) >= 8192) {
    throw new HttpError(400, 'invalid_widget');
  }
  return payload;
}

// This service currently publishes only app-wide, non-personal widgets.
export function approvedScope(batchId: string | null) {
  return batchId === null;
}

export async function enqueueWidget(input: unknown, verifiedBatch: string | null) {
  publisher();
  const payload = validate(input);
  if (payload.batch_id !== verifiedBatch || !approvedScope(verifiedBatch)) throw new HttpError(403, 'widget_scope_denied');
  const db = database();
  if (!db) throw new HttpError(503, 'storage_unavailable');
  const key = (verifiedBatch ?? 'global') + ':' + payload.widget_key;
  const desiredHash = hashWidget(payload);
  const row = await db.widgetPublication.upsert({ where: { key }, create: { key, payload, desiredHash }, update: {}, select: { desiredHash: true } });
  if (row.desiredHash === desiredHash) return;
  await db.widgetPublication.updateMany({
    where: { key, NOT: { desiredHash } },
    data: { payload, desiredHash, terminal: false, rateRetried: false, attempts: 0, nextAttempt: new Date() },
  });
}

const backoff = [30_000, 120_000, 600_000];
export function nextWidgetAttempt(status: number, attempts: number, rateRetried: boolean, retry: string | null, now = Date.now()) {
  if (status === 429 && !rateRetried) {
    const seconds = retry && /^\d+$/.test(retry) ? Number(retry) : null;
    const until = seconds === null ? (Math.floor(now / 3_600_000) + 1) * 3_600_000 : now + Math.max(1, seconds) * 1000;
    return new Date(until);
  }
  return status >= 500 && attempts < backoff.length ? new Date(now + backoff[attempts]) : null;
}

export async function flushWidgets(onlyKey?: string) {
  const { token, url } = publisher();
  const db = database();
  if (!db) throw new HttpError(503, 'storage_unavailable');
  const now = new Date();
  const ready = await db.widgetPublication.findMany({
    where: { ...(onlyKey ? { key: onlyKey } : {}), terminal: false, nextAttempt: { lte: now }, OR: [{ leaseUntil: null }, { leaseUntil: { lt: now } }] }, take: 5,
  });
  for (const row of ready) {
    const leaseUntil = new Date(Date.now() + 30_000);
    const claimed = await db.widgetPublication.updateMany({
      where: { key: row.key, desiredHash: row.desiredHash, terminal: false, OR: [{ leaseUntil: null }, { leaseUntil: { lt: now } }] },
      data: { leaseUntil },
    });
    if (!claimed.count) continue;
    let status = 400, retry: string | null = null;
    if (row.sentHash === row.desiredHash) status = 200;
    else {
      let payload;
      try { payload = validate(row.payload); } catch { console.warn('[widget-publication] local_payload_invalid'); }
      if (payload && approvedScope(payload.batch_id)) {
        try {
          const response = await fetch(url, {
            method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
            body: JSON.stringify(payload), signal: AbortSignal.timeout(6500), redirect: 'error', cache: 'no-store',
          });
          status = response.status;
          retry = response.headers.get('retry-after');
          if (status === 200) {
            z.object({ id: z.string(), changed: z.boolean(), expires_at: z.iso.datetime({ offset: true }) }).parse(await response.json());
          } else {
            // Read bounded structured error metadata only. Never log credentials,
            // request bodies, arbitrary upstream messages or student data.
            const reader = response.body?.getReader();
            let raw = '', size = 0;
            try {
              if (reader) {
                const decoder = new TextDecoder();
                while (true) {
                  const { done, value } = await reader.read();
                  if (done) break;
                  size += value.byteLength;
                  if (size > 4096) break;
                  raw += decoder.decode(value, { stream: true });
                }
                raw += decoder.decode();
              }
              if (size <= 4096) {
                const error = z.object({ code: z.string().regex(/^[A-Z_]{1,64}$/).optional(), message: z.string().optional() }).safeParse(JSON.parse(raw));
                if (error.success) {
                  const message = error.data.message ?? '';
                  const fields = [...new Set(message.match(/\b(?:widget_key|batch_id|label|headline|metric|rows|actions|open_path|theme|template_version|expires_at)(?:\.\d+|\.(?:label|path|style|lead|text|value|highlight|background|accent|caption))*\b/g) ?? [])].slice(0, 12);
                  console.warn('[widget-publication]', status, error.data.code ?? 'UNKNOWN', fields.join(','));
                } else console.warn('[widget-publication]', status, 'unrecognized_error');
              } else console.warn('[widget-publication]', status, 'oversized_error');
            } catch { console.warn('[widget-publication]', status, 'unreadable_error'); }
            finally { await reader?.cancel().catch(() => {}); }
          }
        } catch { status = 503; }
      }
    }
    const next = nextWidgetAttempt(status, row.attempts, row.rateRetried, retry);
    await db.$transaction(async tx => {
      await tx.widgetPublication.updateMany({
        where: { key: row.key, leaseUntil, desiredHash: row.desiredHash },
        data: { leaseUntil: null, terminal: next === null, lastStatus: status, ...(next ? { nextAttempt: next } : {}),
          attempts: row.attempts + Number(status >= 500), rateRetried: row.rateRetried || status === 429,
          ...(status === 200 ? { sentHash: row.desiredHash } : {}) },
      });
      await tx.widgetPublication.updateMany({
        where: { key: row.key, leaseUntil, NOT: { desiredHash: row.desiredHash } },
        data: { leaseUntil: null, ...(status === 200 ? { sentHash: row.desiredHash } : {}) },
      });
    });
  }
}
