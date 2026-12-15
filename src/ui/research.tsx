'use client';

import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkMath from 'remark-math';
import remarkGfm from 'remark-gfm';
import rehypeKatex from 'rehype-katex';
import { Atom, Bookmark, ChevronDown, Download, FileUp, FlaskConical, History, Plus, Search, Send, Square, X } from 'lucide-react';
import { motion } from 'motion/react';
import { readEvents } from '@/research/sse';
import type { Paper } from '@/server/research/providers';
import { json, type Identity, type WorkspaceData } from './api';
import { stations, tr, type Language } from './copy';
import { PageHeading } from './labs';
import { ModelVisual } from './model-visuals';
import type { ResearchHandoff } from './workspace';

type CitationReport = { references: { id: string; doi: string }[]; audit: { cited: string[]; unknown: string[] } };
type Msg = { role: 'user' | 'assistant'; text: string; state: string; usage?: { citations?: CitationReport } };
type Summary = { id: string; title: string; projectId?: string };
type Details = Summary & { note: string; messages: Msg[]; documents: { name: string; mime: string; bytes: number }[]; references: { doi: string; metadata: Paper }[] };
type Cap = { enabled: boolean; mock?: boolean; formats: string[]; reason?: string };
const unavailable: Cap = { enabled: false, formats: [] };
const exactDOI = (doi: string) => 'https://doi.org/' + doi.split('/').map(encodeURIComponent).join('/');

async function inlineAttachment(file: File) {
  if (file.size > 1_048_576) throw new Error('Attachment too large');
  const value = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.readAsDataURL(file);
  });
  return { name: file.name, mime: file.type, data: value };
}

