import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';
import { ApiErrorResponses } from '../../common';
import { CurrentUser, Roles, Social, type AuthUser } from '../auth';
import {
  ModerationIdParamsDto,
  ReportInputDto,
  ReportListQueryDto,
  ReportPageDto,
  type ReportPage,
} from './moderation.schema';
import { ModerationService } from './moderation.service';

@ApiTags('moderation')
@ApiBearerAuth()
@Controller()
export class ModerationController {
  constructor(private readonly moderation: ModerationService) {}

  @Post('reports')
  @Social()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiResponse({
    status: 204,
    description: 'The report is saved; repeating it changes nothing',
  })
  @ApiErrorResponses(400, 401, 404, 409)
  report(
    @CurrentUser() user: AuthUser,
    @Body() body: ReportInputDto,
  ): Promise<void> {
    return this.moderation.report(user.id, body);
  }

  @Get('admin/reports')
  @Roles('admin')
  @ZodResponse({
    status: 200,
    description:
      'Open reports oldest first, or resolved reports newest first (status query)',
    type: ReportPageDto,
  })
  @ApiErrorResponses(400, 401, 403)
  list(@Query() query: ReportListQueryDto): Promise<ReportPage> {
    return this.moderation.list(query);
  }

  @Post('admin/reports/:id/resolve')
  @Roles('admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiResponse({
    status: 204,
    description:
      'The report and the other open reports on the same item are dismissed',
  })
  @ApiErrorResponses(400, 401, 403, 404)
  resolve(
    @CurrentUser() user: AuthUser,
    @Param() params: ModerationIdParamsDto,
  ): Promise<void> {
    return this.moderation.dismiss(user.id, params.id);
  }

  @Post('admin/posts/:id/hide')
  @Roles('admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiResponse({ status: 204, description: 'The post is hidden' })
  @ApiErrorResponses(400, 401, 403, 404)
  hidePost(
    @CurrentUser() user: AuthUser,
    @Param() params: ModerationIdParamsDto,
  ): Promise<void> {
    return this.moderation.hidePost(user.id, params.id);
  }

  @Post('admin/comments/:id/hide')
  @Roles('admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiResponse({ status: 204, description: 'The comment is hidden' })
  @ApiErrorResponses(400, 401, 403, 404)
  hideComment(
    @CurrentUser() user: AuthUser,
    @Param() params: ModerationIdParamsDto,
  ): Promise<void> {
    return this.moderation.hideComment(user.id, params.id);
  }

  @Post('admin/posts/:id/unhide')
  @Roles('admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiResponse({ status: 204, description: 'The post is visible again' })
  @ApiErrorResponses(400, 401, 403, 404)
  unhidePost(
    @CurrentUser() user: AuthUser,
    @Param() params: ModerationIdParamsDto,
  ): Promise<void> {
    return this.moderation.unhidePost(user.id, params.id);
  }

  @Post('admin/comments/:id/unhide')
  @Roles('admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiResponse({ status: 204, description: 'The comment is visible again' })
  @ApiErrorResponses(400, 401, 403, 404)
  unhideComment(
    @CurrentUser() user: AuthUser,
    @Param() params: ModerationIdParamsDto,
  ): Promise<void> {
    return this.moderation.unhideComment(user.id, params.id);
  }
}
