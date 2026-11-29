import { Inject, Injectable, Logger } from '@nestjs/common';
import { appError } from '../../common/errors';
import type { AuthUser } from '../auth/auth.types';
import { MediaService } from '../media/media.service';
import { describeError } from '../media/storage/describe-error';
import { AccountErasureRepository } from './account-erasure.repository';
import { DeletionCodeService } from './deletion-code.service';
import { AUTH_ADMIN, type AuthAdmin } from './gateways/auth-admin';
import { NUTRITION_DATA, type NutritionData } from './gateways/nutrition-data';

type Step = { name: string; run: () => Promise<void> };

@Injectable()
export class AccountDeletionService {
  private readonly logger = new Logger(AccountDeletionService.name);

  constructor(
    private readonly codes: DeletionCodeService,
    private readonly media: MediaService,
    private readonly erasure: AccountErasureRepository,
    @Inject(NUTRITION_DATA) private readonly nutrition: NutritionData,
    @Inject(AUTH_ADMIN) private readonly authAdmin: AuthAdmin,
  ) {}

  async remove(auth: AuthUser, code: string): Promise<void> {
    await this.codes.verify(auth.id, code);
    for (const step of this.stepsFor(auth)) {
      await this.perform(step);
    }
    await this.codes.discard(auth.id).catch(() => {
      this.logger.warn('The used deletion code could not be discarded');
    });
  }

  private stepsFor(auth: AuthUser): Step[] {
    return [
      {
        name: 'nutrition data',
        run: () => this.nutrition.removeUserData(auth.id),
      },
      { name: 'media files', run: () => this.media.removeAllOf(auth.id) },
      {
        name: 'account data',
        run: () => this.erasure.erase({ userId: auth.id, email: auth.email }),
      },
      {
        name: 'sign-in account',
        run: () => this.authAdmin.deleteUser(auth.id),
      },
    ];
  }

  private async perform(step: Step): Promise<void> {
    try {
      await step.run();
    } catch (error) {
      this.logger.error(
        `Account deletion stopped at "${step.name}": ${describeError(error, 'unknown error')}`,
      );
      throw appError('ACCOUNT_DELETION_FAILED');
    }
  }
}
