import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Put,
  Query,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { ZodResponse } from 'nestjs-zod';
import {
  ApiErrorResponses,
  ApiUpsertResponse,
  setUpsertStatus,
} from '../../common';
import { CurrentUser, type AuthUser, Social } from '../auth';
import { UserIdParamsDto } from '../follows';
import { WorkoutDetailsDto, type WorkoutDetails } from '../workouts';
import {
  PostIdParamsDto,
  PostInputDto,
  PostListQueryDto,
} from './post-input.schema';
import {
  PostDto,
  PostPageDto,
  type Post,
  type PostPage,
} from './post.response';
import { PostsService } from './posts.service';

@ApiTags('posts')
@ApiBearerAuth()
@Social()
@Controller()
export class PostsController {
  constructor(private readonly posts: PostsService) {}

  @Get('feed')
  @ZodResponse({
    status: 200,
    description: 'Own posts and posts of followed users, newest first',
    type: PostPageDto,
  })
  @ApiErrorResponses(400, 401)
  feed(
    @CurrentUser() user: AuthUser,
    @Query() query: PostListQueryDto,
  ): Promise<PostPage> {
    return this.posts.feed(user.id, query);
  }

  @Get('users/:userId/posts')
  @ZodResponse({
    status: 200,
    description: 'Posts of a user, newest first',
    type: PostPageDto,
  })
  @ApiErrorResponses(400, 401, 403, 404)
  byAuthor(
    @CurrentUser() user: AuthUser,
    @Param() params: UserIdParamsDto,
    @Query() query: PostListQueryDto,
  ): Promise<PostPage> {
    return this.posts.byAuthor(user.id, params.userId, query);
  }

  @Put('posts/:id')
  @ApiUpsertResponse(PostDto, {
    replaced: 'The post was updated; repeating the same body changes nothing',
    created: 'The post was published',
  })
  @ApiErrorResponses(400, 401, 404, 409)
  async save(
    @CurrentUser() user: AuthUser,
    @Param() params: PostIdParamsDto,
    @Body() body: PostInputDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<Post> {
    const { created, post } = await this.posts.save(user, params.id, body);
    setUpsertStatus(response, created);
    return post;
  }

  @Get('posts/:id')
  @ZodResponse({ status: 200, description: 'One post', type: PostDto })
  @ApiErrorResponses(400, 401, 404)
  get(
    @CurrentUser() user: AuthUser,
    @Param() params: PostIdParamsDto,
  ): Promise<Post> {
    return this.posts.get(user.id, params.id);
  }

  @Get('posts/:id/workout')
  @ZodResponse({
    status: 200,
    description:
      'The workout attached to a post, visible to whoever sees the post',
    type: WorkoutDetailsDto,
  })
  @ApiErrorResponses(400, 401, 404)
  workout(
    @CurrentUser() user: AuthUser,
    @Param() params: PostIdParamsDto,
  ): Promise<WorkoutDetails> {
    return this.posts.workoutOf(user.id, params.id);
  }

  @Delete('posts/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiResponse({ status: 204, description: 'The post is deleted' })
  @ApiErrorResponses(400, 401, 404)
  remove(
    @CurrentUser() user: AuthUser,
    @Param() params: PostIdParamsDto,
  ): Promise<void> {
    return this.posts.remove(user, params.id);
  }
}
