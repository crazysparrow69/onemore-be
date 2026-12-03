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
} from '@nestjs/common';
import { ApiBearerAuth, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';
import { ApiErrorResponses } from '../../common';
import { CurrentUser, Roles, type AuthUser } from '../auth';
import {
  AdminStatsDto,
  AdminUserDetailsDto,
  AdminUserIdParamsDto,
  AdminUserListQueryDto,
  AdminUserPageDto,
  BlockUserInputDto,
  type AdminStats,
  type AdminUserDetails,
  type AdminUserPage,
} from './admin-users.schema';
import { AdminUsersService } from './admin-users.service';

@ApiTags('admin')
@ApiBearerAuth()
@Roles('admin')
@Controller('admin')
export class AdminUsersController {
  constructor(private readonly users: AdminUsersService) {}

  @Get('users')
  @ZodResponse({
    status: 200,
    description: 'Users, newest first',
    type: AdminUserPageDto,
  })
  @ApiErrorResponses(400, 401, 403)
  list(@Query() query: AdminUserListQueryDto): Promise<AdminUserPage> {
    return this.users.list(query);
  }

  @Get('users/:userId')
  @ZodResponse({
    status: 200,
    description: 'One user with counters',
    type: AdminUserDetailsDto,
  })
  @ApiErrorResponses(400, 401, 403, 404)
  get(@Param() params: AdminUserIdParamsDto): Promise<AdminUserDetails> {
    return this.users.get(params.userId);
  }

  @Put('users/:userId/block')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiResponse({
    status: 204,
    description: 'The social features of the user are blocked',
  })
  @ApiErrorResponses(400, 401, 403, 404, 409)
  block(
    @CurrentUser() admin: AuthUser,
    @Param() params: AdminUserIdParamsDto,
    @Body() body: BlockUserInputDto,
  ): Promise<void> {
    return this.users.block(admin.id, params.userId, body.reason);
  }

  @Delete('users/:userId/block')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiResponse({ status: 204, description: 'The block is lifted' })
  @ApiErrorResponses(400, 401, 403, 404, 409)
  unblock(
    @CurrentUser() admin: AuthUser,
    @Param() params: AdminUserIdParamsDto,
  ): Promise<void> {
    return this.users.unblock(admin.id, params.userId);
  }

  @Delete('users/:userId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiResponse({
    status: 204,
    description:
      'The account and all its data are deleted; repeating finishes a failed deletion',
  })
  @ApiErrorResponses(400, 401, 403, 404, 409, 502)
  remove(
    @CurrentUser() admin: AuthUser,
    @Param() params: AdminUserIdParamsDto,
  ): Promise<void> {
    return this.users.remove(admin.id, params.userId);
  }

  @Get('stats')
  @ZodResponse({
    status: 200,
    description: 'Overview numbers',
    type: AdminStatsDto,
  })
  @ApiErrorResponses(401, 403)
  stats(): Promise<AdminStats> {
    return this.users.stats();
  }
}
