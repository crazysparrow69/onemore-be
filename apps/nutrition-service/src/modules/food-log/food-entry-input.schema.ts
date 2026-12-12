import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { daysBetween, createIdParamsDto, localDate } from '../../common';
import { MEALS } from '../../db/schema';
import { MAX_AMOUNT, MIN_AMOUNT } from '../foods';

export const MAX_ENTRIES_PER_DAY = 100;
export const MAX_DAYS_IN_RANGE = 62;

const tenth = (value: number) => Math.round(value * 10) / 10;

export const foodEntryInputSchema = z
  .strictObject({
    localDate,
    meal: z.enum(MEALS),
    foodId: z.uuid().optional().meta({
      description:
        'The food to eat, required for a new entry. For an entry that already exists it is ignored: the entry keeps its own food and values, so it can be edited after its food was deleted',
    }),
    amount: z.number().min(MIN_AMOUNT).max(MAX_AMOUNT).transform(tenth).meta({
      description:
        'How much was eaten, in the unit of the food. The service computes calories and macros',
    }),
  })
  .meta({ id: 'FoodEntryInput' });

export class FoodEntryInputDto extends createZodDto(foodEntryInputSchema) {}

export type FoodEntryInput = z.output<typeof foodEntryInputSchema>;

export class FoodEntryIdParamsDto extends createIdParamsDto(
  'FoodEntryIdParams',
) {}

export const dayParamsSchema = z
  .object({ date: localDate })
  .meta({ id: 'DayParams' });

export class DayParamsDto extends createZodDto(dayParamsSchema) {}

export const daysQuerySchema = z
  .object({ from: localDate, to: localDate })
  .refine(
    ({ from, to }) => {
      const span = daysBetween(from, to);
      return span >= 0 && span < MAX_DAYS_IN_RANGE;
    },
    { message: `from must not be after to, at most ${MAX_DAYS_IN_RANGE} days` },
  )
  .meta({ id: 'DaysQuery' });

export class DaysQueryDto extends createZodDto(daysQuerySchema) {}
