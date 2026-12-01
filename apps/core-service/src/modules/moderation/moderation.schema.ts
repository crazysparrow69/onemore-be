import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import {
  createIdParamsDto,
  cursorPageResponse,
  cursorParam,
  instantResponse,
  limitParam,
} from '../../common';
import { userIdSchema } from '../follows';
import { REPORT_REASONS, REPORT_TARGETS } from '../../db/schema';
import {
  REPORTS_DEFAULT_LIMIT,
  REPORTS_MAX_LIMIT,
} from './moderation.constants';

export const reportInputSchema = z
  .strictObject({
    targetType: z.enum(REPORT_TARGETS),
    targetId: userIdSchema,
    reason: z.enum(REPORT_REASONS),
  })
  .refine(
    (value) =>
      value.targetType === 'user' || z.uuid().safeParse(value.targetId).success,
    { path: ['targetId'], message: 'must be a uuid' },
  )
  .meta({ id: 'ReportInput' });

export class ReportInputDto extends createZodDto(reportInputSchema) {}

export class ModerationIdParamsDto extends createIdParamsDto(
  'ModerationIdParams',
) {}

export const reportListQuerySchema = z
  .object({
    cursor: cursorParam(z.uuid()).optional(),
    limit: limitParam({
      defaultLimit: REPORTS_DEFAULT_LIMIT,
      maxLimit: REPORTS_MAX_LIMIT,
    }),
  })
  .meta({ id: 'ReportListQuery' });

export class ReportListQueryDto extends createZodDto(reportListQuerySchema) {}

export const reportSchema = z
  .object({
    id: z.uuid(),
    targetType: z.enum(REPORT_TARGETS),
    targetId: z.string(),
    reason: z.enum(REPORT_REASONS),
    reporterNickname: z.string().nullable(),
    targetNickname: z.string().nullable(),
    targetText: z.string().nullable(),
    createdAt: instantResponse,
  })
  .meta({ id: 'Report' });

export const reportPageSchema = cursorPageResponse(reportSchema, 'ReportPage');

export class ReportPageDto extends createZodDto(reportPageSchema) {}

export type ReportInput = z.output<typeof reportInputSchema>;
export type ReportListQuery = z.output<typeof reportListQuerySchema>;
export type Report = z.infer<typeof reportSchema>;
export type ReportPage = z.infer<typeof reportPageSchema>;
