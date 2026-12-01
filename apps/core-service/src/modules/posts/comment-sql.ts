import { and, getTableColumns, isNull, sql, type SQL } from 'drizzle-orm';
import { postComments } from '../../db/schema';
import { notBlockedBetween } from '../access';

export type CommentRow = typeof postComments.$inferSelect & {
  likeCount: number;
  likedByMe: boolean;
};

export function visibleComment(viewerId: string): SQL | undefined {
  return and(
    isNull(postComments.hiddenAt),
    notBlockedBetween(viewerId, sql`"post_comments"."author_id"`),
  );
}

export function commentLikeCount(viewerId: string): SQL<number> {
  return sql<number>`(
    select count(*)::int from core.post_comment_likes l
    where l.comment_id = "post_comments"."id"
      and ${notBlockedBetween(viewerId, sql`l.user_id`)})`;
}

export function commentColumns(viewerId: string) {
  return {
    ...getTableColumns(postComments),
    likeCount: commentLikeCount(viewerId),
    likedByMe: sql<boolean>`exists (
      select 1 from core.post_comment_likes l
      where l.comment_id = "post_comments"."id" and l.user_id = ${viewerId})`,
  };
}
