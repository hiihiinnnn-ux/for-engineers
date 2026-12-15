'use client';

import { lazy, Suspense, useEffect, useId, useState, type FormEvent } from 'react';
import { ArrowUpRight, Atom, ChartNoAxesCombined, ChevronDown, RotateCcw, Save, SlidersHorizontal } from 'lucide-react';
import { useReducedMotion } from 'motion/react';
import { calculate, type Lab } from '@/engineering/labs';
import { json, type Identity, type WorkspaceData } from './api';
import { stations, tr, type Language, type Pair } from './copy';
import { ModelVisual } from './model-visuals';
import { SceneGuard, supportsWebGL } from './graphics';
import { SolarInverterStudy, ThermalLayerStudy } from './lab-studies';

const WindScene = lazy(() => import('./wind-model'));
const fastControls = {
  solar: [['peakSunHours', 0, 12, .1], ['orientationFactor', 0, 1, .01]],
  wind: [['windSpeedMS', 0, 35, .1]],
  battery: [['initialSOC', 0, 1, .01]],
  thermal: [['hotC', 0, 125, 1]],
} as const;

type Field = [key: string, label: Pair, unit: string, initial: number, step?: number];
type Metric = [key: string, label: Pair, unit: string];
const definitions: Record<Lab, { fields: Field[]; metrics: Metric[]; equation: string; assumption: Pair }> = {
  solar: {
    fields: [
      ['panels', ['عدد الألواح', 'Panel count'], '', 12, 1], ['wattsPerPanel', ['قدرة اللوح', 'Panel rating'], 'W', 550],
      ['peakSunHours', ['ساعات الشمس المكافئة', 'Peak sun hours'], 'h', 5], ['performanceRatio', ['معامل الأداء', 'Performance ratio'], '0–1', 0.8],
      ['cellTemperatureC', ['حرارة الخلايا', 'Cell temperature'], '°C', 25], ['coefficientPct', ['معامل الحرارة', 'Temperature coefficient'], '%/°C', -0.35],
      ['orientationFactor', ['معامل الاتجاه', 'Orientation factor'], '0–1', 1],
    ],
    metrics: [['adjustedDaily', ['الإنتاج اليومي', 'Daily energy'], 'kWh'], ['dcKWp', ['القدرة الاسمية', 'DC capacity'], 'kWp'],
      ['equivalentIrradiation', ['الإشعاع المكافئ عند 1 kW/m²', 'Equivalent irradiation at 1 kW/m²'], 'kWh/m²'], ['annualized', ['الإنتاج السنوي بالتعميم', 'Annualized energy'], 'kWh']],
    equation: 'E = Pₙ × H × PR × fₒ × max(0, 1 + γ(T − 25))',
    assumption: ['مدخلات يومية ثابتة. معامل الاتجاه مُدخل يدوي. اجعل معامل الأداء يستثني خسائر الحرارة والاتجاه لتجنب احتسابها مرتين. لا نمذجة للظل أو التغير الموسمي.',
      'Daily inputs are held constant. Enter orientation as a factor. Exclude temperature and orientation losses from the performance ratio to avoid counting them twice. Shading and seasonal variation are omitted.'],
  },
  wind: {
    fields: [
      ['airDensityKgM3', ['كثافة الهواء', 'Air density'], 'kg/m³', 1.225], ['rotorDiameterM', ['قطر الدوّار', 'Rotor diameter'], 'm', 10],
      ['windSpeedMS', ['سرعة الرياح', 'Wind speed'], 'm/s', 8], ['powerCoefficient', ['معامل القدرة', 'Power coefficient'], 'Cₚ', 0.4],
      ['ratedPowerKW', ['القدرة الاسمية', 'Rated power'], 'kW', 20], ['cutInMS', ['سرعة بدء التشغيل', 'Cut-in speed'], 'm/s', 3],
      ['cutOutMS', ['سرعة الإيقاف', 'Cut-out speed'], 'm/s', 25],
    ],
    metrics: [['estimatedOutputKW', ['القدرة المقدّرة', 'Estimated output'], 'kW'], ['sweptAreaM2', ['مساحة الدوران', 'Swept area'], 'm²'], ['availableWindKW', ['قدرة الرياح المتاحة', 'Available wind power'], 'kW']],
    equation: 'A = π(D/2)²  ·  P = min(Pᵣ, ½ρAv³Cₚ)',
    assumption: ['المنحنى محسوب بمعامل قدرة ثابت وحد اسمي. القدرة صفر قبل سرعة البدء وعند سرعة الإيقاف أو بعدها. لا يستند إلى بيانات مُصنّع.',
      'Calculated curve uses a fixed power coefficient and rated cap. Output is zero below cut-in and at or above cut-out. Rotor animation is illustrative and does not report RPM. Manufacturer curves are outside this model.'],
  },
  battery: {
    fields: [
      ['nominalCapacityKWh', ['السعة الاسمية', 'Nominal capacity'], 'kWh', 10], ['initialSOC', ['نسبة الشحن الحالية', 'Initial state of charge'], '0–1', 1],
      ['minimumSOC', ['نسبة الاحتياطي', 'Reserve state of charge'], '0–1', 0.2], ['dischargeEfficiency', ['كفاءة التفريغ', 'Discharge efficiency'], '0–1', 0.9],
      ['constantLoadKW', ['الحمل الثابت', 'Constant load'], 'kW', 2], ['chargePowerKW', ['قدرة الشحن', 'Charge power'], 'kW', 2],
      ['chargeEfficiency', ['كفاءة الشحن', 'Charge efficiency'], '0–1', 0.9],
    ],
    metrics: [['runtimeHours', ['زمن التشغيل', 'Estimated runtime'], 'h'], ['usableKWh', ['الطاقة القابلة للاستخدام', 'Usable energy'], 'kWh'],
      ['reserveKWh', ['طاقة الاحتياطي', 'Reserve energy'], 'kWh'], ['chargeHours', ['وقت الشحن الكامل', 'Time to full charge'], 'h']],
    equation: 't = C × (SOC₀ − SOCᵣ) × η / P',
    assumption: ['شحن وتفريغ بقدرة ثابتة. لا يشمل التدهور أو حدود القدرة أو تغير الحرارة أو انخفاض تيار الشحن قرب الامتلاء.',
      'Charging and discharging use constant power. The model omits aging, power limits, temperature, and charge taper.'],
  },
  thermal: {
    fields: [
      ['conductivity', ['الموصلية الحرارية', 'Conductivity'], 'W/(m·K)', 0.8],
      ['area', ['مساحة الجدار', 'Wall area'], 'm²', 10], ['thickness', ['سماكة الجدار', 'Wall thickness'], 'm', 0.2],
      ['hotC', ['حرارة السطح الساخن', 'Hot-face temperature'], '°C', 35], ['coldC', ['حرارة السطح البارد', 'Cold-face temperature'], '°C', 25],
    ],
    metrics: [['heatFlowW', ['معدل انتقال الحرارة', 'Heat flow'], 'W'], ['flux', ['فيض الحرارة', 'Heat flux'], 'W/m²'], ['deltaK', ['فرق درجات الحرارة', 'Temperature difference'], 'K']],
    equation: 'Q̇ = k A (Tₕ − T꜀) / L',
    assumption: ['توصيل أحادي البعد في حالة مستقرة عبر طبقة متجانسة. لا يشمل الحمل الحراري أو الإشعاع أو الجسور الحرارية.',
      'Steady one-dimensional conduction through a homogeneous layer. Convection, radiation, and thermal bridges are omitted.'],
  },
};

