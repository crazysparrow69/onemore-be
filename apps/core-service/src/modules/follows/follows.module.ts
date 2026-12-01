import { Module } from '@nestjs/common';
import { AccessModule } from '../access';
import { UserCardsModule } from '../user-cards';
import { BlocksRepository } from './blocks.repository';
import { FollowsController } from './follows.controller';
import { FollowsRepository } from './follows.repository';
import { FollowsService } from './follows.service';

@Module({
  imports: [AccessModule, UserCardsModule],
  controllers: [FollowsController],
  providers: [FollowsService, FollowsRepository, BlocksRepository],
  exports: [FollowsService],
})
export class FollowsModule {}
