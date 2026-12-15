import { afterEach, expect, test, vi } from 'vitest';
import { atlasQuerySchema } from '@/engineering/atlas';
import { atlas } from '@/server/energy/atlas';

const signal = new AbortController().signal;
const nasa = (units = 'kW-hr/m^2/day') => ({
  header: { fill_value: -999, time_standard: 'UTC', sources: ['POWER'] },
  parameters: { ALLSKY_SFC_SW_DWN: { units } },
  properties: { parameter: { ALLSKY_SFC_SW_DWN: { '20200228': 0, '20200229': -999, '20200301': 5 },
    T2M: { '20200228': -12, '20200229': -999 }, WS10M: { '20200228': 4 } } },
});
const pvgis = {
  inputs: { meteo_data: { radiation_db: 'PVGIS-SARAH3', meteo_db: 'ERA5' } },
  meta: { outputs: { monthly: { variables: { 'H(h)_m': { units: 'kWh/m2/mo' } } } } },
  outputs: { monthly: [{ year: 2020, month: 1, 'H(h)_m': 90.9 }, { year: 2020, month: 2, 'H(h)_m': null }] },
};
const request = (provider: 'nasa' | 'pvgis', latitude: number) => ({ provider, year: 2020, latitude, longitude: 44.401 });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test('uses the NASA declared sentinel without discarding solar zero or valid negative temperatures', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json(nasa())));
  const data = await atlas(request('nasa', 33.341), signal);
  expect(data.sourceUnits).toBe('kW-hr/m^2/day');
  expect(data.rows.map(row => row.irradiation)).toEqual([0, null, 5]);
  expect(data.rows[0].temperature).toBe(-12);
  expect(data.summary.annual).toMatchObject({ expected: 366, valid: 2, observedKWhM2: 5, totalKWhM2: null });
});

test('retains native PVGIS monthly totals and withholds missing monthly and annual totals', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json(pvgis)));
  const data = await atlas(request('pvgis', 33.341), signal);
  expect(data.sourceUnits).toBe('kWh/m2/mo');
  expect(data.summary.monthly[0].totalKWhM2).toBe(90.9);
  expect(data.summary.monthly[1].totalKWhM2).toBeNull();
  expect(data.summary.annual.totalKWhM2).toBeNull();
});

test('incompatible metadata blocks aggregation, and missing coordinate strings are rejected', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json(nasa('W/m2'))));
  await expect(atlas(request('nasa', 33.342), signal)).rejects.toMatchObject({ code: 'provider_units_unsupported' });
  expect(atlasQuerySchema.safeParse({ ...request('nasa', 0), latitude: ' ' }).success).toBe(false);
});

test('retains the original retrieval time when delivering stale cached data after rate limiting', async () => {
  const clock = vi.spyOn(Date, 'now').mockReturnValue(100_000);
  vi.stubGlobal('fetch', vi.fn()
    .mockResolvedValueOnce(Response.json(nasa()))
    .mockResolvedValueOnce(new Response(null, { status: 429, headers: { 'Retry-After': '45' } })));
  const original = await atlas(request('nasa', 33.343), signal);
  clock.mockReturnValue(3_800_000);
  const fallback = await atlas(request('nasa', 33.343), signal);
  expect(fallback.stale).toBe(true);
  expect(fallback.retrievedAt).toBe(original.retrievedAt);
  expect(fallback.summary).toEqual(original.summary);
});

test('rejects a successful but empty source instead of caching fabricated annual coverage', async () => {
  const empty = nasa();
  empty.properties.parameter.ALLSKY_SFC_SW_DWN = { '20200228': -999, '20200229': -999, '20200301': -999 };
  vi.stubGlobal('fetch', vi.fn(async () => Response.json(empty)));
  await expect(atlas(request('nasa', 33.344), signal)).rejects.toMatchObject({ code: 'provider_unavailable' });
});

test('rejects unexpectedly large upstream responses before parsing', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response('x'.repeat(513_000))));
  await expect(atlas(request('nasa', 33.345), signal)).rejects.toMatchObject({ code: 'provider_response_too_large' });
});
