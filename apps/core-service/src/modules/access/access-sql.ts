import { sql, type SQL } from 'drizzle-orm';
import type { FollowStatus } from '../../db/schema';

export function notBlockedBetween(viewerId: string, userColumn: SQL): SQL {
  return sql`(not exists (
    select 1 from core.user_blocks b
    where (b.blocker_id = ${viewerId} and b.blocked_id = ${userColumn})
       or (b.blocker_id = ${userColumn} and b.blocked_id = ${viewerId})
  ) and ${notBlockedByAdmin(viewerId, userColumn)})`;
}

export function notBlockedByAdmin(viewerId: string, userColumn: SQL): SQL {
  return sql`(${userColumn} = ${viewerId} or not exists (
    select 1 from core.users ub
    where ub.id = ${userColumn} and ub.blocked_at is not null
  ))`;
}

export function followStatusOf(
  viewerId: string,
  target: SQL,
): SQL<FollowStatus | null> {
  return sql<FollowStatus | null>`(
    select f.status from core.follows f
    where f.follower_id = ${viewerId} and f.followee_id = ${target})`;
}