export function PageHeading({ title, detail, icon: Icon }: { title: string; detail?: string; icon: typeof Atom }) {
  return <header className="page-heading"><span className="station-icon"><Icon size={24} /></span><div><h1 className="page-title">{title}</h1>{detail && <p>{detail}</p>}</div></header>;
}

function Graph({ points, description }: { points: number[][]; description: string }) {
  const gradientId = useId();
  const maxX = Math.max(1, ...points.map(p => p[0]));
  const maxY = Math.max(...points.map(p => p[1]), Number.EPSILON);
  const coords = points.map(([x, y]) => (20 + 426 * x / maxX) + ',' + (147 - 123 * y / maxY)).join(' ');
  return <svg className="result-chart" role="img" aria-label={description} viewBox="0 0 466 168">
    <defs><linearGradient id={gradientId} x2="0" y2="1"><stop stopColor="#3478f6" stopOpacity=".36" /><stop offset="1" stopColor="#3478f6" stopOpacity="0" /></linearGradient></defs>
    {[25, 65, 105, 147].map(y => <path key={y} d={'M20 ' + y + 'H446'} stroke="#223052" strokeDasharray="4 6" />)}
    {[20, 125, 232, 339, 446].map(x => <path key={x} d={'M' + x + ' 24V147'} stroke="#223052" strokeDasharray="4 6" />)}
    <polygon points={'20,147 ' + coords + ' 446,147'} fill={'url(#' + gradientId + ')'} />
    <polyline points={coords} fill="none" stroke="#68b9ff" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
    <text x="20" y="163" fill="#94a3b8" fontSize="10">0</text><text x="446" y="163" fill="#94a3b8" textAnchor="end" fontSize="10">{maxX.toFixed(1)}</text>
    <text x="25" y="19" fill="#94a3b8" fontSize="10">{Number(maxY.toFixed(2))}</text>
  </svg>;
}

