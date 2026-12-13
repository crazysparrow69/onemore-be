import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { CatalogLocale } from '../../db/schema';
import { toNameKey } from '../../modules/foods';
import {
  CATALOG_ID_NAMESPACE,
  CATALOG_SEED_FILE,
  MAX_ENERGY_DEVIATION,
  MIN_KCAL_FOR_ENERGY_CHECK,
} from './constants';
import { catalogSeedSchema, type CatalogSeedItem } from './catalog-seed.schema';
import { uuidV5 } from './uuid-v5';

export type SeedTranslation = {
  locale: CatalogLocale;
  name: string;
  nameKey: string;
  searchKey: string;
};

export type SeedCatalogFood = CatalogSeedItem & {
  id: string;
  translations: SeedTranslation[];
};

export function energyDeviation(item: CatalogSeedItem): number | null {
  const { caloriesKcal, proteinG, fatG, carbsG } = item.base;
  if (!item.energyCheck || caloriesKcal < MIN_KCAL_FOR_ENERGY_CHECK) {
    return null;
  }
  const estimate = 4 * proteinG + 4 * carbsG + 9 * fatG;
  return Math.abs(estimate - caloriesKcal) / caloriesKcal;
}

export function translationsOf(item: CatalogSeedItem): SeedTranslation[] {
  return (['uk', 'en'] as const).map((locale) => {
    const { name, aliases } = item.names[locale];
    const nameKey = toNameKey(name);
    const keys = [nameKey, ...aliases.map(toNameKey)];
    return { locale, name, nameKey, searchKey: [...new Set(keys)].join('|') };
  });
}

export function buildSeed(items: CatalogSeedItem[]): SeedCatalogFood[] {
  const issues: string[] = [];
  const ids = new Set<string>();
  const ukNames = new Set<string>();
  const seed = items.map((item) => {
    const id = uuidV5(`${item.source}:${item.sourceId}`, CATALOG_ID_NAMESPACE);
    if (ids.has(id)) {
      issues.push(`duplicate ${item.source}:${item.sourceId}`);
    }
    ids.add(id);
    const ukKey = toNameKey(item.names.uk.name);
    if (ukNames.has(ukKey)) {
      issues.push(`duplicate Ukrainian name ${item.names.uk.name}`);
    }
    ukNames.add(ukKey);
    const deviation = energyDeviation(item);
    if (deviation !== null && deviation > MAX_ENERGY_DEVIATION) {
      issues.push(
        `energy of ${item.names.uk.name} does not match its macros (${Math.round(deviation * 100)}%)`,
      );
    }
    return { ...item, id, translations: translationsOf(item) };
  });
  if (issues.length > 0) {
    throw new Error(`Invalid catalog seed: ${issues.join(' | ')}`);
  }
  return seed;
}

export function loadSeed(folder: string = __dirname): SeedCatalogFood[] {
  const raw: unknown = JSON.parse(
    readFileSync(join(folder, CATALOG_SEED_FILE), 'utf8'),
  );
  return buildSeed(catalogSeedSchema.parse(raw));
}
