import { Module } from '@nestjs/common';
import { AccessModule } from '../access';
import { PostsModule } from '../posts';
import { ReactionsModule } from '../reactions';
import { ModerationController } from './moderation.controller';
import { ModerationService } from './moderation.service';
import { ReportMapper } from './report.mapper';
import { ReportsRepository } from './reports.repository';

@Module({
  imports: [AccessModule, PostsModule, ReactionsModule],
  controllers: [ModerationController],
  providers: [ModerationService, ReportsRepository, ReportMapper],
})
export class ModerationModule {}
