import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { limitParam } from '../../common';
import { userIdSchema } from '../follows';
import {
  MAX_SEARCH_LENGTH,
  SEARCH_DEFAULT_LIMIT,
  SEARCH_MAX_LIMIT,
} from './profiles.constants';

export const searchUsersQuerySchema = z
  .object({
    query: z
      .string()
      .trim()
      .toLowerCase()
      .transform((value) => value.replace(/^@/, ''))
      .pipe(z.string().min(1).max(MAX_SEARCH_LENGTH)),
    cursor: z.string().min(1).max(MAX_SEARCH_LENGTH).optional(),
    limit: limitParam({
      defaultLimit: SEARCH_DEFAULT_LIMIT,
      maxLimit: SEARCH_MAX_LIMIT,
    }),
  })
  .meta({ id: 'SearchUsersQuery' });

export class SearchUsersQueryDto extends createZodDto(searchUsersQuerySchema) {}

export class NicknameParamsDto extends createZodDto(
  z
    .object({ nickname: z.string().trim().toLowerCase().min(1).max(20) })
    .meta({ id: 'NicknameParams' }),
) {}

export class UserWorkoutParamsDto extends createZodDto(
  z
    .object({ userId: userIdSchema, workoutId: z.uuid() })
    .meta({ id: 'UserWorkoutParams' }),
) {}

export type SearchUsersQuery = z.output<typeof searchUsersQuerySchema>;
