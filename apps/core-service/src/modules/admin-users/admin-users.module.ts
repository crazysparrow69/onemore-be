import { Module } from '@nestjs/common';
import { AccountDeletionModule } from '../account-deletion';
import { AdminAuditModule } from '../admin-audit';
import { ModerationModule } from '../moderation';
import { AdminUserMapper } from './admin-user.mapper';
import { AdminUsersController } from './admin-users.controller';
import { AdminUsersRepository } from './admin-users.repository';
import { AdminUsersService } from './admin-users.service';

@Module({
  imports: [AccountDeletionModule, AdminAuditModule, ModerationModule],
  controllers: [AdminUsersController],
  providers: [AdminUsersService, AdminUsersRepository, AdminUserMapper],
})
export class AdminUsersModule {}
