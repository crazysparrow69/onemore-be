import {
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Param,
  UseGuards,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { Public } from '../auth/auth.decorators';
import { ServiceAuthGuard } from '../service-auth/service-auth.guard';
import { UserIdParamsDto } from './account-data.schema';
import { AccountDataService } from './account-data.service';

@ApiExcludeController()
@Public()
@UseGuards(ServiceAuthGuard)
@Controller('internal/users')
export class AccountDataController {
  constructor(private readonly accountData: AccountDataService) {}

  @Delete(':userId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@Param() params: UserIdParamsDto): Promise<void> {
    await this.accountData.removeAll(params.userId);
  }
}
