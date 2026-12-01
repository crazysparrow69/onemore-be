import { Module } from '@nestjs/common';
import { ExercisesModule } from '../exercises';
import { MediaModule } from '../media';
import { UsersModule } from '../users';
import { WorkoutsController } from './workouts.controller';
import { WorkoutsRepository } from './workouts.repository';
import { WorkoutMapper } from './workout.mapper';
import { WorkoutsService } from './workouts.service';

@Module({
  imports: [UsersModule, ExercisesModule, MediaModule],
  controllers: [WorkoutsController],
  providers: [WorkoutsService, WorkoutsRepository, WorkoutMapper],
  exports: [WorkoutsService],
})
export class WorkoutsModule {}
