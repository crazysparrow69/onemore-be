import { Inject, Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { DB, type Database } from '../../db';
import { postCommentLikes } from '../../db/schema';

@Injectable()
export class CommentLikesRepository {
  constructor(@Inject(DB) private readonly db: Database) {}

  async add(userId: string, commentId: string): Promise<void> {
    await this.db
      .insert(postCommentLikes)
      .values({ userId, commentId })
      .onConflictDoNothing();
  }

  async remove(userId: string, commentId: string): Promise<void> {
    await this.db
      .delete(postCommentLikes)
      .where(
        and(
          eq(postCommentLikes.userId, userId),
          eq(postCommentLikes.commentId, commentId),
        ),
      );
  }
}
