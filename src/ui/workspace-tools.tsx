'use client';

import { FolderOpen, Globe2, Plus, Atom, FlaskConical, ExternalLink } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { json, type Identity, type WorkspaceData } from './api';
import { stations, tr, type Language, type View } from './copy';
import { PageHeading } from './labs';

export function Projects({ language, data, identity, refresh, localSession }: {
  language: Language; data: WorkspaceData; identity?: Identity; refresh: () => Promise<void>; localSession: () => Promise<void>;
}) {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const t = (ar: string, en: string) => tr(language, [ar, en]);
  async function create(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setFailed(false);
    try { await json('/api/workspace', { action: 'project', name }); setName(''); await refresh(); }
    catch { setFailed(true); }
    finally { setBusy(false); }
  }
  return <>
    <PageHeading title={tr(language, stations.projects.name)} icon={FolderOpen} />
    <div className="panel">
      {identity?.authenticated ? <>
        <form className="inline-form" onSubmit={create}>
          <input maxLength={100} required value={name} onChange={event => setName(event.target.value)} aria-label={t('اسم المشروع', 'Project name')} placeholder={t('اسم المشروع', 'Project name')} />
          <button className="button primary" disabled={busy || !name.trim()} aria-busy={busy}><Plus size={17} />{t('أنشئ مشروعاً', 'Create project')}</button>
        </form>{failed && <p className="message error" role="alert">{t('تعذر إنشاء المشروع.', 'Could not create the project.')}</p>}
      </> : <>
        <p>{t('تحتاج إلى جلسة لحفظ المشاريع والتجارب.', 'A session is required to save projects and experiments.')}</p>
        {identity?.localAllowed && <button className="button primary" onClick={localSession}>{t('ابدأ جلسة تطوير محلية', 'Start local development session')}</button>}
      </>}
      <div className="list-stack">{data.projects.length ? data.projects.map(project => <article className="list-item" key={project.id}><FolderOpen size={19} /><div><h3>{project.name}</h3><p>{new Date(project.createdAt).toLocaleDateString(language)}</p></div></article>) : <p>{t('لا توجد مشاريع محفوظة بعد.', 'No saved projects yet.')}</p>}</div>
    </div>
  </>;
}

export function Results({ language, data, onResearch }: { language: Language; data: WorkspaceData; onResearch: (text: string) => void }) {
  const t = (ar: string, en: string) => tr(language, [ar, en]);
  return <>
    <PageHeading title={tr(language, stations.results.name)} icon={FlaskConical} />
    <div className="panel">{data.runs.length ? data.runs.map(run => <article className="list-item" key={run.id}>
      <h3>{tr(language, stations[run.model as View]?.name ?? [run.model, run.model])}</h3>
      <time dateTime={run.createdAt}>{new Date(run.createdAt).toLocaleString(language)}</time>
      <details><summary>{t('المدخلات والنتائج', 'Inputs and outputs')}</summary><pre dir="ltr">{JSON.stringify({ inputs: run.inputs, outputs: run.outputs }, null, 2)}</pre></details>
      <button className="button quiet" onClick={() => onResearch(JSON.stringify(run, null, 2))}><Atom size={17} />{t('أرسل للأبحاث', 'Send to Research')}</button>
    </article>) : <p>{t('تظهر التجارب المحفوظة من المختبرات هنا.', 'Experiments saved from the labs appear here.')}</p>}</div>
  </>;
}

type AtlasData = {
  provider: string; source: string; dataset: string; latitude: number; longitude: number; retrievedAt: string; stale: boolean; irradiationUnit: string;
  rows: { period: string; irradiation: number | null; temperature: number | null; wind: number | null }[];
};
export function DataView({ language }: { language: Language }) {
  const t = (ar: string, en: string) => tr(language, [ar, en]);
  const [data, setData] = useState<AtlasData>();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  function load(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setFailed(false); setData(undefined);
    const fields = new FormData(event.currentTarget);
    const params = new URLSearchParams();
    for (const [key, value] of fields) params.set(key, String(value));
    void json<AtlasData>('/api/atlas?' + params).then(setData).catch(() => setFailed(true)).finally(() => setBusy(false));
  }
  return <div className="tone-atlas">
    <PageHeading title={tr(language, stations.atlas.name)} detail={tr(language, stations.atlas.desc)} icon={Globe2} />
    <div className="atlas-grid">
      <form className="panel" onSubmit={load}>
        <div className="field-grid">
          <label className="field">{t('خط العرض', 'Latitude')}<input type="number" step="any" min="-90" max="90" name="latitude" defaultValue="33.315" required dir="ltr" /></label>
          <label className="field">{t('خط الطول', 'Longitude')}<input type="number" step="any" min="-180" max="180" name="longitude" defaultValue="44.366" required dir="ltr" /></label>
          <label className="field">{t('السنة', 'Year')}<input type="number" min="2005" max="2023" name="year" defaultValue="2023" required dir="ltr" /></label>
          <label className="field">{t('المصدر', 'Provider')}<select name="provider"><option value="nasa">NASA POWER</option><option value="pvgis">PVGIS</option></select></label>
        </div>
        <button className="button primary" aria-busy={busy} disabled={busy}><Globe2 size={16} />{busy ? t('جارٍ الاسترجاع', 'Retrieving data') : t('استرجع البيانات', 'Retrieve data')}</button>
      </form>
      <section className="panel atlas-data">
        {failed ? <p className="message error" role="alert">{t('تعذّر استرجاع بيانات هذا الموقع. تحقق من الإحداثيات أو أعد المحاولة.', 'Data for this location is unavailable. Check the coordinates or retry.')}</p>
        : data ? <><h2>{data.provider}</h2><p dir="ltr">{data.dataset} · {data.latitude}, {data.longitude} · {data.retrievedAt}</p>
          {data.stale && <p className="message">{t('نسخة مخزّنة قديمة مؤقتاً.', 'Showing stale cached data.')}</p>}
          <a href={data.source} rel="noreferrer"><ExternalLink size={14} className="inline" /> {t('استعلام المصدر', 'Source query')}</a>
          <div className="atlas-row"><b>{t('الفترة', 'Period')}</b><b dir="ltr">{data.irradiationUnit}</b><b dir="ltr">°C</b><b dir="ltr">m/s (10 m)</b></div>
          {data.rows.map(row => <div className="atlas-row" key={row.period}><span dir="ltr">{row.period}</span><span>{row.irradiation ?? '—'}</span><span>{row.temperature ?? '—'}</span><span>{row.wind ?? '—'}</span></div>)}
        </> : <p>{t('تظهر السجلات التاريخية ومصدرها بعد استرجاعها من المزود.', 'Historical records and provenance appear after retrieval from the provider.')}</p>}
      </section>
    </div>
  </div>;
}
