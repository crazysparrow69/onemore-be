import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import {
  PROFILE_VISIBILITIES,
  UNITS,
  USER_ROLES,
  WORKOUTS_VISIBILITIES,
} from '../../db/schema';

export const userResponseSchema = z
  .object({
    id: z.string(),
    email: z.string(),
    name: z.string().nullable(),
    nickname: z.string().nullable(),
    role: z.enum(USER_ROLES),
    language: z.string(),
    units: z.enum(UNITS),
    timeZone: z.string(),
    avatar: z.string().nullable().meta({
      description: 'Media key of the avatar; null when the user has none',
    }),
    bio: z.string().nullable(),
    profileVisibility: z.enum(PROFILE_VISIBILITIES),
    workoutsVisibility: z.enum(WORKOUTS_VISIBILITIES),
    blockedAt: z.string().nullable().meta({
      format: 'date-time',
      description:
        'When an admin blocked the social features; null when not blocked',
    }),
    blockReason: z.string().nullable(),
    onboardedAt: z.string().nullable().meta({
      format: 'date-time',
      description: 'When the user finished onboarding; null until then',
    }),
    createdAt: z.string().meta({ format: 'date-time' }),
  })
  .meta({ id: 'UserResponse' });

export class UserResponseDto extends createZodDto(userResponseSchema) {}

export type UserResponse = z.infer<typeof userResponseSchema>;
