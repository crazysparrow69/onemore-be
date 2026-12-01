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
import { CurrentUser, Roles, type AuthUser } from '../auth';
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
    description: 'Open reports, oldest first',
    type: ReportPageDto,
  })
  @ApiErrorResponses(400, 401, 403)
  list(@Query() query: ReportListQueryDto): Promise<ReportPage> {
    return this.moderation.list(query);
  }

  @Post('admin/reports/:id/resolve')
  @Roles('admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiResponse({ status: 204, description: 'The report is closed' })
  @ApiErrorResponses(400, 401, 403, 404)
  resolve(
    @CurrentUser() user: AuthUser,
    @Param() params: ModerationIdParamsDto,
  ): Promise<void> {
    return this.moderation.resolve(user.id, params.id);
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
}
