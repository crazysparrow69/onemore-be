import { Inject, Injectable } from '@nestjs/common';
import { and, inArray, lte, sql } from 'drizzle-orm';
import { DB, type Database } from '../../db';
import { postComments, postLikes } from '../../db/schema';
import { notBlockedBetween } from '../access';
import { commentColumns, visibleComment, type CommentRow } from './comment-sql';
import { PREVIEW_COMMENTS, PREVIEW_LIKERS } from './posts.constants';

export type LikerRow = { postId: string; userId: string };

@Injectable()
export class PostPreviewsRepository {
  constructor(@Inject(DB) private readonly db: Database) {}

  async topComments(
    viewerId: string,
    postIds: readonly string[],
  ): Promise<CommentRow[]> {
    if (postIds.length === 0) {
      return [];
    }
    const columns = commentColumns(viewerId);
    const ranked = this.db
      .select({
        ...columns,
        likeCount: columns.likeCount.as('like_count'),
        likedByMe: columns.likedByMe.as('liked_by_me'),
        place: sql<number>`row_number() over (
          partition by "post_comments"."post_id"
          order by ${columns.likeCount} desc,
            "post_comments"."created_at" desc, "post_comments"."id" desc)`.as(
          'place',
        ),
      })
      .from(postComments)
      .where(
        and(
          inArray(postComments.postId, [...postIds]),
          visibleComment(viewerId),
        ),
      )
      .as('ranked');
    return this.db
      .select()
      .from(ranked)
      .where(lte(ranked.place, PREVIEW_COMMENTS))
      .orderBy(ranked.postId, ranked.place);
  }

  async latestLikers(
    viewerId: string,
    postIds: readonly string[],
  ): Promise<LikerRow[]> {
    if (postIds.length === 0) {
      return [];
    }
    const ranked = this.db
      .select({
        postId: postLikes.postId,
        userId: postLikes.userId,
        place: sql<number>`row_number() over (
          partition by "post_likes"."post_id"
          order by "post_likes"."created_at" desc, "post_likes"."user_id")`.as(
          'place',
        ),
      })
      .from(postLikes)
      .where(
        and(
          inArray(postLikes.postId, [...postIds]),
          notBlockedBetween(viewerId, sql`"post_likes"."user_id"`),
        ),
      )
      .as('ranked');
    return this.db
      .select({ postId: ranked.postId, userId: ranked.userId })
      .from(ranked)
      .where(lte(ranked.place, PREVIEW_LIKERS))
      .orderBy(ranked.postId, ranked.place);
  }
}
