'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { ArrowUpRight, Atom, ChartNoAxesCombined, RotateCcw, Save } from 'lucide-react';
import { calculate, type Lab } from '@/engineering/labs';
import { json, type Identity, type WorkspaceData } from './api';
import { stations, tr, type Language, type Pair } from './copy';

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
      'Calculated curve uses a fixed power coefficient and rated cap. Output is zero below cut-in and at or above cut-out. Manufacturer curves are outside this model.'],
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
  const maxX = Math.max(1, ...points.map(p => p[0]));
  const maxY = Math.max(...points.map(p => p[1]), Number.EPSILON);
  const coords = points.map(([x, y]) => (20 + 426 * x / maxX) + ',' + (147 - 123 * y / maxY)).join(' ');
  return <svg className="result-chart" role="img" aria-label={description} viewBox="0 0 466 168">
    <defs><linearGradient id="curve-fill" x2="0" y2="1"><stop stopColor="#3478f6" stopOpacity=".36" /><stop offset="1" stopColor="#3478f6" stopOpacity="0" /></linearGradient></defs>
    {[25, 65, 105, 147].map(y => <path key={y} d={'M20 ' + y + 'H446'} stroke="#223052" strokeDasharray="4 6" />)}
    {[20, 125, 232, 339, 446].map(x => <path key={x} d={'M' + x + ' 24V147'} stroke="#223052" strokeDasharray="4 6" />)}
    <polygon points={'20,147 ' + coords + ' 446,147'} fill="url(#curve-fill)" />
    <polyline points={coords} fill="none" stroke="#68b9ff" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
    <text x="20" y="163" fill="#94a3b8" fontSize="10">0</text><text x="446" y="163" fill="#94a3b8" textAnchor="end" fontSize="10">{maxX.toFixed(1)}</text>
    <text x="25" y="19" fill="#94a3b8" fontSize="10">{Number(maxY.toFixed(2))}</text>
  </svg>;
}

export function EngineeringLab({ lab, language, data, identity, refresh, onResearch }: {
  lab: Lab; language: Language; data: WorkspaceData; identity?: Identity; refresh: () => Promise<void>; onResearch: (payload: string) => void;
}) {
  const definition = definitions[lab];
  const defaults = Object.fromEntries(definition.fields.map(([key, , , initial]) => [key, initial]));
  const [fields, setFields] = useState<Record<string, string>>(() => Object.fromEntries(Object.entries(defaults).map(([k, v]) => [k, String(v)])));
  const [simulation, setSimulation] = useState(() => ({ values: defaults, outputs: calculate(lab, defaults) }));
  const [curve, setCurve] = useState<number[][]>([]);
  const [projectId, setProjectId] = useState('');
  const [status, setStatus] = useState<'invalid' | 'saving' | 'saved' | 'failed' | null>(null);
  const { outputs, values } = simulation;
  const t = (ar: string, en: string) => tr(language, [ar, en]);

  useEffect(() => {
    if (lab !== 'wind') return;
    const worker = new Worker(new URL('../engineering/curve.worker.ts', import.meta.url));
    worker.onmessage = event => setCurve(event.data);
    worker.postMessage(simulation.values);
    return () => worker.terminate();
  }, [lab, simulation]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      const parsed = Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, value.trim() ? Number(value) : NaN]));
      const calculated = calculate(lab, parsed);
      setSimulation({ values: parsed, outputs: calculated });
      setStatus(null);
    } catch {
      setStatus('invalid');
    }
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

  return <div className={'tone-' + lab}>
    <PageHeading title={tr(language, stations[lab].name)} detail={tr(language, stations[lab].desc)} icon={stations[lab].icon} />
    <div className="lab-layout">
      <section className="panel"><div className="panel-heading"><h2>{t('معلمات النموذج', 'Model parameters')}</h2><button className="icon-button" aria-label={t('أعد قيم المثال', 'Reset example values')} onClick={() => {
        setFields(Object.fromEntries(Object.entries(defaults).map(([key, v]) => [key, String(v)])));
        setSimulation({ values: defaults, outputs: calculate(lab, defaults) });
        setStatus(null);
      }}><RotateCcw size={17} /></button></div>
        <form onSubmit={submit}>
          <div className="field-grid">{definition.fields.map(([key, label, unit, , step]) => <label className="field" key={key}>
            <span>{tr(language, label)}</span><span className="input-unit"><input type="number" inputMode="decimal" step={step ?? 'any'} required value={fields[key]} onChange={event => setFields(prev => ({ ...prev, [key]: event.target.value }))} dir="ltr" /><small dir="ltr">{unit}</small></span>
          </label>)}</div>
          {status === 'invalid' && <p className="message error" role="alert">{t('راجع نطاقات القيم وترتيبها.', 'Check field ranges and the ordering of your inputs.')}</p>}
          <button className="button primary" type="submit"><ChartNoAxesCombined size={17} />{t('احسب النتائج', 'Run calculation')}</button>
        </form>
      </section>
      <section className="panel result-panel"><div className="panel-heading"><h2>{t('نتائج المحاكاة', 'Simulation output')}</h2><span className="status-label">{t('تقدير تعليمي', 'EDUCATIONAL ESTIMATE')}</span></div>
        <div className="metrics">{definition.metrics.map(([key, label, unit]) => <div className="metric" key={key}><span>{tr(language, label)}</span><strong dir="ltr">{outputs[key] === null ? '—' : new Intl.NumberFormat('en', { maximumFractionDigits: 3 }).format(outputs[key])}<small>{unit}</small></strong></div>)}</div>
        <div className="chart-caption">{chartLabel}</div>{points.length > 1 && <Graph points={points} description={chartLabel} />}
        {chargeLine && <details className="charge-details"><summary>{t('منحنى الشحن إلى الامتلاء', 'Charging profile to full capacity')}</summary><Graph points={chargeLine} description={t('نسبة الشحن حسب الزمن', 'State of charge (%) vs. time (h)')} /></details>}
        <div className="button-row">
          <button className="button quiet" onClick={() => onResearch(JSON.stringify({ model: lab, version: 1, inputs: values, outputs, equations: definition.equation }, null, 2))}><Atom size={17} />{t('أرسل للأبحاث', 'Send to Research')}<ArrowUpRight size={15} /></button>
          {identity?.authenticated && <><select aria-label={t('المشروع', 'Project')} value={projectId} onChange={event => setProjectId(event.target.value)}><option value="">{t('بدون مشروع', 'No project')}</option>{data.projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select><button className="button quiet" disabled={status === 'saving'} aria-busy={status === 'saving'} onClick={save}><Save size={17} />{t('احفظ التجربة', 'Save run')}</button></>}
        </div>
        {status === 'saved' && <p role="status">{t('حُفظت التجربة.', 'Run saved.')}</p>}{status === 'failed' && <p className="message error" role="alert">{t('تعذر الحفظ.', 'Could not save the run.')}</p>}
      </section>
    </div>
    <section className="panel assumptions"><h2>{t('المعادلة والافتراضات', 'Equation and assumptions')}</h2><div className="equation" dir="ltr">{definition.equation}</div><p>{tr(language, definition.assumption)}</p></section>
  </div>;
}
