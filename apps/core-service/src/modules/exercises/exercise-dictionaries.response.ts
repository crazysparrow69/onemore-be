import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { LOCALES } from '../../db/schema/locales';
import { FIELD_REQUIREMENTS, SET_FIELDS } from './set-rules';

const option = z.object({ id: z.string(), label: z.string() });

export const exerciseDictionariesSchema = z
  .object({
    locale: z.enum(LOCALES),
    muscleGroups: z.array(
      z.object({
        id: z.string(),
        label: z.string(),
        muscles: z.array(option.extend({ primaryOnly: z.boolean() })),
      }),
    ),
    equipment: z.array(option),
    types: z.array(
      option.extend({
        example: z.string(),
        fields: z.array(
          z.object({
            id: z.enum(SET_FIELDS),
            requirement: z.enum(FIELD_REQUIREMENTS),
            min: z.number(),
            max: z.number(),
          }),
        ),
      }),
    ),
    categories: z.array(option),
    levels: z.array(option),
    forces: z.array(option),
    mechanics: z.array(option),
  })
  .meta({ id: 'ExerciseDictionaries' });

export class ExerciseDictionariesDto extends createZodDto(
  exerciseDictionariesSchema,
) {}

export type ExerciseDictionaries = z.infer<typeof exerciseDictionariesSchema>;
