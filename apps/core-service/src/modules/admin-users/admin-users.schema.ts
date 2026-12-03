import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import {
  instantResponse,
  multilineText,
  pageResponse,
  paginationShape,
} from '../../common';
import { USER_ROLES } from '../../db/schema';
import { userIdSchema } from '../follows';
import {
  ADMIN_USER_FILTERS,
  ADMIN_USERS_DEFAULT_LIMIT,
  ADMIN_USERS_MAX_LIMIT,
  MAX_BLOCK_REASON,
  MAX_SEARCH_LENGTH,
} from './admin-users.constants';

export class AdminUserIdParamsDto extends createZodDto(
  z.object({ userId: userIdSchema }).meta({ id: 'AdminUserIdParams' }),
) {}

export const adminUserListQuerySchema = z
  .object({
    query: z.string().trim().max(MAX_SEARCH_LENGTH).optional(),
    filter: z.enum(ADMIN_USER_FILTERS).default('all'),
    ...paginationShape({
      defaultLimit: ADMIN_USERS_DEFAULT_LIMIT,
      maxLimit: ADMIN_USERS_MAX_LIMIT,
    }),
  })
  .meta({ id: 'AdminUserListQuery' });

export class AdminUserListQueryDto extends createZodDto(
  adminUserListQuerySchema,
) {}

export const blockUserInputSchema = z
  .strictObject({
    reason: multilineText(MAX_BLOCK_REASON),
  })
  .meta({ id: 'BlockUserInput' });

export class BlockUserInputDto extends createZodDto(blockUserInputSchema) {}

export const adminUserRowSchema = z
  .object({
    id: z.string(),
    email: z.string(),
    nickname: z.string().nullable(),
    name: z.string().nullable(),
    avatar: z.string().nullable(),
    role: z.enum(USER_ROLES),
    blockedAt: instantResponse.nullable(),
    createdAt: instantResponse,
  })
  .meta({ id: 'AdminUserRow' });

export const adminUserPageSchema = pageResponse(
  adminUserRowSchema,
  'AdminUserPage',
);

export class AdminUserPageDto extends createZodDto(adminUserPageSchema) {}

export const adminUserDetailsSchema = adminUserRowSchema
  .extend({
    language: z.string(),
    onboardedAt: instantResponse.nullable(),
    blockReason: z.string().nullable(),
    blockedByNickname: z.string().nullable(),
    lastWorkoutAt: instantResponse.nullable(),
    counts: z.object({
      workouts: z.number().int(),
      posts: z.number().int(),
      comments: z.number().int(),
      followers: z.number().int(),
      following: z.number().int(),
      reportsAgainst: z.number().int(),
      reportsFiled: z.number().int(),
    }),
  })
  .meta({ id: 'AdminUserDetails' });

export class AdminUserDetailsDto extends createZodDto(adminUserDetailsSchema) {}

export const adminStatsSchema = z
  .object({
    users: z.number().int(),
    newUsers7d: z.number().int(),
    newUsers30d: z.number().int(),
    blockedUsers: z.number().int(),
    activeUsers7d: z.number().int(),
    workouts7d: z.number().int(),
    posts7d: z.number().int(),
    comments7d: z.number().int(),
    openReports: z.number().int(),
  })
  .meta({ id: 'AdminStats' });

export class AdminStatsDto extends createZodDto(adminStatsSchema) {}

export type AdminUserListQuery = z.output<typeof adminUserListQuerySchema>;
export type BlockUserInput = z.output<typeof blockUserInputSchema>;
export type AdminUserRow = z.infer<typeof adminUserRowSchema>;
export type AdminUserPage = z.infer<typeof adminUserPageSchema>;
export type AdminUserDetails = z.infer<typeof adminUserDetailsSchema>;
export type AdminStats = z.infer<typeof adminStatsSchema>;
