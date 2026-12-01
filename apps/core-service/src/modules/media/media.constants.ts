import type { MediaPurpose, MediaStatus } from '../../db/schema';

export const MAX_OPEN_UPLOADS = 30;

export const MAX_ATTACHED_PHOTOS = 10;

export const MAX_PHOTO_SIDE_PX = 20_000;

export const UPLOAD_LIMITS: Readonly<
  Record<MediaPurpose, { maxSide: number }>
> = {
  avatar: { maxSide: 1024 },
  exercise_photo: { maxSide: 1600 },
  post_photo: { maxSide: 2048 },
};

export const UPLOAD_FORMATS = ['jpg', 'png', 'webp'] as const;

export const ABANDONED_UPLOAD_HOURS = 24;

export const NAMED_TRANSFORMATIONS = {
  avatar_sm: 'c_fill,w_96,h_96,f_auto,q_auto',
  avatar_lg: 'c_fill,w_192,h_192,f_auto,q_auto',
  exercise_thumb: 'c_fill,w_128,h_128,f_auto,q_auto',
  exercise_photo: 'c_limit,w_960,h_960,f_auto,q_auto',
  post_photo: 'c_limit,w_1080,h_1350,f_auto,q_auto',
  post_thumb: 'c_fill,w_320,h_320,f_auto,q_auto',
} as const satisfies Record<string, string>;

export type NamedTransformation = keyof typeof NAMED_TRANSFORMATIONS;

export const OPEN_STATUSES: MediaStatus[] = ['pending', 'ready'];

export const UNSAFE_CHARACTERS = /[^A-Za-z0-9_-]/g;

export const NOT_FOUND = 404;

export const REMOVED_RESULTS = ['ok', 'not found'];

export const MAX_PREFIX_REMOVAL_ROUNDS = 20;

export const HOUR_MS = 60 * 60 * 1000;
