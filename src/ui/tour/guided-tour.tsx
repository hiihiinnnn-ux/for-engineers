'use client';

import { motion, useReducedMotion } from 'motion/react';
import { ArrowLeft, ArrowRight, Compass, X } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { tourSteps } from './steps';
import { tr, type Language, type View } from '../copy';

export const onboardingKey = 'fe-guided-tour-v1';
type Outcome = 'completed' | 'skipped';
export function rememberTour(outcome: Outcome) {
  try { localStorage.setItem(onboardingKey, outcome); } catch { /* Session memory still closes the invitation. */ }
}

export function TourWelcome({ language, start, dismiss }: { language: Language; start: () => void; dismiss: () => void }) {
  const focus = useRef<HTMLButtonElement>(null);
  const reduced = useReducedMotion();
  const t = (ar: string, en: string) => tr(language, [ar,en]);
  useEffect(() => { focus.current?.focus(); }, []);
  return <motion.div className="tour-welcome-shade" initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration:reduced?0:.2 }}>
    <motion.section className="tour-welcome" role="dialog" aria-modal="true" aria-labelledby="tour-welcome-title" aria-describedby="tour-welcome-description"
      initial={reduced ? false : { opacity: 0, y:24 }} animate={{ opacity: 1, y: 0 }} transition={{duration:reduced?0:.3}}
      onKeyDown={event => {
        if (event.key === 'Escape') dismiss();
        if (event.key === 'Tab') {
          const controls = [...event.currentTarget.querySelectorAll('button')];
          if (document.activeElement === (event.shiftKey ? controls[0] : controls.at(-1))) {
            event.preventDefault(); (event.shiftKey ? controls.at(-1) : controls[0])?.focus();
          }
        }
      }}>
      <div className="tour-constellation" aria-hidden="true"><Compass size={34} /><i /><i /></div>
      <h2 id="tour-welcome-title">{t('جاهز تكتشف عالمك الهندسي؟', 'Ready to discover your engineering world?')}</h2>
      <p id="tour-welcome-description">{t('تعرّف على مختبراتك وأدواتك الهندسية بجولة تفاعلية داخل هندِسها.', 'Discover your laboratories and engineering tools with an interactive tour of For Engineers.')}</p>
      <div className="tour-welcome-actions">
        <button ref={focus} className="button primary" onClick={start}>{t('ابدأ الجولة الهندسية', 'Start the engineering tour')}</button>
        <button className="button quiet" onClick={dismiss}>{t('استكشف بنفسي', 'Explore on my own')}</button>
      </div>
    </motion.section>
  </motion.div>;
}

type Rect = { top: number; left: number; width: number; height: number; key: string };
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
function viewportBounds() {
  if (typeof window === 'undefined') return { width:390, height:844, top:0, left:0 };
  const viewport = window.visualViewport;
  // WebKit can briefly report the previous visual viewport after a resize.
  return { width:Math.min(innerWidth,viewport?.width ?? innerWidth), height:Math.min(innerHeight,viewport?.height ?? innerHeight),
    top:viewport?.offsetTop ?? 0, left:viewport?.offsetLeft ?? 0 };
}

