import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env';
import { GoogleServiceTokenProvider } from './google-service-token-provider';
import { NoServiceTokenProvider } from './no-service-token-provider';
import { SERVICE_TOKEN_PROVIDER } from './service-auth.constants';
import type { ServiceTokenProvider } from './service-token-provider';

@Module({
  providers: [
    {
      provide: SERVICE_TOKEN_PROVIDER,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): ServiceTokenProvider =>
        config.get('SERVICE_AUTH', { infer: true }) === 'google'
          ? new GoogleServiceTokenProvider()
          : new NoServiceTokenProvider(),
    },
  ],
  exports: [SERVICE_TOKEN_PROVIDER],
})
export class ServiceAuthModule {}
