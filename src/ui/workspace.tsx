'use client';

import dynamic from 'next/dynamic';
import { AnimatePresence, motion, MotionConfig, useReducedMotion } from 'motion/react';
import { ArrowLeft, ArrowRight, CircleHelp, FlaskConical, Globe2, Grip, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Brand } from './brand';
import { json, type Identity, type WorkspaceData } from './api';
import { labViews, navGroups, stations, tr, type Language, type View } from './copy';
import { CommandCenter } from './command-center';
import { Intro } from './intro';
import { EngineeringLab } from './labs';
import { Projects, Results } from './workspace-tools';
import type { AtlasHandoff } from '@/engineering/atlas';
import type { DispatchSettings } from '@/engineering/dispatch';
import type { GridDesign } from '@/engineering/grid';
import { GuidedTour, TourWelcome, onboardingKey, rememberTour } from './tour/guided-tour';

export type ResearchHandoff = string | { design: GridDesign; settings: DispatchSettings } | { atlas: AtlasHandoff };
const Grid = dynamic(() => import('./grid').then(mod => mod.Grid), { ssr: false, loading: Loading });
const Research = dynamic(() => import('./research').then(mod => mod.Research), { ssr: false, loading: Loading });
const EnergyAtlas = dynamic(() => import('./energy-atlas').then(mod => mod.EnergyAtlas), { ssr: false, loading: Loading });
const empty: WorkspaceData = { projects: [], runs: [] };

function Loading() {
  return <div className="workspace-loading" role="status" aria-label="Loading workspace"><span /></div>;
}

function safeView(value?: string | null): View {
  return value && Object.hasOwn(stations, value) ? value as View : 'home';
}

function NavigationSheet({ group, language, view, onClose, navigate }: {
  group: 'labs' | 'all'; language: Language; view: View; onClose: () => void; navigate: (value: View) => void;
}) {
  const sheet = useRef<HTMLElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const t = (ar: string, en: string) => tr(language, [ar, en]);
  const title = group === 'labs' ? t('المختبرات', 'Laboratories') : t('وجهات العمل', 'Workspace destinations');
  useEffect(() => { close.current?.focus(); }, []);
  const groups = group === 'labs' ? navGroups.slice(1, 2) : [...navGroups, { label: null, views: ['settings'] as const }];

  return <motion.div className="sheet-layer" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
    <div className="sheet-scrim" aria-hidden="true" onClick={onClose} />
    <motion.section ref={sheet} className="nav-sheet" id="workspace-navigation" role="dialog" aria-modal="true" aria-label={title}
      initial={{ y: 36 }} animate={{ y: 0 }} exit={{ y: 28 }} transition={{ duration: .22 }}
      onKeyDown={event => {
        if (event.key === 'Escape') { event.preventDefault(); onClose(); }
        if (event.key !== 'Tab') return;
        const buttons = [...(sheet.current?.querySelectorAll('button') ?? [])];
        const edge = event.shiftKey ? buttons[0] : buttons.at(-1);
        if (document.activeElement === edge) { event.preventDefault(); (event.shiftKey ? buttons.at(-1) : buttons[0])?.focus(); }
      }}>
      <div className="sheet-grip" aria-hidden="true" />
      <header><h2>{title}</h2><button ref={close} className="icon-button" aria-label={t('أغلق القائمة', 'Close navigation')} onClick={onClose}><X size={21} /></button></header>
      {groups.map((links, index) => <div className="sheet-group" key={index}>
        {links.label && group === 'all' && <h3>{tr(language, links.label)}</h3>}
        {links.views.map(key => {
          const { icon: Icon, name } = stations[key];
          return <button key={key} className="sheet-link" aria-current={view === key ? 'page' : undefined} onClick={() => navigate(key)}>
            <Icon size={20} /><span>{tr(language, name)}</span>{language === 'ar' ? <ArrowLeft size={16} /> : <ArrowRight size={16} />}
          </button>;
        })}
      </div>)}
    </motion.section>
  </motion.div>;
}

