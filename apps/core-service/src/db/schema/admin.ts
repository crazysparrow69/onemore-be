import { index, text, timestamp, uuid, check } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { coreSchema } from './core-schema';
import { users } from './users';

export const ADMIN_ACTIONS = [
  'user_block',
  'user_unblock',
  'user_delete',
  'role_change',
  'post_hide',
  'post_unhide',
  'comment_hide',
  'comment_unhide',
  'report_dismiss',
  'exercise_create',
  'exercise_update',
  'exercise_archive',
  'exercise_restore',
] as const;
export type AdminAction = (typeof ADMIN_ACTIONS)[number];

export const ADMIN_TARGETS = [
  'user',
  'post',
  'comment',
  'exercise',
  'report',
] as const;
export type AdminTarget = (typeof ADMIN_TARGETS)[number];

export const adminActions = coreSchema.table(
  'admin_actions',
  {
    id: uuid('id').primaryKey(),
    adminId: text('admin_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    action: text('action').$type<AdminAction>().notNull(),
    targetType: text('target_type').$type<AdminTarget>().notNull(),
    targetId: text('target_id').notNull(),
    targetLabel: text('target_label'),
    note: text('note'),
    createdAt: timestamp('created_at', { withTimezone: true, precision: 3 })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('admin_actions_created_idx').on(
      sql`${table.createdAt} desc`,
      sql`${table.id} desc`,
    ),
    index('admin_actions_target_idx').on(table.targetType, table.targetId),
    check(
      'admin_actions_action_check',
      sql.raw(`action in (${ADMIN_ACTIONS.map((a) => `'${a}'`).join(', ')})`),
    ),
    check(
      'admin_actions_target_type_check',
      sql.raw(
        `target_type in (${ADMIN_TARGETS.map((a) => `'${a}'`).join(', ')})`,
      ),
    ),
  ],
);
