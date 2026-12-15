import { z } from 'zod';
import { batteryEstimate, conductionFromResistance, photovoltaicStep, solarEstimate, windEstimate } from '@core/scientific-engine';

const measure = (max: number) => z.number().min(0).max(max);
export const labName = z.enum(['solar', 'wind', 'battery', 'thermal']);
export type Lab = z.infer<typeof labName>;
const solar = z.strictObject({
  panels: measure(1_000_000).int().min(1), wattsPerPanel: measure(2000), peakSunHours: measure(24), performanceRatio: measure(1),
  cellTemperatureC: z.number().min(-50).max(110), coefficientPct: z.number().min(-1).max(0), orientationFactor: measure(1),
});
const wind = z.strictObject({
  airDensityKgM3: measure(2), rotorDiameterM: measure(400), windSpeedMS: measure(120), powerCoefficient: measure(16 / 27),
  ratedPowerKW: measure(50_000), cutInMS: measure(40), cutOutMS: measure(120),
});
const battery = z.strictObject({
  nominalCapacityKWh: measure(1_000_000), initialSOC: measure(1), minimumSOC: measure(1),
  dischargeEfficiency: measure(1), constantLoadKW: measure(100_000), chargePowerKW: measure(100_000),
  chargeEfficiency: measure(1),
});
const thermal = z.strictObject({
  conductivity: measure(2500), area: measure(100_000), thickness: measure(1000).min(0.00001),
  hotC: z.number().min(-273.15).max(5000), coldC: z.number().min(-273.15).max(5000),
});

export function calculate(lab: Lab, values: unknown): Record<string, number | null> {
  switch (lab) {
    case 'solar': {
      const p = solar.parse(values);
      const { dcKWp } = solarEstimate(p);
      const normalized = photovoltaicStep({
        dcRatedKW: 1, effectiveIrradianceWM2: 1000 * p.orientationFactor,
        cellTemperatureC: p.cellTemperatureC, temperatureCoefficientPerC: p.coefficientPct / 100,
        dcLossFraction: 1 - p.performanceRatio, inverterEfficiency: 1, inverterRatedKW: 3, durationHours: 1,
      });
      const adjustedDaily = dcKWp * normalized.acKW * p.peakSunHours;
      return { dcKWp, adjustedDaily, equivalentIrradiation: p.peakSunHours, annualized: adjustedDaily * 365 };
    }
    case 'wind': {
      const { sweptAreaM2, availableWindKW, estimatedOutputKW } = windEstimate(wind.parse(values));
      return { estimatedOutputKW, sweptAreaM2, availableWindKW };
    }
    case 'battery': {
      const p = battery.parse(values);
      const { usableKWh, runtimeHours } = batteryEstimate(p);
      const chargeRate = p.chargePowerKW * p.chargeEfficiency;
      return { runtimeHours, usableKWh, reserveKWh: p.nominalCapacityKWh * p.minimumSOC,
        chargeHours: p.initialSOC === 1 ? 0 : chargeRate > 0 ? p.nominalCapacityKWh * (1 - p.initialSOC) / chargeRate : null };
    }
    case 'thermal': {
      const p = thermal.parse(values);
      if (p.hotC < p.coldC) throw new RangeError('Hot face is colder than cold face');
      const deltaK = p.hotC - p.coldC;
      const { heatFlowW, heatFluxWM2: flux } = conductionFromResistance(p.area, deltaK, p.thickness / p.conductivity);
      return { heatFlowW, flux, deltaK };
    }
  }
}

export function windCurve(values: unknown) {
  const p = wind.parse(values);
  const discontinuities = [p.cutInMS, p.cutOutMS].flatMap(speed => [Math.max(0, speed - 0.00001), speed]);
  const end = Math.max(p.cutOutMS + 5, p.windSpeedMS);
  const speeds = [...discontinuities, ...Array.from({ length: 161 }, (_, i) => i * end / 160)];
  return speeds.sort((a, b) => a - b).map(speed => [speed, windEstimate({ ...p, windSpeedMS: speed }).estimatedOutputKW]);
}
