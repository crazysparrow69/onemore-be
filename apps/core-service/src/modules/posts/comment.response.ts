import { z } from 'zod';
import { instantResponse } from '../../common';
import { authorSchema } from '../user-cards';

export const commentSchema = z
  .object({
    id: z.uuid(),
    author: authorSchema,
    text: z.string(),
    canDelete: z.boolean(),
    isMine: z.boolean(),
    likeCount: z.number().int(),
    likedByMe: z.boolean(),
    createdAt: instantResponse,
  })
  .meta({ id: 'Comment' });

export type Comment = z.infer<typeof commentSchema>;
