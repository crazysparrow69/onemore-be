import { Module } from '@nestjs/common';
import { AdminActionMapper } from './admin-action.mapper';
import { AdminAuditController } from './admin-audit.controller';
import { AdminAuditRepository } from './admin-audit.repository';
import { AdminAuditService } from './admin-audit.service';

@Module({
  controllers: [AdminAuditController],
  providers: [AdminAuditService, AdminAuditRepository, AdminActionMapper],
  exports: [AdminAuditService],
})
export class AdminAuditModule {}
