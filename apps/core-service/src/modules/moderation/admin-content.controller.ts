import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';
import { ApiErrorResponses } from '../../common';
import { Roles } from '../auth';
import { AdminContentService } from './admin-content.service';
import {
  AdminAuthorParamsDto,
  AdminCommentListDto,
  AdminPostDto,
  AdminPostListQueryDto,
  AdminPostPageDto,
  ModerationIdParamsDto,
  type AdminCommentList,
  type AdminPost,
  type AdminPostPage,
} from './moderation.schema';

@ApiTags('admin')
@ApiBearerAuth()
@Roles('admin')
@Controller('admin')
export class AdminContentController {
  constructor(private readonly content: AdminContentService) {}

  @Get('posts/:id')
  @ZodResponse({
    status: 200,
    description: 'A post with no access rules, hidden posts included',
    type: AdminPostDto,
  })
  @ApiErrorResponses(400, 401, 403, 404)
  post(@Param() params: ModerationIdParamsDto): Promise<AdminPost> {
    return this.content.post(params.id);
  }

  @Get('posts/:id/comments')
  @ZodResponse({
    status: 200,
    description: 'All comments of a post, oldest first, hidden ones included',
    type: AdminCommentListDto,
  })
  @ApiErrorResponses(400, 401, 403, 404)
  comments(@Param() params: ModerationIdParamsDto): Promise<AdminCommentList> {
    return this.content.comments(params.id);
  }

  @Get('users/:userId/posts')
  @ZodResponse({
    status: 200,
    description: 'Posts of a user, newest first, hidden ones included',
    type: AdminPostPageDto,
  })
  @ApiErrorResponses(400, 401, 403)
  postsOf(
    @Param() params: AdminAuthorParamsDto,
    @Query() query: AdminPostListQueryDto,
  ): Promise<AdminPostPage> {
    return this.content.postsOf(params.userId, query);
  }
}
