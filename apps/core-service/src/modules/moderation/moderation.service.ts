import { Injectable } from '@nestjs/common';
import { appError, encodeCursor, sliceCursorPage } from '../../common';
import { AccessService } from '../access';
import { PostsService } from '../posts';
import { ReactionsService } from '../reactions';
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
      await this.reports.listOpen(query.cursor, query.limit + 1),
      query.limit,
      (row) => encodeCursor({ at: row.createdAt, id: row.id }),
    );
    return {
      items: page.items.map((row) => this.mapper.toReport(row)),
      nextCursor: page.nextCursor,
    };
  }

  async resolve(adminId: string, id: string): Promise<void> {
    if (!(await this.reports.resolve(adminId, id))) {
      throw appError('REPORT_NOT_FOUND');
    }
  }

  async hidePost(adminId: string, id: string): Promise<void> {
    await this.posts.hide(id);
    await this.reports.resolveTarget(adminId, 'post', id);
  }

  async hideComment(adminId: string, id: string): Promise<void> {
    await this.reactions.hide(id);
    await this.reports.resolveTarget(adminId, 'comment', id);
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
