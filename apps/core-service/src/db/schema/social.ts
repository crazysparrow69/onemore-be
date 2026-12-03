import { sql } from 'drizzle-orm';
import {
  check,
  index,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { coreSchema } from './core-schema';
import { mediaAssets } from './media';
import { users } from './users';
import { workoutSessions } from './workouts';

export const FOLLOW_STATUSES = ['accepted', 'pending'] as const;
export type FollowStatus = (typeof FOLLOW_STATUSES)[number];

export const REPORT_TARGETS = ['post', 'comment', 'user'] as const;
export type ReportTarget = (typeof REPORT_TARGETS)[number];

export const REPORT_REASONS = [
  'spam',
  'abuse',
  'inappropriate',
  'other',
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

export const REPORT_RESOLUTIONS = [
  'dismissed',
  'content_hidden',
  'user_blocked',
  'user_deleted',
] as const;
export type ReportResolution = (typeof REPORT_RESOLUTIONS)[number];

const instantMs = (name: string) =>
  timestamp(name, { withTimezone: true, precision: 3 });

const createdAt = () => instantMs('created_at').notNull().defaultNow();

const userId = (name: string) =>
  text(name)
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' });

export const follows = coreSchema.table(
  'follows',
  {
    followerId: userId('follower_id'),
    followeeId: userId('followee_id'),
    status: text('status').$type<FollowStatus>().notNull(),
    createdAt: createdAt(),
    acceptedAt: instantMs('accepted_at'),
  },
  (table) => [
    primaryKey({ columns: [table.followerId, table.followeeId] }),
    index('follows_followee_idx').on(
      table.followeeId,
      table.status,
      sql`${table.createdAt} desc`,
    ),
    index('follows_follower_idx').on(
      table.followerId,
      table.status,
      sql`${table.createdAt} desc`,
    ),
    check('follows_not_self_check', sql`follower_id <> followee_id`),
    check('follows_status_check', sql`status in ('accepted', 'pending')`),
  ],
);

export const userBlocks = coreSchema.table(
  'user_blocks',
  {
    blockerId: userId('blocker_id'),
    blockedId: userId('blocked_id'),
    createdAt: createdAt(),
  },
  (table) => [
    primaryKey({ columns: [table.blockerId, table.blockedId] }),
    index('user_blocks_blocked_idx').on(table.blockedId),
    check('user_blocks_not_self_check', sql`blocker_id <> blocked_id`),
  ],
);

export const workoutMedia = coreSchema.table(
  'workout_media',
  {
    workoutId: uuid('workout_id')
      .notNull()
      .references(() => workoutSessions.id, { onDelete: 'cascade' }),
    mediaId: uuid('media_id')
      .notNull()
      .references(() => mediaAssets.id),
    position: smallint('position').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.workoutId, table.mediaId] }),
    unique('workout_media_position_unique').on(table.workoutId, table.position),
    index('workout_media_media_idx').on(table.mediaId),
  ],
);

export const posts = coreSchema.table(
  'posts',
  {
    id: uuid('id').primaryKey(),
    authorId: userId('author_id'),
    workoutId: uuid('workout_id').references(() => workoutSessions.id, {
      onDelete: 'set null',
    }),
    text: text('text'),
    createdAt: createdAt(),
    editedAt: instantMs('edited_at'),
    hiddenAt: instantMs('hidden_at'),
  },
  (table) => [
    index('posts_author_created_idx').on(
      table.authorId,
      sql`${table.createdAt} desc`,
      sql`${table.id} desc`,
    ),
    index('posts_workout_idx').on(table.workoutId),
  ],
);

export const postMedia = coreSchema.table(
  'post_media',
  {
    postId: uuid('post_id')
      .notNull()
      .references(() => posts.id, { onDelete: 'cascade' }),
    mediaId: uuid('media_id')
      .notNull()
      .references(() => mediaAssets.id),
    position: smallint('position').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.postId, table.mediaId] }),
    unique('post_media_position_unique').on(table.postId, table.position),
    index('post_media_media_idx').on(table.mediaId),
  ],
);

export const postLikes = coreSchema.table(
  'post_likes',
  {
    postId: uuid('post_id')
      .notNull()
      .references(() => posts.id, { onDelete: 'cascade' }),
    userId: userId('user_id'),
    createdAt: createdAt(),
  },
  (table) => [
    primaryKey({ columns: [table.postId, table.userId] }),
    index('post_likes_user_idx').on(table.userId),
  ],
);

export const postComments = coreSchema.table(
  'post_comments',
  {
    id: uuid('id').primaryKey(),
    postId: uuid('post_id')
      .notNull()
      .references(() => posts.id, { onDelete: 'cascade' }),
    authorId: userId('author_id'),
    text: text('text').notNull(),
    createdAt: createdAt(),
    hiddenAt: instantMs('hidden_at'),
  },
  (table) => [
    index('post_comments_post_created_idx').on(
      table.postId,
      table.createdAt,
      table.id,
    ),
    index('post_comments_author_idx').on(table.authorId),
  ],
);

export const postCommentLikes = coreSchema.table(
  'post_comment_likes',
  {
    commentId: uuid('comment_id')
      .notNull()
      .references(() => postComments.id, { onDelete: 'cascade' }),
    userId: userId('user_id'),
    createdAt: createdAt(),
  },
  (table) => [
    primaryKey({ columns: [table.commentId, table.userId] }),
    index('post_comment_likes_user_idx').on(table.userId),
  ],
);

export const reports = coreSchema.table(
  'reports',
  {
    id: uuid('id').primaryKey(),
    reporterId: userId('reporter_id'),
    targetType: text('target_type').$type<ReportTarget>().notNull(),
    targetId: text('target_id').notNull(),
    reason: text('reason').$type<ReportReason>().notNull(),
    createdAt: createdAt(),
    resolvedAt: instantMs('resolved_at'),
    resolution: text('resolution').$type<ReportResolution>(),
    resolvedBy: text('resolved_by').references(() => users.id, {
      onDelete: 'set null',
    }),
  },
  (table) => [
    unique('reports_reporter_target_unique').on(
      table.reporterId,
      table.targetType,
      table.targetId,
    ),
    index('reports_target_idx').on(table.targetType, table.targetId),
    check(
      'reports_resolution_check',
      sql`resolution in ('dismissed', 'content_hidden', 'user_blocked', 'user_deleted')`,
    ),
    index('reports_open_idx')
      .on(table.createdAt, table.id)
      .where(sql`${table.resolvedAt} is null`),
    check(
      'reports_target_type_check',
      sql`target_type in ('post', 'comment', 'user')`,
    ),
    check(
      'reports_reason_check',
      sql`reason in ('spam', 'abuse', 'inappropriate', 'other')`,
    ),
  ],
);
