import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { catalogFoods, catalogFoodTranslations } from '../../db/schema';
import { withSeedTransaction } from '../seed-transaction';
import { CATALOG_SEED_LOCK_KEY, IMPORT_BATCH_SIZE } from './constants';
import type { SeedCatalogFood } from './load-seed';

export type SeedSummary = {
  total: number;
  inserted: number;
  updated: number;
  unchanged: number;
};

type Db = NodePgDatabase;

export function runCatalogSeed(
  connectionString: string,
  seed: SeedCatalogFood[],
): Promise<SeedSummary> {
  return withSeedTransaction(connectionString, CATALOG_SEED_LOCK_KEY, (db) =>
    importCatalogFoods(db, seed),
  );
}

export async function importCatalogFoods(
  db: Db,
  seed: SeedCatalogFood[],
): Promise<SeedSummary> {
  const inserted = new Set<string>();
  const changed = new Set<string>();

  for (const batch of chunks(seed, IMPORT_BATCH_SIZE)) {
    for (const row of await upsertFoods(db, batch)) {
      (row.inserted ? inserted : changed).add(row.id);
    }
    for (const id of await upsertTranslations(db, batch)) {
      if (!inserted.has(id) && !changed.has(id)) {
        changed.add(id);
        await db
          .update(catalogFoods)
          .set({ updatedAt: sql`now()` })
          .where(sql`${catalogFoods.id} = ${id}`);
      }
    }
  }

  return {
    total: seed.length,
    inserted: inserted.size,
    updated: changed.size,
    unchanged: seed.length - inserted.size - changed.size,
  };
}

function upsertFoods(
  db: Db,
  batch: SeedCatalogFood[],
): Promise<{ id: string; inserted: boolean }[]> {
  return db
    .insert(catalogFoods)
    .values(
      batch.map((food) => ({
        id: food.id,
        source: food.source,
        sourceId: food.sourceId,
        category: food.category,
        unit: food.unit,
        baseCaloriesKcal: food.base.caloriesKcal,
        baseProteinG: food.base.proteinG,
        baseFatG: food.base.fatG,
        baseCarbsG: food.base.carbsG,
        defaultAmount: food.defaultAmount,
        featured: food.featured,
      })),
    )
    .onConflictDoUpdate({
      target: [catalogFoods.source, catalogFoods.sourceId],
      set: {
        category: sql`excluded.category`,
        unit: sql`excluded.unit`,
        baseCaloriesKcal: sql`excluded.base_calories_kcal`,
        baseProteinG: sql`excluded.base_protein_g`,
        baseFatG: sql`excluded.base_fat_g`,
        baseCarbsG: sql`excluded.base_carbs_g`,
        defaultAmount: sql`excluded.default_amount`,
        featured: sql`excluded.featured`,
        updatedAt: sql`now()`,
      },
      setWhere: sql`(${catalogFoods.category}, ${catalogFoods.unit}, ${catalogFoods.baseCaloriesKcal}, ${catalogFoods.baseProteinG}, ${catalogFoods.baseFatG}, ${catalogFoods.baseCarbsG}, ${catalogFoods.defaultAmount}, ${catalogFoods.featured})
        is distinct from
        (excluded.category, excluded.unit, excluded.base_calories_kcal, excluded.base_protein_g, excluded.base_fat_g, excluded.base_carbs_g, excluded.default_amount, excluded.featured)`,
    })
    .returning({
      id: catalogFoods.id,
      inserted: sql<boolean>`(xmax = 0)`,
    });
}

async function upsertTranslations(
  db: Db,
  batch: SeedCatalogFood[],
): Promise<string[]> {
  const rows = await db
    .insert(catalogFoodTranslations)
    .values(
      batch.flatMap((food) =>
        food.translations.map((translation) => ({
          catalogFoodId: food.id,
          ...translation,
        })),
      ),
    )
    .onConflictDoUpdate({
      target: [
        catalogFoodTranslations.catalogFoodId,
        catalogFoodTranslations.locale,
      ],
      set: {
        name: sql`excluded.name`,
        nameKey: sql`excluded.name_key`,
        searchKey: sql`excluded.search_key`,
      },
      setWhere: sql`(${catalogFoodTranslations.name}, ${catalogFoodTranslations.nameKey}, ${catalogFoodTranslations.searchKey})
        is distinct from
        (excluded.name, excluded.name_key, excluded.search_key)`,
    })
    .returning({ id: catalogFoodTranslations.catalogFoodId });
  return [...new Set(rows.map((row) => row.id))];
}

function chunks<T>(items: T[], size: number): T[][] {
  const result: T[][] = [];
  for (let start = 0; start < items.length; start += size) {
    result.push(items.slice(start, start + size));
  }
  return result;
}
