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
import { UserListQueryDto } from '../follows';
import { PostIdParamsDto, type Comment } from '../posts';
import { UserCardPageDto, type UserCardPage } from '../user-cards';
import {
  CommentDto,
  CommentInputDto,
  CommentListQueryDto,
  CommentPageDto,
  CommentParamsDto,
  LikeStateDto,
  type CommentPage,
  type LikeState,
} from './reactions.schema';
import { ReactionsService } from './reactions.service';

@ApiTags('reactions')
@ApiBearerAuth()
@Social()
@Controller('posts/:id')
export class ReactionsController {
  constructor(private readonly reactions: ReactionsService) {}

  @Put('like')
  @ZodResponse({ status: 200, description: 'Liked', type: LikeStateDto })
  @ApiErrorResponses(400, 401, 404, 409)
  like(
    @CurrentUser() user: AuthUser,
    @Param() params: PostIdParamsDto,
  ): Promise<LikeState> {
    return this.reactions.like(user.id, params.id);
  }

  @Delete('like')
  @ZodResponse({
    status: 200,
    description: 'The like is removed',
    type: LikeStateDto,
  })
  @ApiErrorResponses(400, 401, 404)
  unlike(
    @CurrentUser() user: AuthUser,
    @Param() params: PostIdParamsDto,
  ): Promise<LikeState> {
    return this.reactions.unlike(user.id, params.id);
  }

  @Get('likes')
  @ZodResponse({
    status: 200,
    description: 'Who liked the post, newest first',
    type: UserCardPageDto,
  })
  @ApiErrorResponses(400, 401, 404)
  likedBy(
    @CurrentUser() user: AuthUser,
    @Param() params: PostIdParamsDto,
    @Query() query: UserListQueryDto,
  ): Promise<UserCardPage> {
    return this.reactions.likedBy(user.id, params.id, query);
  }

  @Get('comments')
  @ZodResponse({
    status: 200,
    description: 'Comments, oldest first',
    type: CommentPageDto,
  })
  @ApiErrorResponses(400, 401, 404)
  list(
    @CurrentUser() user: AuthUser,
    @Param() params: PostIdParamsDto,
    @Query() query: CommentListQueryDto,
  ): Promise<CommentPage> {
    return this.reactions.list(user.id, params.id, query);
  }

  @Put('comments/:commentId')
  @ApiUpsertResponse(CommentDto, {
    replaced: 'The comment already existed and is returned unchanged',
    created: 'The comment was added',
  })
  @ApiErrorResponses(400, 401, 404, 409)
  async add(
    @CurrentUser() user: AuthUser,
    @Param() params: CommentParamsDto,
    @Body() body: CommentInputDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<Comment> {
    const { created, comment } = await this.reactions.add(
      user.id,
      params.id,
      params.commentId,
      body.text,
    );
    setUpsertStatus(response, created);
    return comment;
  }

  @Put('comments/:commentId/like')
  @ZodResponse({
    status: 200,
    description: 'The comment is liked',
    type: LikeStateDto,
  })
  @ApiErrorResponses(400, 401, 404, 409)
  likeComment(
    @CurrentUser() user: AuthUser,
    @Param() params: CommentParamsDto,
  ): Promise<LikeState> {
    return this.reactions.likeComment(user.id, params.id, params.commentId);
  }

  @Delete('comments/:commentId/like')
  @ZodResponse({
    status: 200,
    description: 'The like of the comment is removed',
    type: LikeStateDto,
  })
  @ApiErrorResponses(400, 401, 404)
  unlikeComment(
    @CurrentUser() user: AuthUser,
    @Param() params: CommentParamsDto,
  ): Promise<LikeState> {
    return this.reactions.unlikeComment(user.id, params.id, params.commentId);
  }

  @Delete('comments/:commentId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiResponse({ status: 204, description: 'The comment is deleted' })
  @ApiErrorResponses(400, 401, 404)
  remove(
    @CurrentUser() user: AuthUser,
    @Param() params: CommentParamsDto,
  ): Promise<void> {
    return this.reactions.remove(user.id, params.id, params.commentId);
  }
}
