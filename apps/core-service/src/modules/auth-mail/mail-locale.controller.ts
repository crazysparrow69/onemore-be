import { Body, Controller, HttpCode, HttpStatus, Put } from '@nestjs/common';
import { ApiResponse, ApiTags } from '@nestjs/swagger';
import { ApiErrorResponses } from '../../common/api-error-responses.decorator';
import { Public } from '../auth/auth.decorators';
import { AuthMailService } from './auth-mail.service';
import { MailLocaleDto } from './mail-locale.schema';

@ApiTags('auth-mail')
@Public()
@Controller('auth')
export class MailLocaleController {
  constructor(private readonly mail: AuthMailService) {}

  @Put('mail-language')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiResponse({
    status: 204,
    description: 'The language of the next emails to this address is stored',
  })
  @ApiErrorResponses(400)
  async rememberLanguage(@Body() body: MailLocaleDto): Promise<void> {
    await this.mail.rememberLocale(body.email, body.language);
  }
}
