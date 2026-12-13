import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { cleanText, createIdParamsDto, multilineText } from '../../common';
import { AMOUNT_UNITS, CATALOG_LOCALES } from '../../db/schema';
import { baseAmountOf, normalizeToBase, type Nutrients } from './food-base';
import {
  DEFAULT_LOCALE,
  FOOD_NAME_MAX,
  FOOD_NOTE_MAX,
  MAX_AMOUNT,
  MAX_KCAL,
  MAX_MACRO_G,
  MIN_AMOUNT,
  MY_FOODS_LIMIT_DEFAULT,
  MY_FOODS_LIMIT_MAX,
  SEARCH_LIMIT_DEFAULT,
  SEARCH_LIMIT_MAX,
  SEARCH_QUERY_MAX,
} from './foods.constants';

const localeSchema = z.enum(CATALOG_LOCALES).default(DEFAULT_LOCALE).meta({
  description:
    'The language of the names of catalog foods. A catalog food is found by its names in every language',
});

const tenth = (value: number) => Math.round(value * 10) / 10;

const macro = z
  .number()
  .min(0)
  .max(MAX_MACRO_G)
  .transform(tenth)
  .nullable()
  .default(null);

function withinBase(base: Nutrients): boolean {
  const macros = [base.proteinG, base.fatG, base.carbsG];
  return (
    base.caloriesKcal <= MAX_KCAL &&
    macros.every((value) => value === null || value <= MAX_MACRO_G)
  );
}

export const foodInputSchema = z
  .strictObject({
    name: cleanText({ min: 1, max: FOOD_NAME_MAX }),
    unit: z.enum(AMOUNT_UNITS),
    perAmount: z
      .number()
      .min(MIN_AMOUNT)
      .max(MAX_AMOUNT)
      .nullable()
      .default(null)
      .meta({
        description:
          'The amount the nutrient values below are given for. Empty means the base of the unit: 100 g, 100 ml, 1 pcs, 1 serving. The service stores them per base',
      }),
    basedOnCatalogFoodId: z.uuid().nullable().default(null).meta({
      description:
        'Set when the food is a changed copy of a catalog food. Used only when the food is created',
    }),
    caloriesKcal: z.number().min(0).max(MAX_KCAL),
    proteinG: macro,
    fatG: macro,
    carbsG: macro,
    note: multilineText(FOOD_NOTE_MAX),
  })
  .transform((input, context) => {
    const base = normalizeToBase(
      {
        caloriesKcal: input.caloriesKcal,
        proteinG: input.proteinG,
        fatG: input.fatG,
        carbsG: input.carbsG,
      },
      input.perAmount ?? baseAmountOf(input.unit),
      input.unit,
    );
    if (!withinBase(base)) {
      context.addIssue({
        code: 'custom',
        path: ['perAmount'],
        message: 'the values per base amount are out of range',
      });
      return z.NEVER;
    }
    return {
      name: input.name,
      unit: input.unit,
      base,
      note: input.note,
      basedOnCatalogFoodId: input.basedOnCatalogFoodId,
    };
  })
  .meta({ id: 'FoodInput' });

export class FoodInputDto extends createZodDto(foodInputSchema) {}

export type FoodInput = z.output<typeof foodInputSchema>;

export const searchFoodsQuerySchema = z
  .object({
    q: z.string().trim().max(SEARCH_QUERY_MAX).default('').meta({
      description:
        'Part of the name. Empty returns the most recently used foods',
    }),
    limit: z.coerce
      .number()
      .int()
      .min(1)
      .max(SEARCH_LIMIT_MAX)
      .default(SEARCH_LIMIT_DEFAULT),
    locale: localeSchema,
  })
  .meta({ id: 'SearchFoodsQuery' });

export const catalogFoodQuerySchema = z
  .object({ locale: localeSchema })
  .meta({ id: 'CatalogFoodQuery' });

export class CatalogFoodQueryDto extends createZodDto(catalogFoodQuerySchema) {}

export const myFoodsQuerySchema = z
  .object({
    q: z.string().trim().max(SEARCH_QUERY_MAX).default(''),
    offset: z.coerce.number().int().min(0).default(0),
    limit: z.coerce
      .number()
      .int()
      .min(1)
      .max(MY_FOODS_LIMIT_MAX)
      .default(MY_FOODS_LIMIT_DEFAULT),
  })
  .meta({ id: 'MyFoodsQuery' });

export class MyFoodsQueryDto extends createZodDto(myFoodsQuerySchema) {}

export class SearchFoodsQueryDto extends createZodDto(searchFoodsQuerySchema) {}

export class FoodIdParamsDto extends createIdParamsDto('FoodIdParams') {}
