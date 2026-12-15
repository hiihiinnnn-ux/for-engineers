'use client';

import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { ArrowRight, FastForward } from 'lucide-react';
import { Brand } from './brand';
import { tr, type Language } from './copy';
import { SceneGuard, supportsWebGL } from './graphics';
import { ModelVisual } from './model-visuals';

const Scene = lazy(() => import('./intro-scene'));
const starts = [0, 4, 9, 13, 16];
const captions = [
  ['نبض البداية', 'THE AWAKENING'],
  ['طاقة تغيّر العالم', 'POWER THE WORLD'],
  ['الذكاء الهندسي', 'ENGINEERING INTELLIGENCE'],
] as const;

export function Intro({ mode, language, name, onFinish }: { mode: 'full' | 'short'; language: Language; name?: string | null; onFinish: () => void }) {
  const reduced = useReducedMotion();
  const [webgl, setWebgl] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const time = useRef(0);
  const skip = useRef<HTMLButtonElement>(null);
  const short = mode === 'short';
  const act = reduced || short ? 4 : starts.filter(start => elapsed >= start).length - 1;
  const t = (ar: string, en: string) => tr(language, [ar, en]);

  useEffect(() => {
    skip.current?.focus();
    if (!short && !reduced) setWebgl(supportsWebGL());
    const onVisibility = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    onVisibility();
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [short, reduced]);

  useEffect(() => {
    if (hidden || reduced || leaving) return;
    let frame = 0, previous = performance.now();
    let shown = Math.floor(time.current * 10);
    const tick = (now: number) => {
      time.current = Math.min(short ? 0.85 : 18, time.current + Math.max(0, now - previous) / 1000);
      previous = now;
      const tenth = Math.floor(time.current * 10);
      if (shown !== tenth) { setElapsed(time.current); shown = tenth; }
      if (time.current >= (short ? 0.85 : 18)) {
        if (short) setLeaving(true);
      } else frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [hidden, leaving, reduced, short]);

  useEffect(() => {
    if (!leaving) return;
    if (reduced) { onFinish(); return; }
    const timer = setTimeout(onFinish, 460);
    return () => clearTimeout(timer);
  }, [leaving, onFinish, reduced]);

  return <motion.section className={'intro portrait-intro act-' + (act + 1)} role="dialog" aria-modal="true" aria-label={t('مقدمة For Engineers', 'For Engineers introduction')}
    data-act={act + 1} data-elapsed={elapsed.toFixed(1)} data-renderer={webgl ? 'webgl' : 'fallback'} data-paused={hidden} data-leaving={leaving}
    animate={{ opacity: leaving ? 0 : 1 }} transition={{ duration: reduced ? 0 : 0.45 }}
    onKeyDown={event => {
      if (event.key === 'Escape') setLeaving(true);
      if (event.key !== 'Tab') return;
      const buttons = [...event.currentTarget.querySelectorAll('button')];
      if (document.activeElement === (event.shiftKey ? buttons[0] : buttons.at(-1))) {
        event.preventDefault(); (event.shiftKey ? buttons.at(-1) : buttons[0])?.focus();
      }
    }}>
    <div className="intro-field" aria-hidden="true"><div className="intro-photo" /><div className="intro-perspective" />
      <div className="intro-horizon" /><div className="intro-bloom" />
      <div className="intro-stars">{Array.from({ length: 42 }, (_, i) => <i key={i} style={{ left: (i * 31.17 % 100) + '%', top: (i * 17.83 % 89) + '%', animationDelay: -(i * 0.37 % 5) + 's' }} />)}</div>
      {!webgl && <div className="intro-diagrams"><ModelVisual className="intro-solar" kind="solar" /><ModelVisual className="intro-wind" kind="wind" /><ModelVisual className="intro-network" kind="grid" /></div>}
      {webgl && <SceneGuard onFailure={() => setWebgl(false)}><Suspense fallback={null}><Scene time={time} paused={hidden || leaving || elapsed >= 18} onLoss={() => setWebgl(false)} /></Suspense></SceneGuard>}
      <div className="intro-vignette" />
    </div>
    <header className="intro-top"><Brand /><button ref={skip} className="button glass" onClick={() => setLeaving(true)}>{t('تخطَّ المقدمة', 'Skip Intro')}<FastForward size={16} /></button></header>
    {act === 2 && <div className="intro-equations" aria-hidden="true" dir="ltr"><span>P = ½ ρAv³Cₚ</span><span>E = P × t</span><span>∑Pᵢ = 0</span><span>Q̇ = kAΔT/L</span></div>}
    <AnimatePresence mode="wait">
      <motion.div className="intro-copy" key={act < 3 ? act : 'identity'} initial={reduced ? false : { opacity: 0, y: 28, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -16 }} transition={{ duration: reduced ? 0 : 0.55 }}>
        {act < 3 ? <h1>{tr(language, captions[act])}</h1>
          : <><div className="intro-emblem"><i /><i /><Brand compact /></div><h1 dir={language === 'ar' ? 'rtl' : 'ltr'}>{t('هندِسها', 'FOR ENGINEERS')}<span>.</span></h1><p dir="ltr">ENGINEERING BEYOND LIMITS.</p>
            {name && <p className="intro-greeting">{t('أهلاً، ' + name, 'Welcome, ' + name)}</p>}
            {act === 4 && <motion.button className="button primary enter-button" onClick={() => setLeaving(true)} initial={{ opacity: 0 }} animate={{ opacity: 1 }}>{t('ادخل مساحة العمل', 'Enter Workspace')}<ArrowRight size={18} /></motion.button>}</>}
      </motion.div>
    </AnimatePresence>
    {!short && !reduced && <div className="intro-timeline" aria-hidden="true">{starts.map((start, i) => <span key={start} className={i <= act ? 'on' : ''} />)}</div>}
  </motion.section>;
}
