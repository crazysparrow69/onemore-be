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
import {
  REPORT_REASONS,
  REPORT_RESOLUTIONS,
  REPORT_TARGETS,
} from '../../db/schema';
import { photoSchema } from '../media';
import {
  ADMIN_POSTS_DEFAULT_LIMIT,
  ADMIN_POSTS_MAX_LIMIT,
  REPORTS_DEFAULT_LIMIT,
  REPORTS_MAX_LIMIT,
  REPORT_STATUSES,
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
    status: z.enum(REPORT_STATUSES).default('open'),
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
    targetAuthorId: z.string().nullable(),
    targetPostId: z.string().nullable(),
    targetPhotos: z.array(z.string()),
    targetExists: z.boolean(),
    targetHidden: z.boolean(),
    sameTargetOpenCount: z.number().int(),
    resolution: z.enum(REPORT_RESOLUTIONS).nullable(),
    resolvedAt: instantResponse.nullable(),
    resolvedByNickname: z.string().nullable(),
    createdAt: instantResponse,
  })
  .meta({ id: 'Report' });

export const reportPageSchema = cursorPageResponse(reportSchema, 'ReportPage');

export class ReportPageDto extends createZodDto(reportPageSchema) {}

export type ReportInput = z.output<typeof reportInputSchema>;
export type ReportListQuery = z.output<typeof reportListQuerySchema>;
export type Report = z.infer<typeof reportSchema>;
export type ReportPage = z.infer<typeof reportPageSchema>;

export const adminPostListQuerySchema = z
  .object({
    cursor: cursorParam(z.uuid()).optional(),
    limit: limitParam({
      defaultLimit: ADMIN_POSTS_DEFAULT_LIMIT,
      maxLimit: ADMIN_POSTS_MAX_LIMIT,
    }),
  })
  .meta({ id: 'AdminPostListQuery' });

export class AdminPostListQueryDto extends createZodDto(
  adminPostListQuerySchema,
) {}

export class AdminAuthorParamsDto extends createZodDto(
  z.object({ userId: userIdSchema }).meta({ id: 'AdminAuthorParams' }),
) {}

export const adminPostSchema = z
  .object({
    id: z.uuid(),
    authorId: z.string(),
    authorNickname: z.string().nullable(),
    text: z.string().nullable(),
    media: z.array(photoSchema),
    workoutName: z.string().nullable(),
    likeCount: z.number().int(),
    commentCount: z.number().int(),
    hidden: z.boolean(),
    createdAt: instantResponse,
  })
  .meta({ id: 'AdminPost' });

export class AdminPostDto extends createZodDto(adminPostSchema) {}

export const adminPostPageSchema = cursorPageResponse(
  adminPostSchema,
  'AdminPostPage',
);

export class AdminPostPageDto extends createZodDto(adminPostPageSchema) {}

export const adminCommentSchema = z
  .object({
    id: z.uuid(),
    postId: z.uuid(),
    authorId: z.string(),
    authorNickname: z.string().nullable(),
    text: z.string(),
    hidden: z.boolean(),
    createdAt: instantResponse,
  })
  .meta({ id: 'AdminComment' });

export const adminCommentListSchema = z
  .object({ items: z.array(adminCommentSchema) })
  .meta({ id: 'AdminCommentList' });

export class AdminCommentListDto extends createZodDto(adminCommentListSchema) {}

export type AdminPostListQuery = z.output<typeof adminPostListQuerySchema>;
export type AdminPost = z.infer<typeof adminPostSchema>;
export type AdminPostPage = z.infer<typeof adminPostPageSchema>;
export type AdminComment = z.infer<typeof adminCommentSchema>;
export type AdminCommentList = z.infer<typeof adminCommentListSchema>;
export type ReportStatus = (typeof REPORT_STATUSES)[number];
