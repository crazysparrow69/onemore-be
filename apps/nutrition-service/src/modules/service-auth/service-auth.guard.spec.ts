import { Controller, Get, UseGuards } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { ConfigService } from '@nestjs/config';
import { APP_FILTER } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bodyOf } from '../../../test/support/body';
import {
  FakeIdTokenVerifier,
  fakeIdToken,
} from '../../../test/support/fake-id-token-verifier';
import { AllExceptionsFilter } from '../../common/all-exceptions.filter';
import type { Env } from '../../config/env';
import { ID_TOKEN_VERIFIER } from './service-auth.constants';
import { ServiceAuthGuard } from './service-auth.guard';

const AUDIENCE = 'https://nutrition.example.test';
const CALLER = 'sa-core@onemore.example.test';

@Controller('probe')
@UseGuards(ServiceAuthGuard)
class ProbeController {
  @Get()
  open(): { ok: true } {
    return { ok: true };
  }
}

async function appWith(
  mode: 'google' | 'none',
): Promise<NestExpressApplication> {
  const values: Partial<Record<keyof Env, unknown>> = {
    SERVICE_AUTH: mode,
    SERVICE_AUTH_AUDIENCE: AUDIENCE,
    SERVICE_AUTH_CALLERS: [CALLER, 'Second@Onemore.Example.Test'],
  };
  const moduleRef = await Test.createTestingModule({
    controllers: [ProbeController],
    providers: [
      ServiceAuthGuard,
      { provide: ID_TOKEN_VERIFIER, useValue: new FakeIdTokenVerifier() },
      {
        provide: ConfigService,
        useValue: { get: (key: keyof Env) => values[key] },
      },
      { provide: APP_FILTER, useClass: AllExceptionsFilter },
    ],
  }).compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>();
  await app.init();
  return app;
}

describe('service auth guard', () => {
  describe('google mode', () => {
    let app: NestExpressApplication;

    beforeAll(async () => {
      app = await appWith('google');
    });

    afterAll(async () => {
      await app.close();
    });

    function get(token?: string) {
      const call = request(app.getHttpServer()).get('/probe');
      return token === undefined
        ? call
        : call.set('Authorization', `Bearer ${token}`);
    }

    it('rejects a missing token with 401', async () => {
      const response = await get();

      expect(response.status).toBe(401);
      expect(bodyOf(response).code).toBe('UNAUTHORIZED');
    });

    it('rejects a request without the Bearer scheme with 401', async () => {
      const response = await request(app.getHttpServer())
        .get('/probe')
        .set('Authorization', 'Basic abc');

      expect(response.status).toBe(401);
    });

    it('rejects a malformed token with 403', async () => {
      const response = await get('not-a-token');

      expect(response.status).toBe(403);
      expect(bodyOf(response).code).toBe('FORBIDDEN');
    });

    it('rejects a token for another audience with 403', async () => {
      const token = fakeIdToken({
        email: CALLER,
        audience: 'https://other.example.test',
      });

      expect((await get(token)).status).toBe(403);
    });

    it('rejects a caller outside the allow-list with 403', async () => {
      const token = fakeIdToken({
        email: 'stranger@example.test',
        audience: AUDIENCE,
      });

      expect((await get(token)).status).toBe(403);
    });

    it('rejects an unverified email with 403', async () => {
      const token = fakeIdToken({
        email: CALLER,
        audience: AUDIENCE,
        emailVerified: false,
      });

      expect((await get(token)).status).toBe(403);
    });

    it('accepts an allowed caller', async () => {
      const token = fakeIdToken({ email: CALLER, audience: AUDIENCE });

      const response = await get(token);

      expect(response.status).toBe(200);
      expect(bodyOf(response)).toEqual({ ok: true });
    });

    it('matches callers case-insensitively', async () => {
      const token = fakeIdToken({
        email: 'second@onemore.example.test',
        audience: AUDIENCE,
      });

      expect((await get(token)).status).toBe(200);
    });
  });

  describe('none mode', () => {
    it('lets any request through', async () => {
      const app = await appWith('none');
      try {
        const response = await request(app.getHttpServer()).get('/probe');

        expect(response.status).toBe(200);
      } finally {
        await app.close();
      }
    });
  });
});
