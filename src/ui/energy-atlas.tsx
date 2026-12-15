'use client';

import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import { motion } from 'motion/react';
import { Atom, ChevronDown, Download, ExternalLink, Globe2, LocateFixed, SlidersHorizontal, Sun, TriangleAlert } from 'lucide-react';
import { atlasHandoffSchema, atlasYears, type AtlasData, type AtlasHandoff, type AtlasQuery } from '@/engineering/atlas';
import { estimateHorizontalPV } from '@/engineering/energy-data.mjs';
import { stations, tr, type Language } from './copy';
import { PageHeading } from './labs';

const places = [
  ['baghdad', 'بغداد', 'Baghdad', 33.341, 44.401],
  ['babylon', 'بابل · الحلة', 'Babylon · Hillah', 32.464, 44.420],
  ['basra', 'البصرة', 'Basra', 30.509, 47.780],
  ['najaf', 'النجف', 'Najaf', 32.026, 44.346],
  ['karbala', 'كربلاء', 'Karbala', 32.616, 44.025],
  ['mosul', 'الموصل', 'Mosul', 36.335, 43.119],
  ['erbil', 'أربيل', 'Erbil', 36.191, 44.009],
] as const;
const years = Array.from({ length: atlasYears.max - atlasYears.min + 1 }, (_, index) => atlasYears.max - index);
const number = new Intl.NumberFormat('en', { maximumFractionDigits: 2 });
const metric = (value?: number | null) => value == null ? '—' : number.format(value);

function EnergyChart({ data, language, selected, setSelected }: {
  data: AtlasData; language: Language; selected: number; setSelected: (month: number) => void;
}) {
  const months = data.summary.monthly;
  const max = Math.max(1, ...months.map(month => month.observedKWhM2));
  const format = new Intl.DateTimeFormat(language, { month: 'long', timeZone: 'UTC' });
  const selectedMonth = months[selected];
  const monthName = (index: number) => format.format(new Date(Date.UTC(data.year, index, 1)));
  const t = (ar: string, en: string) => tr(language, [ar, en]);
  return <section className="atlas-chart" aria-labelledby="monthly-irradiation">
    <header><h2 id="monthly-irradiation">{t('الإشعاع الشهري', 'Monthly irradiation')}</h2><span dir="ltr">kWh/m²</span></header>
    <div className="atlas-chart-bars" dir="ltr" role="group" aria-label={t('أشهر السنة', 'Months of the year')}>
      {months.map((month, index) => <button key={month.period} className={'atlas-month ' + (month.complete ? 'complete' : month.valid ? 'partial' : 'empty')}
        aria-label={monthName(index) + ' · ' + (month.valid ? metric(month.observedKWhM2) + ' kWh/m²' + (month.complete ? '' : ' · ' + t('مجموع جزئي', 'partial sum')) : t('بيانات مفقودة', 'missing data'))}
        aria-pressed={selected === index} onClick={() => setSelected(index)}>
        <span className="atlas-bar-track"><motion.i initial={{ scaleY: 0 }} animate={{ scaleY: 1 }}
          transition={{ duration: .48, delay: index * .023 }} style={{ '--bar-size': (month.valid ? Math.max(3.5, month.observedKWhM2 / max * 90) : 3) + '%' } as CSSProperties} /></span>
        <span>{String(index + 1).padStart(2, '0')}</span>
      </button>)}
    </div>
    <div className="atlas-month-detail" aria-live="polite">
      <div><strong>{monthName(selected)}</strong><span>{selectedMonth.complete ? t('مجموع الشهر', 'Monthly total')
        : selectedMonth.valid ? t('مجموع الفترات المتاحة', 'Observed partial sum') : t('بيانات مفقودة', 'Missing data')}</span></div>
      <div><strong dir="ltr">{selectedMonth.valid ? metric(selectedMonth.observedKWhM2) : '—'} <small>kWh/m²</small></strong><span>{selectedMonth.valid}/{selectedMonth.expected} {t('فترات', 'periods')}</span></div>
    </div>
  </section>;
}

