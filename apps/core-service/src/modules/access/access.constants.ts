import type { FollowStatus } from '../../db/schema';
import type { FollowState } from './access-rules';

export const FOLLOW_STATES: Readonly<Record<FollowStatus, FollowState>> = {
  accepted: 'following',
  pending: 'requested',
};

export const FOLLOW_STATE_VALUES = [
  'none',
  'requested',
  'following',
] as const satisfies readonly FollowState[];
