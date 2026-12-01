import { describe, expect, it } from 'vitest';
import {
  canViewPosts,
  canViewProfile,
  canViewWorkouts,
  type Relation,
} from './access-rules';

const stranger: Relation = {
  isMe: false,
  profileVisibility: 'public',
  workoutsVisibility: 'followers',
  follow: 'none',
  followsMe: false,
  blockedByMe: false,
  blockedMe: false,
};

describe('access rules', () => {
  it.each([
    [{}, true, false],
    [{ follow: 'following' }, true, true],
    [{ follow: 'requested', profileVisibility: 'private' }, false, false],
    [{ follow: 'following', profileVisibility: 'private' }, true, true],
    [{ workoutsVisibility: 'everyone' }, true, true],
    [
      { workoutsVisibility: 'everyone', profileVisibility: 'private' },
      false,
      false,
    ],
    [{ follow: 'following', workoutsVisibility: 'nobody' }, true, false],
    [{ follow: 'following', blockedByMe: true }, false, false],
    [{ follow: 'following', blockedMe: true }, false, false],
    [
      {
        isMe: true,
        profileVisibility: 'private',
        workoutsVisibility: 'nobody',
      },
      true,
      true,
    ],
  ] as const)('%o -> posts %s, workouts %s', (patch, posts, workouts) => {
    const relation: Relation = { ...stranger, ...patch };
    expect(canViewPosts(relation)).toBe(posts);
    expect(canViewWorkouts(relation)).toBe(workouts);
  });

  it('hides the profile only from a blocked viewer', () => {
    expect(canViewProfile({ ...stranger, blockedMe: true })).toBe(false);
    expect(canViewProfile({ ...stranger, blockedByMe: true })).toBe(true);
  });
});
