import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import {
  LOCALES,
  PROFILE_VISIBILITIES,
  UNITS,
  WORKOUTS_VISIBILITIES,
} from '../../db/schema';
import { cleanText, emptyToNull, ianaTimeZone } from '../../common';
import { MAX_BIO_LENGTH, NICKNAME_PATTERN } from './users.constants';

const name = z.string().trim().max(100).nullable().transform(emptyToNull);

const nickname = z
  .string()
  .trim()
  .toLowerCase()
  .nullable()
  .transform(emptyToNull)
  .refine((value) => value === null || NICKNAME_PATTERN.test(value), {
    message: 'must be 3-20 characters: a-z, 0-9 and _',
  });

export const patchCurrentUserSchema = z
  .strictObject({
    name: name.optional(),
    nickname: nickname.optional(),
    language: z.enum(LOCALES).optional(),
    units: z.enum(UNITS).optional(),
    timeZone: ianaTimeZone.optional(),
    avatarId: z.uuid().nullable().optional(),
    bio: cleanText({ max: MAX_BIO_LENGTH })
      .nullable()
      .transform(emptyToNull)
      .optional(),
    profileVisibility: z.enum(PROFILE_VISIBILITIES).optional(),
    workoutsVisibility: z.enum(WORKOUTS_VISIBILITIES).optional(),
  })
  .refine(
    (value) =>
      Object.values<unknown>(value).some((field) => field !== undefined),
    {
      message: 'must contain at least one field',
    },
  )
  .meta({ id: 'PatchCurrentUser' });

export class PatchCurrentUserDto extends createZodDto(patchCurrentUserSchema) {}

export type PatchCurrentUser = z.infer<typeof patchCurrentUserSchema>;
