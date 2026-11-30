import { Inject, Injectable, Logger } from '@nestjs/common';
import { appError } from '../../common';
import { FALLBACK_LOCALE, toLocale, type Locale } from '../../db/schema';
import {
  MAILER,
  MailDeliveryError,
  type Mailer,
  renderOtpEmail,
} from '../mail';
import { UsersService } from '../users';
import { AuthMailMapper } from './auth-mail.mapper';
import { MailLocalesRepository } from './mail-locales.repository';
import type { SendOtpEvent } from './neon-webhook.schema';

@Injectable()
export class AuthMailService {
  private readonly logger = new Logger(AuthMailService.name);

  constructor(
    @Inject(MAILER) private readonly mailer: Mailer,
    private readonly users: UsersService,
    private readonly hints: MailLocalesRepository,
    private readonly mapper: AuthMailMapper,
  ) {}

  async rememberLocale(email: string, language: Locale): Promise<void> {
    await this.hints.upsert(email, language);
  }

  async sendOtp(event: SendOtpEvent): Promise<void> {
    const { event_id: eventId, user, event_data: data } = event;
    const kind = this.mapper.kindOf(event);
    if (!kind) {
      this.logger.warn(`Skipped a ${data.otp_type} code, event ${eventId}`);
      return;
    }
    const email = user.email.toLowerCase();
    const locale = await this.localeFor(user.id, email);
    const message = renderOtpEmail({
      kind,
      locale,
      code: data.otp_code,
      expiresInMinutes: this.mapper.validityMinutes(event),
    });
    try {
      await this.mailer.send({
        to: email,
        ...message,
        idempotencyKey: eventId,
      });
    } catch (error) {
      if (error instanceof MailDeliveryError && !error.retryable) {
        this.logger.error(
          `The mail provider rejected event ${eventId}: ${error.message}`,
        );
        return;
      }
      this.logger.warn(`Delivery of event ${eventId} failed, Neon will retry`);
      throw appError('MAIL_DELIVERY_FAILED');
    }
  }

  async localeFor(userId: string, email: string): Promise<Locale> {
    const user = await this.users.findById(userId);
    if (user) {
      return toLocale(user.language);
    }
    return (await this.hints.find(email.toLowerCase())) ?? FALLBACK_LOCALE;
  }
}
