import type {
  FollowStatus,
  ProfileVisibility,
  WorkoutsVisibility,
} from '../../db/schema';
import { FOLLOW_STATES } from './access.constants';

export type FollowState = 'none' | 'requested' | 'following';

export type Relation = {
  isMe: boolean;
  profileVisibility: ProfileVisibility;
  workoutsVisibility: WorkoutsVisibility;
  follow: FollowState;
  followsMe: boolean;
  blockedByMe: boolean;
  blockedMe: boolean;
};

export function followStateOf(status: FollowStatus | null): FollowState {
  return status === null ? 'none' : FOLLOW_STATES[status];
}

export function canViewProfile(relation: Relation): boolean {
  return relation.isMe || !relation.blockedMe;
}

export function canViewPosts(relation: Relation): boolean {
  if (relation.isMe) {
    return true;
  }
  if (relation.blockedByMe || relation.blockedMe) {
    return false;
  }
  return (
    relation.profileVisibility === 'public' || relation.follow === 'following'
  );
}

export function canViewWorkouts(relation: Relation): boolean {
  if (relation.isMe) {
    return true;
  }
  if (!canViewPosts(relation)) {
    return false;
  }
  switch (relation.workoutsVisibility) {
    case 'everyone':
      return true;
    case 'followers':
      return relation.follow === 'following';
    case 'nobody':
      return false;
  }
}
