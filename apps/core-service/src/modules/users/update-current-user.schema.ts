import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { ianaTimeZone } from '../../common';
import { LOCALES, UNITS } from '../../db/schema';

export const updateCurrentUserSchema = z
  .strictObject({
    language: z.enum(LOCALES),
    timeZone: ianaTimeZone,
    units: z.enum(UNITS).optional(),
  })
  .meta({ id: 'UpdateCurrentUser' });

export class UpdateCurrentUserDto extends createZodDto(
  updateCurrentUserSchema,
) {}

export type UpdateCurrentUser = z.infer<typeof updateCurrentUserSchema>;
