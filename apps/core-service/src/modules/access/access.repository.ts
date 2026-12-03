import { Inject, Injectable } from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';
import { DB, type Database } from '../../db';
import { users, type FollowStatus } from '../../db/schema';
import { followStatusOf } from './access-sql';

export type RelationRow = Pick<
  typeof users.$inferSelect,
  'profileVisibility' | 'workoutsVisibility'
> & {
  followStatus: FollowStatus | null;
  followsMe: boolean;
  blockedByMe: boolean;
  blockedMe: boolean;
};

@Injectable()
export class AccessRepository {
  constructor(@Inject(DB) private readonly db: Database) {}

  async relationOf(
    viewerId: string,
    targetId: string,
  ): Promise<RelationRow | null> {
    const [row] = await this.db
      .select({
        profileVisibility: users.profileVisibility,
        workoutsVisibility: users.workoutsVisibility,
        followStatus: followStatusOf(viewerId, sql`${targetId}`),
        followsMe: sql<boolean>`exists (
          select 1 from core.follows f
          where f.follower_id = ${targetId} and f.followee_id = ${viewerId}
            and f.status = 'accepted')`,
        blockedByMe: sql<boolean>`exists (
          select 1 from core.user_blocks b
          where b.blocker_id = ${viewerId} and b.blocked_id = ${targetId})`,
        blockedMe: sql<boolean>`(exists (
          select 1 from core.user_blocks b
          where b.blocker_id = ${targetId} and b.blocked_id = ${viewerId})
          or (${users.id} <> ${viewerId} and ${users.blockedAt} is not null))`,
      })
      .from(users)
      .where(eq(users.id, targetId))
      .limit(1);
    return row ?? null;
  }

  async nicknameOf(
    userId: string,
  ): Promise<{ nickname: string | null } | null> {
    const [row] = await this.db
      .select({ nickname: users.nickname })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    return row ?? null;
  }
}
