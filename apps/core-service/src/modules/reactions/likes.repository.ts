import { Inject, Injectable } from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';
import type { Cursor } from '../../common';
import { DB, type Database, keyset } from '../../db';
import { postLikes } from '../../db/schema';
import { notBlockedBetween } from '../access';
import type { UserListRow } from '../user-cards';

@Injectable()
export class LikesRepository {
  constructor(@Inject(DB) private readonly db: Database) {}

  async add(userId: string, postId: string): Promise<void> {
    await this.db
      .insert(postLikes)
      .values({ userId, postId })
      .onConflictDoNothing();
  }

  async remove(userId: string, postId: string): Promise<void> {
    await this.db
      .delete(postLikes)
      .where(and(eq(postLikes.userId, userId), eq(postLikes.postId, postId)));
  }

  listOf(
    viewerId: string,
    postId: string,
    cursor: Cursor | undefined,
    limit: number,
  ): Promise<UserListRow[]> {
    const page = keyset(
      { at: postLikes.createdAt, id: postLikes.userId },
      'newest-first',
      cursor,
    );
    return this.db
      .select({ userId: postLikes.userId, createdAt: postLikes.createdAt })
      .from(postLikes)
      .where(
        and(
          eq(postLikes.postId, postId),
          notBlockedBetween(viewerId, sql`"post_likes"."user_id"`),
          page.after,
        ),
      )
      .orderBy(...page.orderBy)
      .limit(limit);
  }
}
