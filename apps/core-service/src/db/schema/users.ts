import { sql } from 'drizzle-orm';
import {
  check,
  index,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import { timestamps } from './columns';
import { coreSchema } from './core-schema';
import { mediaAssets } from './media';

export { coreSchema };

export const USER_ROLES = ['user', 'admin'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const UNITS = ['kg', 'lb'] as const;
export type Units = (typeof UNITS)[number];

export const PROFILE_VISIBILITIES = ['public', 'private'] as const;
export type ProfileVisibility = (typeof PROFILE_VISIBILITIES)[number];

export const WORKOUTS_VISIBILITIES = [
  'everyone',
  'followers',
  'nobody',
] as const;
export type WorkoutsVisibility = (typeof WORKOUTS_VISIBILITIES)[number];

export const users = coreSchema.table(
  'users',
  {
    id: text('id').primaryKey(),
    email: text('email').notNull().unique(),
    name: text('name'),
    nickname: text('nickname'),
    role: text('role').$type<UserRole>().notNull().default('user'),
    language: text('language').notNull(),
    units: text('units').$type<Units>().notNull().default('kg'),
    timeZone: text('time_zone').notNull(),
    avatarId: uuid('avatar_id')
      .unique()
      .references((): AnyPgColumn => mediaAssets.id, { onDelete: 'set null' }),
    onboardedAt: timestamp('onboarded_at', { withTimezone: true }),
    blockedAt: timestamp('blocked_at', { withTimezone: true, precision: 3 }),
    blockReason: text('block_reason'),
    blockedBy: text('blocked_by').references((): AnyPgColumn => users.id, {
      onDelete: 'set null',
    }),
    bio: text('bio'),
    profileVisibility: text('profile_visibility')
      .$type<ProfileVisibility>()
      .notNull()
      .default('public'),
    workoutsVisibility: text('workouts_visibility')
      .$type<WorkoutsVisibility>()
      .notNull()
      .default('followers'),
    ...timestamps,
  },
  (table) => [
    check('users_role_check', sql`role in ('user', 'admin')`),
    check('users_units_check', sql`units in ('kg', 'lb')`),
    uniqueIndex('users_nickname_unique').on(table.nickname),
    index('users_blocked_idx')
      .on(table.blockedAt)
      .where(sql`${table.blockedAt} is not null`),
    index('users_email_search_idx').on(
      sql`lower(${table.email}) text_pattern_ops`,
    ),
    index('users_nickname_search_idx').on(
      table.nickname.op('text_pattern_ops'),
    ),
    index('users_name_search_idx').on(
      sql`lower(${table.name}) text_pattern_ops`,
    ),
    check(
      'users_profile_visibility_check',
      sql`profile_visibility in ('public', 'private')`,
    ),
    check(
      'users_workouts_visibility_check',
      sql`workouts_visibility in ('everyone', 'followers', 'nobody')`,
    ),
  ],
);
