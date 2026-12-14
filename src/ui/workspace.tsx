'use client';

import dynamic from 'next/dynamic';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import { ArrowDownLeft, ArrowUpRight, Atom, ChevronDown, ChevronLeft, ChevronRight, CircleHelp, FolderOpen, Globe2, Menu, Plus, RadioTower, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Brand } from './brand';
import { json, type Identity, type WorkspaceData } from './api';
import { labViews, mobileNav, navGroups, stations, tr, type Language, type View } from './copy';
import { EngineeringLab } from './labs';
import { DataView, Projects, Results } from './workspace-tools';

const Intro = dynamic(() => import('./intro').then(mod => mod.Intro), { ssr: false });
const Grid = dynamic(() => import('./grid').then(mod => mod.Grid), { ssr: false });
const Research = dynamic(() => import('./research').then(mod => mod.Research), { ssr: false });
const empty: WorkspaceData = { projects: [], runs: [] };

function safeView(value?: string | null): View {
  return value && Object.hasOwn(stations, value) ? value as View : 'home';
}

export function Workspace({ initial, launchFailed }: { initial?: string; launchFailed: boolean }) {
  const [language, setLanguage] = useState<Language>('ar');
  const [view, setView] = useState<View>(safeView(initial));
  const [intro, setIntro] = useState<'full' | 'short' | null>(null);
  const [identity, setIdentity] = useState<Identity>();
  const [data, setData] = useState<WorkspaceData>(empty);
  const [drawer, setDrawer] = useState(false);
  const [guide, setGuide] = useState(false);
  const [handoff, setHandoff] = useState('');
  const [error, setError] = useState(false);
  const [dismissLaunch, setDismissLaunch] = useState(false);
  const sidebar = useRef<HTMLElement>(null);
  const drawerTrigger = useRef<HTMLElement | null>(null);
  const t = (ar: string, en: string) => tr(language, [ar, en]);
  const rtl = language === 'ar';
  const Arrow = rtl ? ArrowDownLeft : ArrowUpRight;
  const Chevron = rtl ? ChevronLeft : ChevronRight;

  useEffect(() => {
    try {
      if (localStorage.getItem('fe-language') === 'en') setLanguage('en');
      const seen = localStorage.getItem('fe-intro');
      if (!launchFailed && safeView(initial) === 'home') setIntro(seen ? 'short' : 'full');
    } catch {
      if (!launchFailed && safeView(initial) === 'home') setIntro('full');
    }
    const onBack = () => setView(safeView(new URL(location.href).searchParams.get('view')));
    window.addEventListener('popstate', onBack);
    return () => window.removeEventListener('popstate', onBack);
  }, [initial, launchFailed]);

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = rtl ? 'rtl' : 'ltr';
  }, [language, rtl]);

  useEffect(() => {
    if (!drawer) return;
    const focusable = () => [...(sidebar.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? [])];
    focusable()[0]?.focus();
    const keydown = (event: KeyboardEvent) => {
      const buttons = focusable();
      if (event.key === 'Escape') {
        event.preventDefault();
        setDrawer(false);
      }
      if (event.key !== 'Tab' || !buttons.length) return;
      const current = document.activeElement;
      const first = buttons[0], last = buttons[buttons.length - 1];
      if (event.shiftKey ? current === first : current === last) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    };
    window.addEventListener('keydown', keydown);
    return () => {
      window.removeEventListener('keydown', keydown);
      drawerTrigger.current?.focus({ preventScroll: true });
    };
  }, [drawer]);

  async function refresh() {
    setError(false);
    try {
      const session = await json<Identity>('/api/session');
      setIdentity(session);
      if (session.authenticated) {
        const workspace = await json<WorkspaceData>('/api/workspace');
        setData(workspace);
        try {
          if (!localStorage.getItem('fe-language') && workspace.preference?.language) setLanguage(workspace.preference.language);
        } catch { /* Browser storage may be unavailable. */ }
      }
    } catch {
      setError(true);
    }
  }
  useEffect(() => { void refresh(); }, []);

  function navigate(value: View) {
    if (view !== value) {
      const url = new URL(location.href);
      if (value === 'home') url.searchParams.delete('view');
      else url.searchParams.set('view', value);
      history.pushState(null, '', url);
      window.scrollTo(0, 0);
    }
    setView(value);
    setDrawer(false);
  }

  function chooseLanguage(value: Language) {
    setLanguage(value);
    try { localStorage.setItem('fe-language', value); } catch { /* Keep the in-memory choice. */ }
    if (identity?.authenticated) void json('/api/workspace', { action: 'preference', language: value }).catch(() => setError(true));
  }

  async function localSession() {
    try {
      await json('/api/session/local', {});
      await refresh();
    } catch {
      setError(true);
    }
  }

  function finishIntro() {
    setIntro(null);
    try { localStorage.setItem('fe-intro', '1'); } catch { /* Optional storage. */ }
  }

  const props = { language, data, identity, refresh };
  return <MotionConfig reducedMotion="user">
    <div className="shell" inert={Boolean(intro)}>
      <a className="skip-content" href="#workspace-main">{t('انتقل إلى المحتوى', 'Skip to content')}</a>
      {drawer && <button className="drawer-shade" aria-label={t('أغلق القائمة', 'Close navigation')} onClick={() => setDrawer(false)} />}
      <aside ref={sidebar} id="workspace-navigation" className={'sidebar' + (drawer ? ' sidebar-open' : '')} aria-label={t('التنقل في مساحة العمل', 'Workspace navigation')}>
        <button className="brand-button" aria-label={t('العودة إلى مركز القيادة', 'Back to Command Center')} onClick={() => navigate('home')}><Brand /></button>
        <nav>
          {navGroups.map(group => <div className="nav-group" key={group.label[1]}>
            <div className="nav-caption">{tr(language, group.label)}</div>
            {group.views.map(key => {
              const { icon: Icon, name } = stations[key];
              return <button key={key} className={'nav-link' + (view === key ? ' active' : '')} aria-current={view === key ? 'page' : undefined} onClick={() => navigate(key)}>
                {view === key && <motion.span className="nav-active" layoutId="nav-highlight" />}
                <Icon size={17} /><span>{tr(language, name)}</span>{view === key && <Chevron size={14} className="nav-chevron" />}
              </button>;
            })}
          </div>)}
        </nav>
        <div className="sidebar-bottom">
          <button className={'nav-link' + (view === 'settings' ? ' active' : '')} onClick={() => navigate('settings')}><stations.settings.icon size={17} />{t('الإعدادات', 'Settings')}</button>
          <div className="edition"><span className="edition-light" />{t('إصدار تأسيسي', 'FOUNDATION RELEASE')}<span dir="ltr">v0.1</span></div>
        </div>
      </aside>
      <div className="surface">
        <header className="topbar">
          <button className="icon-button mobile-menu" aria-label={t('افتح القائمة', 'Open navigation')} aria-expanded={drawer} aria-controls="workspace-navigation" onClick={event => { drawerTrigger.current = event.currentTarget; setDrawer(!drawer); }}>{drawer ? <X size={21} /> : <Menu size={21} />}</button>
          <div className="breadcrumb"><span>{t('مساحة العمل', 'Workspace')}</span><Chevron size={13} /><strong>{tr(language, stations[view].name)}</strong></div>
          <div className="top-actions">
            <button className="button quiet language-button" onClick={() => chooseLanguage(rtl ? 'en' : 'ar')}><Globe2 size={15} /><span>{rtl ? 'EN' : 'عربي'}</span></button>
            <button className="icon-button guide-button" aria-label={t('دليل الاستخدام', 'Workspace guide')} aria-expanded={guide} onClick={() => setGuide(!guide)}><CircleHelp size={18} /></button>
            <button className="identity" onClick={() => navigate('settings')} aria-label={t('الجلسة والإعدادات', 'Session and settings')}><span className="avatar">{identity?.name?.trim().slice(0, 1).toUpperCase() ?? 'F'}</span><span>{identity?.name ?? t('وضع الضيف', 'Guest workspace')}</span><ChevronDown size={13} /></button>
          </div>
        </header>
        <main className="workspace" id="workspace-main">
          {guide && <div className="notice" role="status"><CircleHelp size={18} />{t('ابدأ من مختبر، عدّل الافتراضات، ثم احفظ التجربة في مشروع عند توفر جلسة.', 'Open a lab, adjust the assumptions, then save the run to a project when signed in.')}<button className="icon-button" onClick={() => setGuide(false)} aria-label={t('إغلاق', 'Close')}><X size={16} /></button></div>}
          {launchFailed && !dismissLaunch && <div className="notice" role="status">{t('تعذر بدء الجلسة. افتح مساحة العمل مجدداً من التطبيق المضيف.', 'Could not start the session. Reopen the workspace from the host app.')}<button className="icon-button" onClick={() => setDismissLaunch(true)} aria-label={t('إغلاق', 'Close')}><X size={16} /></button></div>}
          {error && <div className="notice" role="status">{t('تعذر الاتصال بخدمة مساحة العمل.', 'The workspace service is unavailable.')}<button className="button quiet" onClick={refresh}>{t('أعد المحاولة', 'Retry')}</button></div>}
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={view} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.15 }}>
              {view === 'home' && <>
                <section className="command-hero">
                  <div className="hero-grid" aria-hidden="true" />
                  <div className="hero-inner">
                    <div className="hero-kicker"><RadioTower size={16} />{t('مركز القيادة الهندسية', 'ENGINEERING COMMAND CENTER')}</div>
                    <h1>{t('هندسة تتجاوز', 'Engineering')}<br /><em>{t('الحدود.', 'Beyond Limits.')}</em></h1>
                    <p>{t('صمّم وحاكِ أنظمة الطاقة المتجددة واستكشف الأبحاث العلمية في مساحة هندسية واحدة.', 'Design and simulate renewable energy systems, and explore scientific research in one engineering workspace.')}</p>
                    <div className="hero-actions">
                      <button className="button primary" onClick={() => navigate('solar')}>{t('ابدأ المحاكاة', 'Start a simulation')}<Arrow size={17} /></button>
                      <button className="button glass" onClick={() => navigate('research')}><Atom size={17} />{t('استوديو الأبحاث', 'Research Studio')}</button>
                    </div>
                  </div>
                  <div className="hero-coordinates" aria-hidden="true"><span /><span /><span /></div>
                </section>
                <div className="section-heading"><div><h2>{t('المختبرات الهندسية', 'Engineering Labs')}</h2><p>{t('اختر مختبراً لتعديل الفرضيات واختبار نتائجها.', 'Choose a lab to adjust assumptions and test the results.')}</p></div></div>
                <div className="lab-directory">
                  {labViews.map(key => {
                    const { icon: Icon, name, desc, tone } = stations[key];
                    return <button className={'directory-card tone-' + tone} key={key} onClick={() => navigate(key)}>
                      <div className="directory-top"><span className="station-icon"><Icon size={22} strokeWidth={1.65} /></span><Arrow size={17} className="tilt-arrow" /></div>
                      <strong>{tr(language, name)}</strong><span className="directory-description">{tr(language, desc)}</span>
                    </button>;
                  })}
                </div>
                <div className="section-heading recent-heading"><div><h2>{t('مشاريعي الهندسية', 'My Engineering Projects')}</h2></div><button className="button quiet" onClick={() => navigate('projects')}><Plus size={16} />{t('مشروع جديد', 'New project')}</button></div>
                <div className="home-projects">{data.projects.length ? data.projects.slice(0, 3).map(project => <button key={project.id} className="button quiet" onClick={() => navigate('projects')}><FolderOpen size={17} />{project.name}</button>) : <><FolderOpen size={19} /><p>{t('ستظهر مشاريعك المحفوظة هنا.', 'Your saved projects will appear here.')}</p></>}</div>
              </>}
              {(view === 'solar' || view === 'wind' || view === 'battery' || view === 'thermal') && <EngineeringLab {...props} lab={view} onResearch={text => { setHandoff(text); navigate('research'); }} />}
              {view === 'grid' && <Grid {...props} />}
              {view === 'atlas' && <DataView language={language} />}
              {view === 'research' && <Research {...props} handoff={handoff} consumeHandoff={() => setHandoff('')} />}
              {view === 'projects' && <Projects {...props} localSession={localSession} />}
              {view === 'results' && <Results {...props} onResearch={text => { setHandoff(text); navigate('research'); }} />}
              {view === 'settings' && <>
                <h1 className="page-title">{t('الإعدادات', 'Settings')}</h1>
                <section className="panel settings-panel">
                  <h2>{t('لغة الواجهة', 'Interface language')}</h2>
                  <div className="button-row"><button className={'button ' + (rtl ? 'primary' : 'quiet')} aria-pressed={rtl} onClick={() => chooseLanguage('ar')}>العربية</button><button className={'button ' + (!rtl ? 'primary' : 'quiet')} aria-pressed={!rtl} onClick={() => chooseLanguage('en')}>English</button></div>
                  <h2>{t('المقدمة السينمائية', 'Cinematic introduction')}</h2>
                  <button className="button quiet" onClick={() => setIntro('full')}>{t('أعد عرض المقدمة', 'Replay Intro')}</button>
                  <h2>{t('الجلسة', 'Session')}</h2>
                  <p>{identity?.name ?? t('تعمل حالياً بوضع الضيف.', 'You are browsing as a guest.')}</p>
                  {identity?.localAllowed && !identity.authenticated && <button className="button primary" onClick={localSession}>{t('ابدأ جلسة تطوير محلية', 'Start local development session')}</button>}
                </section>
              </>}
            </motion.div>
          </AnimatePresence>
        </main>
        <footer className="footer"><span>FOR ENGINEERS<span>.</span></span><span>{t('هندسة تتجاوز الحدود.', 'Engineering Beyond Limits.')}</span></footer>
      </div>
      <nav className="mobile-dock" aria-label={t('تنقل سريع', 'Quick navigation')}>
        {mobileNav.map(key => {
          const Icon = stations[key].icon;
          const label = { home: t('الرئيسية', 'Home'), solar: t('الشمسية', 'Solar'), research: t('الأبحاث', 'Research'), projects: t('المشاريع', 'Projects') }[key];
          return <button className={key === view ? 'active' : ''} key={key} onClick={() => navigate(key)} aria-current={key === view ? 'page' : undefined}><Icon size={18} />{label}</button>;
        })}
        <button onClick={event => { drawerTrigger.current = event.currentTarget; setDrawer(!drawer); }} aria-expanded={drawer} aria-controls="workspace-navigation"><Menu size={18} />{t('المزيد', 'More')}</button>
      </nav>
    </div>
    {intro && <Intro mode={intro} language={language} name={identity?.name} onFinish={finishIntro} />}
  </MotionConfig>;
}
