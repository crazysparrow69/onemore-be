import { Injectable } from '@nestjs/common';
import { encodeCursor, sliceCursorPage } from '../../common';
import { AdminActionMapper } from './admin-action.mapper';
import {
  AdminAuditRepository,
  type NewAdminAction,
} from './admin-audit.repository';
import type { ActionListQuery, AdminActionPage } from './admin-audit.schema';

@Injectable()
export class AdminAuditService {
  constructor(
    private readonly actions: AdminAuditRepository,
    private readonly mapper: AdminActionMapper,
  ) {}

  record(entry: NewAdminAction): Promise<void> {
    return this.actions.add(entry);
  }

  async list(query: ActionListQuery): Promise<AdminActionPage> {
    const page = sliceCursorPage(
      await this.actions.list(query.cursor, query.limit + 1),
      query.limit,
      (row) => encodeCursor({ at: row.createdAt, id: row.id }),
    );
    return {
      items: page.items.map((row) => this.mapper.toAction(row)),
      nextCursor: page.nextCursor,
    };
  }
}
