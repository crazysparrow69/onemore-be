import { Inject, Injectable, Logger } from '@nestjs/common';
import { appError } from '../../common/errors';
import { uuidV7 } from '../../common/uuid-v7';
import { AuthMailService } from '../auth-mail/auth-mail.service';
import type { AuthUser } from '../auth/auth.types';
import { MAILER, type Mailer } from '../mail/mailer';
import { renderOtpEmail } from '../mail/otp-email';
import {
  CODE_TTL_MINUTES,
  MAX_CODE_ATTEMPTS,
  RESEND_COOLDOWN_SECONDS,
} from './account-deletion.constants';
import { codeMatches, generateCode, hashCode } from './deletion-code';
import { DeletionCodesRepository } from './deletion-codes.repository';

@Injectable()
export class DeletionCodeService {
  private readonly logger = new Logger(DeletionCodeService.name);

  constructor(
    private readonly codes: DeletionCodesRepository,
    private readonly mailLocales: AuthMailService,
    @Inject(MAILER) private readonly mailer: Mailer,
  ) {}

  async send(auth: AuthUser): Promise<void> {
    const code = generateCode();
    const issued = await this.codes.issue({
      userId: auth.id,
      codeHash: hashCode(auth.id, code),
      ttlMinutes: CODE_TTL_MINUTES,
      cooldownSeconds: RESEND_COOLDOWN_SECONDS,
    });
    if (!issued) {
      throw appError('DELETION_CODE_TOO_SOON');
    }
    const email = auth.email.toLowerCase();
    const message = renderOtpEmail({
      kind: 'delete-account',
      locale: await this.mailLocales.localeFor(auth.id, email),
      code,
      expiresInMinutes: CODE_TTL_MINUTES,
    });
    try {
      await this.mailer.send({
        to: email,
        ...message,
        idempotencyKey: `account-deletion:${uuidV7()}`,
      });
    } catch {
      await this.codes.remove(auth.id);
      this.logger.warn('The account deletion code could not be delivered');
      throw appError('MAIL_DELIVERY_FAILED');
    }
  }

  async verify(userId: string, code: string): Promise<void> {
    const storedHash = await this.codes.spendAttempt(userId, MAX_CODE_ATTEMPTS);
    if (storedHash === null) {
      throw await this.refusalFor(userId);
    }
    if (!codeMatches(storedHash, userId, code)) {
      throw appError('DELETION_CODE_INVALID');
    }
    await this.codes.refundAttempts(userId);
  }

  discard(userId: string): Promise<void> {
    return this.codes.remove(userId);
  }

  private async refusalFor(userId: string): Promise<Error> {
    const state = await this.codes.stateOf(userId);
    if (!state) {
      return appError('DELETION_CODE_INVALID');
    }
    if (state.expired) {
      return appError('DELETION_CODE_EXPIRED');
    }
    return appError('DELETION_CODE_ATTEMPTS_EXCEEDED');
  }
}
