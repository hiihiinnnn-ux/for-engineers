import { z } from 'zod';
import { HttpError } from '@/server/http';

const nasaOrigin = 'https://power.larc.nasa.gov';
const pvOrigin = 'https://re.jrc.ec.europa.eu';
const crossrefOrigin = 'https://api.crossref.org';
const numberMap = z.record(z.string(), z.number());
const nasaResponse = z.object({ properties: z.object({ parameter: z.object({
  ALLSKY_SFC_SW_DWN: numberMap, T2M: numberMap, WS10M: numberMap,
}) }) });
const pvResponse = z.object({
  inputs: z.object({ meteo_data: z.object({ radiation_db: z.string().optional(), meteo_db: z.string().optional() }).optional() }).optional(),
  outputs: z.object({ monthly: z.array(z.object({ year: z.number(), month: z.number(), 'H(h)_m': z.number(), T2m: z.number().optional() })).max(12) }),
});
const paperSchema = z.object({
  DOI: z.string().regex(/^10\.\d{4,9}\/[^\s]+$/).max(350), title: z.array(z.string().max(1500)).optional(),
  author: z.array(z.object({ given: z.string().optional(), family: z.string().optional(), name: z.string().optional() })).optional(),
  published: z.object({ 'date-parts': z.array(z.array(z.number())) }).optional(),
  'container-title': z.array(z.string()).optional(),
  abstract: z.string().max(30_000).optional(),
});

async function upstream(url: URL, signal: AbortSignal) {
  const response = await fetch(url, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(8500)]), redirect: 'error',
    headers: { Accept: 'application/json' }, cache: 'no-store',
  }).catch(() => { throw new HttpError(503, 'provider_unavailable'); });
  if (!response.ok) {
    const retry = response.headers.get('retry-after');
    throw new HttpError(response.status === 429 ? 429 : 503, 'provider_unavailable', retry && /^\d+$/.test(retry) ? retry : undefined);
  }
  return response.json();
}

function sanitize(value: string) { return value.replace(/<[^>]*>/g, '').trim(); }
function paper(item: z.infer<typeof paperSchema>) {
  return {
    doi: item.DOI, title: sanitize(item.title?.[0] ?? '') || item.DOI,
    authors: (item.author ?? []).slice(0, 20).map(a => sanitize(a.name || [a.given, a.family].filter(Boolean).join(' '))).filter(Boolean),
    year: item.published?.['date-parts'][0]?.[0] ?? null,
    journal: sanitize(item['container-title']?.[0] ?? ''),
    abstract: item.abstract ? sanitize(item.abstract).slice(0, 4500) : null,
    source: 'Crossref', evidence: item.abstract ? 'bibliographic_metadata_and_deposited_abstract' : 'bibliographic_metadata',
  };
}

function crossrefURL(endpoint: string) {
  const url = new URL(endpoint, crossrefOrigin);
  if (process.env.CROSSREF_CONTACT) url.searchParams.set('mailto', process.env.CROSSREF_CONTACT);
  return url;
}

export async function papers(query: string, signal: AbortSignal) {
  const url = crossrefURL('/works');
  url.searchParams.set('query.bibliographic', query);
  url.searchParams.set('rows', '6');
  url.searchParams.set('select', 'DOI,title,author,published,container-title,abstract');
  const data = z.object({ message: z.object({ items: z.array(z.unknown()).max(6) }) }).parse(await upstream(url, signal));
  return data.message.items.flatMap(item => {
    const entry = paperSchema.safeParse(item);
    return entry.success ? [paper(entry.data)] : [];
  });
}

export async function paperByDoi(doi: string, signal: AbortSignal) {
  const url = crossrefURL('/works/' + encodeURIComponent(doi));
  const result = z.object({ message: paperSchema }).parse(await upstream(url, signal));
  return paper(result.message);
}

