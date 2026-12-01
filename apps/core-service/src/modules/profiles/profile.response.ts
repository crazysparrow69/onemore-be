import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { FOLLOW_STATE_VALUES } from '../access';

export const profileSchema = z
  .object({
    id: z.string(),
    nickname: z.string(),
    name: z.string().nullable(),
    avatar: z.string().nullable(),
    bio: z.string().nullable(),
    isMe: z.boolean(),
    isPrivate: z.boolean(),
    follow: z.enum(FOLLOW_STATE_VALUES),
    followsMe: z.boolean(),
    blockedByMe: z.boolean(),
    canViewPosts: z.boolean(),
    canViewWorkouts: z.boolean(),
    postsCount: z.number().int(),
    followersCount: z.number().int(),
    followingCount: z.number().int(),
    followRequestsCount: z.number().int().meta({
      description: 'Waiting requests; always 0 on somebody else',
    }),
  })
  .meta({ id: 'Profile' });

export class ProfileDto extends createZodDto(profileSchema) {}

export type Profile = z.infer<typeof profileSchema>;
