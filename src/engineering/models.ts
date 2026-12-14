/** First-pass educational energy models. Units are explicit; not a certified sizing tool. */
function finiteRange(name: string, n: number, min: number, max = Number.MAX_VALUE): number {
  if (!Number.isFinite(n) || n < min || n > max) throw new RangeError(`${name} must be in [${min}, ${max}]`);
  return n;
}
export function solarEstimate(input: { panels: number; wattsPerPanel: number; peakSunHours: number; performanceRatio: number }) {
  const panels = finiteRange('panels', input.panels, 1);
  if (!Number.isSafeInteger(panels)) throw new RangeError('panels must be a safe integer');
  const watts = finiteRange('wattsPerPanel', input.wattsPerPanel, 0);
  const hours = finiteRange('peakSunHours', input.peakSunHours, 0, 24);
  const ratio = finiteRange('performanceRatio', input.performanceRatio, 0, 1);
  const dcKWp = panels * watts / 1000;
  const dailyKWh = dcKWp * hours * ratio;
  if (!Number.isFinite(dcKWp) || !Number.isFinite(dailyKWh)) throw new RangeError('result overflow');
  return { dcKWp, dailyKWh, assumptions: 'Constant equivalent peak sun hours and aggregate performance ratio; no hourly model or shading.' };
}
export function windEstimate(input: { airDensityKgM3: number; rotorDiameterM: number; windSpeedMS: number; powerCoefficient: number; ratedPowerKW: number; cutInMS: number; cutOutMS: number }) {
  const rho = finiteRange('airDensityKgM3', input.airDensityKgM3, 0);
  const diameter = finiteRange('rotorDiameterM', input.rotorDiameterM, 0);
  const v = finiteRange('windSpeedMS', input.windSpeedMS, 0);
  const cp = finiteRange('powerCoefficient', input.powerCoefficient, 0, 16/27);
  const rated = finiteRange('ratedPowerKW', input.ratedPowerKW, 0);
  const cutIn = finiteRange('cutInMS', input.cutInMS, 0);
  const cutOut = finiteRange('cutOutMS', input.cutOutMS, 0);
  if (cutOut <= cutIn) throw new RangeError('cutOutMS must exceed cutInMS');
  const sweptAreaM2 = Math.PI * (diameter / 2) ** 2;
  const availableWindKW = 0.5 * rho * sweptAreaM2 * v ** 3 / 1000;
  if (!Number.isFinite(availableWindKW)) throw new RangeError('result overflow');
  const estimatedOutputKW = v < cutIn || v >= cutOut ? 0 : Math.min(rated, availableWindKW * cp);
  return { sweptAreaM2, availableWindKW, estimatedOutputKW, assumptions: 'Simplified capped aerodynamic estimate, not a manufacturer power curve.' };
}
export function batteryEstimate(input: { nominalCapacityKWh: number; initialSOC: number; minimumSOC: number; dischargeEfficiency: number; constantLoadKW: number }) {
  const capacity = finiteRange('nominalCapacityKWh', input.nominalCapacityKWh, 0);
  const start = finiteRange('initialSOC', input.initialSOC, 0, 1);
  const min = finiteRange('minimumSOC', input.minimumSOC, 0, 1);
  const eff = finiteRange('dischargeEfficiency', input.dischargeEfficiency, 0, 1);
  const load = finiteRange('constantLoadKW', input.constantLoadKW, 0);
  if (start < min || load === 0) throw new RangeError('SOC below reserve or load is zero');
  const usableKWh = capacity * (start - min) * eff;
  const runtimeHours = usableKWh / load;
  if (!Number.isFinite(runtimeHours)) throw new RangeError('result overflow');
  return { usableKWh, runtimeHours, assumptions: 'Constant load; ignores degradation, discharge power limit, and temperature.' };
}
