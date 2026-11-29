import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { MailModule } from '../mail/mail.module';
import { UsersModule } from '../users/users.module';
import { AuthMailService } from './auth-mail.service';
import { AuthMailMapper } from './auth-mail.mapper';
import { MailLocaleController } from './mail-locale.controller';
import { MailLocalesRepository } from './mail-locales.repository';
import { NeonWebhookController } from './neon-webhook.controller';
import { NeonWebhookVerifier } from './neon-webhook.verifier';

@Module({
  imports: [AuthModule, MailModule, UsersModule],
  controllers: [NeonWebhookController, MailLocaleController],
  providers: [
    AuthMailService,
    AuthMailMapper,
    MailLocalesRepository,
    NeonWebhookVerifier,
  ],
  exports: [AuthMailService],
})
export class AuthMailModule {}
