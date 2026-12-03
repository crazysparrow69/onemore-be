import { Inject, Injectable } from '@nestjs/common';
import {
  and,
  count,
  desc,
  eq,
  getTableColumns,
  isNotNull,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import { DB, type Database } from '../../db';
import { mediaAssets, users } from '../../db/schema';
import { LIKE_WILDCARD } from './admin-users.constants';
import type { AdminUserListQuery } from './admin-users.schema';

export type AdminUserRecord = typeof users.$inferSelect & {
  avatarKey: string | null;
};

export type AdminUserDetailsRecord = AdminUserRecord & {
  blockedByNickname: string | null;
  lastWorkoutAt: Date | null;
  workouts: number;
  posts: number;
  comments: number;
  followers: number;
  following: number;
  reportsAgainst: number;
  reportsFiled: number;
};

export type StatsRecord = {
  users: number;
  newUsers7d: number;
  newUsers30d: number;
  blockedUsers: number;
  activeUsers7d: number;
  workouts7d: number;
  posts7d: number;
  comments7d: number;
  openReports: number;
};

@Injectable()
export class AdminUsersRepository {
  constructor(@Inject(DB) private readonly db: Database) {}

  async list(
    query: AdminUserListQuery,
  ): Promise<{ rows: AdminUserRecord[]; total: number }> {
    const where = and(searchCondition(query.query), filterCondition(query));
    const [rows, [totals]] = await Promise.all([
      this.db
        .select({
          ...getTableColumns(users),
          avatarKey: sql<string | null>`${mediaAssets.storageKey}`,
        })
        .from(users)
        .leftJoin(mediaAssets, eq(mediaAssets.id, users.avatarId))
        .where(where)
        .orderBy(desc(users.createdAt), desc(users.id))
        .limit(query.limit)
        .offset(query.offset),
      this.db.select({ total: count() }).from(users).where(where),
    ]);
    return { rows, total: totals?.total ?? 0 };
  }

  async findDetails(id: string): Promise<AdminUserDetailsRecord | null> {
    const [row] = await this.db
      .select({
        ...getTableColumns(users),
        avatarKey: sql<string | null>`${mediaAssets.storageKey}`,
        blockedByNickname: sql<
          string | null
        >`(select b.nickname from core.users b where b.id = "users"."blocked_by")`,
        lastWorkoutAt: sql<Date | null>`(
          select max(w.ended_at) from core.workout_sessions w
          where w.owner_id = "users"."id")`.mapWith(toDateOrNull),
        workouts: countOf('core.workout_sessions', 'owner_id'),
        posts: countOf('core.posts', 'author_id'),
        comments: countOf('core.post_comments', 'author_id'),
        followers: sql<number>`(
          select count(*)::int from core.follows
          where followee_id = "users"."id" and status = 'accepted')`,
        following: sql<number>`(
          select count(*)::int from core.follows
          where follower_id = "users"."id" and status = 'accepted')`,
        reportsAgainst: sql<number>`(
          select count(*)::int from core.reports r
          where r.resolved_at is null and (
            (r.target_type = 'user' and r.target_id = "users"."id")
            or (r.target_type = 'post' and r.target_id in (
              select p.id::text from core.posts p where p.author_id = "users"."id"))
            or (r.target_type = 'comment' and r.target_id in (
              select c.id::text from core.post_comments c where c.author_id = "users"."id"))
          ))`,
        reportsFiled: countOf('core.reports', 'reporter_id'),
      })
      .from(users)
      .leftJoin(mediaAssets, eq(mediaAssets.id, users.avatarId))
      .where(eq(users.id, id))
      .limit(1);
    return row ?? null;
  }

  async find(id: string): Promise<AdminUserRecord | null> {
    const [row] = await this.db
      .select({
        ...getTableColumns(users),
        avatarKey: sql<string | null>`${mediaAssets.storageKey}`,
      })
      .from(users)
      .leftJoin(mediaAssets, eq(mediaAssets.id, users.avatarId))
      .where(eq(users.id, id))
      .limit(1);
    return row ?? null;
  }

  async block(
    id: string,
    adminId: string,
    reason: string | null,
  ): Promise<void> {
    await this.db
      .update(users)
      .set({
        blockedAt: sql`now()`,
        blockReason: reason,
        blockedBy: adminId,
      })
      .where(eq(users.id, id));
  }

  async unblock(id: string): Promise<void> {
    await this.db
      .update(users)
      .set({ blockedAt: null, blockReason: null, blockedBy: null })
      .where(eq(users.id, id));
  }

  async stats(shortDays: number, longDays: number): Promise<StatsRecord> {
    const [row] = await this.db
      .execute<StatsRecord>(
        sql`
      select
        (select count(*)::int from core.users) as "users",
        (select count(*)::int from core.users
          where created_at > now() - make_interval(days => ${shortDays})) as "newUsers7d",
        (select count(*)::int from core.users
          where created_at > now() - make_interval(days => ${longDays})) as "newUsers30d",
        (select count(*)::int from core.users where blocked_at is not null) as "blockedUsers",
        (select count(distinct owner_id)::int from core.workout_sessions
          where ended_at > now() - make_interval(days => ${shortDays})) as "activeUsers7d",
        (select count(*)::int from core.workout_sessions
          where ended_at > now() - make_interval(days => ${shortDays})) as "workouts7d",
        (select count(*)::int from core.posts
          where created_at > now() - make_interval(days => ${shortDays})) as "posts7d",
        (select count(*)::int from core.post_comments
          where created_at > now() - make_interval(days => ${shortDays})) as "comments7d",
        (select count(*)::int from core.reports where resolved_at is null) as "openReports"
    `,
      )
      .then((result) => result.rows);
    if (!row) {
      throw new Error('stats returned no row');
    }
    return row;
  }
}

function toDateOrNull(value: unknown): Date | null {
  if (value instanceof Date) {
    return value;
  }
  return typeof value === 'string' ? new Date(value) : null;
}

function countOf(table: string, column: string): SQL<number> {
  return sql<number>`(
    select count(*)::int from ${sql.raw(table)}
    where ${sql.raw(column)} = "users"."id")`;
}

function searchCondition(query: string | undefined): SQL | undefined {
  const text = query?.toLowerCase();
  if (!text) {
    return undefined;
  }
  const prefix = `${text.replace(LIKE_WILDCARD, '\\$&')}%`;
  return or(
    sql`lower(${users.email}) like ${prefix}`,
    sql`${users.nickname} like ${prefix}`,
    sql`lower(${users.name}) like ${prefix}`,
  );
}

function filterCondition(query: AdminUserListQuery): SQL | undefined {
  switch (query.filter) {
    case 'blocked':
      return isNotNull(users.blockedAt);
    case 'admins':
      return eq(users.role, 'admin');
    case 'all':
      return undefined;
  }
}
