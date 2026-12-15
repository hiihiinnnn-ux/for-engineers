import { z } from 'zod';
import { simulateMicrogrid } from '../../packages/scientific-engine/src';
import { balance, gridSchema, type GridDesign } from './grid';

export const dispatchSettings = z.strictObject({
  durationHours: z.number().min(1 / 3600).max(24),
  capacityKWh: z.number().min(0).max(1000),
  initialSOC: z.number().min(0.2).max(1),
  maxPowerKW: z.number().min(0).max(1000),
});
export const dispatchScenario = z.strictObject({ design: gridSchema, settings: dispatchSettings });
export type DispatchSettings = z.infer<typeof dispatchSettings>;
export const exampleDispatch: DispatchSettings = { durationHours: 1, capacityKWh: 10, initialSOC: 0.5, maxPowerKW: 4 };

export function modelDispatch(design: GridDesign, settings: DispatchSettings) {
  if (design.nodes.filter(node => node.kind === 'bus').length !== 1) throw new RangeError('Dispatch requires one bus');
  const connected = balance(design).connected;
  const sum = (kind: 'solar' | 'wind' | 'load') => design.nodes.reduce(
    (total, node) => node.kind === kind && connected.has(node.id) ? total + node.kw : total, 0,
  );
  const storage = design.nodes.some(node => node.kind === 'battery' && connected.has(node.id));
  return simulateMicrogrid({
    capacityKWh: storage ? settings.capacityKWh : 0,
    minSOC: 0.2, maxSOC: 1, initialSOC: settings.initialSOC,
    chargeEfficiency: 0.9, dischargeEfficiency: 0.9,
    maxChargeKW: settings.maxPowerKW, maxDischargeKW: settings.maxPowerKW,
  }, [{
    durationHours: settings.durationHours, solarKW: sum('solar'), windKW: sum('wind'), loadKW: sum('load'),
    gridAvailable: design.nodes.some(node => node.kind === 'grid' && connected.has(node.id)),
  }]);
}
