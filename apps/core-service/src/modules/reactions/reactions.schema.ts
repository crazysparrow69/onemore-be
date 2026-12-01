import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import {
  cursorPageResponse,
  cursorParam,
  limitParam,
  multilineText,
} from '../../common';
import { commentSchema } from '../posts';
import {
  COMMENTS_DEFAULT_LIMIT,
  COMMENTS_MAX_LIMIT,
  MAX_COMMENT_LENGTH,
} from './reactions.constants';

export const commentInputSchema = z
  .strictObject({
    text: multilineText(MAX_COMMENT_LENGTH).pipe(z.string()),
  })
  .meta({ id: 'CommentInput' });

export class CommentInputDto extends createZodDto(commentInputSchema) {}

export class CommentParamsDto extends createZodDto(
  z.object({ id: z.uuid(), commentId: z.uuid() }).meta({ id: 'CommentParams' }),
) {}

export const commentListQuerySchema = z
  .object({
    cursor: cursorParam(z.uuid()).optional(),
    limit: limitParam({
      defaultLimit: COMMENTS_DEFAULT_LIMIT,
      maxLimit: COMMENTS_MAX_LIMIT,
    }),
  })
  .meta({ id: 'CommentListQuery' });

export class CommentListQueryDto extends createZodDto(commentListQuerySchema) {}

export const commentPageSchema = cursorPageResponse(
  commentSchema,
  'CommentPage',
);

export class CommentDto extends createZodDto(commentSchema) {}

export class CommentPageDto extends createZodDto(commentPageSchema) {}

export const likeStateSchema = z
  .object({ likeCount: z.number().int(), likedByMe: z.boolean() })
  .meta({ id: 'LikeState' });

export class LikeStateDto extends createZodDto(likeStateSchema) {}

export type CommentListQuery = z.output<typeof commentListQuerySchema>;
export type CommentPage = z.infer<typeof commentPageSchema>;
export type LikeState = z.infer<typeof likeStateSchema>;
