import { Module } from '@nestjs/common';
import { AdminAuditModule } from '../admin-audit';
import { MediaModule } from '../media';
import { UsersModule } from '../users';
import { CatalogExerciseMapper } from './catalog-exercise.mapper';
import { CatalogExercisesController } from './catalog-exercises.controller';
import { CatalogExercisesRepository } from './catalog-exercises.repository';
import { CatalogExercisesService } from './catalog-exercises.service';
import { ExerciseDictionariesController } from './exercise-dictionaries.controller';
import { ExercisesController } from './exercises.controller';
import { ExercisesRepository } from './exercises.repository';
import { ExercisesMapper } from './exercises.mapper';
import { ExercisesService } from './exercises.service';

@Module({
  imports: [UsersModule, MediaModule, AdminAuditModule],
  controllers: [
    ExercisesController,
    ExerciseDictionariesController,
    CatalogExercisesController,
  ],
  providers: [
    ExercisesService,
    ExercisesRepository,
    ExercisesMapper,
    CatalogExercisesService,
    CatalogExercisesRepository,
    CatalogExerciseMapper,
  ],
  exports: [ExercisesService],
})
export class ExercisesModule {}
