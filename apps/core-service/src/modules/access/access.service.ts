import { Injectable } from '@nestjs/common';
import { appError } from '../../common';
import {
  canViewPosts,
  canViewProfile,
  followStateOf,
  type Relation,
} from './access-rules';
import { AccessRepository } from './access.repository';

@Injectable()
export class AccessService {
  constructor(private readonly access: AccessRepository) {}

  async requireActor(userId: string): Promise<void> {
    const actor = await this.access.nicknameOf(userId);
    if (!actor) {
      throw appError('PROFILE_REQUIRED');
    }
    if (actor.nickname === null) {
      throw appError('NICKNAME_REQUIRED');
    }
  }

  async find(viewerId: string, targetId: string): Promise<Relation | null> {
    const row = await this.access.relationOf(viewerId, targetId);
    if (!row) {
      return null;
    }
    return {
      isMe: viewerId === targetId,
      profileVisibility: row.profileVisibility,
      workoutsVisibility: row.workoutsVisibility,
      follow: followStateOf(row.followStatus),
      followsMe: row.followsMe,
      blockedByMe: row.blockedByMe,
      blockedMe: row.blockedMe,
    };
  }

  async requireUser(viewerId: string, targetId: string): Promise<Relation> {
    const relation = await this.find(viewerId, targetId);
    if (!relation || !canViewProfile(relation)) {
      throw appError('USER_NOT_FOUND');
    }
    return relation;
  }

  async requirePostsAccess(viewerId: string, targetId: string): Promise<void> {
    if (!canViewPosts(await this.requireUser(viewerId, targetId))) {
      throw appError('PROFILE_PRIVATE');
    }
  }
}
