import { Inject, Injectable } from '@nestjs/common';
import {
  and,
  eq,
  getTableColumns,
  inArray,
  isNull,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import type { Cursor } from '../../common';
import { DB, type Database, keyset, lockXact } from '../../db';
import { mediaAssets, postMedia, posts } from '../../db/schema';
import { notBlockedBetween } from '../access';
import { claimPhotos, photoColumns, type PhotoRow } from '../media';
import { visibleComment } from './comment-sql';

export type PostRow = typeof posts.$inferSelect & {
  likeCount: number;
  commentCount: number;
  likedByMe: boolean;
};

export type NewPost = {
  id: string;
  authorId: string;
  workoutId: string | null;
  text: string | null;
  mediaIds: readonly string[];
};

export type SavePostResult =
  { created: boolean; removed: string[] } | 'foreign' | 'unknown-media';

@Injectable()
export class PostsRepository {
  constructor(@Inject(DB) private readonly db: Database) {}

  async save(post: NewPost): Promise<SavePostResult> {
    return this.db.transaction(async (tx) => {
      await lockXact(tx, `post:${post.id}`);
      const [existing] = await tx
        .select()
        .from(posts)
        .where(eq(posts.id, post.id))
        .limit(1);
      if (existing && existing.authorId !== post.authorId) {
        return 'foreign';
      }
      if (!(await claimPhotos(tx, post.authorId, post.mediaIds))) {
        return 'unknown-media';
      }
      const previous = (
        await tx
          .select({ mediaId: postMedia.mediaId })
          .from(postMedia)
          .where(eq(postMedia.postId, post.id))
          .orderBy(postMedia.position)
      ).map((row) => row.mediaId);
      const sameMedia = previous.join() === post.mediaIds.join();
      if (
        existing &&
        sameMedia &&
        existing.text === post.text &&
        existing.workoutId === post.workoutId
      ) {
        return { created: false, removed: [] };
      }

      const values = { text: post.text, workoutId: post.workoutId };
      if (existing) {
        await tx
          .update(posts)
          .set({ ...values, editedAt: new Date() })
          .where(eq(posts.id, post.id));
      } else {
        await tx
          .insert(posts)
          .values({ id: post.id, authorId: post.authorId, ...values });
      }
      if (!sameMedia) {
        await tx.delete(postMedia).where(eq(postMedia.postId, post.id));
        if (post.mediaIds.length > 0) {
          await tx.insert(postMedia).values(
            post.mediaIds.map((mediaId, position) => ({
              postId: post.id,
              mediaId,
              position,
            })),
          );
        }
      }
      return {
        created: !existing,
        removed: previous.filter((id) => !post.mediaIds.includes(id)),
      };
    });
  }

  async find(viewerId: string, id: string): Promise<PostRow | null> {
    const [row] = await this.selectFor(viewerId)
      .where(eq(posts.id, id))
      .limit(1);
    return row ?? null;
  }

  feed(
    viewerId: string,
    cursor: Cursor | undefined,
    limit: number,
  ): Promise<PostRow[]> {
    const page = pageAfter(cursor);
    return this.selectFor(viewerId)
      .where(
        and(
          sql`("posts"."author_id" = ${viewerId} or "posts"."author_id" in (
            select f.followee_id from core.follows f
            where f.follower_id = ${viewerId} and f.status = 'accepted'))`,
          hiddenOnlyFromOthers(viewerId),
          notBlockedBetween(viewerId, sql`"posts"."author_id"`),
          page.after,
        ),
      )
      .orderBy(...page.orderBy)
      .limit(limit);
  }

  byAuthor(
    viewerId: string,
    authorId: string,
    cursor: Cursor | undefined,
    limit: number,
  ): Promise<PostRow[]> {
    const page = pageAfter(cursor);
    return this.selectFor(viewerId)
      .where(
        and(
          eq(posts.authorId, authorId),
          hiddenOnlyFromOthers(viewerId),
          page.after,
        ),
      )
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

  async remove(
    authorId: string,
    id: string,
  ): Promise<{ mediaIds: string[] } | null> {
    return this.db.transaction(async (tx) => {
      await lockXact(tx, `post:${id}`);
      const media = await tx
        .select({ mediaId: postMedia.mediaId })
        .from(postMedia)
        .where(eq(postMedia.postId, id));
      const removed = await tx
        .delete(posts)
        .where(and(eq(posts.id, id), eq(posts.authorId, authorId)))
        .returning({ id: posts.id });
      return removed.length > 0
        ? { mediaIds: media.map((row) => row.mediaId) }
        : null;
    });
  }

  async hide(id: string): Promise<boolean> {
    const hidden = await this.db
      .update(posts)
      .set({ hiddenAt: sql`coalesce(${posts.hiddenAt}, now())` })
      .where(eq(posts.id, id))
      .returning({ id: posts.id });
    return hidden.length > 0;
  }

  async unhide(id: string): Promise<boolean> {
    const shown = await this.db
      .update(posts)
      .set({ hiddenAt: null })
      .where(eq(posts.id, id))
      .returning({ id: posts.id });
    return shown.length > 0;
  }

  private selectFor(viewerId: string) {
    return this.db
      .select({
        ...getTableColumns(posts),
        likeCount: sql<number>`(
          select count(*)::int from core.post_likes l
          where l.post_id = "posts"."id"
            and ${notBlockedBetween(viewerId, sql`l.user_id`)})`,
        commentCount: sql<number>`(
          select count(*)::int from core.post_comments
          where "post_comments"."post_id" = "posts"."id"
            and ${visibleComment(viewerId)})`,
        likedByMe: sql<boolean>`exists (
          select 1 from core.post_likes l
          where l.post_id = "posts"."id" and l.user_id = ${viewerId})`,
      })
      .from(posts)
      .$dynamic();
  }
}

function hiddenOnlyFromOthers(viewerId: string): SQL | undefined {
  return or(eq(posts.authorId, viewerId), isNull(posts.hiddenAt));
}

function pageAfter(cursor: Cursor | undefined) {
  return keyset({ at: posts.createdAt, id: posts.id }, 'newest-first', cursor);
}
