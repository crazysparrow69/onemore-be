import { Inject, Injectable } from '@nestjs/common';
import { compactVerify, type JWTVerifyGetKey } from 'jose';
import { appError } from '../../common/errors';
import { JWKS } from '../auth/auth.constants';
import {
  WEBHOOK_MAX_AGE_MS,
  WEBHOOK_TIMESTAMP_FORMAT,
} from './auth-mail.constants';

export type SignedWebhook = {
  rawBody: Buffer | undefined;
  signature: string | undefined;
  timestamp: string | undefined;
};

@Injectable()
export class NeonWebhookVerifier {
  constructor(@Inject(JWKS) private readonly jwks: JWTVerifyGetKey) {}

  async verify(webhook: SignedWebhook): Promise<void> {
    const { rawBody, signature, timestamp } = webhook;
    if (!rawBody || !signature || !timestamp) {
      throw appError('UNAUTHORIZED');
    }
    if (!isFresh(timestamp)) {
      throw appError('UNAUTHORIZED');
    }
    const [header, detached, signed, extra] = signature.split('.');
    if (!header || detached !== '' || !signed || extra !== undefined) {
      throw appError('UNAUTHORIZED');
    }
    const signedPayload = Buffer.from(
      `${timestamp}.${rawBody.toString('base64url')}`,
      'utf8',
    ).toString('base64url');
    try {
      await compactVerify(`${header}.${signedPayload}.${signed}`, this.jwks, {
        algorithms: ['EdDSA'],
      });
    } catch {
      throw appError('UNAUTHORIZED');
    }
  }
}

function isFresh(timestamp: string): boolean {
  if (!WEBHOOK_TIMESTAMP_FORMAT.test(timestamp)) {
    return false;
  }
  return Math.abs(Date.now() - Number(timestamp)) <= WEBHOOK_MAX_AGE_MS;
}
