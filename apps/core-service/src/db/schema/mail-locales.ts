import { sql } from 'drizzle-orm';
import { check, text, timestamp } from 'drizzle-orm/pg-core';
import { coreSchema } from './core-schema';

export const mailLocales = coreSchema.table(
  'mail_locales',
  {
    email: text('email').primaryKey(),
    language: text('language').notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  () => [check('mail_locales_language_check', sql`language in ('en', 'uk')`)],
);
