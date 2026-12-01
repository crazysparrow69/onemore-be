import { Module } from '@nestjs/common';
import { AccessModule } from '../access';
import { PostsModule } from '../posts';
import { UserCardsModule } from '../user-cards';
import { CommentLikesRepository } from './comment-likes.repository';
import { CommentsRepository } from './comments.repository';
import { LikesRepository } from './likes.repository';
import { ReactionsController } from './reactions.controller';
import { ReactionsService } from './reactions.service';

@Module({
  imports: [AccessModule, PostsModule, UserCardsModule],
  controllers: [ReactionsController],
  providers: [
    ReactionsService,
    LikesRepository,
    CommentsRepository,
    CommentLikesRepository,
  ],
  exports: [ReactionsService],
})
export class ReactionsModule {}
