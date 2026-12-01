import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { cursorPageResponse, instantResponse } from '../../common';
import { photoSchema } from '../media';
import { authorSchema } from '../user-cards';
import { workoutCardSchema } from '../workouts';
import { commentSchema } from './comment.response';

export const postSchema = z
  .object({
    id: z.uuid(),
    author: authorSchema,
    isMine: z.boolean(),
    text: z.string().nullable(),
    media: z.array(photoSchema),
    workout: workoutCardSchema.nullable(),
    likeCount: z.number().int(),
    commentCount: z.number().int(),
    likedByMe: z.boolean(),
    likers: z.array(authorSchema).meta({
      description: 'Up to three of the latest users who liked the post',
    }),
    topComments: z.array(commentSchema).meta({
      description: 'Up to two comments: most liked first, then newest',
    }),
    hidden: z.boolean().meta({
      description: 'Hidden by a moderator; only the author still sees it',
    }),
    createdAt: instantResponse,
    editedAt: instantResponse.nullable(),
  })
  .meta({ id: 'Post' });

export const postPageSchema = cursorPageResponse(postSchema, 'PostPage');

export class PostDto extends createZodDto(postSchema) {}

export class PostPageDto extends createZodDto(postPageSchema) {}

export type Post = z.infer<typeof postSchema>;
export type PostPage = z.infer<typeof postPageSchema>;
