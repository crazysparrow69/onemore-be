import { runCatalogSeed } from '../../src/seeds/catalog-foods/import-catalog-foods';
import { loadSeed } from '../../src/seeds/catalog-foods/load-seed';
import { firstRow } from './rows';
import { NUTRITION_URL, type TestApp } from './nutrition-app';

export function seedCatalog(harness: TestApp) {
  return runCatalogSeed(NUTRITION_URL(harness.container), loadSeed());
}

export async function catalogIdOf(
  harness: TestApp,
  sourceId: string,
): Promise<string> {
  const result = await harness.admin.query<{ id: string }>(
    'select id from nutrition.catalog_foods where source_id = $1',
    [sourceId],
  );
  return firstRow(result).id;
}