export function EnergyAtlas({ language, onResearch }: { language: Language; onResearch: (input: AtlasHandoff) => void }) {
  const t = (ar: string, en: string) => tr(language, [ar, en]);
  const [location, setLocation] = useState({ provider: 'nasa', latitude: String(places[0][3]), longitude: String(places[0][4]), year: String(atlasYears.max) });
  const [active, setActive] = useState<string>(places[0][0]);
  const [data, setData] = useState<AtlasData>();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<'network' | 'quota' | 'units'>();
  const [selected, setSelected] = useState(0);
  const [capacity, setCapacity] = useState('5');
  const [ratio, setRatio] = useState('0.8');
  const inFlight = useRef<AbortController | null>(null);

  useEffect(() => () => inFlight.current?.abort(), []);

  async function load(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    inFlight.current?.abort();
    const controller = new AbortController();
    inFlight.current = controller;
    setBusy(true);
    setProblem(undefined);
    setData(undefined);
    setSelected(0);
    try {
      const params = new URLSearchParams(location);
      const response = await fetch('/api/atlas?' + params, { signal: controller.signal });
      if (!response.ok) {
        const detail = await response.json().catch(() => ({}));
        if (controller.signal.aborted || inFlight.current !== controller) return;
        setProblem(response.status === 429 ? 'quota' : detail.error === 'provider_units_unsupported' ? 'units' : 'network');
        return;
      }
      const result = await response.json() as AtlasData;
      if (!controller.signal.aborted && inFlight.current === controller) setData(result);
    } catch {
      if (!controller.signal.aborted && inFlight.current === controller) setProblem('network');
    } finally {
      if (inFlight.current === controller && !controller.signal.aborted) setBusy(false);
    }
  }

  const provider: AtlasQuery['provider'] = data?.provider === 'PVGIS' ? 'pvgis' : 'nasa';
  const handoff = data && atlasHandoffSchema.safeParse({
    location: { provider, latitude: data.latitude, longitude: data.longitude, year: data.year },
    capacityKWp: capacity.trim() ? Number(capacity) : NaN,
    performanceRatio: ratio.trim() ? Number(ratio) : NaN,
  });
  const estimate = data && handoff?.success && estimateHorizontalPV(data.summary, handoff.data.capacityKWp, handoff.data.performanceRatio);

  function download() {
    if (!data || !estimate) return;
    const report = { ...data, horizontalPV: estimate, notes: [
      'Historical solar resource, not live measurements.',
      'Annual and monthly totals and PV estimates require complete source periods.',
      'Horizontal screening estimate. No tilted-array, hourly production, or wind-generation calculation.',
    ] };
    const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'energy-atlas-' + provider + '-' + data.year + '.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return <div className="atlas-workspace">
    <div className="atlas-mast">
      <div className="atlas-map-decoration" aria-hidden="true"><i /><i /><i /><span /></div>
      <PageHeading title={tr(language, stations.atlas.name)} detail={t('إشعاع شمسي تاريخي حسب الموقع والسنة.', 'Explore historical solar irradiation by location and year.')} icon={Globe2} />
    </div>
    <div className="atlas-layout">
      <form data-tour="atlas-location" className="atlas-controls panel" onSubmit={load}>
        <h2><LocateFixed size={18} />{t('الموقع والسنة', 'Location and year')}</h2>
        <div className="atlas-places" aria-label={t('مواقع عراقية', 'Iraqi locations')}>
          {places.map(([id, ar, en, latitude, longitude]) => <button key={id} type="button" aria-pressed={id === active}
            onClick={() => { setActive(id); setLocation(prev => ({ ...prev, latitude: String(latitude), longitude: String(longitude) })); }}>{t(ar, en)}</button>)}
        </div>
        <div className="field-grid">
          <label className="field">{t('خط العرض', 'Latitude')}<input type="number" step="any" min="-90" max="90" required dir="ltr" value={location.latitude}
            onChange={event => { setActive(''); setLocation({ ...location, latitude: event.target.value }); }} /></label>
          <label className="field">{t('خط الطول', 'Longitude')}<input type="number" step="any" min="-180" max="180" required dir="ltr" value={location.longitude}
            onChange={event => { setActive(''); setLocation({ ...location, longitude: event.target.value }); }} /></label>
          <label className="field">{t('السنة', 'Year')}<select aria-label={t('السنة', 'Year')} value={location.year} onChange={event => setLocation({ ...location, year: event.target.value })}>
            {years.map(year => <option key={year}>{year}</option>)}</select></label>
          <label className="field">{t('المصدر', 'Provider')}<select aria-label={t('المصدر', 'Provider')} value={location.provider} onChange={event => setLocation({ ...location, provider: event.target.value })}>
            <option value="nasa">NASA POWER</option><option value="pvgis">PVGIS</option></select></label>
        </div>
        <button className="button primary" aria-busy={busy} disabled={busy}><Globe2 size={16} />{busy ? t('جارٍ الاسترجاع', 'Retrieving data') : t('استرجع البيانات', 'Retrieve data')}</button>
      </form>

      <div data-tour="atlas-analysis" className="atlas-results" aria-busy={busy}>
        {problem && <p className="message error" role="alert"><TriangleAlert size={16} /> {problem === 'units'
          ? t('وحدات المزود غير معروفة. لم تُحسب المجاميع.', 'Provider units are unsupported. Totals were withheld.')
          : problem === 'quota' ? t('بلغ المزود حد الطلبات. أعد المحاولة لاحقاً.', 'The provider is rate-limiting requests. Retry later.')
          : t('تعذّر استرجاع بيانات هذا الموقع. تحقق من الإحداثيات أو أعد المحاولة.', 'Data for this location is unavailable. Check the coordinates or retry.')}</p>}
        {busy && <div className="panel atlas-loading" role="status"><span className="atlas-spinner" />{t('جارٍ تحليل السجلات التاريخية', 'Analyzing historical records')}</div>}
        {data && <>
          {data.stale && <p className="notice atlas-warning" role="status"><TriangleAlert size={17} />{t('تعذّر التحديث. تُعرض نسخة قديمة مخزّنة مؤقتاً.', 'Refresh failed. Showing stale cached data.')}</p>}
          <section className="atlas-total" aria-labelledby="annual-irradiation">
            <div><h2 id="annual-irradiation">{t('الإشعاع السنوي', 'Annual irradiation')}</h2><strong dir="ltr">{metric(data.summary.annual.totalKWhM2)} <small>kWh/m²</small></strong><span dir="ltr">{data.provider} · {data.year}</span></div>
            <div className="atlas-coverage"><h3>{t('تغطية السجلات', 'Record coverage')}</h3><strong dir="ltr">{metric(data.summary.annual.coverage * 100)}%</strong>
              <progress value={data.summary.annual.valid} max={data.summary.annual.expected} aria-label={t('تغطية السجلات', 'Record coverage')} />
              <span>{data.summary.annual.valid}/{data.summary.annual.expected} {data.resolution === 'daily' ? t('يوم', 'days') : t('شهر', 'months')}</span></div>
          </section>
          {!data.summary.annual.complete && <p className="notice atlas-warning" role="status"><TriangleAlert size={17} />{t('بعض الفترات مفقودة. لا يتوفر مجموع سنوي أو تقدير إنتاج سنوي.', 'Some periods are missing. The annual total and annual PV estimate are unavailable.')}</p>}
          <EnergyChart key={data.retrievedAt} data={data} language={language} selected={selected} setSelected={setSelected} />
          <section className="panel atlas-pv">
            <h2><Sun size={20} />{t('تقدير إنتاج منظومة أفقية', 'Horizontal PV screening')}</h2>
            <div className="atlas-pv-value" dir="ltr">{metric(estimate ? estimate.annualKWh : null)} <small>kWh / {data.year}</small></div>
            <p>{t('تقدير مبسط للإنتاج من الإشعاع على سطح أفقي. لا يمثّل مصفوفة مائلة أو توقعاً هندسياً احترافياً.', 'Screening estimate using historical horizontal irradiation. Tilted arrays and professional yield forecasts are outside this model.')}</p>
            <div className="field-grid">
              <label className="field">{t('قدرة المصفوفة (kWp)', 'PV capacity (kWp)')}<input type="number" min="0" max="1000000" step="any" dir="ltr" value={capacity} onChange={event => setCapacity(event.target.value)} /></label>
              <label className="field">{t('معامل الأداء (0–1)', 'Performance ratio (0–1)')}<input type="number" min="0" max="1" step="any" dir="ltr" value={ratio} onChange={event => setRatio(event.target.value)} /></label>
            </div>
            {!handoff?.success && <p role="status">{t('تحقق من نطاق القدرة ومعامل الأداء.', 'Enter a valid capacity and performance ratio.')}</p>}
            <div className="button-row">
              <button type="button" className="button quiet" disabled={!estimate} onClick={download}><Download size={17} />{t('صدّر التحليل', 'Export analysis')}</button>
              <button type="button" className="button primary" disabled={!handoff?.success} onClick={() => handoff?.success && onResearch(handoff.data)}><Atom size={17} />{t('أرسل للأبحاث', 'Send to Research')}</button>
            </div>
          </section>
          <section className="panel atlas-provenance">
            <h2>{t('مصدر البيانات', 'Data provenance')}</h2>
            <dl><div><dt>{t('مجموعة البيانات', 'Dataset')}</dt><dd>{data.dataset}</dd></div>
              <div><dt>{t('الإحداثيات المستعلمة', 'Queried coordinates')}</dt><dd dir="ltr">{data.latitude}, {data.longitude}</dd></div>
              <div><dt>{t('وقت الاسترجاع', 'Retrieved at')}</dt><dd dir="ltr">{data.retrievedAt.replace('T', ' ').replace(/\.\d+Z$/, ' UTC')}</dd></div>
              <div><dt>{t('وحدة المصدر', 'Provider unit')}</dt><dd dir="ltr">{data.sourceUnits}</dd></div></dl>
            <a href={data.source} rel="noreferrer"><ExternalLink size={15} />{t('استعلام المصدر', 'Source query')}</a>
          </section>
          <details className="control-drawer atlas-raw"><summary>{t('سجلات المصدر', 'Source records')}<ChevronDown size={16} /></summary>
            <p>{t('الشرطة تشير إلى قيمة مفقودة. سرعة الرياح اليومية متوسطة لأغراض وصفية فقط.', 'A dash means a missing value. Daily mean wind speed is shown for context only.')}</p>
            <div className="atlas-data">
              <table dir="ltr"><thead><tr><th scope="col">{t('الفترة', 'Period')}</th><th scope="col">{data.irradiationUnit}</th><th scope="col">°C</th><th scope="col">m/s (10 m)</th></tr></thead>
                <tbody>{data.rows.map(row => <tr key={row.period}><th scope="row">{row.period}</th><td>{metric(row.irradiation)}</td><td>{metric(row.temperature)}</td><td>{metric(row.wind)}</td></tr>)}</tbody>
              </table>
            </div>
          </details>
        </>}
        {!data && !busy && !problem && <section className="panel atlas-empty"><SlidersHorizontal size={23} /><p>{t('اختر موقعاً وسنة لعرض الإشعاع والتغطية وتقدير الإنتاج الأفقي.', 'Choose a location and year to see irradiation, coverage, and horizontal PV estimates.')}</p></section>}
      </div>
    </div>
  </div>;
}
