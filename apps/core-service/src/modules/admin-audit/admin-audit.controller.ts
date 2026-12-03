import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';
import { ApiErrorResponses } from '../../common';
import { Roles } from '../auth';
import { AdminAuditService } from './admin-audit.service';
import {
  ActionListQueryDto,
  AdminActionPageDto,
  type AdminActionPage,
} from './admin-audit.schema';

@ApiTags('admin')
@ApiBearerAuth()
@Roles('admin')
@Controller('admin/actions')
export class AdminAuditController {
  constructor(private readonly audit: AdminAuditService) {}

  @Get()
  @ZodResponse({
    status: 200,
    description: 'Admin actions, newest first',
    type: AdminActionPageDto,
  })
  @ApiErrorResponses(400, 401, 403)
  list(@Query() query: ActionListQueryDto): Promise<AdminActionPage> {
    return this.audit.list(query);
  }
}
