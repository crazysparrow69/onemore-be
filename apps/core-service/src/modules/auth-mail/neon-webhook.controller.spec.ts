import type { NestExpressApplication } from '@nestjs/platform-express';
import { ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_PIPE } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { ZodValidationPipe } from 'nestjs-zod';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { AllExceptionsFilter } from '../../common/all-exceptions.filter';
import { appError } from '../../common/errors';
import { bodyOf } from '../../../test/support/body';
import {
  createTestJwt,
  TEST_AUTH_URL,
  type TestJwt,
} from '../../../test/support/jwt-fixture';
import { JWKS } from '../auth/auth.constants';
import { JwtVerifierService } from '../auth/jwt-verifier.service';
import { UserJwtGuard } from '../auth/user-jwt.guard';
import { AuthMailService } from './auth-mail.service';
import { MailLocaleController } from './mail-locale.controller';
import { NeonWebhookController } from './neon-webhook.controller';
import { NeonWebhookVerifier } from './neon-webhook.verifier';

describe('Neon webhook and mail language endpoints', () => {
  let app: NestExpressApplication;
  let jwt: TestJwt;
  const sendOtp = vi.fn();
  const rememberLocale = vi.fn();

  beforeAll(async () => {
    jwt = await createTestJwt();
    const moduleRef = await Test.createTestingModule({
      controllers: [NeonWebhookController, MailLocaleController],
      providers: [
        NeonWebhookVerifier,
        JwtVerifierService,
        UserJwtGuard,
        { provide: JWKS, useValue: jwt.jwks },
        {
          provide: ConfigService,
          useValue: { get: () => TEST_AUTH_URL },
        },
        { provide: AuthMailService, useValue: { sendOtp, rememberLocale } },
        { provide: APP_GUARD, useExisting: UserJwtGuard },
        { provide: APP_PIPE, useClass: ZodValidationPipe },
        { provide: APP_FILTER, useClass: AllExceptionsFilter },
      ],
    }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({
      rawBody: true,
    });
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    sendOtp.mockReset().mockResolvedValue(undefined);
    rememberLocale.mockReset().mockResolvedValue(undefined);
  });

  const otpEvent = {
    event_id: 'event-1',
    event_type: 'send.otp',
    user: { id: 'u1', email: 'a@example.com', name: 'A' },
    event_data: { otp_code: '123456', otp_type: 'email-verification' },
  };

  async function post(payload: unknown, timestamp = String(Date.now())) {
    const raw = JSON.stringify(payload);
    const signature = await jwt.signWebhook(raw, timestamp);
    return request(app.getHttpServer())
      .post('/auth/webhooks/neon')
      .set('Content-Type', 'application/json')
      .set('X-Neon-Signature', signature)
      .set('X-Neon-Timestamp', timestamp)
      .send(raw);
  }

  it('hands a signed send.otp event to the mail service without a user token', async () => {
    const response = await post(otpEvent);
    expect(response.status).toBe(204);
    expect(sendOtp).toHaveBeenCalledWith(expect.objectContaining(otpEvent));
  });

  it('rejects an unsigned request', async () => {
    const response = await request(app.getHttpServer())
      .post('/auth/webhooks/neon')
      .send(otpEvent);
    expect(response.status).toBe(401);
    expect(sendOtp).not.toHaveBeenCalled();
  });

  it('rejects a request signed for another body', async () => {
    const timestamp = String(Date.now());
    const signature = await jwt.signWebhook('{"other":1}', timestamp);
    const response = await request(app.getHttpServer())
      .post('/auth/webhooks/neon')
      .set('X-Neon-Signature', signature)
      .set('X-Neon-Timestamp', timestamp)
      .send(otpEvent);
    expect(response.status).toBe(401);
    expect(sendOtp).not.toHaveBeenCalled();
  });

  it('accepts and ignores events it does not handle', async () => {
    const response = await post({ event_id: 'e2', event_type: 'user.created' });
    expect(response.status).toBe(204);
    expect(sendOtp).not.toHaveBeenCalled();
  });

  it('rejects a send.otp event without a code', async () => {
    const response = await post({
      ...otpEvent,
      event_data: { otp_type: 'email-verification' },
    });
    expect(response.status).toBe(400);
    expect(bodyOf(response).code).toBe('INVALID_WEBHOOK_EVENT');
  });

  it('answers 502 when the mail service asks for a retry', async () => {
    sendOtp.mockRejectedValue(appError('MAIL_DELIVERY_FAILED'));
    const response = await post(otpEvent);
    expect(response.status).toBe(502);
    expect(bodyOf(response).code).toBe('MAIL_DELIVERY_FAILED');
  });

  describe('PUT /auth/mail-language', () => {
    it('stores a lowercased address without a user token', async () => {
      const response = await request(app.getHttpServer())
        .put('/auth/mail-language')
        .send({ email: 'Serhii@Example.com', language: 'uk' });
      expect(response.status).toBe(204);
      expect(rememberLocale).toHaveBeenCalledWith('serhii@example.com', 'uk');
    });

    it.each([
      [{ email: 'not-an-email', language: 'uk' }],
      [{ email: 'a@example.com', language: 'ru' }],
      [{ email: 'a@example.com' }],
      [{ email: 'a@example.com', language: 'uk', extra: 1 }],
    ])('rejects %j', async (body) => {
      const response = await request(app.getHttpServer())
        .put('/auth/mail-language')
        .send(body);
      expect(response.status).toBe(400);
      expect(rememberLocale).not.toHaveBeenCalled();
    });
  });
});
