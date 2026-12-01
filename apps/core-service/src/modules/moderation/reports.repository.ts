import { Inject, Injectable } from '@nestjs/common';
import { and, eq, getTableColumns, isNull, sql } from 'drizzle-orm';
import { uuidV7, type Cursor } from '../../common';
import { DB, type Database, keyset } from '../../db';
import { reports, type ReportTarget } from '../../db/schema';
import type { ReportInput } from './moderation.schema';

export type ReportRow = typeof reports.$inferSelect & {
  reporterNickname: string | null;
  targetNickname: string | null;
  targetText: string | null;
};

@Injectable()
export class ReportsRepository {
  constructor(@Inject(DB) private readonly db: Database) {}

  async add(reporterId: string, input: ReportInput): Promise<void> {
    await this.db
      .insert(reports)
      .values({ id: uuidV7(), reporterId, ...input })
      .onConflictDoNothing();
  }

  listOpen(cursor: Cursor | undefined, limit: number): Promise<ReportRow[]> {
    const page = keyset(
      { at: reports.createdAt, id: reports.id },
      'oldest-first',
      cursor,
    );
    return this.db
      .select({
        ...getTableColumns(reports),
        reporterNickname: sql<string | null>`(
          select u.nickname from core.users u where u.id = "reports"."reporter_id")`,
        targetNickname: sql<string | null>`(
          select u.nickname from core.users u where u.id = case "reports"."target_type"
            when 'user' then "reports"."target_id"
            when 'post' then (select p.author_id from core.posts p where p.id = "reports"."target_id"::uuid)
            else (select c.author_id from core.post_comments c where c.id = "reports"."target_id"::uuid)
          end)`,
        targetText: sql<string | null>`case "reports"."target_type"
          when 'post' then (select p.text from core.posts p where p.id = "reports"."target_id"::uuid)
          when 'comment' then (select c.text from core.post_comments c where c.id = "reports"."target_id"::uuid)
          else (select u.bio from core.users u where u.id = "reports"."target_id")
        end`,
      })
      .from(reports)
      .where(and(isNull(reports.resolvedAt), page.after))
      .orderBy(...page.orderBy)
      .limit(limit);
  }

  async resolve(adminId: string, id: string): Promise<boolean> {
    const resolved = await this.db
      .update(reports)
      .set({
        resolvedAt: sql`coalesce(${reports.resolvedAt}, now())`,
        resolvedBy: adminId,
      })
      .where(eq(reports.id, id))
      .returning({ id: reports.id });
    return resolved.length > 0;
  }

  async resolveTarget(
    adminId: string,
    targetType: ReportTarget,
    targetId: string,
  ): Promise<void> {
    await this.db
      .update(reports)
      .set({ resolvedAt: sql`now()`, resolvedBy: adminId })
      .where(
        and(
          eq(reports.targetType, targetType),
          eq(reports.targetId, targetId),
          isNull(reports.resolvedAt),
        ),
      );
  }
}
