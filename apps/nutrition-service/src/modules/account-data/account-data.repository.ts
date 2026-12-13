import { Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import type { Executor } from '../../db';
import {
  bodyProfiles,
  foodEntries,
  goals,
  targetSnapshots,
  userCatalogFoodUsage,
  userFoods,
  weightEntries,
} from '../../db/schema';

@Injectable()
export class AccountDataRepository {
  async removeAll(exec: Executor, userId: string): Promise<void> {
    await exec.delete(foodEntries).where(eq(foodEntries.userId, userId));
    await exec.delete(userFoods).where(eq(userFoods.userId, userId));
    await exec
      .delete(userCatalogFoodUsage)
      .where(eq(userCatalogFoodUsage.userId, userId));
    await exec
      .delete(targetSnapshots)
      .where(eq(targetSnapshots.userId, userId));
    await exec.delete(goals).where(eq(goals.userId, userId));
    await exec.delete(weightEntries).where(eq(weightEntries.userId, userId));
    await exec.delete(bodyProfiles).where(eq(bodyProfiles.userId, userId));
  }
}
