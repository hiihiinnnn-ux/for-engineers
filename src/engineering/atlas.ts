import { z } from 'zod';
import type { IrradiationSummary } from './energy-data.mjs';

const numeric = z.union([z.number(), z.string().trim().regex(/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/).transform(Number)]);
export const atlasYears = { min: 2005, max: 2023 } as const;
export const atlasQuerySchema = z.strictObject({
  provider: z.enum(['nasa', 'pvgis']),
  latitude: numeric.pipe(z.number().min(-90).max(90)),
  longitude: numeric.pipe(z.number().min(-180).max(180)),
  year: numeric.pipe(z.number().int().min(atlasYears.min).max(atlasYears.max)),
});
export const atlasHandoffSchema = z.strictObject({
  location: atlasQuerySchema,
  capacityKWp: z.number().min(0).max(1_000_000),
  performanceRatio: z.number().min(0).max(1),
});
export type AtlasQuery = z.output<typeof atlasQuerySchema>;
export type AtlasHandoff = z.output<typeof atlasHandoffSchema>;
export type AtlasData = {
  provider: 'NASA POWER' | 'PVGIS';
  source: string;
  dataset: string;
  sourceUnits: string;
  year: number;
  latitude: number;
  longitude: number;
  resolution: 'daily' | 'monthly';
  retrievedAt: string;
  stale: boolean;
  irradiationUnit: string;
  rows: { period: string; irradiation: number | null; temperature: number | null; wind: number | null }[];
  summary: IrradiationSummary;
};
