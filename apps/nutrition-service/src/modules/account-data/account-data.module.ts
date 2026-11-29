import { Module } from '@nestjs/common';
import { ServiceAuthModule } from '../service-auth/service-auth.module';
import { AccountDataController } from './account-data.controller';
import { AccountDataRepository } from './account-data.repository';
import { AccountDataService } from './account-data.service';

@Module({
  imports: [ServiceAuthModule],
  controllers: [AccountDataController],
  providers: [AccountDataService, AccountDataRepository],
})
export class AccountDataModule {}
