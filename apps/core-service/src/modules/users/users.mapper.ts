import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../auth';
import type { UserResponse } from './user.response';
import type { UserRecord } from './users.repository';

@Injectable()
export class UsersMapper {
  toResponse(row: UserRecord, auth: AuthUser): UserResponse {
    return {
      id: row.id,
      email: auth.email,
      name: row.name ?? auth.name,
      nickname: row.nickname,
      role: row.role,
      language: row.language,
      units: row.units,
      timeZone: row.timeZone,
      avatar: row.avatarKey,
      bio: row.bio,
      profileVisibility: row.profileVisibility,
      workoutsVisibility: row.workoutsVisibility,
      onboardedAt: row.onboardedAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
    };
  }
}
