import { Injectable } from '@nestjs/common';
import { appError } from '../../common';
import { AccessService, followStateOf } from '../access';
import { UserCardsService, type UserCardPage } from '../user-cards';
import { BlocksRepository } from './blocks.repository';
import { FollowsRepository } from './follows.repository';
import type { FollowResult, UserListQuery } from './follows.schema';

@Injectable()
export class FollowsService {
  constructor(
    private readonly follows: FollowsRepository,
    private readonly blocks: BlocksRepository,
    private readonly access: AccessService,
    private readonly cards: UserCardsService,
  ) {}

  async follow(viewerId: string, targetId: string): Promise<FollowResult> {
    if (viewerId === targetId) {
      throw appError('FOLLOW_SELF');
    }
    await this.access.requireActor(viewerId);
    const relation = await this.access.requireUser(viewerId, targetId);
    if (relation.blockedByMe) {
      throw appError('USER_BLOCKED');
    }
    const status = await this.follows.create(
      viewerId,
      targetId,
      relation.profileVisibility === 'private' ? 'pending' : 'accepted',
    );
    if (status === 'blocked') {
      throw appError('USER_NOT_FOUND');
    }
    return { follow: followStateOf(status) };
  }

  async unfollow(viewerId: string, targetId: string): Promise<void> {
    await this.follows.remove(viewerId, targetId);
  }

  async removeFollower(viewerId: string, followerId: string): Promise<void> {
    await this.follows.remove(followerId, viewerId);
  }

  async accept(viewerId: string, followerId: string): Promise<void> {
    if (!(await this.follows.accept(followerId, viewerId))) {
      throw appError('FOLLOW_REQUEST_NOT_FOUND');
    }
  }

  async decline(viewerId: string, followerId: string): Promise<void> {
    await this.follows.remove(followerId, viewerId, 'pending');
  }

  acceptAll(userId: string): Promise<void> {
    return this.follows.acceptAll(userId);
  }

  async followers(
    viewerId: string,
    userId: string,
    query: UserListQuery,
  ): Promise<UserCardPage> {
    await this.access.requirePostsAccess(viewerId, userId);
    return this.cards.pageOf(
      viewerId,
      await this.follows.followersOf(
        viewerId,
        userId,
        'accepted',
        query.cursor,
        query.limit + 1,
      ),
      query.limit,
    );
  }

  async following(
    viewerId: string,
    userId: string,
    query: UserListQuery,
  ): Promise<UserCardPage> {
    await this.access.requirePostsAccess(viewerId, userId);
    return this.cards.pageOf(
      viewerId,
      await this.follows.followingOf(
        viewerId,
        userId,
        query.cursor,
        query.limit + 1,
      ),
      query.limit,
    );
  }

  async requests(
    viewerId: string,
    query: UserListQuery,
  ): Promise<UserCardPage> {
    return this.cards.pageOf(
      viewerId,
      await this.follows.followersOf(
        viewerId,
        viewerId,
        'pending',
        query.cursor,
        query.limit + 1,
      ),
      query.limit,
    );
  }

  async block(viewerId: string, targetId: string): Promise<void> {
    if (viewerId === targetId) {
      throw appError('BLOCK_SELF');
    }
    await this.access.requireActor(viewerId);
    if (!(await this.access.find(viewerId, targetId))) {
      throw appError('USER_NOT_FOUND');
    }
    await this.blocks.block(viewerId, targetId);
  }

  unblock(viewerId: string, targetId: string): Promise<void> {
    return this.blocks.unblock(viewerId, targetId);
  }

  async blocked(viewerId: string, query: UserListQuery): Promise<UserCardPage> {
    return this.cards.pageOf(
      viewerId,
      await this.blocks.listOf(viewerId, query.cursor, query.limit + 1),
      query.limit,
    );
  }
}
