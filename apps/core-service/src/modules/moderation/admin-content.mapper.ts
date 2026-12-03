import { Injectable } from '@nestjs/common';
import type { Photo } from '../media';
import type { AdminComment, AdminPost } from './moderation.schema';
import type { AdminCommentRow, AdminPostRow } from './admin-content.repository';

@Injectable()
export class AdminContentMapper {
  toPost(row: AdminPostRow, media: readonly Photo[]): AdminPost {
    return {
      id: row.id,
      authorId: row.authorId,
      authorNickname: row.authorNickname,
      text: row.text,
      media: [...media],
      workoutName: row.workoutName,
      likeCount: row.likeCount,
      commentCount: row.commentCount,
      hidden: row.hiddenAt !== null,
      createdAt: row.createdAt.toISOString(),
    };
  }

  toComment(row: AdminCommentRow): AdminComment {
    return {
      id: row.id,
      postId: row.postId,
      authorId: row.authorId,
      authorNickname: row.authorNickname,
      text: row.text,
      hidden: row.hiddenAt !== null,
      createdAt: row.createdAt.toISOString(),
    };
  }
}
