import { Inject, Injectable, Logger } from '@nestjs/common';
import { appError } from '../../common';
import { MediaService, describeError } from '../media';
import { AccountErasureRepository } from './account-erasure.repository';
import { AUTH_ADMIN, type AuthAdmin } from './gateways/auth-admin';
import { NUTRITION_DATA, type NutritionData } from './gateways/nutrition-data';

export type ErasedUser = { id: string; email: string };

type Step = { name: string; run: () => Promise<void> };

@Injectable()
export class AccountEraser {
  private readonly logger = new Logger(AccountEraser.name);

  constructor(
    private readonly media: MediaService,
    private readonly erasure: AccountErasureRepository,
    @Inject(NUTRITION_DATA) private readonly nutrition: NutritionData,
    @Inject(AUTH_ADMIN) private readonly authAdmin: AuthAdmin,
  ) {}

  async erase(user: ErasedUser): Promise<void> {
    for (const step of this.stepsFor(user)) {
      await this.perform(step);
    }
  }

  private stepsFor(user: ErasedUser): Step[] {
    return [
      {
        name: 'nutrition data',
        run: () => this.nutrition.removeUserData(user.id),
      },
      { name: 'media files', run: () => this.media.removeAllOf(user.id) },
      {
        name: 'account data',
        run: () => this.erasure.erase({ userId: user.id, email: user.email }),
      },
      {
        name: 'sign-in account',
        run: () => this.authAdmin.deleteUser(user.id),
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
