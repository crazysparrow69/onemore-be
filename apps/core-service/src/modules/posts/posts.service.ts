import { Injectable } from '@nestjs/common';
import { appError, encodeCursor, groupBy, sliceCursorPage } from '../../common';
import { AccessService, canViewPosts } from '../access';
import type { AuthUser } from '../auth';
import { MediaService, PhotoMapper } from '../media';
import { UserCardsService } from '../user-cards';
import { WorkoutsService, type WorkoutDetails } from '../workouts';
import type { PostInput, PostListQuery } from './post-input.schema';
import { CommentMapper } from './comment.mapper';
import { PostPreviewsRepository } from './post-previews.repository';
import { PostMapper } from './post.mapper';
import type { Post, PostPage } from './post.response';
import { PostsRepository, type PostRow } from './posts.repository';

@Injectable()
export class PostsService {
  constructor(
    private readonly posts: PostsRepository,
    private readonly access: AccessService,
    private readonly media: MediaService,
    private readonly photos: PhotoMapper,
    private readonly cards: UserCardsService,
    private readonly workouts: WorkoutsService,
    private readonly mapper: PostMapper,
    private readonly previews: PostPreviewsRepository,
    private readonly comments: CommentMapper,
  ) {}

  async save(
    auth: AuthUser,
    id: string,
    input: PostInput,
  ): Promise<{ created: boolean; post: Post }> {
    await this.access.requireActor(auth.id);
    if (
      input.text === null &&
      input.workoutId === null &&
      input.mediaIds.length === 0
    ) {
      throw appError('POST_EMPTY');
    }
    if (
      input.workoutId !== null &&
      !(await this.workouts.isOwned(auth.id, input.workoutId))
    ) {
      throw appError('POST_WORKOUT_NOT_FOUND');
    }
    const result = await this.posts.save({ id, authorId: auth.id, ...input });
    if (result === 'foreign') {
      throw appError('POST_NOT_FOUND');
    }
    if (result === 'unknown-media') {
      throw appError('MEDIA_NOT_FOUND');
    }
    await this.media.releaseUnused(auth.id, result.removed);
    return { created: result.created, post: await this.get(auth.id, id) };
  }

  async requireVisible(viewerId: string, id: string): Promise<PostRow> {
    const row = await this.posts.find(viewerId, id);
    if (!row) {
      throw appError('POST_NOT_FOUND');
    }
    if (row.authorId === viewerId) {
      return row;
    }
    const relation = await this.access.find(viewerId, row.authorId);
    if (row.hiddenAt !== null || !relation || !canViewPosts(relation)) {
      throw appError('POST_NOT_FOUND');
    }
    return row;
  }

  async likeStateOf(
    viewerId: string,
    id: string,
  ): Promise<{ likeCount: number; likedByMe: boolean }> {
    const row = await this.posts.find(viewerId, id);
    if (!row) {
      throw appError('POST_NOT_FOUND');
    }
    return { likeCount: row.likeCount, likedByMe: row.likedByMe };
  }

  async get(viewerId: string, id: string): Promise<Post> {
    const [post] = await this.assemble(viewerId, [
      await this.requireVisible(viewerId, id),
    ]);
    if (!post) {
      throw appError('POST_NOT_FOUND');
    }
    return post;
  }

  async workoutOf(viewerId: string, id: string): Promise<WorkoutDetails> {
    const row = await this.requireVisible(viewerId, id);
    if (row.workoutId === null) {
      throw appError('WORKOUT_NOT_FOUND');
    }
    return this.workouts.sharedDetails(viewerId, row.authorId, row.workoutId);
  }

  async feed(viewerId: string, query: PostListQuery): Promise<PostPage> {
    return this.page(
      viewerId,
      query.limit,
      await this.posts.feed(viewerId, query.cursor, query.limit + 1),
    );
  }

  async byAuthor(
    viewerId: string,
    authorId: string,
    query: PostListQuery,
  ): Promise<PostPage> {
    await this.access.requirePostsAccess(viewerId, authorId);
    return this.page(
      viewerId,
      query.limit,
      await this.posts.byAuthor(
        viewerId,
        authorId,
        query.cursor,
        query.limit + 1,
      ),
    );
  }

  async remove(auth: AuthUser, id: string): Promise<void> {
    const removed = await this.posts.remove(auth.id, id);
    if (!removed) {
      throw appError('POST_NOT_FOUND');
    }
    await this.media.releaseUnused(auth.id, removed.mediaIds);
  }

  async hide(id: string): Promise<void> {
    if (!(await this.posts.hide(id))) {
      throw appError('POST_NOT_FOUND');
    }
  }

  async unhide(id: string): Promise<void> {
    if (!(await this.posts.unhide(id))) {
      throw appError('POST_NOT_FOUND');
    }
  }

  private async page(
    viewerId: string,
    limit: number,
    rows: readonly PostRow[],
  ): Promise<PostPage> {
    const page = sliceCursorPage(rows, limit, (row) =>
      encodeCursor({ at: row.createdAt, id: row.id }),
    );
    return {
      items: await this.assemble(viewerId, page.items),
      nextCursor: page.nextCursor,
    };
  }

  private async assemble(
    viewerId: string,
    rows: readonly PostRow[],
  ): Promise<Post[]> {
    const postIds = rows.map((row) => row.id);
    const [likers, topComments] = await Promise.all([
      this.previews.latestLikers(viewerId, postIds),
      this.previews.topComments(viewerId, postIds),
    ]);
    const [media, workouts] = await Promise.all([
      this.posts
        .mediaOf(postIds)
        .then((photos) => this.photos.byParent(photos)),
      this.workouts.cardsOf(
        viewerId,
        rows.flatMap((row) => (row.workoutId === null ? [] : [row.workoutId])),
      ),
    ]);
    const authors = await this.cards.authorsOf(viewerId, [
      ...rows.map((row) => row.authorId),
      ...likers.map((like) => like.userId),
      ...topComments.map((comment) => comment.authorId),
    ]);
    const likersByPost = groupBy(likers, (like) => like.postId);
    const commentsByPost = groupBy(topComments, (comment) => comment.postId);
    return rows.flatMap((row) => {
      const author = authors.get(row.authorId);
      return author
        ? [
            this.mapper.toPost(viewerId, row, {
              author,
              media: media.get(row.id) ?? [],
              likers: (likersByPost.get(row.id) ?? []).flatMap((like) => {
                const liker = authors.get(like.userId);
                return liker ? [liker] : [];
              }),
              topComments: this.comments.toComments(
                { id: viewerId, ownsPost: row.authorId === viewerId },
                commentsByPost.get(row.id) ?? [],
                authors,
              ),
              workout:
                row.workoutId === null
                  ? null
                  : (workouts.get(row.workoutId) ?? null),
            }),
          ]
        : [];
    });
  }
}
