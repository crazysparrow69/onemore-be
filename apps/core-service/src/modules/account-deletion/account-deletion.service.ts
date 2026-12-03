import { Injectable, Logger } from '@nestjs/common';
import type { AuthUser } from '../auth';
import { AccountEraser } from './account-eraser';
import { DeletionCodeService } from './deletion-code.service';

@Injectable()
export class AccountDeletionService {
  private readonly logger = new Logger(AccountDeletionService.name);

  constructor(
    private readonly codes: DeletionCodeService,
    private readonly eraser: AccountEraser,
  ) {}

  async remove(auth: AuthUser, code: string): Promise<void> {
    await this.codes.verify(auth.id, code);
    await this.eraser.erase({ id: auth.id, email: auth.email });
    await this.codes.discard(auth.id).catch(() => {
      this.logger.warn('The used deletion code could not be discarded');
    });
  }
}
