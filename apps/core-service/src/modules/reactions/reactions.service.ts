import { Injectable } from '@nestjs/common';
import { appError, encodeCursor, sliceCursorPage } from '../../common';
import { AccessService } from '../access';
import type { UserListQuery } from '../follows';
import {
  CommentMapper,
  PostsService,
  type Comment,
  type CommentRow,
} from '../posts';
import { UserCardsService, type UserCardPage } from '../user-cards';
import { CommentLikesRepository } from './comment-likes.repository';
import { CommentsRepository } from './comments.repository';
import { LikesRepository } from './likes.repository';
import type {
  CommentListQuery,
  CommentPage,
  LikeState,
} from './reactions.schema';

@Injectable()
export class ReactionsService {
  constructor(
    private readonly likes: LikesRepository,
    private readonly comments: CommentsRepository,
    private readonly posts: PostsService,
    private readonly access: AccessService,
    private readonly cards: UserCardsService,
    private readonly mapper: CommentMapper,
    private readonly commentLikes: CommentLikesRepository,
  ) {}

  async like(viewerId: string, postId: string): Promise<LikeState> {
    await this.access.requireActor(viewerId);
    await this.posts.requireVisible(viewerId, postId);
    await this.likes.add(viewerId, postId);
    return this.posts.likeStateOf(viewerId, postId);
  }

  async unlike(viewerId: string, postId: string): Promise<LikeState> {
    await this.posts.requireVisible(viewerId, postId);
    await this.likes.remove(viewerId, postId);
    return this.posts.likeStateOf(viewerId, postId);
  }

  async likedBy(
    viewerId: string,
    postId: string,
    query: UserListQuery,
  ): Promise<UserCardPage> {
    await this.posts.requireVisible(viewerId, postId);
    return this.cards.pageOf(
      viewerId,
      await this.likes.listOf(viewerId, postId, query.cursor, query.limit + 1),
      query.limit,
    );
  }

  async list(
    viewerId: string,
    postId: string,
    query: CommentListQuery,
  ): Promise<CommentPage> {
    const post = await this.posts.requireVisible(viewerId, postId);
    const page = sliceCursorPage(
      await this.comments.listOf(
        viewerId,
        postId,
        query.cursor,
        query.limit + 1,
      ),
      query.limit,
      (row) => encodeCursor({ at: row.createdAt, id: row.id }),
    );
    return {
      items: await this.assemble(viewerId, post.authorId, page.items),
      nextCursor: page.nextCursor,
    };
  }

  async add(
    viewerId: string,
    postId: string,
    id: string,
    text: string,
  ): Promise<{ created: boolean; comment: Comment }> {
    await this.access.requireActor(viewerId);
    const post = await this.posts.requireVisible(viewerId, postId);
    const created = await this.comments.insert({
      id,
      postId,
      authorId: viewerId,
      text,
    });
    const row = await this.comments.find(viewerId, id);
    if (row?.authorId !== viewerId || row.postId !== postId) {
      throw appError('COMMENT_NOT_FOUND');
    }
    const [comment] = await this.assemble(viewerId, post.authorId, [row]);
    if (!comment) {
      throw appError('COMMENT_NOT_FOUND');
    }
    return { created, comment };
  }

  async remove(viewerId: string, postId: string, id: string): Promise<void> {
    const post = await this.posts.requireVisible(viewerId, postId);
    const row = await this.comments.find(viewerId, id);
    if (
      row?.postId !== postId ||
      (row.authorId !== viewerId && post.authorId !== viewerId)
    ) {
      throw appError('COMMENT_NOT_FOUND');
    }
    await this.comments.delete(id);
  }

  async likeComment(
    viewerId: string,
    postId: string,
    id: string,
  ): Promise<LikeState> {
    await this.access.requireActor(viewerId);
    await this.requireCommentOf(viewerId, postId, id);
    await this.commentLikes.add(viewerId, id);
    return this.commentLikeState(viewerId, id);
  }

  async unlikeComment(
    viewerId: string,
    postId: string,
    id: string,
  ): Promise<LikeState> {
    await this.requireCommentOf(viewerId, postId, id);
    await this.commentLikes.remove(viewerId, id);
    return this.commentLikeState(viewerId, id);
  }

  async requireVisibleComment(
    viewerId: string,
    id: string,
  ): Promise<CommentRow> {
    const row = await this.comments.findVisible(viewerId, id);
    if (!row) {
      throw appError('COMMENT_NOT_FOUND');
    }
    await this.posts.requireVisible(viewerId, row.postId);
    return row;
  }

  async hide(id: string): Promise<void> {
    if (!(await this.comments.hide(id))) {
      throw appError('COMMENT_NOT_FOUND');
    }
  }

  async unhide(id: string): Promise<void> {
    if (!(await this.comments.unhide(id))) {
      throw appError('COMMENT_NOT_FOUND');
    }
  }

  private async requireCommentOf(
    viewerId: string,
    postId: string,
    id: string,
  ): Promise<CommentRow> {
    const row = await this.requireVisibleComment(viewerId, id);
    if (row.postId !== postId) {
      throw appError('COMMENT_NOT_FOUND');
    }
    return row;
  }

  private async commentLikeState(
    viewerId: string,
    id: string,
  ): Promise<LikeState> {
    const row = await this.comments.find(viewerId, id);
    if (!row) {
      throw appError('COMMENT_NOT_FOUND');
    }
    return { likeCount: row.likeCount, likedByMe: row.likedByMe };
  }

  private async assemble(
    viewerId: string,
    postAuthorId: string,
    rows: readonly CommentRow[],
  ): Promise<Comment[]> {
    const authors = await this.cards.authorsOf(
      viewerId,
      rows.map((row) => row.authorId),
    );
    return this.mapper.toComments(
      { id: viewerId, ownsPost: postAuthorId === viewerId },
      rows,
      authors,
    );
  }
}
