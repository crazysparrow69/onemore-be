import { sql } from 'drizzle-orm';
import {
  check,
  date,
  index,
  integer,
  jsonb,
  numeric,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { catalogFoods } from './catalog';
import { oneOf } from './checks';
import { timestamps } from './columns';
import { nutritionSchema } from './nutrition-schema';

export const MEALS = ['breakfast', 'lunch', 'dinner', 'snack'] as const;
export type Meal = (typeof MEALS)[number];

export const AMOUNT_UNITS = ['g', 'ml', 'pcs', 'serving'] as const;
export type AmountUnit = (typeof AMOUNT_UNITS)[number];

const macro = (name: string) =>
  numeric(name, { precision: 5, scale: 1, mode: 'number' });

const baseValue = (name: string) =>
  numeric(name, { precision: 8, scale: 2, mode: 'number' });

export const userFoods = nutritionSchema.table(
  'user_foods',
  {
    id: uuid('id').primaryKey(),
    userId: text('user_id').notNull(),
    name: text('name').notNull(),
    nameKey: text('name_key').notNull(),
    unit: text('unit').$type<AmountUnit>().notNull(),
    baseCaloriesKcal: baseValue('base_calories_kcal').notNull(),
    baseProteinG: baseValue('base_protein_g'),
    baseFatG: baseValue('base_fat_g'),
    baseCarbsG: baseValue('base_carbs_g'),
    note: text('note'),
    catalogFoodId: uuid('catalog_food_id').references(() => catalogFoods.id, {
      onDelete: 'set null',
    }),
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
    ...timestamps,
  },
  (table) => [
    unique('user_foods_user_name_key_unique').on(table.userId, table.nameKey),
    index('user_foods_user_last_used_idx').on(
      table.userId,
      sql`${table.lastUsedAt} desc`,
    ),
    check(
      'user_foods_name_check',
      sql`char_length(${table.name}) between 1 and 200 and char_length(${table.nameKey}) between 1 and 200`,
    ),
    check('user_foods_unit_check', oneOf('unit', AMOUNT_UNITS)),
    check(
      'user_foods_note_check',
      sql`${table.note} is null or char_length(${table.note}) between 1 and 2000`,
    ),
    check(
      'user_foods_values_check',
      sql`${table.baseCaloriesKcal} between 0 and 10000 and (${table.baseProteinG} is null or ${table.baseProteinG} between 0 and 1000) and (${table.baseFatG} is null or ${table.baseFatG} between 0 and 1000) and (${table.baseCarbsG} is null or ${table.baseCarbsG} between 0 and 1000)`,
    ),
    check(
      'user_foods_usual_amount_check',
      sql`${table.usualAmount} is null or ${table.usualAmount} > 0`,
    ),
    check('user_foods_use_count_check', sql`${table.useCount} >= 0`),
  ],
);

export const foodEntries = nutritionSchema.table(
  'food_entries',
  {
    id: uuid('id').primaryKey(),
    userId: text('user_id').notNull(),
    localDate: date('local_date', { mode: 'string' }).notNull(),
    meal: text('meal').$type<Meal>().notNull(),
    name: text('name').notNull(),
    amount: numeric('amount', {
      precision: 7,
      scale: 1,
      mode: 'number',
    }).notNull(),
    unit: text('unit').$type<AmountUnit>().notNull(),
    caloriesKcal: integer('calories_kcal').notNull(),
    proteinG: macro('protein_g'),
    fatG: macro('fat_g'),
    carbsG: macro('carbs_g'),
    userFoodId: uuid('user_food_id').references(() => userFoods.id, {
      onDelete: 'set null',
    }),
    catalogFoodId: uuid('catalog_food_id').references(() => catalogFoods.id, {
      onDelete: 'set null',
    }),
    ...timestamps,
  },
  (table) => [
    index('food_entries_user_date_idx').on(table.userId, table.localDate),
    index('food_entries_user_catalog_created_idx')
      .on(table.userId, table.catalogFoodId, sql`${table.createdAt} desc`)
      .where(sql`${table.catalogFoodId} is not null`),
    check(
      'food_entries_one_food_check',
      sql`num_nonnulls(${table.userFoodId}, ${table.catalogFoodId}) <= 1`,
    ),
    index('food_entries_food_created_idx').on(
      table.userFoodId,
      sql`${table.createdAt} desc`,
    ),
    check('food_entries_meal_check', oneOf('meal', MEALS)),
    check('food_entries_unit_check', oneOf('unit', AMOUNT_UNITS)),
    check(
      'food_entries_name_check',
      sql`char_length(${table.name}) between 1 and 200`,
    ),
    check('food_entries_amount_check', sql`${table.amount} > 0`),
    check(
      'food_entries_values_check',
      sql`${table.caloriesKcal} between 0 and 10000 and (${table.proteinG} is null or ${table.proteinG} between 0 and 1000) and (${table.fatG} is null or ${table.fatG} between 0 and 1000) and (${table.carbsG} is null or ${table.carbsG} between 0 and 1000)`,
    ),
  ],
);
