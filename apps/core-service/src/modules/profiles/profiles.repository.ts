import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, gt, isNotNull, ne, or, sql } from 'drizzle-orm';
import { DB, type Database } from '../../db';
import { mediaAssets, users } from '../../db/schema';
import { notBlockedBetween } from '../access';
import { LIKE_WILDCARD } from './profiles.constants';

export type ProfileRow = {
  id: string;
  nickname: string | null;
  name: string | null;
  bio: string | null;
  avatarKey: string | null;
  postsCount: number;
  followersCount: number;
  followingCount: number;
  followRequestsCount: number;
};

export type SearchRow = { id: string; nickname: string | null };

@Injectable()
export class ProfilesRepository {
  constructor(@Inject(DB) private readonly db: Database) {}

  async findByNickname(nickname: string): Promise<ProfileRow | null> {
    const [row] = await this.db
      .select({
        id: users.id,
        nickname: users.nickname,
        name: users.name,
        bio: users.bio,
        avatarKey: sql<string | null>`${mediaAssets.storageKey}`,
        postsCount: sql<number>`(
          select count(*)::int from core.posts p
          where p.author_id = "users"."id" and p.hidden_at is null)`,
        followersCount: sql<number>`(
          select count(*)::int from core.follows f
          where f.followee_id = "users"."id" and f.status = 'accepted')`,
        followingCount: sql<number>`(
          select count(*)::int from core.follows f
          where f.follower_id = "users"."id" and f.status = 'accepted')`,
        followRequestsCount: sql<number>`(
          select count(*)::int from core.follows f
          where f.followee_id = "users"."id" and f.status = 'pending')`,
      })
      .from(users)
      .leftJoin(mediaAssets, eq(mediaAssets.id, users.avatarId))
      .where(eq(users.nickname, nickname))
      .limit(1);
    return row ?? null;
  }

  search(
    viewerId: string,
    query: string,
    cursor: string | undefined,
    limit: number,
  ): Promise<SearchRow[]> {
    const prefix = `${query.replace(LIKE_WILDCARD, '\\$&')}%`;
    return this.db
      .select({ id: users.id, nickname: users.nickname })
      .from(users)
      .where(
        and(
          isNotNull(users.nickname),
          ne(users.id, viewerId),
          or(
            sql`${users.nickname} like ${prefix}`,
            sql`lower(${users.name}) like ${prefix}`,
          ),
          notBlockedBetween(viewerId, sql`"users"."id"`),
          cursor === undefined ? undefined : gt(users.nickname, cursor),
        ),
      )
      .orderBy(asc(users.nickname))
      .limit(limit);
  }
}
