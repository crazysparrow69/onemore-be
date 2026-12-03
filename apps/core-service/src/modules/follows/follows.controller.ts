import {
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';
import { ApiErrorResponses } from '../../common';
import { CurrentUser, type AuthUser, Social } from '../auth';
import { UserCardPageDto, type UserCardPage } from '../user-cards';
import {
  FollowResultDto,
  UserIdParamsDto,
  UserListQueryDto,
  type FollowResult,
} from './follows.schema';
import { FollowsService } from './follows.service';

@ApiTags('follows')
@ApiBearerAuth()
@Social()
@Controller()
export class FollowsController {
  constructor(private readonly follows: FollowsService) {}

  @Put('users/:userId/follow')
  @ZodResponse({
    status: 200,
    description: 'Following, or a request is waiting for a private profile',
    type: FollowResultDto,
  })
  @ApiErrorResponses(400, 401, 404, 409)
  follow(
    @CurrentUser() user: AuthUser,
    @Param() params: UserIdParamsDto,
  ): Promise<FollowResult> {
    return this.follows.follow(user.id, params.userId);
  }

  @Delete('users/:userId/follow')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiResponse({ status: 204, description: 'Not following any more' })
  @ApiErrorResponses(400, 401)
  unfollow(
    @CurrentUser() user: AuthUser,
    @Param() params: UserIdParamsDto,
  ): Promise<void> {
    return this.follows.unfollow(user.id, params.userId);
  }

  @Get('users/:userId/followers')
  @ZodResponse({
    status: 200,
    description: 'Followers, newest first',
    type: UserCardPageDto,
  })
  @ApiErrorResponses(400, 401, 403, 404)
  followers(
    @CurrentUser() user: AuthUser,
    @Param() params: UserIdParamsDto,
    @Query() query: UserListQueryDto,
  ): Promise<UserCardPage> {
    return this.follows.followers(user.id, params.userId, query);
  }

  @Get('users/:userId/following')
  @ZodResponse({
    status: 200,
    description: 'Followed users, newest first',
    type: UserCardPageDto,
  })
  @ApiErrorResponses(400, 401, 403, 404)
  following(
    @CurrentUser() user: AuthUser,
    @Param() params: UserIdParamsDto,
    @Query() query: UserListQueryDto,
  ): Promise<UserCardPage> {
    return this.follows.following(user.id, params.userId, query);
  }

  @Delete('me/followers/:userId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiResponse({ status: 204, description: 'The follower is removed' })
  @ApiErrorResponses(400, 401)
  removeFollower(
    @CurrentUser() user: AuthUser,
    @Param() params: UserIdParamsDto,
  ): Promise<void> {
    return this.follows.removeFollower(user.id, params.userId);
  }

  @Get('me/follow-requests')
  @ZodResponse({
    status: 200,
    description: 'Requests to follow the caller, newest first',
    type: UserCardPageDto,
  })
  @ApiErrorResponses(400, 401)
  requests(
    @CurrentUser() user: AuthUser,
    @Query() query: UserListQueryDto,
  ): Promise<UserCardPage> {
    return this.follows.requests(user.id, query);
  }

  @Post('me/follow-requests/:userId/accept')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiResponse({ status: 204, description: 'The request is accepted' })
  @ApiErrorResponses(400, 401, 404)
  accept(
    @CurrentUser() user: AuthUser,
    @Param() params: UserIdParamsDto,
  ): Promise<void> {
    return this.follows.accept(user.id, params.userId);
  }

  @Delete('me/follow-requests/:userId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiResponse({ status: 204, description: 'The request is declined' })
  @ApiErrorResponses(400, 401)
  decline(
    @CurrentUser() user: AuthUser,
    @Param() params: UserIdParamsDto,
  ): Promise<void> {
    return this.follows.decline(user.id, params.userId);
  }

  @Get('me/blocks')
  @ZodResponse({
    status: 200,
    description: 'Blocked users, newest first',
    type: UserCardPageDto,
  })
  @ApiErrorResponses(400, 401)
  blocked(
    @CurrentUser() user: AuthUser,
    @Query() query: UserListQueryDto,
  ): Promise<UserCardPage> {
    return this.follows.blocked(user.id, query);
  }

  @Put('users/:userId/block')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiResponse({ status: 204, description: 'The user is blocked' })
  @ApiErrorResponses(400, 401, 404, 409)
  block(
    @CurrentUser() user: AuthUser,
    @Param() params: UserIdParamsDto,
  ): Promise<void> {
    return this.follows.block(user.id, params.userId);
  }

  @Delete('users/:userId/block')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiResponse({ status: 204, description: 'The user is unblocked' })
  @ApiErrorResponses(400, 401)
  unblock(
    @CurrentUser() user: AuthUser,
    @Param() params: UserIdParamsDto,
  ): Promise<void> {
    return this.follows.unblock(user.id, params.userId);
  }
}
