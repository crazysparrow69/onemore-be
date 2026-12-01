import { Module } from '@nestjs/common';
import { UserCardMapper } from './user-card.mapper';
import { UserCardsRepository } from './user-cards.repository';
import { UserCardsService } from './user-cards.service';

@Module({
  providers: [UserCardsService, UserCardsRepository, UserCardMapper],
  exports: [UserCardsService],
})
export class UserCardsModule {}
