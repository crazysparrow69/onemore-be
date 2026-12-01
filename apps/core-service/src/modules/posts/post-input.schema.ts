import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import {
  createIdParamsDto,
  cursorParam,
  limitParam,
  multilineText,
} from '../../common';
import { photoIdsSchema } from '../media';
import {
  FEED_DEFAULT_LIMIT,
  FEED_MAX_LIMIT,
  MAX_POST_TEXT_LENGTH,
} from './posts.constants';

export const postInputSchema = z
  .strictObject({
    text: multilineText(MAX_POST_TEXT_LENGTH),
    workoutId: z.uuid().nullable().default(null),
    mediaIds: photoIdsSchema.default([]),
  })
  .meta({ id: 'PostInput' });

export class PostInputDto extends createZodDto(postInputSchema) {}

export class PostIdParamsDto extends createIdParamsDto('PostIdParams') {}

export const postListQuerySchema = z
  .object({
    cursor: cursorParam(z.uuid()).optional(),
    limit: limitParam({
      defaultLimit: FEED_DEFAULT_LIMIT,
      maxLimit: FEED_MAX_LIMIT,
    }),
  })
  .meta({ id: 'PostListQuery' });

export class PostListQueryDto extends createZodDto(postListQuerySchema) {}

export type PostInput = z.output<typeof postInputSchema>;
export type PostListQuery = z.output<typeof postListQuerySchema>;
