import { z } from 'zod';
import { HttpError } from '@/server/http';
import type { AtlasData, AtlasQuery } from '@/engineering/atlas';
import { summarizeIrradiation } from '@/engineering/energy-data.mjs';

type Reading = Omit<AtlasData, 'summary'>;
const dailyField = 'ALLSKY_SFC_SW_DWN';
const monthlyField = 'H(h)_m';
const unit = z.object({ units: z.string() });
const numberMap = z.record(z.string().regex(/^\d{8}$/), z.number().nullable());
const nasaResponse = z.object({
  header: z.object({ fill_value: z.number().negative(), time_standard: z.literal('UTC'), sources: z.array(z.string()).optional() }),
  parameters: z.object({ [dailyField]: unit }),
  properties: z.object({ parameter: z.object({ [dailyField]: numberMap, T2M: numberMap, WS10M: numberMap }) }),
});
const pvResponse = z.object({
  inputs: z.object({ meteo_data: z.object({ radiation_db: z.string().optional(), meteo_db: z.string().optional() }) }).optional(),
  outputs: z.object({ monthly: z.array(z.object({
    year: z.number().int(), month: z.number().int().min(1).max(12),
    [monthlyField]: z.number().nullish(), T2m: z.number().nullish(),
  })).max(12) }),
  meta: z.object({ outputs: z.object({ monthly: z.object({ variables: z.object({ [monthlyField]: unit }) }) }) }),
});
const cache = new Map<string, { value: AtlasData; time: number }>();

function ensureUnit(reported: string, resolution: Reading['resolution']) {
  const normalized = reported.trim().toLowerCase().replace(/\s/g, '').replace(/kw-hr/g, 'kwh').replace(/(?:m\^2|m²)/g, 'm2')
    .replace(/\/mo$/, '/month');
  if (normalized !== (resolution === 'daily' ? 'kwh/m2/day' : 'kwh/m2/month')) {
    throw new HttpError(503, 'provider_units_unsupported');
  }
}

const numberOrMissing = (n: number | null | undefined, fill?: number) => n == null || n === fill ? null : n;

async function upstream(url: URL, signal: AbortSignal) {
  const response = await fetch(url, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(8_500)]), redirect: 'error',
    headers: { Accept: 'application/json' }, cache: 'no-store',
  }).catch(() => { throw new HttpError(503, 'provider_unavailable'); });
  if (!response.ok) {
    await response.body?.cancel().catch(() => {});
    const retry = response.headers.get('retry-after');
    throw new HttpError(response.status === 429 ? 429 : 503, 'provider_unavailable', retry && /^\d+$/.test(retry) ? retry : undefined);
  }
  const reader = response.body?.getReader();
  if (!reader) throw new HttpError(503, 'provider_unavailable');
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const chunks: string[] = [];
  let bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 512_000) {
        await reader.cancel();
        throw new HttpError(503, 'provider_response_too_large');
      }
      chunks.push(decoder.decode(value, { stream: true }));
    }
    chunks.push(decoder.decode());
    return JSON.parse(chunks.join('')) as unknown;
  } finally {
    reader.releaseLock();
  }
}

async function nasa(input: AtlasQuery, signal: AbortSignal): Promise<Reading> {
  const url = new URL('/api/temporal/daily/point', 'https://power.larc.nasa.gov');
  url.search = new URLSearchParams({
    parameters: dailyField + ',T2M,WS10M', community: 'RE', latitude: String(input.latitude), longitude: String(input.longitude),
    start: input.year + '0101', end: input.year + '1231', format: 'JSON', 'time-standard': 'UTC',
  }).toString();
  const result = nasaResponse.parse(await upstream(url, signal));
  const sourceUnits = result.parameters[dailyField].units;
  ensureUnit(sourceUnits, 'daily');
  const { [dailyField]: sun, T2M: temp, WS10M: wind } = result.properties.parameter;
  const fill = result.header.fill_value;
  const rows = Object.keys(sun).sort().map(date => ({
    period: date.slice(0, 4) + '-' + date.slice(4, 6) + '-' + date.slice(6),
    irradiation: numberOrMissing(sun[date], fill), temperature: numberOrMissing(temp[date], fill), wind: numberOrMissing(wind[date], fill),
  }));
  const dataset = ['RE', 'UTC', ...(result.header.sources ?? [])].join(' · ');
  return { ...input, provider: 'NASA POWER', dataset, source: url.href, resolution: 'daily', irradiationUnit: 'kWh/m²/day',
    sourceUnits, rows, retrievedAt: new Date().toISOString(), stale: false };
}

async function pvgis(input: AtlasQuery, signal: AbortSignal): Promise<Reading> {
  const url = new URL('/api/v5_3/MRcalc', 'https://re.jrc.ec.europa.eu');
  url.search = new URLSearchParams({
    lat: String(input.latitude), lon: String(input.longitude), startyear: String(input.year), endyear: String(input.year),
    horirrad: '1', avtemp: '1', outputformat: 'json',
  }).toString();
  const result = pvResponse.parse(await upstream(url, signal));
  const sourceUnits = result.meta.outputs.monthly.variables[monthlyField].units;
  ensureUnit(sourceUnits, 'monthly');
  const rows = result.outputs.monthly.map(row => ({
    period: row.year + '-' + String(row.month).padStart(2, '0'),
    irradiation: numberOrMissing(row[monthlyField]), temperature: numberOrMissing(row.T2m), wind: null,
  })).sort((a, b) => a.period.localeCompare(b.period));
  const meteo = result.inputs?.meteo_data;
  const dataset = [meteo?.radiation_db, meteo?.meteo_db].filter(Boolean).join(' / ');
  return { ...input, provider: 'PVGIS', dataset: dataset || 'PVGIS 5.3', source: url.href, resolution: 'monthly',
    irradiationUnit: 'kWh/m²/month', sourceUnits, rows, retrievedAt: new Date().toISOString(), stale: false };
}

export async function atlas(input: AtlasQuery, signal: AbortSignal): Promise<AtlasData> {
  signal.throwIfAborted();
  const query = { ...input, latitude: Number(input.latitude.toFixed(3)), longitude: Number(input.longitude.toFixed(3)) };
  const key = JSON.stringify(query);
  const hit = cache.get(key);
  const age = Date.now() - (hit?.time ?? 0);
  if (hit && age < 3_600_000) return hit.value;
  try {
    const reading = await (query.provider === 'nasa' ? nasa : pvgis)(query, signal);
    signal.throwIfAborted();
    const value = { ...reading, summary: summarizeIrradiation(reading) };
    if (!value.summary.annual.valid) throw new HttpError(503, 'provider_unavailable');
    if (cache.size >= 140) cache.delete(cache.keys().next().value!);
    cache.set(key, { value, time: Date.now() });
    return value;
  } catch (error) {
    if (hit && age < 604_800_000 && !signal.aborted) return { ...hit.value, stale: true };
    if (error instanceof HttpError) throw error;
    throw new HttpError(503, 'provider_unavailable');
  }
}