export function GuidedTour({ language, onNavigate, onFinish }: {
  language: Language; onNavigate: (view: View) => void; onFinish: (outcome: Outcome) => void;
}) {
  const [index, setIndex] = useState(0);
  const [locatedRect, setRect] = useState<Rect | null>(null);
  const [waiting, setWaiting] = useState(true);
  const [owned, setOwned] = useState<string>();
  const [bounds, setBounds] = useState(viewportBounds);
  const [cardHeight, setCardHeight] = useState(260);
  const height = useRef(cardHeight);
  height.current = cardHeight;
  const card = useRef<HTMLElement>(null);
  const target = useRef<HTMLElement | null>(null);
  const startButton = useRef<HTMLButtonElement>(null);
  const [exercise, setExercise] = useState(false);
  const reduced = useReducedMotion();
  const finish = useRef(onFinish);
  finish.current = onFinish;
  const step = tourSteps[index];
  const rectKey = step.view + '/' + step.target;
  const rect = locatedRect?.key === rectKey ? locatedRect : null;
  const t = (ar: string, en: string) => tr(language, [ar,en]);
  const Forward = language === 'ar' ? ArrowLeft : ArrowRight;
  const Back = language === 'ar' ? ArrowRight : ArrowLeft;

  useEffect(() => { onNavigate(step.view); setExercise(false); }, [step.view, onNavigate]);

  useEffect(() => {
    setRect(null); setWaiting(true); setExercise(false); setOwned(undefined);
    let frame = 0, located = false, alive = true;
    let resize: ResizeObserver | undefined;
    const getTarget = () => document.querySelector<HTMLElement>('[data-tour-surface] [data-tour-view="' + step.view + '"] [data-tour="' + step.target + '"]');
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (!alive) return;
        const b = viewportBounds();
        setBounds(previous => Object.keys(b).every(key => previous[key as keyof typeof b] === b[key as keyof typeof b]) ? previous : b);
        const el = getTarget();
        target.current = el;
        if (step.exercise) setOwned(document.querySelector<HTMLElement>('[data-tour-surface] [data-tour-view="' + step.view + '"] [data-tour="' + step.exercise + '"]')?.id);
        if (!el || !el.getClientRects().length) { setRect(null); return; }
        if (!located) {
          if (step.open) {
            const details = el instanceof HTMLDetailsElement ? el : el.querySelector('details');
            if (details instanceof HTMLDetailsElement) details.open = true;
          }
          el.scrollIntoView({ behavior: 'instant', block: 'start', inline: 'nearest' });
          window.scrollBy({ top: -24, behavior: 'instant' });
          located = true;
          resize = new ResizeObserver(measure);
          resize.observe(el);
        }
        const r = el.getBoundingClientRect();
        const top = clamp(r.top - 6, b.top + 8, b.top + b.height - 16);
        const left = clamp(r.left - 6, b.left + 8, b.left + b.width - 16);
        const right = clamp(r.right + 6, left + 1, b.left + b.width - 8);
        const bottom = clamp(r.bottom + 6, top + 1, Math.min(b.top + b.height - 8,
          b.width <= 600 ? top + Math.max(100,b.height-height.current-110) : Infinity));
        setRect(previous => previous && previous.key === rectKey && Math.abs(previous.top-top)<.5 && Math.abs(previous.left-left)<.5
          && Math.abs(previous.width-(right-left))<.5 && Math.abs(previous.height-(bottom-top))<.5
          ? previous : { top, left, width: right-left, height: bottom-top, key:rectKey });
        setWaiting(false);
      });
    };
    const observer = new MutationObserver(measure);
    observer.observe(document.querySelector('[data-tour-surface]') ?? document.body, { childList: true, subtree: true });
    const poll = setInterval(measure, 150);
    const expiry = setTimeout(() => { setWaiting(false); clearInterval(poll); }, 2800);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    window.visualViewport?.addEventListener('resize', measure);
    window.visualViewport?.addEventListener('scroll', measure);
    measure();
    return () => {
      alive = false; cancelAnimationFrame(frame); clearInterval(poll); clearTimeout(expiry); observer.disconnect(); resize?.disconnect();
      window.removeEventListener('resize', measure); window.removeEventListener('scroll', measure, true);
      window.visualViewport?.removeEventListener('resize', measure); window.visualViewport?.removeEventListener('scroll', measure);
    };
  }, [index, step, rectKey]);

  useLayoutEffect(() => {
    if (!card.current) return;
    let frame = 0;
    const measure = () => {
      const next = card.current?.getBoundingClientRect().height ?? 260;
      setCardHeight(previous => Math.abs(previous-next)<.5 ? previous : next);
    };
    measure();
    const resize = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    });
    resize.observe(card.current);
    startButton.current?.focus({ preventScroll: true });
    return () => { cancelAnimationFrame(frame); resize.disconnect(); };
  }, [index]);

  useEffect(() => {
    const allowable = (element: Element | null) => Boolean(element && (card.current?.contains(element) ||
      step.exercise && element.closest('[data-tour="' + step.exercise + '"]')?.closest('[data-tour-surface]') &&
      (element.closest('button,input[type="range"]'))));
    const guard = (event: Event) => {
      if (event.target instanceof Element && !allowable(event.target)) {
        event.preventDefault(); event.stopImmediatePropagation();
      }
    };
    const keyboard = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); finish.current('skipped'); return; }
      if (event.key === 'Tab') {
        const controls = [...(card.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? [])];
        if (step.exercise) controls.push(...document.querySelectorAll<HTMLButtonElement>(
          '[data-tour-surface] [data-tour="' + step.exercise + '"] button,[data-tour-surface] [data-tour="' + step.exercise + '"] input[type="range"]:not(:disabled)'));
        const current = document.activeElement;
        const next = controls.indexOf(current as HTMLButtonElement) + (event.shiftKey ? -1 : 1);
        event.preventDefault(); controls[(next + controls.length) % controls.length]?.focus({ preventScroll: true });
      } else if (!allowable(document.activeElement)) {
        event.preventDefault(); startButton.current?.focus({ preventScroll: true });
      }
    };
    for (const name of ['click','pointerdown','submit']) document.addEventListener(name, guard, true);
    document.addEventListener('keydown', keyboard, true);
    return () => {
      for (const name of ['click','pointerdown','submit']) document.removeEventListener(name, guard, true);
      document.removeEventListener('keydown', keyboard, true);
    };
  }, [step]);

  const cardWidth = Math.min(370, bounds.width-24);
  const left = clamp(rect ? rect.left + rect.width/2 - cardWidth/2 : bounds.left + (bounds.width-cardWidth)/2,
    bounds.left+12, bounds.left+bounds.width-cardWidth-12);
  const topCandidate = rect ? rect.top + rect.height + 14 : bounds.top + (bounds.height-cardHeight)/2;
  const maxTop = Math.max(bounds.top+12, bounds.top+bounds.height-cardHeight-54);
  const phone = bounds.width<=600;
  const top = phone ? maxTop : rect && topCandidate > maxTop
    ? (rect.top-cardHeight-14 >= bounds.top+12 ? rect.top-cardHeight-14 : maxTop) : clamp(topCandidate, bounds.top+12,maxTop);
  const cardOverlaps = Boolean(rect && top < rect.top+rect.height && top+cardHeight > rect.top);
  const hole = rect && (!cardOverlaps || bounds.width>600) ? rect : null;

  return <div className="guided-tour" data-tour-step={index+1}>
    <svg className="tour-shade" aria-hidden="true" style={{ pointerEvents: 'none' }}>
      <defs><mask id="tour-spotlight-mask"><rect width="100%" height="100%" fill="white" />
        {rect && <rect x={rect.left} y={rect.top} width={rect.width} height={rect.height} rx="17" fill="black" />}
      </mask></defs>
      <rect width="100%" height="100%" fill="#020610" opacity=".82" mask="url(#tour-spotlight-mask)" />
    </svg>
    {hole ? <>
      <div className="tour-blocker" style={{ top:0,left:0,right:0,height:hole.top }} />
      <div className="tour-blocker" style={{ top:hole.top,left:0,width:hole.left,height:hole.height }} />
      <div className="tour-blocker" style={{ top:hole.top,left:hole.left+hole.width,right:0,height:hole.height }} />
      <div className="tour-blocker" style={{ top:hole.top+hole.height,left:0,right:0,bottom:0 }} />
    </> : <div className="tour-blocker" style={{ inset:0 }} />}
    {rect && <motion.div className="tour-spotlight" initial={false} data-tour-target={rect.key} aria-hidden="true" animate={{ top:rect.top,left:rect.left,width:rect.width,height:rect.height }}
      transition={{ duration:reduced?0:.23 }} />}
    <section ref={card} className="tour-card" role="dialog" aria-modal="true" aria-labelledby="tour-title" aria-describedby="tour-description" aria-owns={owned}
      style={{ top:phone ? undefined : `max(${top}px, env(safe-area-inset-top, 0px))`,
        bottom:phone ? `max(calc(100% - ${bounds.top+bounds.height-54}px), env(safe-area-inset-bottom, 0px))` : undefined,
        left, width:cardWidth, maxHeight:`calc(${bounds.height-68}px - env(safe-area-inset-top, 0px))` }}
      data-overlap={cardOverlaps}>
      <header><span>{tr(language,step.chapter)}</span><button ref={startButton} className="icon-button" aria-label={t('اخرج من الجولة', 'Exit tour')} onClick={() => onFinish('skipped')}><X size={18} /></button></header>
      <div className="tour-progress" role="progressbar" aria-label={t('تقدم الجولة', 'Tour progress')} aria-valuemin={1} aria-valuemax={tourSteps.length} aria-valuenow={index+1}>
        <motion.span initial={false} animate={{ width:((index+1)/tourSteps.length*100)+'%' }} transition={{ duration:reduced?0:.2 }} />
      </div>
      <div className="tour-step-copy" key={index} aria-live="polite" aria-atomic="true">
        <span className="tour-step-count">{index+1} / {tourSteps.length}</span>
        <h2 id="tour-title">{tr(language,step.title)}</h2>
        <p id="tour-description">{tr(language,step.description)}</p>
        {!rect && <p className="tour-target-status" role="status">{waiting
          ? t('جارٍ إظهار الأداة…', 'Opening the tool…')
          : t('هذه الأداة غير ظاهرة حالياً. يمكنك متابعة الجولة أو الخروج.', 'This tool is currently unavailable. Continue the tour or exit at any time.')}</p>}
      </div>
      {step.exercise && rect && <button className="button quiet tour-practice" onClick={() => {
        setExercise(true);
        target.current?.scrollIntoView({ behavior:'instant', block:'start' });
        document.querySelector<HTMLElement>('[data-tour-surface] [data-tour="' + step.exercise + '"]')?.querySelector<HTMLElement>('input[type="range"]:not(:disabled),button')?.focus({preventScroll:true});
      }}>{exercise ? t('جرّب مجدداً · قيم مؤقتة', 'Try again · temporary values') : t('جرّب الأداة · اختياري', 'Try the control · optional')}</button>}
      <footer><button className="button quiet" disabled={!index} onClick={() => setIndex(n=>Math.max(0,n-1))}><Back size={15} />{t('السابق','Previous')}</button>
        <button className="button primary" onClick={() => index===tourSteps.length-1 ? onFinish('completed') : setIndex(n=>Math.min(tourSteps.length-1,n+1))}>{index===tourSteps.length-1 ? t('إنهاء الجولة','Finish tour') : t('التالي','Next')}<Forward size={15} /></button></footer>
      <button className="tour-skip" onClick={() => onFinish('skipped')}>{t('تخطَّ الجولة','Skip tour')}</button>
    </section>
  </div>;
}
