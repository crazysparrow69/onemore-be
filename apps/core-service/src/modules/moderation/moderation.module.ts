import { Module } from '@nestjs/common';
import { AccessModule } from '../access';
import { AdminAuditModule } from '../admin-audit';
import { MediaModule } from '../media';
import { PostsModule } from '../posts';
import { ReactionsModule } from '../reactions';
import { AdminContentController } from './admin-content.controller';
import { AdminContentMapper } from './admin-content.mapper';
import { AdminContentRepository } from './admin-content.repository';
import { AdminContentService } from './admin-content.service';
import { ModerationController } from './moderation.controller';
import { ModerationService } from './moderation.service';
import { ReportMapper } from './report.mapper';
import { ReportsRepository } from './reports.repository';

@Module({
  imports: [
    AccessModule,
    AdminAuditModule,
    MediaModule,
    PostsModule,
    ReactionsModule,
  ],
  controllers: [ModerationController, AdminContentController],
  providers: [
    ModerationService,
    AdminContentService,
    AdminContentRepository,
    AdminContentMapper,
    ReportsRepository,
    ReportMapper,
  ],
  exports: [ModerationService],
})
export class ModerationModule {}
