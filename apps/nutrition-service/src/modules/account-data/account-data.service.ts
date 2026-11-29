import { Injectable } from '@nestjs/common';
import { UnitOfWork } from '../../db/unit-of-work';
import { AccountDataRepository } from './account-data.repository';

@Injectable()
export class AccountDataService {
  constructor(
    private readonly uow: UnitOfWork,
    private readonly data: AccountDataRepository,
  ) {}

  removeAll(userId: string): Promise<void> {
    return this.uow.run((tx) => this.data.removeAll(tx, userId));
  }
}
