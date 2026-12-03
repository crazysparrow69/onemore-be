import { Inject, Injectable } from '@nestjs/common';
import { getTableColumns, sql } from 'drizzle-orm';
import { uuidV7, type Cursor } from '../../common';
import { DB, type Database, keyset } from '../../db';
import {
  adminActions,
  type AdminAction,
  type AdminTarget,
} from '../../db/schema';

export type NewAdminAction = {
  adminId: string | null;
  action: AdminAction;
  targetType: AdminTarget;
  targetId: string;
  targetLabel?: string | null;
  note?: string | null;
};

export type AdminActionRow = typeof adminActions.$inferSelect & {
  adminNickname: string | null;
};

@Injectable()
export class AdminAuditRepository {
  constructor(@Inject(DB) private readonly db: Database) {}

  async add(entry: NewAdminAction): Promise<void> {
    await this.db.insert(adminActions).values({
      id: uuidV7(),
      adminId: entry.adminId,
      action: entry.action,
      targetType: entry.targetType,
      targetId: entry.targetId,
      targetLabel: entry.targetLabel ?? null,
      note: entry.note ?? null,
    });
  }

  list(cursor: Cursor | undefined, limit: number): Promise<AdminActionRow[]> {
    const page = keyset(
      { at: adminActions.createdAt, id: adminActions.id },
      'newest-first',
      cursor,
    );
    return this.db
      .select({
        ...getTableColumns(adminActions),
        adminNickname: sql<
          string | null
        >`(select u.nickname from core.users u where u.id = "admin_actions"."admin_id")`,
      })
      .from(adminActions)
      .where(page.after)
      .orderBy(...page.orderBy)
      .limit(limit);
  }
}