export function Workspace({ initial, initialLanguage, launchFailed }: { initial?: string; initialLanguage: Language; launchFailed: boolean }) {
  const reduced = useReducedMotion();
  const [language, setLanguage] = useState<Language>(initialLanguage);
  const [view, setView] = useState<View>(safeView(initial));
  const [intro, setIntro] = useState<'full' | 'short' | null>(null);
  const [identity, setIdentity] = useState<Identity>();
  const [data, setData] = useState<WorkspaceData>(empty);
  const [sheet, setSheet] = useState<'labs' | 'all' | null>(null);
  const [welcome, setWelcome] = useState(false);
  const [tour, setTour] = useState(false);
  const [tourView, setTourView] = useState<View>('home');
  const returnPosition = useRef({ scroll:0, focus:null as HTMLElement | null });
  const choseOnboarding = useRef(false);
  const [handoff, setHandoff] = useState<ResearchHandoff | null>(null);
  const [error, setError] = useState(false);
  const [dismissLaunch, setDismissLaunch] = useState(false);
  const sheetTrigger = useRef<HTMLElement>(null);
  const main = useRef<HTMLElement>(null);
  const movingFocus = useRef(false);
  const t = (ar: string, en: string) => tr(language, [ar, en]);
  const rtl = language === 'ar';

  useEffect(() => {
    try {
      const stored = localStorage.getItem('fe-language');
      if ((stored === 'ar' || stored === 'en') && stored !== initialLanguage) {
        setLanguage(stored);
        rememberLanguage(stored);
      }
      // Every new opening of the home screen starts the original cinematic.
      // A previous visit must not silently downgrade the entrance to 850ms.
      if (!launchFailed && safeView(initial) === 'home') setIntro('full');
    } catch {
      if (!launchFailed && safeView(initial) === 'home') setIntro('full');
    }
    const onBack = () => {
      setSheet(null);
      setView(safeView(new URL(location.href).searchParams.get('view')));
      window.scrollTo(0, 0);
    };
    window.addEventListener('popstate', onBack);
    return () => window.removeEventListener('popstate', onBack);
  }, [initial, initialLanguage, launchFailed]);

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = rtl ? 'rtl' : 'ltr';
  }, [language, rtl]);

  async function refresh() {
    setError(false);
    try {
      const session = await json<Identity>('/api/session');
      setIdentity(session);
      if (session.authenticated) {
        const workspace = await json<WorkspaceData>('/api/workspace');
        setData(workspace);
        // The server controls the fixed public widget; no user content is sent.
        void json('/api/widgets/bootstrap', {}).catch(() => {});
        try {
          if (!localStorage.getItem('fe-language') && workspace.preference?.language) {
            setLanguage(workspace.preference.language);
            rememberLanguage(workspace.preference.language);
          }
        } catch { /* Browser storage may be unavailable. */ }
      }
    } catch { setError(true); }
  }
  useEffect(() => { void refresh(); }, []);

  useEffect(() => {
    if (!identity || launchFailed || safeView(initial) === 'home' || choseOnboarding.current) return;
    try { if (localStorage.getItem(onboardingKey)) return; } catch { /* Invite without storage. */ }
    setWelcome(true);
  }, [identity, initial, launchFailed]);

  function closeSheet(restore = true) {
    setSheet(null);
    if (restore) requestAnimationFrame(() => sheetTrigger.current?.focus({ preventScroll: true }));
  }

  function navigate(value: View) {
    if (view !== value) {
      const url = new URL(location.href);
      if (value === 'home') url.searchParams.delete('view');
      else url.searchParams.set('view', value);
      history.pushState(null, '', url);
      movingFocus.current = true;
      window.scrollTo(0, 0);
      setView(value);
      closeSheet(false);
    } else closeSheet();
  }

  function chooseLanguage(value: Language) {
    setLanguage(value);
    rememberLanguage(value);
    if (identity?.authenticated) void json('/api/workspace', { action: 'preference', language: value }).catch(() => setError(true));
  }

  async function localSession() {
    try { await json('/api/session/local', {}); await refresh(); } catch { setError(true); }
  }

  function finishIntro() {
    setIntro(null);
    let invite = !choseOnboarding.current;
    try { invite = invite && !localStorage.getItem(onboardingKey); } catch { /* Invite without storage. */ }
    setWelcome(invite);
    if (!invite) requestAnimationFrame(() => main.current?.focus({ preventScroll: true }));
  }

  function startTour() {
    returnPosition.current = { scroll:window.scrollY, focus:document.activeElement instanceof HTMLElement ? document.activeElement : null };
    setWelcome(false); setSheet(null); setTourView('home'); setTour(true);
  }

  function finishTour(outcome: 'completed' | 'skipped') {
    choseOnboarding.current = true;
    rememberTour(outcome); setTour(false);
    requestAnimationFrame(() => {
      window.scrollTo({top:returnPosition.current.scroll,behavior:'instant'});
      const focus=returnPosition.current.focus;
      (focus?.isConnected ? focus : main.current)?.focus({preventScroll:true});
    });
  }

  const showTourView = useCallback((destination: View) => setTourView(destination), []);
  function dismissWelcome() {
    choseOnboarding.current = true; rememberTour('skipped'); setWelcome(false);
    requestAnimationFrame(() => main.current?.focus({preventScroll:true}));
  }

  function openSheet(event: React.MouseEvent<HTMLElement>, group: 'labs' | 'all') {
    sheetTrigger.current = event.currentTarget;
    setSheet(group);
  }
  function askResearch(payload: ResearchHandoff) {
    setHandoff(payload);
    navigate('research');
  }

  const visibleView = tour ? tourView : view;
  const tabs: { id: 'home' | 'labs' | 'research' | 'projects' | 'all'; label: string; icon: typeof Grip; active?: boolean }[] = [
    { id: 'home', label: t('الرئيسية', 'Home'), icon: stations.home.icon, active: visibleView === 'home' },
    { id: 'labs', label: t('المختبرات', 'Labs'), icon: FlaskConical, active: labViews.some(lab => lab === visibleView) },
    { id: 'research', label: t('الأبحاث', 'Research'), icon: stations.research.icon, active: visibleView === 'research' },
    { id: 'projects', label: t('مشاريعي', 'Projects'), icon: stations.projects.icon, active: visibleView === 'projects' },
    { id: 'all', label: t('المزيد', 'More'), icon: Grip, active: visibleView === 'settings' || visibleView === 'results' },
  ];
  function renderScreen(destination: View, practice = false): ReactNode {
  const props = { language, data, identity, refresh: practice ? async () => {} : refresh };
  const researchAction = practice ? () => {} : askResearch;
  const navigateAction = practice ? showTourView : navigate;
  let screen: ReactNode;
  switch (destination) {
    case 'home': screen = <CommandCenter language={language} identity={identity} projects={data.projects} navigate={navigateAction} />; break;
    case 'solar': case 'wind': case 'battery': case 'thermal':
      screen = <EngineeringLab {...props} lab={destination} onResearch={researchAction} />; break;
    case 'grid': screen = <Grid {...props} onResearch={researchAction} />; break;
    case 'atlas': screen = <EnergyAtlas language={language} onResearch={input => researchAction({ atlas: input })} />; break;
    case 'research': screen = <Research {...props} handoff={practice ? null : handoff} consumeHandoff={() => { if (!practice) setHandoff(null); }} />; break;
    case 'projects': screen = <Projects {...props} localSession={localSession} />; break;
    case 'results': screen = <Results {...props} onResearch={researchAction} />; break;
    case 'settings': screen = <>
      <h1 className="page-title">{t('الإعدادات', 'Settings')}</h1>
      <section className="panel settings-panel" data-tour="settings-tour">
        <h2>{t('لغة الواجهة', 'Interface language')}</h2>
        <div className="button-row"><button className={'button ' + (rtl ? 'primary' : 'quiet')} aria-pressed={rtl} onClick={() => chooseLanguage('ar')}>العربية</button><button className={'button ' + (!rtl ? 'primary' : 'quiet')} aria-pressed={!rtl} onClick={() => chooseLanguage('en')}>English</button></div>
        <h2>{t('المقدمة السينمائية', 'Cinematic introduction')}</h2>
        <button className="button quiet" onClick={() => setIntro('full')}>{t('أعد عرض المقدمة', 'Replay Intro')}</button>
        <h2>{t('الجولة الهندسية', 'Engineering tour')}</h2>
        <button className="button primary" onClick={startTour}>{t('أعد الجولة الهندسية', 'Replay Guided Tour')}</button>
        <h2>{t('الجلسة', 'Session')}</h2>
        <p>{identity?.name ?? t('تعمل حالياً بوضع الضيف.', 'You are browsing as a guest.')}</p>
        {identity?.localAllowed && !identity.authenticated && <button className="button primary" onClick={localSession}>{t('ابدأ جلسة تطوير محلية', 'Start local development session')}</button>}
      </section>
    </>; break;
  }
  return screen;
  }

  return <MotionConfig reducedMotion="user">
    <div className="app-frame" inert={Boolean(intro || sheet || welcome)}>
      <a className="skip-content" href="#workspace-main">{t('انتقل إلى المحتوى', 'Skip to content')}</a>
      <header className="app-top" inert={tour}>
        <button className="app-brand" onClick={() => navigate('home')} aria-label={t('العودة إلى مركز القيادة', 'Back to Command Center')}>
          <Brand compact /><span className={rtl ? 'wordmark arabic' : 'wordmark'}>{rtl ? 'هندِسها' : 'FOR ENGINEERS'}<b>.</b></span>
        </button>
        <div className="top-actions">
          <button className="icon-button app-help" aria-label={t('دليل الاستخدام', 'Workspace guide')} aria-haspopup="dialog" onClick={startTour}><CircleHelp size={17} /></button>
          <button className="icon-button app-language" onClick={() => chooseLanguage(rtl ? 'en' : 'ar')} aria-label={rtl ? 'English' : 'العربية'}><Globe2 size={16} /><span>{rtl ? 'EN' : 'ع'}</span></button>
          <button className="identity" onClick={() => navigate('settings')} aria-label={t('الجلسة والإعدادات', 'Session and settings')}><span className="avatar">{identity?.authenticated && identity.name ? [...identity.name][0].toUpperCase() : rtl ? 'هـ' : 'F'}</span></button>
        </div>
      </header>
      <main ref={main} className={'workspace screen-' + visibleView} id="workspace-main" tabIndex={-1}>
        {launchFailed && !dismissLaunch && <div className="notice" role="status">{t('تعذر بدء الجلسة. افتح مساحة العمل مجدداً من التطبيق المضيف.', 'Could not start the session. Reopen the workspace from the host app.')}<button className="icon-button" onClick={() => setDismissLaunch(true)} aria-label={t('إغلاق', 'Close')}><X size={16} /></button></div>}
        {error && <div className="notice" role="status">{t('تعذر الاتصال بخدمة مساحة العمل.', 'The workspace service is unavailable.')}<button className="button quiet" onClick={refresh}>{t('أعد المحاولة', 'Retry')}</button></div>}
        <div hidden={tour} inert={tour}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={view} className="screen-content" initial={reduced ? false : { opacity: 0, y: 13 }} animate={{ opacity: 1, y: 0 }} exit={reduced ? { opacity:1 } : { opacity: 0, y: -7 }}
            onAnimationComplete={() => {
              if (movingFocus.current && !sheet && !welcome && !tour) { main.current?.focus({ preventScroll: true }); movingFocus.current = false; }
            }} transition={{ duration: reduced ? 0 : 0.19 }}>
            {renderScreen(view)}
          </motion.div>
        </AnimatePresence>
        </div>
        {tour && <div data-tour-surface="practice">
          {reduced ? <div key={tourView} data-tour-view={tourView}>{renderScreen(tourView,true)}</div> :
          <AnimatePresence mode="wait" initial={false}><motion.div key={tourView} data-tour-view={tourView} initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} exit={{opacity:0}} transition={{duration:.15}}>
            {renderScreen(tourView,true)}
          </motion.div></AnimatePresence>}
        </div>}
      </main>
      <nav className="app-dock" inert={tour} aria-label={t('تنقل سريع', 'Quick navigation')}>
        {tabs.map(({ id, label, icon: Icon, active }) => <button key={id}
          aria-current={active ? 'page' : undefined}
          aria-haspopup={id === 'labs' || id === 'all' ? 'dialog' : undefined}
          aria-expanded={id === 'labs' || id === 'all' ? sheet === id : undefined}
          onClick={event => id === 'labs' || id === 'all' ? openSheet(event, id) : navigate(id)}>
          <span className="dock-icon">{active && <motion.i layoutId="dock-highlight" />}<Icon size={20} strokeWidth={1.8} /></span><span>{label}</span>
        </button>)}
      </nav>
    </div>
    <AnimatePresence>{sheet && <NavigationSheet group={sheet} language={language} view={view} navigate={navigate} onClose={closeSheet} />}</AnimatePresence>
    {intro && <Intro mode={intro} language={language} name={identity?.authenticated ? identity.name : null} onFinish={finishIntro} />}
    <AnimatePresence>{welcome && !intro && <TourWelcome language={language} start={startTour} dismiss={dismissWelcome} />}</AnimatePresence>
    {tour && <GuidedTour language={language} onNavigate={showTourView} onFinish={finishTour} />}
  </MotionConfig>;
}

function rememberLanguage(language: Language) {
  const secure = location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = 'fe_language=' + language + '; Max-Age=31536000; Path=/; SameSite=Lax' + secure;
  try { localStorage.setItem('fe-language', language); } catch { /* The cookie remains available. */ }
}
