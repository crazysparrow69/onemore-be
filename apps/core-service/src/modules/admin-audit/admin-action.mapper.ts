import { Injectable } from '@nestjs/common';
import type { AdminActionResponse } from './admin-audit.schema';
import type { AdminActionRow } from './admin-audit.repository';

@Injectable()
export class AdminActionMapper {
  toAction(row: AdminActionRow): AdminActionResponse {
    return {
      id: row.id,
      action: row.action,
      adminNickname: row.adminNickname,
      targetType: row.targetType,
      targetId: row.targetId,
      targetLabel: row.targetLabel,
      note: row.note,
      createdAt: row.createdAt.toISOString(),
    };
  }
}
