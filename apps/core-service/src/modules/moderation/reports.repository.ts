import { Inject, Injectable } from '@nestjs/common';
import { and, eq, getTableColumns, isNotNull, isNull, sql } from 'drizzle-orm';
import { uuidV7, type Cursor } from '../../common';
import { DB, type Database, keyset } from '../../db';
import {
  reports,
  type ReportResolution,
  type ReportTarget,
} from '../../db/schema';
import { MAX_REPORT_PHOTOS } from './moderation.constants';
import type { ReportInput, ReportStatus } from './moderation.schema';

export type ReportRow = typeof reports.$inferSelect & {
  reporterNickname: string | null;
  targetNickname: string | null;
  targetAuthorId: string | null;
  targetText: string | null;
  targetPostId: string | null;
  targetPhotos: string[];
  targetExists: boolean;
  targetHidden: boolean;
  sameTargetOpenCount: number;
  resolvedByNickname: string | null;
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

  list(
    status: ReportStatus,
    cursor: Cursor | undefined,
    limit: number,
  ): Promise<ReportRow[]> {
    const open = status === 'open';
    const page = keyset(
      { at: reports.createdAt, id: reports.id },
      open ? 'oldest-first' : 'newest-first',
      cursor,
    );
    return this.db
      .select({
        ...getTableColumns(reports),
        reporterNickname: sql<string | null>`(
          select u.nickname from core.users u where u.id = "reports"."reporter_id")`,
        resolvedByNickname: sql<string | null>`(
          select u.nickname from core.users u where u.id = "reports"."resolved_by")`,
        targetAuthorId: sql<string | null>`case "reports"."target_type"
          when 'user' then "reports"."target_id"
          when 'post' then (select p.author_id from core.posts p where p.id = "reports"."target_id"::uuid)
          else (select c.author_id from core.post_comments c where c.id = "reports"."target_id"::uuid)
        end`,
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
        targetPostId: sql<string | null>`case "reports"."target_type"
          when 'post' then "reports"."target_id"
          when 'comment' then (select c.post_id::text from core.post_comments c where c.id = "reports"."target_id"::uuid)
          else null
        end`,
        targetPhotos: sql<string[]>`case "reports"."target_type"
          when 'post' then array(
            select ma.storage_key from core.post_media pm
            join core.media_assets ma on ma.id = pm.media_id
            where pm.post_id = "reports"."target_id"::uuid
            order by pm.position
            limit ${MAX_REPORT_PHOTOS})
          else '{}'::text[]
        end`,
        targetExists: sql<boolean>`case "reports"."target_type"
          when 'user' then exists (select 1 from core.users u where u.id = "reports"."target_id")
          when 'post' then exists (select 1 from core.posts p where p.id = "reports"."target_id"::uuid)
          else exists (select 1 from core.post_comments c where c.id = "reports"."target_id"::uuid)
        end`,
        targetHidden: sql<boolean>`coalesce(case "reports"."target_type"
          when 'user' then (select u.blocked_at is not null from core.users u where u.id = "reports"."target_id")
          when 'post' then (select p.hidden_at is not null from core.posts p where p.id = "reports"."target_id"::uuid)
          else (select c.hidden_at is not null from core.post_comments c where c.id = "reports"."target_id"::uuid)
        end, false)`,
        sameTargetOpenCount: sql<number>`(
          select count(*)::int from core.reports r2
          where r2.target_type = "reports"."target_type"
            and r2.target_id = "reports"."target_id"
            and r2.resolved_at is null)`,
      })
      .from(reports)
      .where(
        and(
          open ? isNull(reports.resolvedAt) : isNotNull(reports.resolvedAt),
          page.after,
        ),
      )
      .orderBy(...page.orderBy)
      .limit(limit);
  }

  async dismissWithSiblings(adminId: string, id: string): Promise<boolean> {
    const [report] = await this.db
      .select({
        targetType: reports.targetType,
        targetId: reports.targetId,
        resolvedAt: reports.resolvedAt,
      })
      .from(reports)
      .where(eq(reports.id, id))
      .limit(1);
    if (!report) {
      return false;
    }
    if (report.resolvedAt === null) {
      await this.resolveTarget(
        adminId,
        report.targetType,
        report.targetId,
        'dismissed',
      );
    }
    return true;
  }

  async resolveTarget(
    adminId: string,
    targetType: ReportTarget,
    targetId: string,
    resolution: ReportResolution,
  ): Promise<void> {
    await this.db
      .update(reports)
      .set({ resolvedAt: sql`now()`, resolution, resolvedBy: adminId })
      .where(
        and(
          eq(reports.targetType, targetType),
          eq(reports.targetId, targetId),
          isNull(reports.resolvedAt),
        ),
      );
  }

  async resolveForUser(
    adminId: string,
    userId: string,
    resolution: ReportResolution,
  ): Promise<void> {
    await this.db
      .update(reports)
      .set({ resolvedAt: sql`now()`, resolution, resolvedBy: adminId })
      .where(
        and(
          isNull(reports.resolvedAt),
          sql`(
            ("reports"."target_type" = 'user' and "reports"."target_id" = ${userId})
            or ("reports"."target_type" = 'post' and "reports"."target_id" in (
              select p.id::text from core.posts p where p.author_id = ${userId}))
            or ("reports"."target_type" = 'comment' and "reports"."target_id" in (
              select c.id::text from core.post_comments c where c.author_id = ${userId}))
          )`,
        ),
      );
  }

  async closeOrphaned(adminId: string): Promise<void> {
    await this.db
      .update(reports)
      .set({
        resolvedAt: sql`now()`,
        resolution: 'user_deleted',
        resolvedBy: adminId,
      })
      .where(
        and(
          isNull(reports.resolvedAt),
          sql`(
            ("reports"."target_type" = 'user' and not exists (
              select 1 from core.users u where u.id = "reports"."target_id"))
            or ("reports"."target_type" = 'post' and not exists (
              select 1 from core.posts p where p.id::text = "reports"."target_id"))
            or ("reports"."target_type" = 'comment' and not exists (
              select 1 from core.post_comments c where c.id::text = "reports"."target_id"))
          )`,
        ),
      );
  }
}
