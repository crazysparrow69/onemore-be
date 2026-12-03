import { Injectable } from '@nestjs/common';
import { appError, toPage } from '../../common';
import { AccountEraser } from '../account-deletion';
import { AdminAuditService } from '../admin-audit';
import { ModerationService } from '../moderation';
import { AdminUserMapper } from './admin-user.mapper';
import { STATS_LONG_DAYS, STATS_SHORT_DAYS } from './admin-users.constants';
import {
  AdminUsersRepository,
  type AdminUserRecord,
} from './admin-users.repository';
import type {
  AdminStats,
  AdminUserDetails,
  AdminUserListQuery,
  AdminUserPage,
} from './admin-users.schema';

@Injectable()
export class AdminUsersService {
  constructor(
    private readonly users: AdminUsersRepository,
    private readonly eraser: AccountEraser,
    private readonly audit: AdminAuditService,
    private readonly moderation: ModerationService,
    private readonly mapper: AdminUserMapper,
  ) {}

  async list(query: AdminUserListQuery): Promise<AdminUserPage> {
    const { rows, total } = await this.users.list(query);
    return toPage(
      rows.map((row) => this.mapper.toRow(row)),
      total,
      query.offset,
    );
  }

  async get(id: string): Promise<AdminUserDetails> {
    const row = await this.users.findDetails(id);
    if (!row) {
      throw appError('USER_NOT_FOUND');
    }
    return this.mapper.toDetails(row);
  }

  stats(): Promise<AdminStats> {
    return this.users.stats(STATS_SHORT_DAYS, STATS_LONG_DAYS);
  }

  async block(
    adminId: string,
    id: string,
    reason: string | null,
  ): Promise<void> {
    const target = await this.requireManageable(adminId, id);
    await this.users.block(id, adminId, reason);
    await this.moderation.resolveForUser(adminId, id, 'user_blocked');
    await this.audit.record({
      adminId,
      action: 'user_block',
      targetType: 'user',
      targetId: id,
      targetLabel: target.nickname,
      note: reason,
    });
  }

  async unblock(adminId: string, id: string): Promise<void> {
    const target = await this.requireManageable(adminId, id);
    if (target.blockedAt === null) {
      return;
    }
    await this.users.unblock(id);
    await this.audit.record({
      adminId,
      action: 'user_unblock',
      targetType: 'user',
      targetId: id,
      targetLabel: target.nickname,
    });
  }

  async remove(adminId: string, id: string): Promise<void> {
    if (id === adminId) {
      throw appError('ADMIN_SELF_ACTION');
    }
    const target = await this.users.find(id);
    if (target?.role === 'admin') {
      throw appError('ADMIN_TARGET_IS_ADMIN');
    }
    await this.eraser.erase({ id, email: target?.email ?? '' });
    await this.moderation.closeOrphanedReports(adminId);
    await this.audit.record({
      adminId,
      action: 'user_delete',
      targetType: 'user',
      targetId: id,
      targetLabel: target?.nickname ?? null,
    });
  }

  private async requireManageable(
    adminId: string,
    id: string,
  ): Promise<AdminUserRecord> {
    if (id === adminId) {
      throw appError('ADMIN_SELF_ACTION');
    }
    const target = await this.users.find(id);
    if (!target) {
      throw appError('USER_NOT_FOUND');
    }
    if (target.role === 'admin') {
      throw appError('ADMIN_TARGET_IS_ADMIN');
    }
    return target;
  }
}
