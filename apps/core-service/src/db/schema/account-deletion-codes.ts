import { sql } from 'drizzle-orm';
import { check, smallint, text, timestamp } from 'drizzle-orm/pg-core';
import { coreSchema } from './core-schema';

export const accountDeletionCodes = coreSchema.table(
  'account_deletion_codes',
  {
    userId: text('user_id').primaryKey(),
    codeHash: text('code_hash').notNull(),
    attempts: smallint('attempts').notNull().default(0),
    sentAt: timestamp('sent_at', { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    check('account_deletion_codes_attempts_check', sql`${table.attempts} >= 0`),
    check(
      'account_deletion_codes_expiry_check',
      sql`${table.expiresAt} > ${table.sentAt}`,
    ),
  ],
);
