import {
  Controller,
  Headers,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  type RawBodyRequest,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import type { Request } from 'express';
import { appError } from '../../common/errors';
import { Public } from '../auth/auth.decorators';
import { SEND_OTP_EVENT } from './auth-mail.constants';
import { AuthMailService } from './auth-mail.service';
import {
  neonWebhookEventSchema,
  sendOtpEventSchema,
} from './neon-webhook.schema';
import { NeonWebhookVerifier } from './neon-webhook.verifier';

@ApiExcludeController()
@Public()
@Controller('auth/webhooks')
export class NeonWebhookController {
  constructor(
    private readonly verifier: NeonWebhookVerifier,
    private readonly mail: AuthMailService,
  ) {}

  @Post('neon')
  @HttpCode(HttpStatus.NO_CONTENT)
  async receive(
    @Req() request: RawBodyRequest<Request>,
    @Headers('x-neon-signature') signature: string | undefined,
    @Headers('x-neon-timestamp') timestamp: string | undefined,
  ): Promise<void> {
    await this.verifier.verify({
      rawBody: request.rawBody,
      signature,
      timestamp,
    });
    const envelope = neonWebhookEventSchema.safeParse(request.body);
    if (!envelope.success || envelope.data.event_type !== SEND_OTP_EVENT) {
      return;
    }
    const event = sendOtpEventSchema.safeParse(request.body);
    if (!event.success) {
      throw appError('INVALID_WEBHOOK_EVENT');
    }
    await this.mail.sendOtp(event.data);
  }
}
