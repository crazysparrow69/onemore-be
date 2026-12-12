import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { instantResponse } from '../../common';
import { AMOUNT_UNITS } from '../../db/schema';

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
    name: z.string(),
    unit: z.enum(AMOUNT_UNITS),
    base: baseSchema,
    note: z.string().nullable(),
    usualAmount: z.number().nullable().meta({
      description:
        'The usual portion: the median of the last five amounts, in the unit of the food',
    }),
    recentAmounts: z.array(z.number()).meta({
      description: 'Up to five last amounts, the newest first',
    }),
    useCount: z.number().int(),
    lastUsedAt: instantResponse,
  })
  .meta({ id: 'Food' });

export const foodListResponseSchema = z
  .object({ items: z.array(foodResponseSchema) })
  .meta({ id: 'FoodListResponse' });

export class FoodResponseDto extends createZodDto(foodResponseSchema) {}
export class FoodListResponseDto extends createZodDto(foodListResponseSchema) {}

export type FoodResponse = z.infer<typeof foodResponseSchema>;
export type FoodListResponse = z.infer<typeof foodListResponseSchema>;
