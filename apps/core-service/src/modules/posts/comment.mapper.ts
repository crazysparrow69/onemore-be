import { Injectable } from '@nestjs/common';
import type { Author } from '../user-cards';
import type { CommentRow } from './comment-sql';
import type { Comment } from './comment.response';

@Injectable()
export class CommentMapper {
  toComments(
    viewer: { id: string; ownsPost: boolean },
    rows: readonly CommentRow[],
    authors: ReadonlyMap<string, Author>,
  ): Comment[] {
    return rows.flatMap((row) => {
      const author = authors.get(row.authorId);
      return author ? [this.toComment(viewer, row, author)] : [];
    });
  }

  private toComment(
    viewer: { id: string; ownsPost: boolean },
    row: CommentRow,
    author: Author,
  ): Comment {
    const isMine = row.authorId === viewer.id;
    return {
      id: row.id,
      author,
      text: row.text,
      isMine,
      canDelete: isMine || viewer.ownsPost,
      likeCount: row.likeCount,
      likedByMe: row.likedByMe,
      createdAt: row.createdAt.toISOString(),
    };
  }
}
