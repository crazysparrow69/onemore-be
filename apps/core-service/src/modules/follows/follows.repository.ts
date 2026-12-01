import { Inject, Injectable } from '@nestjs/common';
import { and, eq, sql, type SQL } from 'drizzle-orm';
import type { Cursor } from '../../common';
import { DB, type Database, keyset } from '../../db';
import { follows, type FollowStatus } from '../../db/schema';
import { notBlockedBetween } from '../access';
import type { UserListRow } from '../user-cards';
import { lockPair } from './pair-lock';

@Injectable()
export class FollowsRepository {
  constructor(@Inject(DB) private readonly db: Database) {}

  async create(
    followerId: string,
    followeeId: string,
    status: FollowStatus,
  ): Promise<FollowStatus | 'blocked'> {
    return this.db.transaction(async (tx) => {
      await lockPair(tx, followerId, followeeId);
      const blocked = await tx.execute(
        sql`select 1 where not ${notBlockedBetween(followerId, sql`${followeeId}`)}`,
      );
      if (blocked.rows.length > 0) {
        return 'blocked';
      }
      await tx
        .insert(follows)
        .values({
          followerId,
          followeeId,
          status,
          acceptedAt: status === 'accepted' ? new Date() : null,
        })
        .onConflictDoNothing();
      const [row] = await tx
        .select({ status: follows.status })
        .from(follows)
        .where(pairOf(followerId, followeeId));
      return row?.status ?? status;
    });
  }

  async remove(
    followerId: string,
    followeeId: string,
    status?: FollowStatus,
  ): Promise<boolean> {
    const removed = await this.db
      .delete(follows)
      .where(
        and(
          pairOf(followerId, followeeId),
          status === undefined ? undefined : eq(follows.status, status),
        ),
      )
      .returning({ followerId: follows.followerId });
    return removed.length > 0;
  }

  async accept(followerId: string, followeeId: string): Promise<boolean> {
    const accepted = await this.db
      .update(follows)
      .set({
        status: 'accepted',
        acceptedAt: sql`coalesce(${follows.acceptedAt}, now())`,
      })
      .where(pairOf(followerId, followeeId))
      .returning({ followerId: follows.followerId });
    return accepted.length > 0;
  }

  async acceptAll(followeeId: string): Promise<void> {
    await this.db
      .update(follows)
      .set({ status: 'accepted', acceptedAt: sql`now()` })
      .where(
        and(eq(follows.followeeId, followeeId), eq(follows.status, 'pending')),
      );
  }

  followersOf(
    viewerId: string,
    userId: string,
    status: FollowStatus,
    cursor: Cursor | undefined,
    limit: number,
  ): Promise<UserListRow[]> {
    const page = keyset(
      { at: follows.createdAt, id: follows.followerId },
      'newest-first',
      cursor,
    );
    return this.db
      .select({ userId: follows.followerId, createdAt: follows.createdAt })
      .from(follows)
      .where(
        and(
          eq(follows.followeeId, userId),
          eq(follows.status, status),
          notBlockedBetween(viewerId, sql`"follows"."follower_id"`),
          page.after,
        ),
      )
      .orderBy(...page.orderBy)
      .limit(limit);
  }

  followingOf(
    viewerId: string,
    userId: string,
    cursor: Cursor | undefined,
    limit: number,
  ): Promise<UserListRow[]> {
    const page = keyset(
      { at: follows.createdAt, id: follows.followeeId },
      'newest-first',
      cursor,
    );
    return this.db
      .select({ userId: follows.followeeId, createdAt: follows.createdAt })
      .from(follows)
      .where(
        and(
          eq(follows.followerId, userId),
          eq(follows.status, 'accepted'),
          notBlockedBetween(viewerId, sql`"follows"."followee_id"`),
          page.after,
        ),
      )
      .orderBy(...page.orderBy)
      .limit(limit);
  }
}

function pairOf(followerId: string, followeeId: string): SQL | undefined {
  return and(
    eq(follows.followerId, followerId),
    eq(follows.followeeId, followeeId),
  );
}
