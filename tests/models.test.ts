import { expect, test } from 'vitest';
import { batteryEstimate, solarEstimate, windEstimate } from '@/engineering/models';
import { calculate, windCurve } from '@/engineering/labs';
import { balance, exampleGrid, gridSchema } from '@/engineering/grid';
import { exampleDispatch, modelDispatch } from '@/engineering/dispatch';

const solar = { panels: 12, wattsPerPanel: 550, peakSunHours: 5, performanceRatio: 0.8 };
const wind = { airDensityKgM3: 1.225, rotorDiameterM: 10, windSpeedMS: 8, powerCoefficient: 0.4, ratedPowerKW: 20, cutInMS: 3, cutOutMS: 25 };
const battery = { nominalCapacityKWh: 10, initialSOC: 1, minimumSOC: 0.2, dischargeEfficiency: 0.9, constantLoadKW: 2 };

test('solar known case', () => {
  const result = solarEstimate(solar);
  expect(result.dcKWp).toBeCloseTo(6.6, 8);
  expect(result.dailyKWh).toBeCloseTo(26.4, 8);
});
test('solar invalid and zero sunlight', () => {
  expect(() => solarEstimate({ ...solar, panels: 1.5 })).toThrow();
  expect(() => solarEstimate({ ...solar, performanceRatio: 1.1 })).toThrow();
  expect(solarEstimate({ ...solar, peakSunHours: 0 }).dailyKWh).toBe(0);
});
test('wind cubic region', () => {
  const low = windEstimate({ ...wind, ratedPowerKW: 1000, windSpeedMS: 4 });
  const high = windEstimate({ ...wind, ratedPowerKW: 1000, windSpeedMS: 8 });
  expect(high.estimatedOutputKW).toBeCloseTo(8 * low.estimatedOutputKW, 8);
});
test('wind limits', () => {
  expect(windEstimate({ ...wind, windSpeedMS: 2 }).estimatedOutputKW).toBe(0);
  expect(windEstimate({ ...wind, windSpeedMS: 25 }).estimatedOutputKW).toBe(0);
  expect(windEstimate({ ...wind, ratedPowerKW: 1 }).estimatedOutputKW).toBe(1);
  expect(() => windEstimate({ ...wind, powerCoefficient: 0.7 })).toThrow();
});
test('battery reserve and efficiency', () => {
  const result = batteryEstimate(battery);
  expect(result.usableKWh).toBeCloseTo(7.2, 8);
  expect(result.runtimeHours).toBeCloseTo(3.6, 8);
});
test('battery rejects invalid values', () => {
  expect(() => batteryEstimate({ ...battery, initialSOC: 0.1 })).toThrow();
  expect(() => batteryEstimate({ ...battery, constantLoadKW: 0 })).toThrow();
  expect(() => batteryEstimate({ ...battery, dischargeEfficiency: NaN })).toThrow();
});

test('temperature coefficient and orientation scale the baseline independently', () => {
  const output = calculate('solar', { ...solar, cellTemperatureC: 45, coefficientPct: -0.35, orientationFactor: 0.9 });
  expect(output.adjustedDaily).toBeCloseTo(26.4 * 0.93 * 0.9, 8);
});
test('charging estimates include efficiency and report unavailable with zero power', () => {
  const input = { ...battery, initialSOC: 0.5, chargePowerKW: 2, chargeEfficiency: 0.9 };
  expect(calculate('battery', input).chargeHours).toBeCloseTo(5 / 1.8, 8);
  expect(calculate('battery', { ...input, chargePowerKW: 0 }).chargeHours).toBeNull();
});
test('curve includes the output discontinuities at switching speeds', () => {
  const curve = windCurve(wind);
  expect(curve.find(p => p[0] === 3)?.[1]).toBeGreaterThan(0);
  expect(curve.find(p => p[0] === 25)?.[1]).toBe(0);
});
test('steady planar heat conduction conserves flow through the wall', () => {
  const input = { conductivity: 0.8, area: 10, thickness: 0.2, hotC: 35, coldC: 25 };
  expect(calculate('thermal', input)).toEqual({ heatFlowW: 400, flux: 40, deltaK: 10 });
  expect(() => calculate('thermal', { ...input, thickness: 0 })).toThrow();
});
test('grid balances each connected island and ignores unwired loads', () => {
  const isolated = { id: 'solo', kind: 'load' as const, kw: 4, position: { x: 0, y: 0 } };
  const model = gridSchema.parse({ ...exampleGrid, nodes: [...exampleGrid.nodes, isolated] });
  expect(balance(model)).toMatchObject({ generation: 8.8, demand: 5, deficit: 0 });
  expect(balance(model).surplus).toBeCloseTo(3.8, 8);
  expect(gridSchema.safeParse({ ...exampleGrid, edges: [...exampleGrid.edges, { id: 'invalid', source: 'load', target: 'load' }] }).success).toBe(false);
  const island = gridSchema.parse({
    nodes: [...model.nodes, { id: 'second-bus', kind: 'bus', kw: 0, position: { x: 100, y: 100 } }],
    edges: [...model.edges, { id: 'isolated-edge', source: 'second-bus', target: isolated.id }],
  });
  expect(balance(island).deficit).toBe(4);
  expect(balance(island).connected.has(isolated.id)).toBe(true);
  expect(balance(island).energized.has(isolated.id)).toBe(false);
});

test('single-bus dispatch uses connected resources and conserves energy', () => {
  const withoutStorage = modelDispatch(exampleGrid, exampleDispatch);
  expect(withoutStorage.totals.curtailedKWh).toBeCloseTo(3.8);
  const battery = { id: 'battery', kind: 'battery' as const, kw: 0, position: { x: 240, y: 150 } };
  const withStorage = modelDispatch(gridSchema.parse({
    nodes: [...exampleGrid.nodes, battery], edges: [...exampleGrid.edges, { id: 'battery-bus', source: 'battery', target: 'bus' }],
  }), exampleDispatch);
  expect(withStorage.totals.chargeInputKWh).toBeCloseTo(3.8);
  expect(withStorage.energyResidualKWh).toBeCloseTo(0, 10);
  expect(() => modelDispatch({ ...exampleGrid, nodes: [...exampleGrid.nodes, { ...exampleGrid.nodes[2], id: 'bus-2' }] }, exampleDispatch)).toThrow('one bus');
});
