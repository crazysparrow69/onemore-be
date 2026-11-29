import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { UNITS, USER_ROLES } from '../../db/schema/users';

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
    onboardedAt: z.string().nullable().meta({
      format: 'date-time',
      description: 'When the user finished onboarding; null until then',
    }),
    createdAt: z.string().meta({ format: 'date-time' }),
  })
  .meta({ id: 'UserResponse' });

export class UserResponseDto extends createZodDto(userResponseSchema) {}

export type UserResponse = z.infer<typeof userResponseSchema>;
