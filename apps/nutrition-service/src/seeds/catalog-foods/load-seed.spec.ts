import { describe, expect, it } from 'vitest';
import { catalogSeedSchema } from './catalog-seed.schema';
import { buildSeed, energyDeviation, loadSeed } from './load-seed';

const item = {
  source: 'usda_sr',
  sourceId: '1',
  category: 'fruit',
  unit: 'pcs',
  defaultAmount: 1,
  base: { caloriesKcal: 105, proteinG: 1.3, fatG: 0.4, carbsG: 27 },
  names: {
    uk: { name: 'Банан', aliases: ['банани'] },
    en: { name: 'Banana', aliases: [] },
  },
};

function parsed(over: object = {}) {
  return catalogSeedSchema.parse([{ ...item, ...over }]);
}

describe('catalog seed', () => {
  it('loads the committed seed and every item passes the checks', () => {
    const seed = loadSeed();
    expect(seed.length).toBeGreaterThan(200);
    expect(new Set(seed.map((food) => food.id)).size).toBe(seed.length);
    for (const food of seed) {
      expect(food.translations.map((t) => t.locale).toSorted()).toEqual([
        'en',
        'uk',
      ]);
    }
  });

  it('gives the same id to the same source food', () => {
    expect(buildSeed(parsed())[0]?.id).toBe(buildSeed(parsed())[0]?.id);
  });

  it('builds the search key from the name and the aliases', () => {
    const [food] = buildSeed(parsed());
    const uk = food?.translations.find((t) => t.locale === 'uk');
    expect(uk?.nameKey).toBe('банан');
    expect(uk?.searchKey).toBe('банан|банани');
  });

  it('rejects two foods with the same Ukrainian name', () => {
    const items = catalogSeedSchema.parse([item, { ...item, sourceId: '2' }]);
    expect(() => buildSeed(items)).toThrow(/duplicate Ukrainian name/);
  });

  it('rejects the same source id twice', () => {
    const items = catalogSeedSchema.parse([
      item,
      {
        ...item,
        names: { ...item.names, uk: { name: 'Інший', aliases: [] } },
      },
    ]);
    expect(() => buildSeed(items)).toThrow(/duplicate usda_sr:1/);
  });

  it('rejects energy that does not match the macros', () => {
    const items = parsed({
      base: { caloriesKcal: 500, proteinG: 1, fatG: 0, carbsG: 5 },
    });
    expect(() => buildSeed(items)).toThrow(/does not match/);
  });

  it('skips the energy check when the item opts out', () => {
    const [food] = parsed({
      base: { caloriesKcal: 500, proteinG: 1, fatG: 0, carbsG: 5 },
      energyCheck: false,
    });
    expect(food && energyDeviation(food)).toBeNull();
  });

  it('rejects an unknown category', () => {
    expect(() => parsed({ category: 'candy' })).toThrow();
  });
});
