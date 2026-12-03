import { Injectable } from '@nestjs/common';
import { appError, encodeCursor, sliceCursorPage } from '../../common';
import { PhotoMapper } from '../media';
import { AdminContentMapper } from './admin-content.mapper';
import {
  AdminContentRepository,
  type AdminPostRow,
} from './admin-content.repository';
import type {
  AdminCommentList,
  AdminPost,
  AdminPostListQuery,
  AdminPostPage,
} from './moderation.schema';

@Injectable()
export class AdminContentService {
  constructor(
    private readonly content: AdminContentRepository,
    private readonly photos: PhotoMapper,
    private readonly mapper: AdminContentMapper,
  ) {}

  async post(id: string): Promise<AdminPost> {
    const row = await this.content.findPost(id);
    if (!row) {
      throw appError('POST_NOT_FOUND');
    }
    const [post] = await this.assemble([row]);
    if (!post) {
      throw appError('POST_NOT_FOUND');
    }
    return post;
  }

  async postsOf(
    authorId: string,
    query: AdminPostListQuery,
  ): Promise<AdminPostPage> {
    const page = sliceCursorPage(
      await this.content.postsOf(authorId, query.cursor, query.limit + 1),
      query.limit,
      (row) => encodeCursor({ at: row.createdAt, id: row.id }),
    );
    return {
      items: await this.assemble(page.items),
      nextCursor: page.nextCursor,
    };
  }

  async comments(postId: string): Promise<AdminCommentList> {
    if (!(await this.content.findPost(postId))) {
      throw appError('POST_NOT_FOUND');
    }
    const rows = await this.content.commentsOf(postId);
    return { items: rows.map((row) => this.mapper.toComment(row)) };
  }

  async postAuthorLabel(id: string): Promise<string | null> {
    const row = await this.content.nicknameOfPostAuthor(id);
    if (!row) {
      throw appError('POST_NOT_FOUND');
    }
    return row.nickname;
  }

  async commentAuthorLabel(id: string): Promise<string | null> {
    const row = await this.content.nicknameOfCommentAuthor(id);
    if (!row) {
      throw appError('COMMENT_NOT_FOUND');
    }
    return row.nickname;
  }

  private async assemble(rows: readonly AdminPostRow[]): Promise<AdminPost[]> {
    const media = this.photos.byParent(
      await this.content.mediaOf(rows.map((row) => row.id)),
    );
    return rows.map((row) => this.mapper.toPost(row, media.get(row.id) ?? []));
  }
}
