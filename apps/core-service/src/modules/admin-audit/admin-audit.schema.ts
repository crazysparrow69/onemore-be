import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import {
  cursorPageResponse,
  cursorParam,
  instantResponse,
  limitParam,
} from '../../common';
import { ADMIN_ACTIONS, ADMIN_TARGETS } from '../../db/schema';
import {
  ACTIONS_DEFAULT_LIMIT,
  ACTIONS_MAX_LIMIT,
} from './admin-audit.constants';

export const actionListQuerySchema = z
  .object({
    cursor: cursorParam(z.uuid()).optional(),
    limit: limitParam({
      defaultLimit: ACTIONS_DEFAULT_LIMIT,
      maxLimit: ACTIONS_MAX_LIMIT,
    }),
  })
  .meta({ id: 'AdminActionListQuery' });

export class ActionListQueryDto extends createZodDto(actionListQuerySchema) {}

export const adminActionSchema = z
  .object({
    id: z.uuid(),
    action: z.enum(ADMIN_ACTIONS),
    adminNickname: z.string().nullable(),
    targetType: z.enum(ADMIN_TARGETS),
    targetId: z.string(),
    targetLabel: z.string().nullable(),
    note: z.string().nullable(),
    createdAt: instantResponse,
  })
  .meta({ id: 'AdminAction' });

export const adminActionPageSchema = cursorPageResponse(
  adminActionSchema,
  'AdminActionPage',
);

export class AdminActionPageDto extends createZodDto(adminActionPageSchema) {}

export type ActionListQuery = z.output<typeof actionListQuerySchema>;
export type AdminActionResponse = z.infer<typeof adminActionSchema>;
export type AdminActionPage = z.infer<typeof adminActionPageSchema>;
