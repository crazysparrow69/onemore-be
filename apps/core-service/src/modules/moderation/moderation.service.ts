import { Injectable } from '@nestjs/common';
import { appError, encodeCursor, sliceCursorPage } from '../../common';
import { AccessService } from '../access';
import { AdminAuditService } from '../admin-audit';
import { PostsService } from '../posts';
import { ReactionsService } from '../reactions';
import type { ReportResolution } from '../../db/schema';
import { AdminContentService } from './admin-content.service';
import type {
  ReportInput,
  ReportListQuery,
  ReportPage,
} from './moderation.schema';
import { ReportMapper } from './report.mapper';
import { ReportsRepository } from './reports.repository';

@Injectable()
export class ModerationService {
  constructor(
    private readonly reports: ReportsRepository,
    private readonly access: AccessService,
    private readonly posts: PostsService,
    private readonly reactions: ReactionsService,
    private readonly mapper: ReportMapper,
    private readonly audit: AdminAuditService,
    private readonly content: AdminContentService,
  ) {}

  async report(reporterId: string, input: ReportInput): Promise<void> {
    await this.access.requireActor(reporterId);
    if ((await this.authorOfTarget(reporterId, input)) === reporterId) {
      throw appError('REPORT_SELF');
    }
    await this.reports.add(reporterId, input);
  }

  async list(query: ReportListQuery): Promise<ReportPage> {
    const page = sliceCursorPage(
      await this.reports.list(query.status, query.cursor, query.limit + 1),
      query.limit,
      (row) => encodeCursor({ at: row.createdAt, id: row.id }),
    );
    return {
      items: page.items.map((row) => this.mapper.toReport(row)),
      nextCursor: page.nextCursor,
    };
  }

  async dismiss(adminId: string, id: string): Promise<void> {
    if (!(await this.reports.dismissWithSiblings(adminId, id))) {
      throw appError('REPORT_NOT_FOUND');
    }
    await this.audit.record({
      adminId,
      action: 'report_dismiss',
      targetType: 'report',
      targetId: id,
    });
  }

  async hidePost(adminId: string, id: string): Promise<void> {
    const label = await this.content.postAuthorLabel(id);
    await this.posts.hide(id);
    await this.reports.resolveTarget(adminId, 'post', id, 'content_hidden');
    await this.audit.record({
      adminId,
      action: 'post_hide',
      targetType: 'post',
      targetId: id,
      targetLabel: label,
    });
  }

  async unhidePost(adminId: string, id: string): Promise<void> {
    const label = await this.content.postAuthorLabel(id);
    await this.posts.unhide(id);
    await this.audit.record({
      adminId,
      action: 'post_unhide',
      targetType: 'post',
      targetId: id,
      targetLabel: label,
    });
  }

  async hideComment(adminId: string, id: string): Promise<void> {
    const label = await this.content.commentAuthorLabel(id);
    await this.reactions.hide(id);
    await this.reports.resolveTarget(adminId, 'comment', id, 'content_hidden');
    await this.audit.record({
      adminId,
      action: 'comment_hide',
      targetType: 'comment',
      targetId: id,
      targetLabel: label,
    });
  }

  async unhideComment(adminId: string, id: string): Promise<void> {
    const label = await this.content.commentAuthorLabel(id);
    await this.reactions.unhide(id);
    await this.audit.record({
      adminId,
      action: 'comment_unhide',
      targetType: 'comment',
      targetId: id,
      targetLabel: label,
    });
  }

  resolveForUser(
    adminId: string,
    userId: string,
    resolution: ReportResolution,
  ): Promise<void> {
    return this.reports.resolveForUser(adminId, userId, resolution);
  }

  closeOrphanedReports(adminId: string): Promise<void> {
    return this.reports.closeOrphaned(adminId);
  }

  private async authorOfTarget(
    viewerId: string,
    { targetType, targetId }: ReportInput,
  ): Promise<string> {
    switch (targetType) {
      case 'post':
        return (await this.posts.requireVisible(viewerId, targetId)).authorId;
      case 'comment':
        return (await this.reactions.requireVisibleComment(viewerId, targetId))
          .authorId;
      case 'user':
        if (!(await this.access.find(viewerId, targetId))) {
          throw appError('REPORT_TARGET_NOT_FOUND');
        }
        return targetId;
    }
  }
}
