import { Inject, Injectable } from '@nestjs/common';
import { and, eq, inArray, sql } from 'drizzle-orm';
import type { Cursor } from '../../common';
import { DB, type Database, keyset } from '../../db';
import { mediaAssets, postComments, postMedia, posts } from '../../db/schema';
import { photoColumns, type PhotoRow } from '../media';
import { ADMIN_COMMENTS_LIMIT } from './moderation.constants';

export type AdminPostRow = typeof posts.$inferSelect & {
  authorNickname: string | null;
  workoutName: string | null;
  likeCount: number;
  commentCount: number;
};

export type AdminCommentRow = typeof postComments.$inferSelect & {
  authorNickname: string | null;
};

@Injectable()
export class AdminContentRepository {
  constructor(@Inject(DB) private readonly db: Database) {}

  async findPost(id: string): Promise<AdminPostRow | null> {
    const [row] = await this.selectPosts().where(eq(posts.id, id)).limit(1);
    return row ?? null;
  }

  postsOf(
    authorId: string,
    cursor: Cursor | undefined,
    limit: number,
  ): Promise<AdminPostRow[]> {
    const page = keyset(
      { at: posts.createdAt, id: posts.id },
      'newest-first',
      cursor,
    );
    return this.selectPosts()
      .where(and(eq(posts.authorId, authorId), page.after))
      .orderBy(...page.orderBy)
      .limit(limit);
  }

  mediaOf(postIds: readonly string[]): Promise<PhotoRow[]> {
    if (postIds.length === 0) {
      return Promise.resolve([]);
    }
    return this.db
      .select({ parentId: postMedia.postId, ...photoColumns })
      .from(postMedia)
      .innerJoin(mediaAssets, eq(mediaAssets.id, postMedia.mediaId))
      .where(inArray(postMedia.postId, [...postIds]))
      .orderBy(postMedia.postId, postMedia.position);
  }

  commentsOf(postId: string): Promise<AdminCommentRow[]> {
    return this.db
      .select({
        id: postComments.id,
        postId: postComments.postId,
        authorId: postComments.authorId,
        text: postComments.text,
        createdAt: postComments.createdAt,
        hiddenAt: postComments.hiddenAt,
        authorNickname: sql<
          string | null
        >`(select u.nickname from core.users u where u.id = "post_comments"."author_id")`,
      })
      .from(postComments)
      .where(eq(postComments.postId, postId))
      .orderBy(postComments.createdAt, postComments.id)
      .limit(ADMIN_COMMENTS_LIMIT);
  }

  async nicknameOfPostAuthor(
    id: string,
  ): Promise<{ nickname: string | null } | null> {
    const [row] = await this.db
      .select({
        nickname: sql<
          string | null
        >`(select u.nickname from core.users u where u.id = "posts"."author_id")`,
      })
      .from(posts)
      .where(eq(posts.id, id))
      .limit(1);
    return row ?? null;
  }

  async nicknameOfCommentAuthor(
    id: string,
  ): Promise<{ nickname: string | null } | null> {
    const [row] = await this.db
      .select({
        nickname: sql<
          string | null
        >`(select u.nickname from core.users u where u.id = "post_comments"."author_id")`,
      })
      .from(postComments)
      .where(eq(postComments.id, id))
      .limit(1);
    return row ?? null;
  }

  private selectPosts() {
    return this.db
      .select({
        id: posts.id,
        authorId: posts.authorId,
        workoutId: posts.workoutId,
        text: posts.text,
        createdAt: posts.createdAt,
        editedAt: posts.editedAt,
        hiddenAt: posts.hiddenAt,
        authorNickname: sql<
          string | null
        >`(select u.nickname from core.users u where u.id = "posts"."author_id")`,
        workoutName: sql<
          string | null
        >`(select w.name from core.workout_sessions w where w.id = "posts"."workout_id")`,
        likeCount: sql<number>`(
          select count(*)::int from core.post_likes l where l.post_id = "posts"."id")`,
        commentCount: sql<number>`(
          select count(*)::int from core.post_comments c where c.post_id = "posts"."id")`,
      })
      .from(posts)
      .$dynamic();
  }
}
