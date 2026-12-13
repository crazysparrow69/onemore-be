import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { instantResponse } from '../../common';
import { AMOUNT_UNITS } from '../../db/schema';
import { FOOD_KINDS } from './foods.constants';

const baseSchema = z
  .object({
    caloriesKcal: z.number(),
    proteinG: z.number().nullable(),
    fatG: z.number().nullable(),
    carbsG: z.number().nullable(),
  })
  .meta({
    id: 'FoodBase',
    description:
      'Values per 100 g, 100 ml, 1 pcs or 1 serving, by the unit of the food',
  });

export const foodResponseSchema = z
  .object({
    id: z.uuid(),
    kind: z.enum(FOOD_KINDS).meta({
      description:
        'user: the food of the caller. catalog: a standard food shared by everyone, read-only',
    }),
    catalogFoodId: z.uuid().nullable().meta({
      description:
        'For a food of the caller: the catalog food it was copied from. Otherwise null',
    }),
    name: z.string(),
    unit: z.enum(AMOUNT_UNITS),
    base: baseSchema,
    note: z.string().nullable(),
    usualAmount: z.number().nullable().meta({
      description:
        'The usual portion: the median of the last five amounts, in the unit of the food. For a catalog food that was never eaten it is the default portion of the catalog',
    }),
    recentAmounts: z.array(z.number()).meta({
      description: 'Up to five last amounts, the newest first',
    }),
    useCount: z.number().int(),
    lastUsedAt: instantResponse.nullable(),
  })
  .meta({ id: 'Food' });

export const myFoodListResponseSchema = z
  .object({ items: z.array(foodResponseSchema), total: z.number().int() })
  .meta({ id: 'MyFoodListResponse' });

export const foodListResponseSchema = z
  .object({ items: z.array(foodResponseSchema) })
  .meta({ id: 'FoodListResponse' });

export class FoodResponseDto extends createZodDto(foodResponseSchema) {}
export class FoodListResponseDto extends createZodDto(foodListResponseSchema) {}
export class MyFoodListResponseDto extends createZodDto(
  myFoodListResponseSchema,
) {}

export type FoodResponse = z.infer<typeof foodResponseSchema>;
export type FoodListResponse = z.infer<typeof foodListResponseSchema>;
export type MyFoodListResponse = z.infer<typeof myFoodListResponseSchema>;