export type Paper = ReturnType<typeof paper>;
export const coordinates = z.strictObject({
  provider: z.enum(['nasa', 'pvgis']),
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
  year: z.coerce.number().int().min(2005).max(2023),
});
type Location = z.infer<typeof coordinates>;
type Atlas = {
  provider: string; source: string; dataset: string; year: number; latitude: number; longitude: number;
  resolution: 'daily' | 'monthly'; retrievedAt: string; stale: boolean; irradiationUnit: string;
  rows: { period: string; irradiation: number | null; temperature: number | null; wind: number | null }[];
};
type AtlasProvider = (input: Location, signal: AbortSignal) => Promise<Atlas>;
const cache = new Map<string, { value: Atlas; time: number }>();
const valid = (value: number | undefined) => value === undefined || value <= -999 ? null : value;
const atlasSources: Record<Location['provider'], AtlasProvider> = {
  nasa: async (input, signal) => {
    const url = new URL('/api/temporal/daily/point', nasaOrigin);
    url.search = new URLSearchParams({
      parameters: 'ALLSKY_SFC_SW_DWN,T2M,WS10M', community: 'RE', latitude: String(input.latitude), longitude: String(input.longitude),
      start: input.year + '0101', end: input.year + '1231', format: 'JSON', 'time-standard': 'UTC',
    }).toString();
    const { ALLSKY_SFC_SW_DWN: sun, T2M: temp, WS10M: wind } = nasaResponse.parse(await upstream(url, signal)).properties.parameter;
    const rows = Object.keys(sun).filter(date => /^\d{8}$/.test(date)).sort().map(date => ({
      period: date.slice(0, 4) + '-' + date.slice(4, 6) + '-' + date.slice(6), irradiation: valid(sun[date]), temperature: valid(temp[date]), wind: valid(wind[date]),
    }));
    return { ...input, provider: 'NASA POWER', dataset: 'RE • UTC • T2M / WS10M', source: url.href, resolution: 'daily', irradiationUnit: 'kWh/m²/day', rows, retrievedAt: new Date().toISOString(), stale: false };
  },
  pvgis: async (input, signal) => {
    const url = new URL('/api/v5_3/MRcalc', pvOrigin);
    url.search = new URLSearchParams({ lat: String(input.latitude), lon: String(input.longitude),
      startyear: String(input.year), endyear: String(input.year), horirrad: '1', avtemp: '1', outputformat: 'json' }).toString();
    const result = pvResponse.parse(await upstream(url, signal));
    const rows = result.outputs.monthly.map(row => ({
      period: row.year + '-' + String(row.month).padStart(2, '0'), irradiation: valid(row['H(h)_m']), temperature: valid(row.T2m), wind: null,
    }));
    const dataset = [result.inputs?.meteo_data?.radiation_db, result.inputs?.meteo_data?.meteo_db].filter(Boolean).join(' / ');
    return { ...input, provider: 'PVGIS', dataset: dataset || 'PVGIS 5.3', source: url.href, resolution: 'monthly', irradiationUnit: 'kWh/m²/month', rows, retrievedAt: new Date().toISOString(), stale: false };
  },
};

export async function atlas(input: Location, signal: AbortSignal) {
  const query = { ...input, latitude: Number(input.latitude.toFixed(3)), longitude: Number(input.longitude.toFixed(3)) };
  const key = JSON.stringify(query);
  const hit = cache.get(key);
  const age = Date.now() - (hit?.time ?? 0);
  if (hit && age < 3600_000) return hit.value;
  try {
    const data = await atlasSources[query.provider](query, signal);
    if (!data.rows.some(row => row.irradiation !== null)) throw new HttpError(503, 'provider_unavailable');
    if (cache.size >= 140) cache.delete(cache.keys().next().value!);
    cache.set(key, { value: data, time: Date.now() });
    return data;
  } catch (error) {
    if (hit && age < 604_800_000 && !signal.aborted) return { ...hit.value, stale: true };
    throw error;
  }
}
