import { Module } from '@nestjs/common';
import { GoogleIdTokenVerifier } from './google-id-token-verifier';
import { ID_TOKEN_VERIFIER } from './service-auth.constants';
import { ServiceAuthGuard } from './service-auth.guard';

@Module({
  providers: [
    {
      provide: ID_TOKEN_VERIFIER,
      useFactory: () => new GoogleIdTokenVerifier(),
    },
    ServiceAuthGuard,
  ],
  exports: [ID_TOKEN_VERIFIER, ServiceAuthGuard],
})
export class ServiceAuthModule {}