export function EngineeringLab({ lab, language, data, identity, refresh, onResearch }: {
  lab: Lab; language: Language; data: WorkspaceData; identity?: Identity; refresh: () => Promise<void>; onResearch: (payload: string) => void;
}) {
  const controlsId = useId();
  const definition = definitions[lab];
  const defaults = Object.fromEntries(definition.fields.map(([key, , , initial]) => [key, initial]));
  const [fields, setFields] = useState<Record<string, string>>(() => Object.fromEntries(Object.entries(defaults).map(([k, v]) => [k, String(v)])));
  const [simulation, setSimulation] = useState(() => ({ values: defaults, outputs: calculate(lab, defaults) }));
  const [curve, setCurve] = useState<number[][]>([]);
  const [projectId, setProjectId] = useState('');
  const [status, setStatus] = useState<'invalid' | 'saving' | 'saved' | 'failed' | null>(null);
  const [charging, setCharging] = useState(false);
  const [batteryProgress, setBatteryProgress] = useState(0);
  const [use3d, setUse3d] = useState(false);
  const reduced = useReducedMotion();
  const { outputs, values } = simulation;
  const t = (ar: string, en: string) => tr(language, [ar, en]);

  useEffect(() => { if (lab === 'wind' && !reduced) setUse3d(supportsWebGL()); }, [lab, reduced]);

  useEffect(() => {
    if (lab !== 'wind') return;
    let worker: Worker | undefined;
    const timer = setTimeout(() => {
      worker = new Worker(new URL('../engineering/curve.worker.ts', import.meta.url));
      worker.onmessage = event => setCurve(event.data);
      worker.postMessage(simulation.values);
    }, 100);
    return () => { clearTimeout(timer); worker?.terminate(); };
  }, [lab, simulation]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    update(fields);
  }

  function update(draft: Record<string, string>) {
    try {
      const parsed = Object.fromEntries(Object.entries(draft).map(([key, value]) => [key, value.trim() ? Number(value) : NaN]));
      const calculated = calculate(lab, parsed);
      setSimulation({ values: parsed, outputs: calculated });
      setStatus(null);
    } catch {
      setStatus('invalid');
    }
  }

  function change(key: string, value: string) {
    const draft = { ...fields, [key]: value };
    setFields(draft);
    update(draft);
  }

  async function save() {
    setStatus('saving');
    try {
      await json('/api/workspace', { action: 'run', projectId: projectId || null, model: lab, values });
      await refresh();
      setStatus('saved');
    } catch {
      setStatus('failed');
    }
  }

  const points = lab === 'wind' ? curve : lab === 'solar' ? [[0, 0], [values.peakSunHours, outputs.adjustedDaily ?? 0]]
    : lab === 'thermal' ? [[0, values.hotC - values.coldC], [values.thickness, 0]]
    : [[0, values.initialSOC * 100], [outputs.runtimeHours ?? 0, values.minimumSOC * 100]];
  const chargeLine = lab === 'battery' && outputs.chargeHours !== null
    ? [[0, values.initialSOC * 100], [outputs.chargeHours, 100]] : null;
  const chartLabel = {
    wind: t('قدرة التوربين (kW) حسب سرعة الرياح (m/s)', 'Turbine output (kW) vs. wind speed (m/s)'),
    solar: t('الطاقة التراكمية (kWh) مقابل ساعات الشمس المكافئة', 'Cumulative energy (kWh) vs. equivalent sun hours'),
    battery: t('الشحن المتبقي (%) أثناء التفريغ مقابل الزمن (h)', 'Remaining charge (%) during discharge vs. time (h)'),
    thermal: t('الحرارة فوق السطح البارد (K) مقابل المسافة (m)', 'Temperature above cold face (K) vs. distance (m)'),
  }[lab];


  const [primaryKey, primaryLabel, primaryUnit] = definition.metrics[0];
  const number = (value: number | null) => value === null ? '—' : new Intl.NumberFormat('en', { maximumFractionDigits: 3 }).format(value);
  const [topKey, topLabel, topUnit] = charging && lab === 'battery' ? definition.metrics[3] : [primaryKey, primaryLabel, primaryUnit];
  const timeline = lab === 'battery' ? (charging ? outputs.chargeHours : outputs.runtimeHours) : null;
  const endSOC = charging ? 1 : values.minimumSOC;
  const currentSOC = timeline ? values.initialSOC + (endSOC - values.initialSOC) * batteryProgress / 100 : values.initialSOC;
  const sceneInputs = lab === 'battery' ? { ...values, initialSOC: currentSOC } : values;

  return <div className={'tone-' + lab + ' laboratory'}>
    <PageHeading title={tr(language, stations[lab].name)} detail={tr(language, stations[lab].desc)} icon={stations[lab].icon} />
    <div className="laboratory-layout">
      <section data-tour="lab-stage" className="model-stage" aria-label={t('عرض المحاكاة', 'Model visualization')}>
        <div className="model-grid" aria-hidden="true" />
        <div className="stage-rail"><span className="status-label"><span className="signal" />{t('نموذج تعليمي', 'EDUCATIONAL MODEL')}</span>
          <button className="icon-button" aria-label={t('أعد قيم المثال', 'Reset example values')} onClick={() => {
            setFields(Object.fromEntries(Object.entries(defaults).map(([key, v]) => [key, String(v)])));
            setSimulation({ values: defaults, outputs: calculate(lab, defaults) });
            setStatus(null);
          }}><RotateCcw size={17} /></button>
        </div>
        <div className={'stage-art' + (lab === 'wind' && use3d && !reduced ? ' uses-webgl' : '')}>
          <ModelVisual kind={lab} values={sceneInputs} output={outputs} charging={charging} />
          {lab === 'wind' && use3d && !reduced && <div className="wind-webgl" aria-hidden="true">
            <SceneGuard onFailure={() => setUse3d(false)}><Suspense fallback={null}><WindScene speed={outputs.estimatedOutputKW ? Math.min(3.2, values.windSpeedMS * .15) : 0} onLoss={() => setUse3d(false)} /></Suspense></SceneGuard>
          </div>}
        </div>
        <div className="stage-readout">
          <div><span>{tr(language, topLabel)}</span><strong dir="ltr" data-testid="model-readout">{number(outputs[topKey])}<small>{topUnit}</small></strong></div>
          {lab === 'battery' && <div className="stage-mode" aria-label={t('وضع البطارية', 'Battery mode')}>
            <button aria-pressed={!charging} onClick={() => { setCharging(false); setBatteryProgress(0); }}>{t('تفريغ', 'Discharge')}</button>
            <button aria-pressed={charging} onClick={() => { setCharging(true); setBatteryProgress(0); }}>{t('شحن', 'Charge')}</button>
          </div>}
          {lab === 'wind' && <span className="stage-mode wind-mode">{outputs.estimatedOutputKW ? t('التوربين يعمل', 'Rotor operating') : t('التوربين متوقف', 'Rotor stopped')}</span>}
        </div>
      </section>

      <section data-tour="lab-controls" className="lab-controls">
        <header><SlidersHorizontal size={18} /><h2>{t('معلمات النموذج', 'Model parameters')}</h2></header>
        <div id={controlsId} data-tour="lab-quick-controls" role="group" aria-label={t('معلمات سريعة', 'Quick model parameters')} className="quick-controls">
          {lab === 'battery' && <label className="quick-range"><span>{t('الزمن في المحاكاة', 'Elapsed model time')}<output dir="ltr">{number((timeline ?? 0) * batteryProgress / 100)} h · {number(currentSOC * 100)}%</output></span>
            <input type="range" min="0" max="100" value={batteryProgress} disabled={!timeline} dir="ltr" aria-label={t('الزمن في المحاكاة', 'Elapsed model time')} onChange={event => setBatteryProgress(event.target.valueAsNumber)} /></label>}
          {fastControls[lab].map(([key, min, max, step]) => {
            const field = definition.fields.find(([id]) => id === key)!;
            const [,,unit] = field;
            const label = tr(language, field[1]);
            const lower = lab === 'battery' ? values.minimumSOC : lab === 'thermal' ? Math.min(125, Math.max(min, values.coldC)) : min;
            return <label className="quick-range" key={key}>
              <span>{label}<output dir="ltr">{values[key]} <small>{unit}</small></output></span>
              <input type="range" min={lower} max={Math.max(max, values[key])} step={step} value={values[key]} dir="ltr"
                aria-label={t('اضبط ' + label, 'Adjust ' + label.toLowerCase())} onChange={event => change(key, event.target.value)} />
            </label>;
          })}
        </div>
        <details className="control-drawer">
          <summary>{t('ضبط كل المعلمات', 'All parameters')}<ChevronDown size={16} /></summary>
          <form onSubmit={submit}>
            <div className="field-grid">{definition.fields.map(([key, label, unit, , step]) => <label className="field" key={key}>
              <span>{tr(language, label)}</span><span className="input-unit"><input type="number" inputMode="decimal" step={step ?? 'any'} required value={fields[key]} onChange={event => change(key, event.target.value)} dir="ltr" /><small dir="ltr">{unit}</small></span>
            </label>)}</div>
            <button className="button primary" type="submit"><ChartNoAxesCombined size={17} />{t('احسب النتائج', 'Run calculation')}</button>
          </form>
        </details>
        {status === 'invalid' && <p className="message error" role="alert">{t('راجع نطاقات القيم وترتيبها. يعرض المشهد آخر قيم صالحة.', 'Check field ranges and ordering. The scene shows the last valid inputs.')}</p>}
      </section>

      <section data-tour="lab-results" className="panel result-panel"><header className="panel-heading"><h2>{t('نتائج المحاكاة', 'Simulation output')}</h2></header>
        <div className="metrics">{definition.metrics.map(([key, label, unit]) => <div className="metric" key={key}><span>{tr(language, label)}</span><strong dir="ltr">{number(outputs[key])}<small>{unit}</small></strong></div>)}</div>
        <div className="chart-caption">{chartLabel}</div>{points.length > 1 && <Graph points={points} description={chartLabel} />}
        {chargeLine && <details className="charge-details"><summary>{t('منحنى الشحن إلى الامتلاء', 'Charging profile to full capacity')}</summary><Graph points={chargeLine} description={t('نسبة الشحن حسب الزمن', 'State of charge (%) vs. time (h)')} /></details>}
        <div className="button-row">
          <button className="button quiet" disabled={status === 'invalid'} onClick={() => onResearch(JSON.stringify({ model: lab, version: 1, inputs: values, outputs, equations: definition.equation }, null, 2))}><Atom size={17} />{t('أرسل للأبحاث', 'Send to Research')}<ArrowUpRight size={15} /></button>
          {identity?.authenticated && <><select aria-label={t('المشروع', 'Project')} value={projectId} onChange={event => setProjectId(event.target.value)}><option value="">{t('بدون مشروع', 'No project')}</option>{data.projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select><button className="button quiet" disabled={status === 'saving' || status === 'invalid'} aria-busy={status === 'saving'} onClick={save}><Save size={17} />{t('احفظ التجربة', 'Save run')}</button></>}
        </div>
        {status === 'saved' && <p role="status">{t('حُفظت التجربة.', 'Run saved.')}</p>}{status === 'failed' && <p className="message error" role="alert">{t('تعذر الحفظ.', 'Could not save the run.')}</p>}
      </section>
      <section className="panel assumptions"><h2>{t('المعادلة والافتراضات', 'Equation and assumptions')}</h2><div className="equation" dir="ltr">{definition.equation}</div><p>{tr(language, definition.assumption)}</p></section>
      {lab === 'solar' && <SolarInverterStudy values={values} dcKWp={outputs.dcKWp ?? 0} language={language} />}
      {lab === 'thermal' && <ThermalLayerStudy values={values} language={language} />}
    </div>
  </div>;
}
