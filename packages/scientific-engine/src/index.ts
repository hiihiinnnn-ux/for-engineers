export * from './baseline';
export const ENGINE_VERSION = '0.2.0';
export function conductionFromResistance(areaM2: number, deltaK: number, resistanceM2KPerW: number) {
  const heatFluxWM2 = deltaK / resistanceM2KPerW;
  return { heatFluxWM2, heatFlowW: areaM2 * heatFluxWM2 };
}
function range(name: string, x: number, lo: number, hi: number): number {
  if (!Number.isFinite(x) || x < lo || x > hi) throw new RangeError(`${name}: expected ${lo}..${hi}`);
  return x;
}
/** Effective irradiance is already corrected for optical losses. No weather lookup. */
export function photovoltaicStep(i: {dcRatedKW: number; effectiveIrradianceWM2: number; cellTemperatureC: number; temperatureCoefficientPerC: number; dcLossFraction: number; inverterEfficiency: number; inverterRatedKW: number; durationHours: number}) {
  const rated = range('dcRatedKW', i.dcRatedKW, 0, 1e6);
  const g = range('effectiveIrradianceWM2', i.effectiveIrradianceWM2, 0, 2000);
  const t = range('cellTemperatureC', i.cellTemperatureC, -60, 120);
  const gamma = range('temperatureCoefficientPerC', i.temperatureCoefficientPerC, -.02, 0);
  const loss = range('dcLossFraction', i.dcLossFraction, 0, 1);
  const eff = range('inverterEfficiency', i.inverterEfficiency, 0, 1);
  const limit = range('inverterRatedKW', i.inverterRatedKW, 0, 1e6);
  const dt = range('durationHours', i.durationHours, 1/3600, 24);
  const dcKW = rated * g / 1000 * Math.max(0, 1 + gamma * (t - 25)) * (1-loss);
  const acUnclippedKW = dcKW * eff;
  const acKW = Math.min(limit, acUnclippedKW);
  return {dcKW, acKW, clippedKW: acUnclippedKW-acKW, acKWh: acKW*dt};
}
export type StorageConfig = {capacityKWh: number; minSOC: number; maxSOC: number; initialSOC: number; chargeEfficiency: number; dischargeEfficiency: number; maxChargeKW: number; maxDischargeKW: number};
export type GridStep = {durationHours: number; solarKW: number; windKW: number; loadKW: number; gridAvailable: boolean};
/** Single ideal AC bus; renewable-first, storage second, grid last. No grid charging or export. */
export function simulateMicrogrid(config: StorageConfig, steps: readonly GridStep[]) {
  const cap = range('capacityKWh', config.capacityKWh, 0, 1e6);
  const min = range('minSOC', config.minSOC, 0, 1);
  const max = range('maxSOC', config.maxSOC, min, 1);
  const initial = range('initialSOC', config.initialSOC, min, max);
  const ec = range('chargeEfficiency', config.chargeEfficiency, .01, 1);
  const ed = range('dischargeEfficiency', config.dischargeEfficiency, .01, 1);
  const pc = range('maxChargeKW', config.maxChargeKW, 0, 1e6);
  const pd = range('maxDischargeKW', config.maxDischargeKW, 0, 1e6);
  if (!Array.isArray(steps) || steps.length < 1 || steps.length > 87840) throw new RangeError('steps: 1..87840');
  let stored = cap*initial;
  const initialStoredKWh = stored;
  const totals = {generationKWh:0, loadKWh:0, servedLoadKWh:0, gridImportKWh:0, unservedKWh:0, curtailedKWh:0, chargeInputKWh:0, dischargeOutputKWh:0, storageLossKWh:0, durationHours:0};
  const rows = steps.map((s,index) => {
    const dt = range('durationHours', s.durationHours, 1/3600, 24);
    const generation = (range('solarKW',s.solarKW,0,1e6)+range('windKW',s.windKW,0,1e6))*dt;
    const load = range('loadKW',s.loadKW,0,1e6)*dt;
    if (typeof s.gridAvailable !== 'boolean') throw new TypeError('gridAvailable must be boolean');
    const direct = Math.min(generation,load);
    const surplus = generation-direct, deficit = load-direct;
    const start = stored;
    const chargeInputKWh = Math.min(surplus, pc*dt, Math.max(0,cap*max-stored)/ec);
    const dischargeOutputKWh = Math.min(deficit, pd*dt, Math.max(0,stored-cap*min)*ed);
    stored += chargeInputKWh*ec-dischargeOutputKWh/ed;
    const remaining = deficit-dischargeOutputKWh;
    const gridImportKWh = s.gridAvailable ? remaining : 0;
    const unservedKWh = remaining-gridImportKWh;
    const curtailedKWh = surplus-chargeInputKWh;
    const storageLossKWh = chargeInputKWh*(1-ec)+dischargeOutputKWh*(1/ed-1);
    const servedLoadKWh = load-unservedKWh;
    const busResidualKWh = generation+dischargeOutputKWh+gridImportKWh-servedLoadKWh-chargeInputKWh-curtailedKWh;
    const storageResidualKWh = start+chargeInputKWh-dischargeOutputKWh-storageLossKWh-stored;
    const row = {index, durationHours:dt,generationKWh:generation,loadKWh:load,servedLoadKWh,gridImportKWh,unservedKWh,curtailedKWh,chargeInputKWh,dischargeOutputKWh,storageLossKWh,storedKWh:stored,soc:cap===0?null:stored/cap,busResidualKWh,storageResidualKWh};
    for(const key of Object.keys(totals) as (keyof typeof totals)[]) totals[key]+=row[key];
    return row;
  });
  return {modelVersion:ENGINE_VERSION, rows, totals, initialStoredKWh, finalStoredKWh:stored, servedLoadFraction:totals.loadKWh===0?null:totals.servedLoadKWh/totals.loadKWh, energyResidualKWh:totals.generationKWh+totals.gridImportKWh+initialStoredKWh-totals.servedLoadKWh-totals.curtailedKWh-totals.storageLossKWh-stored};
}
/** Steady one-dimensional conduction through flat layers in series. Signed heat flow from side A to B. */
export function layeredWall(i:{areaM2:number; sideAC:number; sideBC:number; layers:readonly {thicknessM:number; conductivityWMK:number}[]; durationHours:number}) {
  const area=range('areaM2',i.areaM2,.000001,1e6);
  const a=range('sideAC',i.sideAC,-273.15,2000), b=range('sideBC',i.sideBC,-273.15,2000);
  const dt=range('durationHours',i.durationHours,1/3600,24);
  if(!Array.isArray(i.layers)||i.layers.length<1||i.layers.length>100) throw new RangeError('layers: 1..100');
  const resistances=i.layers.map(l=>range('thicknessM',l.thicknessM,.000001,100)/range('conductivityWMK',l.conductivityWMK,.000001,10000));
  const resistanceM2KPerW=resistances.reduce((sum,r)=>sum+r,0);
  const { heatFluxWM2, heatFlowW } = conductionFromResistance(area, a - b, resistanceM2KPerW);
  let cumulative=0;
  const interfaceTemperaturesC=[a,...resistances.map(r=>{cumulative+=r;return a-heatFluxWM2*cumulative;})];
  return {resistanceM2KPerW,uValueWM2K:1/resistanceM2KPerW,heatFluxWM2,heatFlowW,energyKWh:heatFlowW*dt/1000,interfaceTemperaturesC};
}
