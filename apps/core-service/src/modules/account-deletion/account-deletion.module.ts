import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env';
import { AuthMailModule } from '../auth-mail/auth-mail.module';
import { MailModule } from '../mail/mail.module';
import { MediaModule } from '../media/media.module';
import { SERVICE_TOKEN_PROVIDER } from '../service-auth/service-auth.constants';
import { ServiceAuthModule } from '../service-auth/service-auth.module';
import type { ServiceTokenProvider } from '../service-auth/service-token-provider';
import { AccountDeletionController } from './account-deletion.controller';
import { AccountDeletionService } from './account-deletion.service';
import { AccountErasureRepository } from './account-erasure.repository';
import { DeletionCodeService } from './deletion-code.service';
import { DeletionCodesRepository } from './deletion-codes.repository';
import { AUTH_ADMIN, type AuthAdmin } from './gateways/auth-admin';
import { HttpNutritionData } from './gateways/http-nutrition-data';
import { NeonAuthAdmin } from './gateways/neon-auth-admin';
import { NUTRITION_DATA, type NutritionData } from './gateways/nutrition-data';

@Module({
  imports: [AuthMailModule, MailModule, MediaModule, ServiceAuthModule],
  controllers: [AccountDeletionController],
  providers: [
    AccountDeletionService,
    AccountErasureRepository,
    DeletionCodeService,
    DeletionCodesRepository,
    {
      provide: AUTH_ADMIN,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): AuthAdmin =>
        new NeonAuthAdmin({
          apiKey: config.get('NEON_API_KEY', { infer: true }),
          projectId: config.get('NEON_PROJECT_ID', { infer: true }),
          branchId: config.get('NEON_AUTH_BRANCH_ID', { infer: true }),
        }),
    },
    {
      provide: NUTRITION_DATA,
      inject: [ConfigService, SERVICE_TOKEN_PROVIDER],
      useFactory: (
        config: ConfigService<Env, true>,
        tokens: ServiceTokenProvider,
      ): NutritionData =>
        new HttpNutritionData({
          baseUrl: config.get('NUTRITION_SERVICE_URL', { infer: true }),
          tokens,
        }),
    },
  ],
})
export class AccountDeletionModule {}
