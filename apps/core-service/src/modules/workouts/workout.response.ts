import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { EXERCISE_TYPES } from '../../db/schema';
import { dateResponse, instantResponse, pageResponse } from '../../common';
import { setValuesResponse } from '../exercises';
import { photoSchema } from '../media';

const summary = z
  .object({
    durationS: z.number().int(),
    volumeKg: z.number(),
    setCount: z.number().int(),
    exerciseCount: z.number().int(),
  })
  .meta({ id: 'WorkoutTotals' });

const workoutSet = z
  .object({ ...setValuesResponse, completedAt: instantResponse.nullable() })
  .meta({ id: 'WorkoutSet' });

const workoutExercise = z
  .object({
    id: z.uuid(),
    exerciseId: z.uuid(),
    name: z.string(),
    image: z.string().nullable(),
    type: z.enum(EXERCISE_TYPES),
    custom: z.boolean(),
    notes: z.string().nullable(),
    restSeconds: z.number().int().nullable(),
    sets: z.array(workoutSet),
  })
  .meta({ id: 'WorkoutExercise' });

const base = {
  id: z.uuid(),
  templateId: z.uuid().nullable(),
  name: z.string(),
  notes: z.string().nullable(),
  startedAt: instantResponse,
  endedAt: instantResponse,
  localDate: dateResponse,
  timeZone: z.string(),
  summary,
};

export const workoutDetailsSchema = z
  .object({
    ...base,
    exercises: z.array(workoutExercise),
    media: z.array(photoSchema),
  })
  .meta({ id: 'WorkoutDetails' });

export const workoutListItemSchema = z
  .object({
    ...base,
    exercises: z.array(
      z.object({
        exerciseId: z.uuid(),
        name: z.string(),
        image: z.string().nullable(),
        setCount: z.number().int(),
      }),
    ),
  })
  .meta({ id: 'WorkoutSummary' });

export const workoutListResponseSchema = pageResponse(
  workoutListItemSchema,
  'WorkoutListResponse',
);

const cardExercise = z
  .object({
    exerciseId: z.uuid(),
    name: z.string(),
    type: z.enum(EXERCISE_TYPES),
    setCount: z.number().int(),
    bestSet: z.object(setValuesResponse).meta({ id: 'BestSet' }).nullable(),
  })
  .meta({ id: 'WorkoutCardExercise' });

export const workoutCardSchema = z
  .object({
    id: z.uuid(),
    name: z.string(),
    startedAt: instantResponse,
    localDate: dateResponse,
    summary,
    exercises: z.array(cardExercise),
  })
  .meta({ id: 'WorkoutCard' });

const previousSet = z.object(setValuesResponse).meta({ id: 'PreviousSet' });

export const previousSetsResponseSchema = z
  .object({
    items: z.array(
      z
        .object({
          exerciseId: z.uuid(),
          workoutId: z.uuid(),
          startedAt: instantResponse,
          localDate: dateResponse,
          restSeconds: z.number().int().nullable(),
          sets: z.array(previousSet),
        })
        .meta({ id: 'PreviousExercise' }),
    ),
  })
  .meta({ id: 'PreviousSetsResponse' });

export class PreviousSetsResponseDto extends createZodDto(
  previousSetsResponseSchema,
) {}

export class WorkoutDetailsDto extends createZodDto(workoutDetailsSchema) {}
export class WorkoutListResponseDto extends createZodDto(
  workoutListResponseSchema,
) {}

export type WorkoutCard = z.infer<typeof workoutCardSchema>;
export type WorkoutDetails = z.infer<typeof workoutDetailsSchema>;
export type WorkoutListItem = z.infer<typeof workoutListItemSchema>;
export type WorkoutListResponse = z.infer<typeof workoutListResponseSchema>;
export type PreviousSetsResponse = z.infer<typeof previousSetsResponseSchema>;
export type WorkoutTotals = z.infer<typeof summary>;
