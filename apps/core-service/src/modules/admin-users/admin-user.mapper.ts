import { Injectable } from '@nestjs/common';
import type { AdminUserDetails, AdminUserRow } from './admin-users.schema';
import type {
  AdminUserDetailsRecord,
  AdminUserRecord,
} from './admin-users.repository';

@Injectable()
export class AdminUserMapper {
  toRow(row: AdminUserRecord): AdminUserRow {
    return {
      id: row.id,
      email: row.email,
      nickname: row.nickname,
      name: row.name,
      avatar: row.avatarKey,
      role: row.role,
      blockedAt: row.blockedAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
    };
  }

  toDetails(row: AdminUserDetailsRecord): AdminUserDetails {
    return {
      ...this.toRow(row),
      language: row.language,
      onboardedAt: row.onboardedAt?.toISOString() ?? null,
      blockReason: row.blockedAt ? row.blockReason : null,
      blockedByNickname: row.blockedByNickname,
      lastWorkoutAt: row.lastWorkoutAt?.toISOString() ?? null,
      counts: {
        workouts: row.workouts,
        posts: row.posts,
        comments: row.comments,
        followers: row.followers,
        following: row.following,
        reportsAgainst: row.reportsAgainst,
        reportsFiled: row.reportsFiled,
      },
    };
  }
}
