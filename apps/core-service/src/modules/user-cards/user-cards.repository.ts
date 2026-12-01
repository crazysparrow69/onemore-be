import { Inject, Injectable } from '@nestjs/common';
import { eq, inArray, sql } from 'drizzle-orm';
import { DB, type Database } from '../../db';
import { mediaAssets, users, type FollowStatus } from '../../db/schema';
import { followStatusOf } from '../access';

export type UserCardRow = {
  id: string;
  nickname: string | null;
  name: string | null;
  avatarKey: string | null;
  followStatus: FollowStatus | null;
};

@Injectable()
export class UserCardsRepository {
  constructor(@Inject(DB) private readonly db: Database) {}

  async byIds(
    viewerId: string,
    ids: readonly string[],
  ): Promise<UserCardRow[]> {
    if (ids.length === 0) {
      return [];
    }
    return this.db
      .select({
        id: users.id,
        nickname: users.nickname,
        name: users.name,
        avatarKey: sql<string | null>`${mediaAssets.storageKey}`,
        followStatus: followStatusOf(viewerId, sql`"users"."id"`),
      })
      .from(users)
      .leftJoin(mediaAssets, eq(mediaAssets.id, users.avatarId))
      .where(inArray(users.id, [...new Set(ids)]));
  }
}
