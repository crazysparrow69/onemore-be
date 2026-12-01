import { Injectable } from '@nestjs/common';
import { canViewPosts, canViewWorkouts, type Relation } from '../access';
import type { Profile } from './profile.response';
import type { ProfileRow } from './profiles.repository';

@Injectable()
export class ProfileMapper {
  toProfile(row: ProfileRow, relation: Relation): Profile {
    return {
      id: row.id,
      nickname: row.nickname ?? '',
      name: row.name,
      avatar: row.avatarKey,
      bio: row.bio,
      isMe: relation.isMe,
      isPrivate: relation.profileVisibility === 'private',
      follow: relation.follow,
      followsMe: relation.followsMe,
      blockedByMe: relation.blockedByMe,
      canViewPosts: canViewPosts(relation),
      canViewWorkouts: canViewWorkouts(relation),
      postsCount: row.postsCount,
      followersCount: row.followersCount,
      followingCount: row.followingCount,
      followRequestsCount: relation.isMe ? row.followRequestsCount : 0,
    };
  }
}
