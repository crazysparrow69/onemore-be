import { Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq, like, sql } from 'drizzle-orm';
import type { Executor } from '../../db';
import { foodEntries, userFoods } from '../../db/schema';
import { RECENT_AMOUNTS_LIMIT } from './foods.constants';
import { escapeLike } from './name-key';

export type FoodRow = typeof userFoods.$inferSelect;

export type FoodValues = Pick<
  typeof userFoods.$inferInsert,
  | 'name'
  | 'nameKey'
  | 'unit'
  | 'baseCaloriesKcal'
  | 'baseProteinG'
  | 'baseFatG'
  | 'baseCarbsG'
  | 'note'
>;

@Injectable()
export class FoodsRepository {
  async findById(exec: Executor, id: string): Promise<FoodRow | null> {
    const [row] = await exec
      .select()
      .from(userFoods)
      .where(eq(userFoods.id, id))
      .limit(1);
    return row ?? null;
  }

  async upsert(
    exec: Executor,
    userId: string,
    id: string,
    values: FoodValues,
    catalogFoodId: string | null,
  ): Promise<FoodRow> {
    const now = new Date();
    const [row] = await exec
      .insert(userFoods)
      .values({ id, userId, ...values, catalogFoodId, lastUsedAt: now })
      .onConflictDoUpdate({
        target: userFoods.id,
        set: { ...values, updatedAt: now },
      })
      .returning();
    if (!row) {
      throw new Error('upsert returned no row');
    }
    return row;
  }

  async recordUse(exec: Executor, id: string): Promise<void> {
    const now = new Date();
    await exec
      .update(userFoods)
      .set({
        useCount: sql`${userFoods.useCount} + 1`,
        lastUsedAt: now,
        updatedAt: now,
      })
      .where(eq(userFoods.id, id));
  }

  async recentAmounts(exec: Executor, id: string): Promise<number[]> {
    const rows = await exec
      .select({ amount: foodEntries.amount })
      .from(foodEntries)
      .innerJoin(
        userFoods,
        and(
          eq(userFoods.id, foodEntries.userFoodId),
          eq(userFoods.unit, foodEntries.unit),
        ),
      )
      .where(eq(foodEntries.userFoodId, id))
      .orderBy(desc(foodEntries.createdAt), desc(foodEntries.id))
      .limit(RECENT_AMOUNTS_LIMIT);
    return rows.map((row) => row.amount);
  }

  async saveUsual(
    exec: Executor,
    id: string,
    recentAmounts: number[],
    usualAmount: number | null,
  ): Promise<void> {
    await exec
      .update(userFoods)
      .set({ recentAmounts, usualAmount })
      .where(eq(userFoods.id, id));
  }

  search(
    exec: Executor,
    userId: string,
    nameKey: string,
    limit: number,
  ): Promise<FoodRow[]> {
    if (nameKey === '') {
      return exec
        .select()
        .from(userFoods)
        .where(eq(userFoods.userId, userId))
        .orderBy(desc(userFoods.lastUsedAt), asc(userFoods.id))
        .limit(limit);
    }
    const pattern = escapeLike(nameKey);
    return exec
      .select()
      .from(userFoods)
      .where(
        and(
          eq(userFoods.userId, userId),
          like(userFoods.nameKey, `%${pattern}%`),
        ),
      )
      .orderBy(
        sql`case when ${userFoods.nameKey} like ${`${pattern}%`} then 0 else 1 end`,
        desc(userFoods.useCount),
        desc(userFoods.lastUsedAt),
        asc(userFoods.id),
      )
      .limit(limit);
  }

  listMine(
    exec: Executor,
    userId: string,
    nameKey: string,
    offset: number,
    limit: number,
  ): Promise<FoodRow[]> {
    return exec
      .select()
      .from(userFoods)
      .where(this.mineWhere(userId, nameKey))
      .orderBy(asc(userFoods.nameKey), asc(userFoods.id))
      .offset(offset)
      .limit(limit);
  }

  async countMine(
    exec: Executor,
    userId: string,
    nameKey: string,
  ): Promise<number> {
    const [row] = await exec
      .select({ value: count() })
      .from(userFoods)
      .where(this.mineWhere(userId, nameKey));
    return row?.value ?? 0;
  }

  private mineWhere(userId: string, nameKey: string) {
    return nameKey === ''
      ? eq(userFoods.userId, userId)
      : and(
          eq(userFoods.userId, userId),
          like(userFoods.nameKey, `%${escapeLike(nameKey)}%`),
        );
  }

  async remove(exec: Executor, userId: string, id: string): Promise<boolean> {
    const rows = await exec
      .delete(userFoods)
      .where(and(eq(userFoods.userId, userId), eq(userFoods.id, id)))
      .returning({ id: userFoods.id });
    return rows.length > 0;
  }
}
