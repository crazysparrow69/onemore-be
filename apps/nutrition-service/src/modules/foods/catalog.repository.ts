import { Injectable } from '@nestjs/common';
import { and, asc, desc, eq, like, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { Executor } from '../../db';
import {
  catalogFoods,
  catalogFoodTranslations,
  foodEntries,
  userCatalogFoodUsage,
  type CatalogLocale,
} from '../../db/schema';
import { RECENT_AMOUNTS_LIMIT } from './foods.constants';
import { escapeLike } from './name-key';

export type CatalogFoodRow = typeof catalogFoods.$inferSelect;
export type UsageRow = typeof userCatalogFoodUsage.$inferSelect;

export type CatalogHit = {
  food: CatalogFoodRow;
  name: string;
  usage: UsageRow | null;
  prefix: boolean;
};

const local = alias(catalogFoodTranslations, 'local_name');
const english = alias(catalogFoodTranslations, 'english_name');

const nameOf = sql<string>`coalesce(${local.name}, ${english.name})`;

@Injectable()
export class CatalogRepository {
  private hits(exec: Executor, userId: string, locale: CatalogLocale) {
    return exec
      .select({ food: catalogFoods, name: nameOf, usage: userCatalogFoodUsage })
      .from(catalogFoods)
      .innerJoin(
        english,
        and(
          eq(english.catalogFoodId, catalogFoods.id),
          eq(english.locale, 'en'),
        ),
      )
      .leftJoin(
        local,
        and(eq(local.catalogFoodId, catalogFoods.id), eq(local.locale, locale)),
      )
      .leftJoin(
        userCatalogFoodUsage,
        and(
          eq(userCatalogFoodUsage.catalogFoodId, catalogFoods.id),
          eq(userCatalogFoodUsage.userId, userId),
        ),
      );
  }

  async findById(
    exec: Executor,
    userId: string,
    locale: CatalogLocale,
    id: string,
  ): Promise<CatalogHit | null> {
    const [row] = await this.hits(exec, userId, locale)
      .where(eq(catalogFoods.id, id))
      .limit(1);
    return row ? { ...row, prefix: false } : null;
  }

  async search(
    exec: Executor,
    userId: string,
    locale: CatalogLocale,
    nameKey: string,
    limit: number,
  ): Promise<CatalogHit[]> {
    const pattern = escapeLike(nameKey);
    const matched = exec
      .select({
        id: catalogFoodTranslations.catalogFoodId,
        prefix:
          sql<boolean>`bool_or(${catalogFoodTranslations.nameKey} like ${`${pattern}%`})`.as(
            'prefix',
          ),
      })
      .from(catalogFoodTranslations)
      .where(like(catalogFoodTranslations.searchKey, `%${pattern}%`))
      .groupBy(catalogFoodTranslations.catalogFoodId)
      .as('matched');
    const rows = await exec
      .select({
        food: catalogFoods,
        name: nameOf,
        usage: userCatalogFoodUsage,
        prefix: matched.prefix,
      })
      .from(catalogFoods)
      .innerJoin(matched, eq(matched.id, catalogFoods.id))
      .innerJoin(
        english,
        and(
          eq(english.catalogFoodId, catalogFoods.id),
          eq(english.locale, 'en'),
        ),
      )
      .leftJoin(
        local,
        and(eq(local.catalogFoodId, catalogFoods.id), eq(local.locale, locale)),
      )
      .leftJoin(
        userCatalogFoodUsage,
        and(
          eq(userCatalogFoodUsage.catalogFoodId, catalogFoods.id),
          eq(userCatalogFoodUsage.userId, userId),
        ),
      )
      .orderBy(
        desc(matched.prefix),
        desc(sql`coalesce(${userCatalogFoodUsage.useCount}, 0)`),
        sql`${userCatalogFoodUsage.lastUsedAt} desc nulls last`,
        asc(nameOf),
        asc(catalogFoods.id),
      )
      .limit(limit);
    return rows;
  }

  async recent(
    exec: Executor,
    userId: string,
    locale: CatalogLocale,
    limit: number,
  ): Promise<CatalogHit[]> {
    const rows = await this.hits(exec, userId, locale)
      .where(eq(userCatalogFoodUsage.userId, userId))
      .orderBy(desc(userCatalogFoodUsage.lastUsedAt), asc(catalogFoods.id))
      .limit(limit);
    return rows.map((row) => ({ ...row, prefix: false }));
  }

  async featured(
    exec: Executor,
    userId: string,
    locale: CatalogLocale,
    limit: number,
  ): Promise<CatalogHit[]> {
    const rows = await this.hits(exec, userId, locale)
      .where(eq(catalogFoods.featured, true))
      .orderBy(asc(nameOf), asc(catalogFoods.id))
      .limit(limit);
    return rows.map((row) => ({ ...row, prefix: false }));
  }

  async exists(exec: Executor, id: string): Promise<boolean> {
    const [row] = await exec
      .select({ id: catalogFoods.id })
      .from(catalogFoods)
      .where(eq(catalogFoods.id, id))
      .limit(1);
    return row !== undefined;
  }

  async unitOf(
    exec: Executor,
    id: string,
  ): Promise<CatalogFoodRow['unit'] | null> {
    const [row] = await exec
      .select({ unit: catalogFoods.unit })
      .from(catalogFoods)
      .where(eq(catalogFoods.id, id))
      .limit(1);
    return row?.unit ?? null;
  }

  async usageOf(
    exec: Executor,
    userId: string,
    id: string,
  ): Promise<UsageRow | null> {
    const [row] = await exec
      .select()
      .from(userCatalogFoodUsage)
      .where(
        and(
          eq(userCatalogFoodUsage.userId, userId),
          eq(userCatalogFoodUsage.catalogFoodId, id),
        ),
      )
      .limit(1);
    return row ?? null;
  }

  async recordUse(exec: Executor, userId: string, id: string): Promise<void> {
    await exec
      .insert(userCatalogFoodUsage)
      .values({
        userId,
        catalogFoodId: id,
        useCount: 1,
        lastUsedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [
          userCatalogFoodUsage.userId,
          userCatalogFoodUsage.catalogFoodId,
        ],
        set: {
          useCount: sql`${userCatalogFoodUsage.useCount} + 1`,
          lastUsedAt: new Date(),
        },
      });
  }

  async recentAmounts(
    exec: Executor,
    userId: string,
    id: string,
  ): Promise<number[]> {
    const rows = await exec
      .select({ amount: foodEntries.amount })
      .from(foodEntries)
      .innerJoin(
        catalogFoods,
        and(
          eq(catalogFoods.id, foodEntries.catalogFoodId),
          eq(catalogFoods.unit, foodEntries.unit),
        ),
      )
      .where(
        and(eq(foodEntries.userId, userId), eq(foodEntries.catalogFoodId, id)),
      )
      .orderBy(desc(foodEntries.createdAt), desc(foodEntries.id))
      .limit(RECENT_AMOUNTS_LIMIT);
    return rows.map((row) => row.amount);
  }

  async saveUsual(
    exec: Executor,
    userId: string,
    id: string,
    recentAmounts: number[],
    usualAmount: number | null,
  ): Promise<void> {
    await exec
      .update(userCatalogFoodUsage)
      .set({ recentAmounts, usualAmount })
      .where(
        and(
          eq(userCatalogFoodUsage.userId, userId),
          eq(userCatalogFoodUsage.catalogFoodId, id),
        ),
      );
  }
}
