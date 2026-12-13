import { z } from 'zod';
import {
  CATALOG_CATEGORIES,
  CATALOG_SOURCES,
  CATALOG_UNITS,
} from '../../db/schema';

const names = z.strictObject({
  name: z.string().trim().min(1).max(200),
  aliases: z.array(z.string().trim().min(1).max(200)).max(20),
});

export const catalogSeedItemSchema = z.strictObject({
  source: z.enum(CATALOG_SOURCES),
  sourceId: z.string().min(1).max(40),
  category: z.enum(CATALOG_CATEGORIES),
  unit: z.enum(CATALOG_UNITS),
  defaultAmount: z.number().positive().max(99999),
  featured: z.boolean().default(false),
  energyCheck: z.boolean().default(true),
  base: z.strictObject({
    caloriesKcal: z.number().min(0).max(10000),
    proteinG: z.number().min(0).max(1000),
    fatG: z.number().min(0).max(1000),
    carbsG: z.number().min(0).max(1000),
  }),
  names: z.strictObject({ uk: names, en: names }),
});

export const catalogSeedSchema = z.array(catalogSeedItemSchema).min(1);

export type CatalogSeedItem = z.output<typeof catalogSeedItemSchema>;
