import { Injectable } from '@nestjs/common';
import type { Report } from './moderation.schema';
import type { ReportRow } from './reports.repository';

@Injectable()
export class ReportMapper {
  toReport(row: ReportRow): Report {
    return {
      id: row.id,
      targetType: row.targetType,
      targetId: row.targetId,
      reason: row.reason,
      reporterNickname: row.reporterNickname,
      targetNickname: row.targetNickname,
      targetText: row.targetText,
      createdAt: row.createdAt.toISOString(),
    };
  }
}
