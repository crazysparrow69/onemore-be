import { Module } from '@nestjs/common';
import { AccessModule } from '../access';
import { UserCardsModule } from '../user-cards';
import { WorkoutsModule } from '../workouts';
import { ProfileMapper } from './profile.mapper';
import { ProfilesController } from './profiles.controller';
import { ProfilesRepository } from './profiles.repository';
import { ProfilesService } from './profiles.service';

@Module({
  imports: [AccessModule, UserCardsModule, WorkoutsModule],
  controllers: [ProfilesController],
  providers: [ProfilesService, ProfilesRepository, ProfileMapper],
})
export class ProfilesModule {}
