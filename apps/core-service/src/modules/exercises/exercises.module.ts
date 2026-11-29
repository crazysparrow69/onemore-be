import { Module } from '@nestjs/common';
import { MediaModule } from '../media/media.module';
import { UsersModule } from '../users/users.module';
import { ExerciseDictionariesController } from './exercise-dictionaries.controller';
import { ExercisesController } from './exercises.controller';
import { ExercisesRepository } from './exercises.repository';
import { ExercisesMapper } from './exercises.mapper';
import { ExercisesService } from './exercises.service';

@Module({
  imports: [UsersModule, MediaModule],
  controllers: [ExercisesController, ExerciseDictionariesController],
  providers: [ExercisesService, ExercisesRepository, ExercisesMapper],
  exports: [ExercisesService],
})
export class ExercisesModule {}
