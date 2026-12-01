import { Inject, Injectable } from '@nestjs/common';
import { and, eq, or } from 'drizzle-orm';
import type { Cursor } from '../../common';
import { DB, type Database, keyset } from '../../db';
import { follows, userBlocks } from '../../db/schema';
import type { UserListRow } from '../user-cards';
import { lockPair } from './pair-lock';

@Injectable()
export class BlocksRepository {
  constructor(@Inject(DB) private readonly db: Database) {}

  async block(blockerId: string, blockedId: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      await lockPair(tx, blockerId, blockedId);
      await tx
        .insert(userBlocks)
        .values({ blockerId, blockedId })
        .onConflictDoNothing();
      await tx
        .delete(follows)
        .where(
          or(
            and(
              eq(follows.followerId, blockerId),
              eq(follows.followeeId, blockedId),
            ),
            and(
              eq(follows.followerId, blockedId),
              eq(follows.followeeId, blockerId),
            ),
          ),
        );
    });
  }

  async unblock(blockerId: string, blockedId: string): Promise<void> {
    await this.db
      .delete(userBlocks)
      .where(
        and(
          eq(userBlocks.blockerId, blockerId),
          eq(userBlocks.blockedId, blockedId),
        ),
      );
  }

  listOf(
    blockerId: string,
    cursor: Cursor | undefined,
    limit: number,
  ): Promise<UserListRow[]> {
    const page = keyset(
      { at: userBlocks.createdAt, id: userBlocks.blockedId },
      'newest-first',
      cursor,
    );
    return this.db
      .select({
        userId: userBlocks.blockedId,
        createdAt: userBlocks.createdAt,
      })
      .from(userBlocks)
      .where(and(eq(userBlocks.blockerId, blockerId), page.after))
      .orderBy(...page.orderBy)
      .limit(limit);
  }
}
