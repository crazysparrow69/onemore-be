import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  numeric,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { oneOf } from './checks';
import { timestamps } from './columns';
import { nutritionSchema } from './nutrition-schema';

export const CATALOG_SOURCES = [
  'usda_sr',
  'usda_foundation',
  'usda_fndds',
  'ciqual',
] as const;
export type CatalogSource = (typeof CATALOG_SOURCES)[number];

export const CATALOG_CATEGORIES = [
  'fruit',
  'veg',
  'grain',
  'bread',
  'dairy',
  'egg',
  'meat',
  'fish',
  'legume',
  'nut',
  'fat',
  'sweet',
  'drink',
  'dish',
] as const;
export type CatalogCategory = (typeof CATALOG_CATEGORIES)[number];

export const CATALOG_LOCALES = ['uk', 'en'] as const;
export type CatalogLocale = (typeof CATALOG_LOCALES)[number];

export const CATALOG_UNITS = ['g', 'ml', 'pcs', 'serving'] as const;
export type CatalogUnit = (typeof CATALOG_UNITS)[number];

const baseValue = (name: string) =>
  numeric(name, { precision: 8, scale: 2, mode: 'number' });

export const catalogFoods = nutritionSchema.table(
  'catalog_foods',
  {
    id: uuid('id').primaryKey(),
    source: text('source').$type<CatalogSource>().notNull(),
    sourceId: text('source_id').notNull(),
    category: text('category').$type<CatalogCategory>().notNull(),
    unit: text('unit').$type<CatalogUnit>().notNull(),
    baseCaloriesKcal: baseValue('base_calories_kcal').notNull(),
    baseProteinG: baseValue('base_protein_g').notNull(),
    baseFatG: baseValue('base_fat_g').notNull(),
    baseCarbsG: baseValue('base_carbs_g').notNull(),
    defaultAmount: numeric('default_amount', {
      precision: 7,
      scale: 1,
      mode: 'number',
    }).notNull(),
    featured: boolean('featured').notNull().default(false),
    ...timestamps,
  },
  (table) => [
    unique('catalog_foods_source_unique').on(table.source, table.sourceId),
    check('catalog_foods_source_check', oneOf('source', CATALOG_SOURCES)),
    check(
      'catalog_foods_category_check',
      oneOf('category', CATALOG_CATEGORIES),
    ),
    check('catalog_foods_unit_check', oneOf('unit', CATALOG_UNITS)),
    check(
      'catalog_foods_values_check',
      sql`${table.baseCaloriesKcal} between 0 and 10000 and ${table.baseProteinG} between 0 and 1000 and ${table.baseFatG} between 0 and 1000 and ${table.baseCarbsG} between 0 and 1000`,
    ),
    check(
      'catalog_foods_default_amount_check',
      sql`${table.defaultAmount} > 0`,
    ),
  ],
);

export const catalogFoodTranslations = nutritionSchema.table(
  'catalog_food_translations',
  {
    catalogFoodId: uuid('catalog_food_id')
      .notNull()
      .references(() => catalogFoods.id, { onDelete: 'cascade' }),
    locale: text('locale').$type<CatalogLocale>().notNull(),
    name: text('name').notNull(),
    nameKey: text('name_key').notNull(),
    searchKey: text('search_key').notNull(),
  },
  (table) => [
    primaryKey({
      name: 'catalog_food_translations_pk',
      columns: [table.catalogFoodId, table.locale],
    }),
    check(
      'catalog_food_translations_locale_check',
      oneOf('locale', CATALOG_LOCALES),
    ),
    check(
      'catalog_food_translations_name_check',
      sql`char_length(${table.name}) between 1 and 200`,
    ),
  ],
);

export const userCatalogFoodUsage = nutritionSchema.table(
  'user_catalog_food_usage',
  {
    userId: text('user_id').notNull(),
    catalogFoodId: uuid('catalog_food_id')
      .notNull()
      .references(() => catalogFoods.id, { onDelete: 'cascade' }),
    recentAmounts: jsonb('recent_amounts')
      .$type<number[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    usualAmount: numeric('usual_amount', {
      precision: 7,
      scale: 1,
      mode: 'number',
    }),
    useCount: integer('use_count').notNull().default(0),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    primaryKey({
      name: 'user_catalog_food_usage_pk',
      columns: [table.userId, table.catalogFoodId],
    }),
    index('user_catalog_food_usage_user_last_used_idx').on(
      table.userId,
      sql`${table.lastUsedAt} desc`,
    ),
    check(
      'user_catalog_food_usage_usual_amount_check',
      sql`${table.usualAmount} is null or ${table.usualAmount} > 0`,
    ),
    check(
      'user_catalog_food_usage_use_count_check',
      sql`${table.useCount} >= 0`,
    ),
  ],
);
