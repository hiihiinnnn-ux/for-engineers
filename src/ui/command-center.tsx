'use client';

import { ChevronLeft, ChevronRight, ArrowUpRight, ArrowUpLeft, Box, NotebookPen } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useId, useRef, useState } from 'react';
import { labViews, stations, tr, type Language, type View } from './copy';
import { ModelVisual } from './model-visuals';
import type { Identity, Project } from './api';

type Preview = typeof labViews[number];

export function CommandCenter({ language, identity, projects, navigate }: {
  language: Language; identity?: Identity; projects: Project[]; navigate: (view: View) => void;
}) {
  const [preview, setPreview] = useState<Preview>('solar');
  const headingId = useId();
  const discoveryId = useId();
  const selectorId = useId();
  const [trackEnds, setTrackEnds] = useState({ start: true, end: false });
  const track = useRef<HTMLDivElement>(null);
  const rtl = language === 'ar';
  const Arrow = rtl ? ArrowUpLeft : ArrowUpRight;
  const t = (ar: string, en: string) => tr(language, [ar, en]);
  const active = stations[preview];

  function trackProgress() {
    const el = track.current;
    if (!el) return;
    const moved = Math.abs(el.scrollLeft);
    const start = moved < 2, end = moved + el.clientWidth >= el.scrollWidth - 2;
    setTrackEnds(previous => previous.start===start && previous.end===end ? previous : {start,end});
  }

  useEffect(() => {
    if (!track.current) return;
    let frame = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(trackProgress);
    });
    observer.observe(track.current);
    return () => { cancelAnimationFrame(frame); observer.disconnect(); };
  }, []);

  function shift(direction: number) {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    track.current?.scrollBy({ left: direction * (rtl ? -1 : 1) * 194, behavior: reduced ? 'instant' : 'smooth' });
  }

  return <div className="command">
    <section data-tour="command-world" className={'world tone-' + active.tone} aria-labelledby={headingId}>
      <div className="world-atmosphere" aria-hidden="true" />
      <div className="world-grid" aria-hidden="true" />
      <div className="world-content">
        <motion.p className="world-greeting" key={identity?.name ?? 'guest'} initial={{ opacity: 0, y: 7 }} animate={{ opacity: 1, y: 0 }}>
          <span className="signal" />{identity?.authenticated && identity.name ? t('أهلاً، ' + identity.name, 'Welcome, ' + identity.name) : t('أهلاً يا مهندس', 'Welcome, engineer')}
        </motion.p>
        <h1 id={headingId}>{t('مركز القيادة', 'Command Center')}</h1>
        <p className="world-slogan">{'Engineering'}</p>
      </div>
      <div className="world-instrument">
        <div className="world-orbits" aria-hidden="true"><i /><i /><i /></div>
        <motion.div key={preview} className="world-model" initial={{ opacity: 0, scale: .89, y: 12 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ duration: .38 }}>
          <ModelVisual kind={preview} />
        </motion.div>
        <div id={selectorId} data-tour="equipment-selector" role="group" className="world-switch" aria-label={t('معاينة المختبر', 'Lab preview')}>
          {labViews.slice(0, 5).map(id => {
            const { icon: Icon, name } = stations[id];
            return <button key={id} aria-label={tr(language, name)} aria-pressed={id === preview} onClick={() => setPreview(id)}>
              {id === preview && <motion.span className="instrument-selection" layoutId="instrument-selection" />}
              <Icon size={17} />
            </button>;
          })}
        </div>
      </div>
      <div className="world-footer">
        <div><span className="world-context">{t('معاينة المحاكاة', 'Simulation preview')}</span><strong>{tr(language, active.name)}</strong></div>
        <button className="button primary world-action" onClick={() => navigate(preview)}>{t('ابدأ المحاكاة', 'Start a simulation')}<Arrow size={18} /></button>
      </div>
    </section>

    <div className="command-side">
      <section data-tour="lab-discovery" className="discovery" aria-labelledby={discoveryId}>
        <header><h2 id={discoveryId}>{t('اكتشف المختبرات', 'Discover labs')}</h2>
          <div className="track-arrows">
            <button className="icon-button" disabled={trackEnds.start} aria-label={t('المختبرات السابقة', 'Previous labs')} onClick={() => shift(-1)}>{rtl ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}</button>
            <button className="icon-button" disabled={trackEnds.end} aria-label={t('المختبرات التالية', 'Next labs')} onClick={() => shift(1)}>{rtl ? <ChevronLeft size={16} /> : <ChevronRight size={16} />}</button>
          </div>
        </header>
        <div className="lab-track" ref={track} onScroll={trackProgress} role="region" aria-label={t('مختبرات قابلة للتمرير', 'Swipeable labs')} tabIndex={0}>
          {labViews.map(id => <button className={'lab-tile tone-' + stations[id].tone} key={id} onClick={() => navigate(id)}>
            <ModelVisual kind={id} /><span>{tr(language, stations[id].name)}<Arrow size={14} /></span>
          </button>)}
        </div>
      </section>

      <button className="research-entry" onClick={() => navigate('research')}>
        <ModelVisual kind="research" /><span><strong>{tr(language, stations.research.name)}</strong><small>{t('أسئلة هندسية ومراجع موثقة', 'Engineering questions and verified references')}</small></span><Arrow size={19} />
      </button>
      <section className="command-projects">
        <h2>{tr(language, stations.projects.name)}</h2>
        {projects.length ? projects.slice(0, 3).map(project => <button key={project.id} className="button quiet" onClick={() => navigate('projects')}><Box size={16} />{project.name}</button>)
        : <button className="button quiet" onClick={() => navigate('projects')}><NotebookPen size={16} />{t('مشروع جديد', 'New project')}</button>}
      </section>
    </div>
  </div>;
}
