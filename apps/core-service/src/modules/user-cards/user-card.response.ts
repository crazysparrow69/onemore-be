import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { cursorPageResponse } from '../../common';
import { FOLLOW_STATE_VALUES } from '../access';

const authorShape = {
  id: z.string(),
  nickname: z.string(),
  name: z.string().nullable(),
  avatar: z.string().nullable().meta({
    description: 'Media key of the avatar; null when the user has none',
  }),
};

export const authorSchema = z.object(authorShape).meta({ id: 'UserBrief' });

export const userCardSchema = z
  .object({
    ...authorShape,
    isMe: z.boolean(),
    follow: z.enum(FOLLOW_STATE_VALUES),
  })
  .meta({ id: 'UserCard' });

export const userCardPageSchema = cursorPageResponse(
  userCardSchema,
  'UserCardPage',
);

export class UserCardPageDto extends createZodDto(userCardPageSchema) {}

export type Author = z.infer<typeof authorSchema>;
export type UserCard = z.infer<typeof userCardSchema>;
export type UserCardPage = z.infer<typeof userCardPageSchema>;
