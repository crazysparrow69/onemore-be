import { Inject, Injectable } from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';
import type { Cursor } from '../../common';
import { DB, type Database, keyset } from '../../db';
import { postComments } from '../../db/schema';
import { commentColumns, visibleComment, type CommentRow } from '../posts';

export type NewComment = {
  id: string;
  postId: string;
  authorId: string;
  text: string;
};

@Injectable()
export class CommentsRepository {
  constructor(@Inject(DB) private readonly db: Database) {}

  async insert(comment: NewComment): Promise<boolean> {
    const inserted = await this.db
      .insert(postComments)
      .values(comment)
      .onConflictDoNothing()
      .returning({ id: postComments.id });
    return inserted.length > 0;
  }

  async find(viewerId: string, id: string): Promise<CommentRow | null> {
    const [row] = await this.db
      .select(commentColumns(viewerId))
      .from(postComments)
      .where(eq(postComments.id, id))
      .limit(1);
    return row ?? null;
  }

  async findVisible(viewerId: string, id: string): Promise<CommentRow | null> {
    const [row] = await this.db
      .select(commentColumns(viewerId))
      .from(postComments)
      .where(and(eq(postComments.id, id), visibleComment(viewerId)))
      .limit(1);
    return row ?? null;
  }

  listOf(
    viewerId: string,
    postId: string,
    cursor: Cursor | undefined,
    limit: number,
  ): Promise<CommentRow[]> {
    const page = keyset(
      { at: postComments.createdAt, id: postComments.id },
      'oldest-first',
      cursor,
    );
    return this.db
      .select(commentColumns(viewerId))
      .from(postComments)
      .where(
        and(
          eq(postComments.postId, postId),
          visibleComment(viewerId),
          page.after,
        ),
      )
      .orderBy(...page.orderBy)
      .limit(limit);
  }

  async delete(id: string): Promise<void> {
    await this.db.delete(postComments).where(eq(postComments.id, id));
  }

  async unhide(id: string): Promise<boolean> {
    const shown = await this.db
      .update(postComments)
      .set({ hiddenAt: null })
      .where(eq(postComments.id, id))
      .returning({ id: postComments.id });
    return shown.length > 0;
  }

  async hide(id: string): Promise<boolean> {
    const hidden = await this.db
      .update(postComments)
      .set({ hiddenAt: sql`coalesce(${postComments.hiddenAt}, now())` })
      .where(eq(postComments.id, id))
      .returning({ id: postComments.id });
    return hidden.length > 0;
  }
}
