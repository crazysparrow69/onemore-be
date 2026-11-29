import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ApiErrorResponses } from '../../common/api-error-responses.decorator';
import { CurrentUser } from '../auth/auth.decorators';
import type { AuthUser } from '../auth/auth.types';
import { AccountDeletionService } from './account-deletion.service';
import { DeleteAccountDto } from './delete-account.schema';
import { DeletionCodeService } from './deletion-code.service';

@ApiTags('account')
@ApiBearerAuth()
@Controller('me/deletion')
export class AccountDeletionController {
  constructor(
    private readonly codes: DeletionCodeService,
    private readonly deletion: AccountDeletionService,
  ) {}

  @Post('code')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiResponse({
    status: 204,
    description:
      'A six-digit code is emailed to the caller. It confirms the deletion of the account',
  })
  @ApiErrorResponses(401, 429, 502)
  async sendCode(@CurrentUser() user: AuthUser): Promise<void> {
    await this.codes.send(user);
  }

  @Post()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiResponse({
    status: 204,
    description:
      'The account and every piece of its data are deleted for good. Repeating the request after a failure finishes the deletion',
  })
  @ApiErrorResponses(400, 401, 429, 502)
  async remove(
    @CurrentUser() user: AuthUser,
    @Body() body: DeleteAccountDto,
  ): Promise<void> {
    await this.deletion.remove(user, body.code);
  }
}
