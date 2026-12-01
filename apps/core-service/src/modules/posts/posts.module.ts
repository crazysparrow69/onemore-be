import { Module } from '@nestjs/common';
import { AccessModule } from '../access';
import { MediaModule } from '../media';
import { UserCardsModule } from '../user-cards';
import { WorkoutsModule } from '../workouts';
import { CommentMapper } from './comment.mapper';
import { PostPreviewsRepository } from './post-previews.repository';
import { PostMapper } from './post.mapper';
import { PostsController } from './posts.controller';
import { PostsRepository } from './posts.repository';
import { PostsService } from './posts.service';

@Module({
  imports: [AccessModule, MediaModule, UserCardsModule, WorkoutsModule],
  controllers: [PostsController],
  providers: [
    PostsService,
    PostsRepository,
    PostPreviewsRepository,
    PostMapper,
    CommentMapper,
  ],
  exports: [PostsService, CommentMapper],
})
export class PostsModule {}
