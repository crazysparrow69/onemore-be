import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import {
  cleanText,
  createIdParamsDto,
  MAX_NAME_LENGTH,
  pageResponse,
  paginationShape,
  instantResponse,
} from '../../common';
import {
  EQUIPMENT,
  EXERCISE_CATEGORIES,
  EXERCISE_FORCES,
  EXERCISE_LEVELS,
  EXERCISE_MECHANICS,
  EXERCISE_SOURCES,
  EXERCISE_TYPES,
  MUSCLES,
  PRIMARY_MUSCLES,
} from '../../db/schema';
import { checkMuscles } from './exercise-input.schema';
import {
  CATALOG_DEFAULT_LIMIT,
  CATALOG_MAX_LIMIT,
  CATALOG_SEARCH_MAX_LENGTH,
  CATALOG_STATUSES,
  MAX_ALIAS_LENGTH,
  MAX_ALIASES,
  MAX_INSTRUCTION_STEPS,
  MAX_PRIMARY_MUSCLES,
  MAX_STEP_LENGTH,
} from './exercises.constants';

export class CatalogExerciseIdParamsDto extends createIdParamsDto(
  'CatalogExerciseIdParams',
) {}

export const catalogListQuerySchema = z
  .object({
    q: z.string().trim().max(CATALOG_SEARCH_MAX_LENGTH).optional(),
    status: z.enum(CATALOG_STATUSES).default('active'),
    ...paginationShape({
      defaultLimit: CATALOG_DEFAULT_LIMIT,
      maxLimit: CATALOG_MAX_LIMIT,
    }),
  })
  .meta({ id: 'CatalogExerciseListQuery' });

export class CatalogListQueryDto extends createZodDto(catalogListQuerySchema) {}

const translationInputSchema = z
  .strictObject({
    name: cleanText({ min: 2, max: MAX_NAME_LENGTH }),
    instructions: z
      .array(z.string().trim().max(MAX_STEP_LENGTH))
      .max(MAX_INSTRUCTION_STEPS)
      .transform((steps) => steps.filter((step) => step.length > 0))
      .default([]),
    aliases: z
      .array(z.string().trim().max(MAX_ALIAS_LENGTH))
      .max(MAX_ALIASES)
      .transform((aliases) => [
        ...new Set(aliases.filter((alias) => alias.length > 0)),
      ])
      .default([]),
  })
  .meta({ id: 'CatalogTranslationInput' });

export const catalogExerciseInputSchema = z
  .strictObject({
    type: z.enum(EXERCISE_TYPES),
    primaryMuscles: z
      .array(z.enum(PRIMARY_MUSCLES))
      .min(1)
      .max(MAX_PRIMARY_MUSCLES),
    secondaryMuscles: z.array(z.enum(MUSCLES)).max(MUSCLES.length).default([]),
    equipment: z.enum(EQUIPMENT).default('none'),
    category: z.enum(EXERCISE_CATEGORIES).nullable().default(null),
    force: z.enum(EXERCISE_FORCES).nullable().default(null),
    mechanic: z.enum(EXERCISE_MECHANICS).nullable().default(null),
    level: z.enum(EXERCISE_LEVELS).nullable().default(null),
    photoId: z.uuid().nullable().default(null),
    translations: z.strictObject({
      en: translationInputSchema,
      uk: translationInputSchema,
    }),
  })
  .superRefine(checkMuscles)
  .meta({ id: 'CatalogExerciseInput' });

export class CatalogExerciseInputDto extends createZodDto(
  catalogExerciseInputSchema,
) {}

export const catalogListItemSchema = z
  .object({
    id: z.uuid(),
    name: z.string(),
    type: z.enum(EXERCISE_TYPES),
    primaryMuscles: z.array(z.enum(PRIMARY_MUSCLES)),
    equipment: z.enum(EQUIPMENT),
    image: z.string().nullable(),
    curated: z.boolean().meta({
      description: 'Edited by an admin; the seed no longer overwrites it',
    }),
    archived: z.boolean(),
    usersCount: z.number().int(),
  })
  .meta({ id: 'CatalogExerciseListItem' });

export const catalogListSchema = pageResponse(
  catalogListItemSchema,
  'CatalogExerciseList',
);

export class CatalogExerciseListDto extends createZodDto(catalogListSchema) {}

const translationSchema = z
  .object({
    name: z.string(),
    instructions: z.array(z.string()),
    aliases: z.array(z.string()),
  })
  .meta({ id: 'CatalogTranslation' });

export const catalogDetailsSchema = z
  .object({
    id: z.uuid(),
    source: z.enum(EXERCISE_SOURCES),
    type: z.enum(EXERCISE_TYPES),
    primaryMuscles: z.array(z.enum(PRIMARY_MUSCLES)),
    secondaryMuscles: z.array(z.enum(MUSCLES)),
    equipment: z.enum(EQUIPMENT),
    category: z.enum(EXERCISE_CATEGORIES).nullable(),
    force: z.enum(EXERCISE_FORCES).nullable(),
    mechanic: z.enum(EXERCISE_MECHANICS).nullable(),
    level: z.enum(EXERCISE_LEVELS).nullable(),
    photoId: z.uuid().nullable(),
    imageKeys: z.array(z.string()),
    translations: z.object({
      en: translationSchema.nullable(),
      uk: translationSchema.nullable(),
    }),
    curated: z.boolean(),
    archivedAt: instantResponse.nullable(),
    usersCount: z.number().int(),
    typeLocked: z.boolean().meta({
      description:
        'true when the exercise is used in a workout or a program, so its type can no longer change',
    }),
  })
  .meta({ id: 'CatalogExerciseDetails' });

export class CatalogExerciseDetailsDto extends createZodDto(
  catalogDetailsSchema,
) {}

export type CatalogListQuery = z.output<typeof catalogListQuerySchema>;
export type CatalogExerciseInput = z.output<typeof catalogExerciseInputSchema>;
export type CatalogList = z.infer<typeof catalogListSchema>;
export type CatalogExerciseDetails = z.infer<typeof catalogDetailsSchema>;
