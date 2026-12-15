'use client';

import { FolderOpen, Plus, Atom, FlaskConical } from 'lucide-react';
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
    <div data-tour="projects" className="panel">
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
    <div data-tour="results" className="panel">{data.runs.length ? data.runs.map(run => <article className="list-item" key={run.id}>
      <h3>{tr(language, stations[run.model as View]?.name ?? [run.model, run.model])}</h3>
      <time dateTime={run.createdAt}>{new Date(run.createdAt).toLocaleString(language)}</time>
      <details><summary>{t('المدخلات والنتائج', 'Inputs and outputs')}</summary><pre dir="ltr">{JSON.stringify({ inputs: run.inputs, outputs: run.outputs }, null, 2)}</pre></details>
      <button className="button quiet" onClick={() => onResearch(JSON.stringify(run, null, 2))}><Atom size={17} />{t('أرسل للأبحاث', 'Send to Research')}</button>
    </article>) : <p>{t('تظهر التجارب المحفوظة من المختبرات هنا.', 'Experiments saved from the labs appear here.')}</p>}</div>
  </>;
}
