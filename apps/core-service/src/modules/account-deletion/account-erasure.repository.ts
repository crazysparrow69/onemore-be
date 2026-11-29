import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { DB } from '../../db/database.constants';
import type { Database } from '../../db/database.module';
import { exercises } from '../../db/schema/exercises';
import { mailLocales } from '../../db/schema/mail-locales';
import { templates } from '../../db/schema/templates';
import { users } from '../../db/schema/users';
import { workoutSessions } from '../../db/schema/workouts';

export type ErasedAccount = { userId: string; email: string };

@Injectable()
export class AccountErasureRepository {
  constructor(@Inject(DB) private readonly db: Database) {}

  async erase(account: ErasedAccount): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx
        .delete(workoutSessions)
        .where(eq(workoutSessions.ownerId, account.userId));
      await tx.delete(templates).where(eq(templates.ownerId, account.userId));
      await tx.delete(exercises).where(eq(exercises.ownerId, account.userId));
      await tx.delete(users).where(eq(users.id, account.userId));
      await tx
        .delete(mailLocales)
        .where(eq(mailLocales.email, account.email.toLowerCase()));
    });
  }
}
