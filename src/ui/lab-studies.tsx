'use client';

import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { layeredWall, photovoltaicStep } from '@core/scientific-engine';
import { tr, type Language } from './copy';

const shown = (n: number) => new Intl.NumberFormat('en', { maximumFractionDigits: 3 }).format(n);

export function SolarInverterStudy({ values, dcKWp, language }: { values: Record<string, number>; dcKWp: number; language: Language }) {
  const t = (ar: string, en: string) => tr(language, [ar,en]);
  const [limit, setLimit] = useState(5);
  let output;
  try {
    output = photovoltaicStep({ dcRatedKW: dcKWp, effectiveIrradianceWM2: 1000 * values.orientationFactor,
      cellTemperatureC: values.cellTemperatureC, temperatureCoefficientPerC: values.coefficientPct / 100,
      dcLossFraction: 1 - values.performanceRatio, inverterEfficiency: .96, inverterRatedKW: limit, durationHours: 1 });
  } catch { /* Values outside the step model's range cannot produce an estimate. */ }
  return <details data-tour="inverter-study" className="control-drawer lab-study">
    <summary>{t('اختبر حد قدرة العاكس', 'Inverter clipping study')}<ChevronDown size={16} /></summary>
    <p>{t('فترة ثابتة مدتها ساعة واحدة، بكفاءة عاكس 96٪. يتغير الإشعاع الفعّال مع معامل الاتجاه.', 'One fixed hour with 96% inverter efficiency. The orientation factor scales effective irradiance.')}</p>
    <label className="field">{t('قدرة العاكس (kW)', 'Inverter limit (kW)')}<input type="number" dir="ltr" min="0" step="any" value={Number.isFinite(limit) ? limit : ''} onChange={event => setLimit(event.target.valueAsNumber)} /></label>
    {output ? <div className="metrics">
      <div className="metric"><span>{t('الطاقة المتناوبة', 'AC energy')}</span><strong dir="ltr">{shown(output.acKWh)}<small>kWh</small></strong></div>
      <div className="metric"><span>{t('قصّ القدرة', 'Clipped power')}</span><strong dir="ltr">{shown(output.clippedKW)}<small>kW</small></strong></div>
    </div> : <p role="status">{t('تحقق من قدرة العاكس ونطاق معلمات الخطوة.', 'Check the inverter rating and the step model’s input range.')}</p>}
  </details>;
}

export function ThermalLayerStudy({ values, language }: { values: Record<string, number>; language: Language }) {
  const t = (ar: string, en: string) => tr(language, [ar,en]);
  const [thickness, setThickness] = useState(.05);
  const [conductivity, setConductivity] = useState(.04);
  let output;
  try {
    output = layeredWall({ areaM2: values.area, sideAC: values.hotC, sideBC: values.coldC, durationHours: 1,
      layers: [{ thicknessM: values.thickness, conductivityWMK: values.conductivity }, { thicknessM: thickness, conductivityWMK: conductivity }] });
  } catch { /* Values outside the layered model's range cannot produce an estimate. */ }
  return <details data-tour="layered-study" className="control-drawer lab-study">
    <summary>{t('أضف طبقة عازلة', 'Layered wall study')}<ChevronDown size={16} /></summary>
    <p>{t('تُضاف طبقة على التوالي باتجاه الوجه البارد. يفترض النموذج توصيلاً مستقراً.', 'Adds one layer in series toward the cold face. The model assumes steady conduction.')}</p>
    <div className="field-grid">
      <label className="field">{t('سماكة العازل (m)', 'Insulation thickness (m)')}<input type="number" dir="ltr" step="any" value={Number.isFinite(thickness) ? thickness : ''} onChange={event => setThickness(event.target.valueAsNumber)} /></label>
      <label className="field">{t('موصلية العازل (W/m·K)', 'Insulation conductivity (W/m·K)')}<input type="number" dir="ltr" step="any" value={Number.isFinite(conductivity) ? conductivity : ''} onChange={event => setConductivity(event.target.valueAsNumber)} /></label>
    </div>
    {output ? <div className="metrics">
      <div className="metric"><span>{t('انتقال الحرارة عبر الطبقتين', 'Two-layer heat flow')}</span><strong dir="ltr">{shown(output.heatFlowW)}<small>W</small></strong></div>
      <div className="metric"><span>{t('الحرارة عند الحد الفاصل', 'Interface temperature')}</span><strong dir="ltr">{shown(output.interfaceTemperaturesC[1])}<small>°C</small></strong></div>
    </div> : <p role="status">{t('تحقق من قيم الطبقتين ضمن نطاق النموذج.', 'Check both layers against the layered model’s input range.')}</p>}
  </details>;
}
