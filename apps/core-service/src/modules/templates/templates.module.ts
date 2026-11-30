import { Module } from '@nestjs/common';
import { ExercisesModule } from '../exercises';
import { UsersModule } from '../users';
import { TemplatesController } from './templates.controller';
import { TemplatesRepository } from './templates.repository';
import { TemplateMapper } from './template.mapper';
import { TemplatesService } from './templates.service';

@Module({
  imports: [UsersModule, ExercisesModule],
  controllers: [TemplatesController],
  providers: [TemplatesService, TemplatesRepository, TemplateMapper],
})
export class TemplatesModule {}