export function Research({ language, data, identity, handoff, consumeHandoff }: {
  language: Language; data: WorkspaceData; identity?: Identity; handoff: ResearchHandoff | null; consumeHandoff: () => void;
}) {
  const t = (ar: string, en: string) => tr(language, [ar, en]);
  const [cap, setCap] = useState<Cap>(unavailable);
  const referencesId = useId();
  const [capCheck, setCapCheck] = useState(0);
  const [checkingCap, setCheckingCap] = useState(true);
  const [list, setList] = useState<Summary[]>([]);
  const [selected, setSelected] = useState<Details>();
  const [project, setProject] = useState('');
  const [title, setTitle] = useState('');
  const [prompt, setPrompt] = useState('');
  const [messages, setMessages] = useState<Msg[]>([]);
  const [note, setNote] = useState('');
  const [noteStatus, setNoteStatus] = useState('');
  const [file, setFile] = useState<File>();
  const [scenario, setScenario] = useState<Exclude<ResearchHandoff, string>>();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<Paper[]>([]);
  const [compared, setCompared] = useState<Paper[]>([]);
  const [searchStatus, setSearchStatus] = useState<'busy' | 'failed' | 'empty' | ''>('');
  const controller = useRef<AbortController | null>(null);
  const active = useRef<string | undefined>(undefined);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof handoff === 'string' && handoff) setPrompt(previous => previous ? previous + '\n\n' + handoff : handoff);
    if (handoff && typeof handoff !== 'string') setScenario(handoff);
    if (handoff) consumeHandoff();
  }, [handoff, consumeHandoff]);
  useEffect(() => {
    let alive = true;
    setCheckingCap(true);
    void json<Cap>('/api/research/chat').then(value => { if (alive) setCap(value); })
      .catch(() => { if (alive) setCap({ ...unavailable, reason: 'gateway_unavailable' }); })
      .finally(() => { if (alive) setCheckingCap(false); });
    if (identity?.authenticated) void json<Summary[]>('/api/research').then(value => { if (alive) setList(value); }).catch(() => {});
    return () => { alive = false; };
  }, [identity?.authenticated, capCheck]);
  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => { if (busy && end.current?.parentElement) end.current.parentElement.scrollTop = end.current.parentElement.scrollHeight; }, [busy, messages]);

  async function select(id: string) {
    active.current = id;
    const detail = await json<Details>('/api/research?id=' + encodeURIComponent(id));
    if (active.current !== id) return;
    setSelected(detail); setMessages(detail.messages); setNote(detail.note); setNoteStatus(''); setStatus('');
  }

  async function create(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      const { id } = await json<{ id: string }>('/api/research', { action: 'create', title, projectId: project || null });
      setList(await json<Summary[]>('/api/research'));
      await select(id); setTitle('');
    } catch { setStatus(t('تعذّر بدء المحادثة.', 'Could not create the conversation.')); }
    finally { setBusy(false); }
  }

  async function send(event: FormEvent) {
    event.preventDefault();
    const text = prompt.trim();
    if (!text || !cap.enabled || busy) return;
    const abort = new AbortController();
    controller.current = abort;
    const previous = messages;
    let conversationId = selected?.id;
    let started = false;
    setBusy(true); setStatus('');
    let answer = '', reached = false;
    const update = (state: string, citations?: CitationReport) => setMessages([...previous, { role: 'user', text, state: 'complete' }, { role: 'assistant', text: answer, state, usage: { citations } }]);
    try {
      const attachment = file ? await inlineAttachment(file) : undefined;
      if (!cap.mock && !conversationId) {
        const created = await json<{ id: string }>('/api/research', {
          action: 'create', title: Array.from(text).slice(0, 50).join('') || t('محادثة هندسية', 'Engineering conversation'),
          projectId: null,
        });
        conversationId = created.id;
        const detail = await json<Details>('/api/research?id=' + encodeURIComponent(conversationId));
        active.current = conversationId;
        setSelected(detail); setNote(detail.note);
        setList(items => [{ id: detail.id, title: detail.title, projectId: detail.projectId }, ...items.filter(item => item.id !== detail.id)]);
      }
      started = true;
      setPrompt('');
      setMessages([...previous, { role: 'user', text, state: 'complete' }, { role: 'assistant', text: '', state: 'streaming' }]);
      const response = await fetch('/api/research/chat', {
        method: 'POST', signal: abort.signal, headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: conversationId, prompt: text, language, attachment,
          ...(scenario && ('atlas' in scenario ? { atlas: scenario.atlas } : { scenario })) }),
      });
      if (!response.ok || !response.body) {
        setPrompt(text); setMessages(previous);
        const seconds = response.headers.get('retry-after');
        setStatus(response.status === 429 ? t('بلغ الطلب الحد المسموح.', 'The gateway rate or budget limit was reached.') + (seconds ? ' (' + seconds + ' s)' : '')
          : t('تعذر إرسال الرسالة. تحقق من الجلسة أو صيغة الملف وحجمه.', 'Could not send the message. Check the session or attachment format and size.'));
        return;
      }
      for await (const frame of readEvents(response.body, abort.signal)) {
        const item = JSON.parse(frame.data);
        if (item.type === 'text') { answer += item.text; update('streaming'); }
        if (item.type === 'error') throw new Error('Interrupted');
        if (item.type === 'done') { reached = true; update(item.finish === 'stop' ? 'complete' : 'partial', item.citations); }
      }
      if (!reached) throw new Error('Interrupted');
      setFile(undefined);
      setScenario(undefined);
      if (conversationId) void json<Details>('/api/research?id=' + encodeURIComponent(conversationId))
        .then(detail => { if (active.current === detail.id) setSelected(detail); }).catch(() => {});
    } catch {
      if (!started) { setPrompt(text); setStatus(t('تعذّر بدء المحادثة. حاول مرة أخرى.', 'Could not start the conversation. Try again.')); return; }
      update(abort.signal.aborted ? 'cancelled' : 'partial');
      setStatus(abort.signal.aborted ? t('توقّف البث.', 'Streaming stopped.') : t('انقطع الاتصال. يظهر النص الذي وصل.', 'Connection interrupted. Received text remains visible.'));
    } finally { setBusy(false); controller.current = null; }
  }

  async function search(event: FormEvent) {
    event.preventDefault(); setSearchStatus('busy'); setItems([]);
    try {
      const result = await json<{ papers: Paper[] }>('/api/references?q=' + encodeURIComponent(query));
      setItems(result.papers); setSearchStatus(result.papers.length ? '' : 'empty');
    } catch { setSearchStatus('failed'); }
  }

  async function bookmark(item: Paper) {
    if (!selected) return;
    const id = selected.id;
    try {
      await json('/api/research', { action: 'bookmark', id, doi: item.doi });
      const detail = await json<Details>('/api/research?id=' + encodeURIComponent(id));
      if (active.current === id) setSelected(detail);
      setNoteStatus(t('حُفظ المرجع.', 'Reference bookmarked.'));
    } catch { setNoteStatus(t('تعذر حفظ المرجع.', 'Could not bookmark the reference.')); }
  }

  async function saveNote() {
    if (!selected) return;
    try { await json('/api/research', { action: 'note', id: selected.id, note }); setNoteStatus(t('حُفظت الملاحظة.', 'Note saved.')); }
    catch { setNoteStatus(t('تعذر حفظ الملاحظة.', 'Could not save the note.')); }
  }

  function download() {
    const markdown = [
      '# ' + (selected?.title ?? tr(language, stations.research.name)),
      ...messages.map(message => '## ' + (message.role === 'user' ? t('السؤال', 'Question') : t('تفسير مولّد', 'AI interpretation'))
        + (message.state === 'complete' ? '' : ' [' + message.state + ']') + '\n\n' + message.text),
      '## ' + t('الملاحظات', 'Notes') + '\n\n' + note,
      '## Crossref\n\n' + (selected?.references ?? []).map(r => '- ' + r.metadata.title + ' — ' + exactDOI(r.doi)).join('\n'),
    ].join('\n\n');
    const href = URL.createObjectURL(new Blob([markdown], { type: 'text/markdown;charset=utf-8' }));
    const link = document.createElement('a'); link.href = href; link.download = 'engineering-research.md'; link.click();
    setTimeout(() => URL.revokeObjectURL(href), 1000);
  }

  return <>
    <div className="research-mast"><ModelVisual kind="research" />
      <PageHeading title={tr(language, stations.research.name)} detail={t('محادثات هندسية ومراجع موثقة وملاحظات مرتبطة بالمشاريع.', 'Engineering conversations, verifiable references, and project-linked notes.')} icon={Atom} />
    </div>
    <div className="research">
      <aside>
        <details className="panel research-tool" open={Boolean(identity?.authenticated)}>
          <summary><History size={18} /><h2>{t('سجل الأبحاث', 'Research history')}</h2><ChevronDown size={17} /></summary>
          {identity?.authenticated ? <><form className="list-stack" onSubmit={create}>
            <input value={title} maxLength={100} required onChange={e => setTitle(e.target.value)} placeholder={t('عنوان المحادثة', 'Conversation title')} aria-label={t('عنوان المحادثة', 'Conversation title')} />
            <select value={project} aria-label={t('اربط بمشروع', 'Link to project')} onChange={e => setProject(e.target.value)}><option value="">{t('بدون مشروع', 'No project')}</option>
              {data.projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
            <button className="button quiet" disabled={busy || !title.trim()}><Plus size={16} />{t('محادثة جديدة', 'New conversation')}</button>
          </form><div className="research-history">
            {list.length ? list.map(item => <button key={item.id} className="button quiet" disabled={busy} aria-pressed={selected?.id === item.id}
              onClick={() => void select(item.id).catch(() => setStatus(t('تعذّر فتح المحادثة.', 'Could not open the conversation.')))}>{item.title}</button>)
              : <p>{t('لا توجد محادثات محفوظة.', 'No saved conversations.')}</p>}
          </div></> : <p>{t('يلزم بدء جلسة لحفظ المحادثات والملاحظات والمراجع.', 'Start a session to save conversations, notes, and references.')}</p>}
        </details>
        <details data-tour="research-references" className="panel research-tool" id={referencesId}>
          <summary><Search size={18} /><h2>{t('المراجع العلمية', 'Scholarly references')}</h2><ChevronDown size={17} /></summary>
          <p>{t('بيانات ببليوغرافية وملخصات مودعة من Crossref حيث تتوفر.', 'Crossref bibliographic metadata and deposited abstracts where available.')}</p>
          <form className="inline-form research-search" onSubmit={search}>
            <input aria-label={t('ابحث في المراجع', 'Search references')} value={query} onChange={e => setQuery(e.target.value)} required minLength={3} maxLength={160} />
            <button className="button quiet" disabled={searchStatus === 'busy'} aria-busy={searchStatus === 'busy'}><Search size={15} />{t('بحث', 'Search')}</button>
          </form>
          {searchStatus === 'failed' && <p className="message error" role="alert">{t('خدمة المراجع غير متاحة حالياً.', 'Reference service is currently unavailable.')}</p>}
          {searchStatus === 'empty' && <p role="status">{t('لم يُعثر على مراجع مطابقة.', 'No matching records.')}</p>}
          {items.map(item => <article className="research-reference" key={item.doi}>
            <a href={exactDOI(item.doi)} rel="noreferrer">{item.title}</a>
            <p>{item.authors.join(', ')} {item.year ?? ''}</p>
            <label><input type="checkbox" checked={compared.some(p => p.doi === item.doi)} disabled={compared.length >= 3 && !compared.some(p => p.doi === item.doi)}
              onChange={event => setCompared(prev => event.target.checked ? [...prev, item] : prev.filter(p => p.doi !== item.doi))} /> {t('قارن', 'Compare')}</label>
            {selected && <button className="icon-button" aria-label={t('احفظ المرجع', 'Bookmark reference')} onClick={() => void bookmark(item)}><Bookmark size={15} /></button>}
          </article>)}
        </details>
      </aside>
      <div className="research-main">
        <section className="panel research-terminal" data-streaming={Boolean(controller.current)}>
          <div className="panel-heading"><h2>{selected?.title ?? t('محادثة بحثية', 'Research conversation')}</h2>
            <button className="button quiet" disabled={!messages.length && !note && !selected?.references.length} onClick={download}><Download size={16} />{t('صدّر الملخص', 'Export summary')}</button>
          </div>
          <div className="status-label inline-block"><span className="signal" />{cap.mock ? t('وضع اختبار محلي', 'LOCAL MOCK MODE')
            : checkingCap ? t('جارٍ التحقق من الاتصال…', 'Checking connection…') : cap.enabled ? t('الذكاء الهندسي متاح', 'RESEARCH AI AVAILABLE') : t('الذكاء الهندسي غير متاح حالياً', 'RESEARCH AI UNAVAILABLE')}</div>
          {!cap.enabled && !checkingCap && <div className="button-row"><p>{cap.reason === 'session_required' ? t('افتح الخدمة مجدداً من الصف لتسجيل الدخول.', 'Reopen the service from Alsaf to sign in.') : cap.reason === 'gateway_budget_exhausted' ? t('وصل الذكاء إلى حد الميزانية.', 'The AI budget limit has been reached.') : cap.reason === 'gateway_access_denied' ? t('تعذر اعتماد مفتاح الخدمة.', 'The engine rejected the service credentials.') : cap.reason === 'gateway_text_unavailable' ? t('المودل غير جاهز لاستقبال النص حالياً.', 'The model is currently unavailable for text.') : t('تعذر الاتصال بمحرك الذكاء. أعد المحاولة.', 'Could not connect to the AI engine. Try again.')}</p><button type="button" className="button quiet" onClick={() => setCapCheck(value => value + 1)}>{t('إعادة التحقق', 'Retry connection')}</button></div>}
          {messages.length ? <div className="research-messages">{messages.map((message, index) => <article className={'research-message ' + message.role} key={index}>
            <strong>{message.role === 'user' ? t('أنت', 'You') : t('تفسير مولّد', 'AI interpretation')}</strong>
            {message.text ? <div dir="auto"><ReactMarkdown skipHtml remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[[rehypeKatex, { trust: false, maxExpand: 300, maxSize: 12 }]]}
              components={{ a: ({ children }) => <span>{children}</span>, img: () => null }}>{message.text}</ReactMarkdown></div>
              : <p>{message.state === 'streaming' ? t('جارٍ انتظار النص…', 'Waiting for text…') : '—'}</p>}
            {['cancelled', 'partial', 'failed'].includes(message.state) && <small>{t('إجابة غير مكتملة', 'Incomplete answer')}</small>}
            {message.usage?.citations?.references.filter(ref => message.usage?.citations?.audit.cited.includes(ref.id)).map(ref =>
              <a className="citation-link" key={ref.id} href={exactDOI(ref.doi)} rel="noreferrer">[{ref.id}] {ref.doi}</a>)}
            {Boolean(message.usage?.citations?.audit.unknown.length) && <small className="citation-warning">{t('معرّفات غير مطابقة للمصادر المرفقة.', 'Some reference identifiers did not match the supplied metadata.')}</small>}
          </article>)}<div ref={end} /></div> : <div className="suggestion-list">
            {[t('كيف أقارن تقديرات إنتاج الطاقة الشمسية؟', 'How should I compare solar yield estimates?'), t('ما أثر معامل القدرة على نتائج التوربين؟', 'How does the power coefficient affect turbine output?')].map(s =>
              <button key={s} className="button quiet" onClick={() => setPrompt(s)}>{s}</button>)}
          </div>}
          <form data-tour="research-composer" className="research-composer" onSubmit={send}>
            <textarea aria-label={t('السؤال الهندسي', 'Engineering question')} placeholder={t('اكتب سؤالاً هندسياً أو أضف نتائج تجربة…', 'Ask an engineering question or add simulation results…')} value={prompt} maxLength={10000} onChange={e => setPrompt(e.target.value)} />
            {cap.formats.length > 0 && <label className="attachment-picker"><FileUp size={17} /><span>{t('أرفق مستنداً', 'Attach evidence')}</span>
              <input key={file ? 'attached' : 'empty'} type="file" accept={cap.formats.join(',')} onChange={e => setFile(e.target.files?.[0])} /></label>}
            {(file || scenario) && <motion.div className="evidence-ticket" initial={{ opacity: 0, y: 9 }} animate={{ opacity: 1, y: 0 }}>
              {file && <button type="button" className="button quiet" onClick={() => setFile(undefined)}><FileUp size={16} />{file.name}<X size={16} /></button>}
              {scenario && <button type="button" className="button quiet" onClick={() => setScenario(undefined)}><FlaskConical size={16} />
                {'atlas' in scenario ? t('تحليل أطلس الطاقة', 'Energy Atlas analysis') : t('سيناريو توزيع الطاقة', 'Energy dispatch scenario')}<X size={16} /></button>}
            </motion.div>}
            {status && <p className="message" role="status">{status}</p>}
            {cap.enabled && !cap.mock && !selected && <p>{t('ستُحفظ محادثتك تلقائياً عند إرسال أول سؤال.', 'Your first question automatically starts a saved conversation.')}</p>}
            <div className="button-row">
              <button className="button primary" disabled={!cap.enabled || checkingCap || busy || !prompt.trim()} aria-busy={busy}><Send size={17} />{t('أرسل السؤال', 'Send question')}</button>
              {controller.current && <button type="button" className="button quiet" onClick={() => controller.current?.abort()}><Square size={14} />{t('أوقف البث', 'Stop streaming')}</button>}
            </div>
          </form>
        </section>
        {compared.length > 0 && <section className="panel">
          <h2>{t('مقارنة المراجع', 'Compare references')}</h2>
          <p>{t('تقتصر المقارنة على البيانات الببليوغرافية والملخصات المتاحة.', 'This comparison uses bibliographic metadata and available abstracts.')}</p>
          {compared.map(item => <article className="research-reference" key={item.doi}>
            <a href={exactDOI(item.doi)} rel="noreferrer">{item.title}</a><p>{item.journal} {item.year ?? ''} · {item.authors.join(', ')}</p>
            <p>{item.abstract ?? t('لا يوجد ملخص مودع.', 'No deposited abstract.')}</p>
            <button className="button quiet" onClick={() => setCompared(prev => prev.filter(p => p.doi !== item.doi))}>{t('أزل من المقارنة', 'Remove from comparison')}</button>
          </article>)}
        </section>}
        {selected && <section className="panel">
          <h2>{t('الملاحظات والمحفوظات', 'Notes and bookmarks')}</h2>
          <textarea aria-label={t('ملاحظات المحادثة', 'Conversation notes')} value={note} maxLength={8000} onChange={e => setNote(e.target.value)} />
          <button className="button quiet" onClick={() => void saveNote()}>{t('احفظ الملاحظات', 'Save notes')}</button>
          {noteStatus && <p role="status">{noteStatus}</p>}
          {selected.references.map(ref => <div className="research-reference" key={ref.doi}><a href={exactDOI(ref.doi)} rel="noreferrer">{ref.metadata.title}</a></div>)}
          {selected.documents.length > 0 && <><h3>{t('بيانات المرفقات', 'Attachment metadata')}</h3>{selected.documents.map((doc, i) => <p key={i} dir="auto">{doc.name} · {doc.mime} · {doc.bytes} B</p>)}</>}
        </section>}
      </div>
    </div>
  </>;
}
