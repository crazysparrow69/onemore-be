import { Inject, Injectable } from '@nestjs/common';
import { and, eq, lt, sql } from 'drizzle-orm';
import { DB } from '../../db/database.constants';
import type { Database } from '../../db/database.module';
import { accountDeletionCodes } from '../../db/schema/account-deletion-codes';

export type CodeState = { attempts: number; expired: boolean };

@Injectable()
export class DeletionCodesRepository {
  constructor(@Inject(DB) private readonly db: Database) {}

  async issue(input: {
    userId: string;
    codeHash: string;
    ttlMinutes: number;
    cooldownSeconds: number;
  }): Promise<boolean> {
    const fresh = {
      codeHash: input.codeHash,
      attempts: 0,
      sentAt: sql`now()`,
      expiresAt: sql`now() + make_interval(mins => ${input.ttlMinutes})`,
    };
    const rows = await this.db
      .insert(accountDeletionCodes)
      .values({ userId: input.userId, ...fresh })
      .onConflictDoUpdate({
        target: accountDeletionCodes.userId,
        set: fresh,
        setWhere: sql`${accountDeletionCodes.sentAt} <= now() - make_interval(secs => ${input.cooldownSeconds})`,
      })
      .returning({ userId: accountDeletionCodes.userId });
    return rows.length > 0;
  }

  async spendAttempt(
    userId: string,
    maxAttempts: number,
  ): Promise<string | null> {
    const [row] = await this.db
      .update(accountDeletionCodes)
      .set({ attempts: sql`${accountDeletionCodes.attempts} + 1` })
      .where(
        and(
          eq(accountDeletionCodes.userId, userId),
          lt(accountDeletionCodes.attempts, maxAttempts),
          sql`${accountDeletionCodes.expiresAt} > now()`,
        ),
      )
      .returning({ codeHash: accountDeletionCodes.codeHash });
    return row?.codeHash ?? null;
  }

  async refundAttempts(userId: string): Promise<void> {
    await this.db
      .update(accountDeletionCodes)
      .set({ attempts: 0 })
      .where(eq(accountDeletionCodes.userId, userId));
  }

  async stateOf(userId: string): Promise<CodeState | null> {
    const [row] = await this.db
      .select({
        attempts: accountDeletionCodes.attempts,
        expired: sql<boolean>`${accountDeletionCodes.expiresAt} <= now()`,
      })
      .from(accountDeletionCodes)
      .where(eq(accountDeletionCodes.userId, userId))
      .limit(1);
    return row ?? null;
  }

  async remove(userId: string): Promise<void> {
    await this.db
      .delete(accountDeletionCodes)
      .where(eq(accountDeletionCodes.userId, userId));
  }
}
