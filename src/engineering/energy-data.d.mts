export interface IrradiationInput {
  year: number; resolution: 'daily' | 'monthly'; irradiationUnit: string;
  rows: ReadonlyArray<{period: string; irradiation: number | null}>;
}
export interface Coverage {
  expected: number; valid: number; coverage: number; complete: boolean;
  observedKWhM2: number; totalKWhM2: number | null; meanDailyKWhM2: number | null;
}
export interface IrradiationSummary {
  year: number; resolution: 'daily' | 'monthly'; unit: 'kWh/m²';
  monthly: Array<Coverage & {period: string; days: number}>;
  annual: Coverage & {days: number};
}
export function summarizeIrradiation(data: IrradiationInput): IrradiationSummary;
export function estimateHorizontalPV(summary: IrradiationSummary, capacityKWp: number, performanceRatio: number): {
  model: 'horizontal-irradiation-pr-v1'; capacityKWp: number; performanceRatio: number;
  monthly: Array<{period: string; energyKWh: number | null}>; annualKWh: number | null;
};
