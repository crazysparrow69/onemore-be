import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { cursorParam, limitParam } from '../../common';
import { FOLLOW_STATE_VALUES } from '../access';
import {
  MAX_USER_ID_LENGTH,
  USER_LIST_DEFAULT_LIMIT,
  USER_LIST_MAX_LIMIT,
} from './follows.constants';

export const userIdSchema = z.string().min(1).max(MAX_USER_ID_LENGTH);

export class UserIdParamsDto extends createZodDto(
  z.object({ userId: userIdSchema }).meta({ id: 'UserIdParams' }),
) {}

export const userListQuerySchema = z
  .object({
    cursor: cursorParam(userIdSchema).optional(),
    limit: limitParam({
      defaultLimit: USER_LIST_DEFAULT_LIMIT,
      maxLimit: USER_LIST_MAX_LIMIT,
    }),
  })
  .meta({ id: 'UserListQuery' });

export class UserListQueryDto extends createZodDto(userListQuerySchema) {}

export const followResultSchema = z
  .object({ follow: z.enum(FOLLOW_STATE_VALUES) })
  .meta({ id: 'FollowResult' });

export class FollowResultDto extends createZodDto(followResultSchema) {}

export type UserListQuery = z.output<typeof userListQuerySchema>;
export type FollowResult = z.infer<typeof followResultSchema>;
