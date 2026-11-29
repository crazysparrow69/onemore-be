import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env';
import { SENDER_LOCAL_PART } from './mail.constants';
import { MAILER, type Mailer } from './mailer';
import { ResendMailer } from './resend-mailer';

function senderOf(name: string, domain: string): string {
  return `${name} <${SENDER_LOCAL_PART}@${domain}>`;
}

@Module({
  providers: [
    {
      provide: MAILER,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): Mailer =>
        new ResendMailer({
          apiKey: config.get('RESEND_API_KEY', { infer: true }),
          from: senderOf(
            config.get('MAIL_FROM_NAME', { infer: true }),
            config.get('MAIL_DOMAIN', { infer: true }),
          ),
        }),
    },
  ],
  exports: [MAILER],
})
export class MailModule {}
