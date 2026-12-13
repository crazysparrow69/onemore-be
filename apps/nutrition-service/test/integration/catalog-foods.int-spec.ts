import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { utcDateOf } from '../../src/common/dates';
import { uuidV7 } from '../../src/common/uuid-v7';
import { loadSeed } from '../../src/seeds/catalog-foods/load-seed';
import { bodyOf, jsonOf } from '../support/body';
import { catalogIdOf, seedCatalog } from '../support/catalog';
import {
  callerOf,
  startApp,
  type Caller,
  type TestApp,
} from '../support/nutrition-app';
import { firstRow } from '../support/rows';

const TODAY = utcDateOf(new Date());
const BANANA = '173944';
const BUCKWHEAT = '170686';

type Food = {
  id: string;
  kind: 'user' | 'catalog';
  catalogFoodId: string | null;
  name: string;
  unit: string;
  base: { caloriesKcal: number; proteinG: number | null };
  note: string | null;
  usualAmount: number | null;
  recentAmounts: number[];
  useCount: number;
  lastUsedAt: string | null;
};

type Entry = {
  id: string;
  name: string;
  foodId: string | null;
  catalogFoodId: string | null;
  amount: number;
  unit: string;
  caloriesKcal: number;
};

describe('catalog of standard foods (real Postgres)', () => {
  let harness: TestApp;
  let alice: Caller;
  let bob: Caller;
  let banana: string;

  beforeAll(async () => {
    harness = await startApp();
    await seedCatalog(harness);
    banana = await catalogIdOf(harness, BANANA);
    alice = callerOf(harness.app, await harness.tokenOf('alice'));
    bob = callerOf(harness.app, await harness.tokenOf('bob'));
  });

  afterAll(async () => {
    await harness?.stop();
  });

  beforeEach(async () => {
    await harness.admin.query(
      `truncate nutrition.food_entries, nutrition.user_foods,
         nutrition.user_catalog_food_usage cascade`,
    );
  });

  async function search(
    caller: Caller,
    query: string,
    locale = 'uk',
  ): Promise<Food[]> {
    const response = await caller.get(
      `/api/nutrition/foods?q=${encodeURIComponent(query)}&locale=${locale}&limit=20`,
    );
    expect(response.status).toBe(200);
    return jsonOf<{ items: Food[] }>(response).items;
  }

  async function eatCatalog(
    caller: Caller,
    catalogFoodId: string,
    amount: number,
    extra: object = {},
  ): Promise<string> {
    const id = uuidV7();
    await caller
      .put(`/api/nutrition/entries/${id}`, {
        localDate: TODAY,
        meal: 'breakfast',
        catalogFoodId,
        locale: 'uk',
        amount,
        ...extra,
      })
      .expect(201);
    return id;
  }

  describe('seed', () => {
    it('imports every food and changes nothing the second time', async () => {
      const total = loadSeed().length;
      const count = await harness.admin.query<{ total: number }>(
        'select count(*)::int as total from nutrition.catalog_foods',
      );
      expect(firstRow(count).total).toBe(total);

      const again = await seedCatalog(harness);

      expect(again).toEqual({
        total,
        inserted: 0,
        updated: 0,
        unchanged: total,
      });
    });

    it('stores a name for both languages', async () => {
      const result = await harness.admin.query<{ total: number }>(
        `select count(*)::int as total from nutrition.catalog_food_translations`,
      );
      expect(firstRow(result).total).toBe(loadSeed().length * 2);
    });
  });

  describe('search', () => {
    it('finds a standard food by its Ukrainian name and answers in that language', async () => {
      const items = await search(alice, 'банан');

      const found = items.find((item) => item.id === banana);
      expect(found).toMatchObject({
        kind: 'catalog',
        name: 'Банан',
        unit: 'pcs',
        catalogFoodId: null,
        note: null,
        useCount: 0,
        lastUsedAt: null,
      });
      expect(found?.usualAmount).toBe(1);
    });

    it('finds the same food by its English name and answers in English', async () => {
      const items = await search(alice, 'banana', 'en');

      expect(items.find((item) => item.id === banana)?.name).toBe('Banana');
    });

    it('finds a food by a name in the other language', async () => {
      const items = await search(alice, 'banana', 'uk');

      expect(items.find((item) => item.id === banana)?.name).toBe('Банан');
    });

    it('finds a food by an alias', async () => {
      const items = await search(alice, 'гречана крупа');

      expect(items.map((item) => item.name)).toContain('Гречка суха');
    });

    it('rejects a language the catalog has no names in', async () => {
      const response = await alice.get(
        '/api/nutrition/foods?q=banana&locale=ru',
      );
      expect(response.status).toBe(400);
    });

    it('lists the featured foods first for a user who ate nothing', async () => {
      const items = await search(alice, '');

      expect(items.length).toBeGreaterThan(5);
      expect(items.every((item) => item.kind === 'catalog')).toBe(true);
    });

    it('lists the foods eaten recently first, own and standard together', async () => {
      const own = uuidV7();
      await alice
        .put(`/api/nutrition/foods/${own}`, {
          name: 'Мій салат',
          unit: 'g',
          caloriesKcal: 80,
        })
        .expect(201);
      await eatCatalog(alice, banana, 1);

      const items = await search(alice, '');

      expect(items[0]?.id).toBe(banana);
      expect(items.map((item) => item.id)).toContain(own);
    });
  });

  describe('eating a standard food', () => {
    it('stores the entry with the values of the standard food and counts the use', async () => {
      const id = await eatCatalog(alice, banana, 2);

      const day = await alice.get(`/api/nutrition/days/${TODAY}`);
      const entry = jsonOf<{ entries: Entry[] }>(day).entries[0];
      expect(entry).toMatchObject({
        id,
        name: 'Банан',
        foodId: null,
        catalogFoodId: banana,
        amount: 2,
        unit: 'pcs',
      });
      expect(entry?.caloriesKcal).toBeCloseTo(210, -1);

      const food = (await search(alice, 'банан')).find((i) => i.id === banana);
      expect(food).toMatchObject({
        useCount: 1,
        usualAmount: 2,
        recentAmounts: [2],
      });
    });

    it('keeps the usual portion of every user apart', async () => {
      await eatCatalog(alice, banana, 3);
      await eatCatalog(bob, banana, 1);

      const mine = (await search(alice, 'банан')).find((i) => i.id === banana);
      const his = (await search(bob, 'банан')).find((i) => i.id === banana);

      expect(mine?.usualAmount).toBe(3);
      expect(his?.usualAmount).toBe(1);
    });

    it('recounts the usual portion when an entry is removed', async () => {
      await eatCatalog(alice, banana, 1);
      const second = await eatCatalog(alice, banana, 4);

      await alice.delete(`/api/nutrition/entries/${second}`).expect(204);

      const food = (await search(alice, 'банан')).find((i) => i.id === banana);
      expect(food).toMatchObject({ recentAmounts: [1], usualAmount: 1 });
    });

    it('edits the amount of an entry from its own values', async () => {
      const id = await eatCatalog(alice, banana, 1);

      const response = await alice.put(`/api/nutrition/entries/${id}`, {
        localDate: TODAY,
        meal: 'snack',
        amount: 3,
      });

      expect(response.status).toBe(200);
      expect(jsonOf<Entry>(response)).toMatchObject({
        catalogFoodId: banana,
        amount: 3,
        name: 'Банан',
      });
    });

    it('answers 404 for a food that is not in the catalog', async () => {
      const response = await alice.put(`/api/nutrition/entries/${uuidV7()}`, {
        localDate: TODAY,
        meal: 'lunch',
        catalogFoodId: uuidV7(),
        amount: 1,
      });

      expect(response.status).toBe(404);
      expect(bodyOf(response).code).toBe('CATALOG_FOOD_NOT_FOUND');
    });

    it('rejects a food of the caller and a standard food at once', async () => {
      const response = await alice.put(`/api/nutrition/entries/${uuidV7()}`, {
        localDate: TODAY,
        meal: 'lunch',
        foodId: uuidV7(),
        catalogFoodId: banana,
        amount: 1,
      });

      expect(response.status).toBe(400);
    });

    it('refuses a portion with too many nutrients', async () => {
      const response = await alice.put(`/api/nutrition/entries/${uuidV7()}`, {
        localDate: TODAY,
        meal: 'lunch',
        catalogFoodId: banana,
        amount: 99999,
      });

      expect(response.status).toBe(400);
      expect(bodyOf(response).code).toBe('FOOD_PORTION_TOO_LARGE');
    });
  });

  describe('one standard food', () => {
    it('is read-only and shows the usual portion of the caller', async () => {
      await eatCatalog(alice, banana, 2);

      const response = await alice.get(
        `/api/nutrition/catalog-foods/${banana}?locale=en`,
      );

      expect(response.status).toBe(200);
      expect(jsonOf<Food>(response)).toMatchObject({
        id: banana,
        kind: 'catalog',
        name: 'Banana',
        usualAmount: 2,
      });
      await alice
        .put(`/api/nutrition/catalog-foods/${banana}`, { name: 'x' })
        .expect(404);
    });

    it('answers 404 for an unknown id', async () => {
      await alice.get(`/api/nutrition/catalog-foods/${uuidV7()}`).expect(404);
    });
  });

  describe('a changed copy', () => {
    async function copyOf(
      caller: Caller,
      catalogFoodId: string,
      extra: object = {},
    ): Promise<string> {
      const id = uuidV7();
      await caller
        .put(`/api/nutrition/foods/${id}`, {
          name: 'Банан',
          unit: 'pcs',
          caloriesKcal: 90,
          proteinG: 1,
          fatG: 0,
          carbsG: 20,
          basedOnCatalogFoodId: catalogFoodId,
          ...extra,
        })
        .expect(201);
      return id;
    }

    it('is a food of the caller that remembers where it came from', async () => {
      const id = await copyOf(alice, banana);

      const response = await alice.get(`/api/nutrition/foods/${id}`);

      expect(jsonOf<Food>(response)).toMatchObject({
        kind: 'user',
        catalogFoodId: banana,
        base: { caloriesKcal: 90 },
      });
    });

    it('takes over the usual portion of the standard food', async () => {
      await eatCatalog(alice, banana, 2);

      const id = await copyOf(alice, banana);

      const food = jsonOf<Food>(await alice.get(`/api/nutrition/foods/${id}`));
      expect(food).toMatchObject({ usualAmount: 2, recentAmounts: [2] });
    });

    it('does not take the usual portion when the unit differs', async () => {
      await eatCatalog(alice, banana, 2);

      const id = await copyOf(alice, banana, { unit: 'g', caloriesKcal: 89 });

      const food = jsonOf<Food>(await alice.get(`/api/nutrition/foods/${id}`));
      expect(food.usualAmount).toBeNull();
    });

    it('shows the copy before the standard food of the same name', async () => {
      const id = await copyOf(alice, banana);

      const items = (await search(alice, 'банан')).filter(
        (item) => item.name === 'Банан',
      );

      expect(items.map((item) => [item.kind, item.id])).toEqual([
        ['user', id],
        ['catalog', banana],
      ]);
    });

    it('keeps the old entries on the standard food', async () => {
      const before = await eatCatalog(alice, banana, 1);
      const id = await copyOf(alice, banana);

      const after = uuidV7();
      await alice
        .put(`/api/nutrition/entries/${after}`, {
          localDate: TODAY,
          meal: 'lunch',
          foodId: id,
          amount: 1,
        })
        .expect(201);

      const day = await alice.get(`/api/nutrition/days/${TODAY}`);
      const entries = jsonOf<{ entries: Entry[] }>(day).entries;
      expect(entries.find((e) => e.id === before)?.catalogFoodId).toBe(banana);
      expect(entries.find((e) => e.id === after)).toMatchObject({
        foodId: id,
        catalogFoodId: null,
      });
    });

    it('answers 404 when the standard food does not exist', async () => {
      const response = await alice.put(`/api/nutrition/foods/${uuidV7()}`, {
        name: 'Банан',
        unit: 'pcs',
        caloriesKcal: 90,
        basedOnCatalogFoodId: uuidV7(),
      });

      expect(response.status).toBe(404);
      expect(bodyOf(response).code).toBe('CATALOG_FOOD_NOT_FOUND');
    });

    it('does not change where an existing food came from', async () => {
      const id = await copyOf(alice, banana);

      await alice
        .put(`/api/nutrition/foods/${id}`, {
          name: 'Банан',
          unit: 'pcs',
          caloriesKcal: 95,
          basedOnCatalogFoodId: await catalogIdOf(harness, BUCKWHEAT),
        })
        .expect(200);

      const food = jsonOf<Food>(await alice.get(`/api/nutrition/foods/${id}`));
      expect(food.catalogFoodId).toBe(banana);
    });

    it('stays when the standard food is deleted from the catalog', async () => {
      const id = await copyOf(alice, banana);
      const entry = await eatCatalog(alice, banana, 1);

      await harness.admin.query(
        'delete from nutrition.catalog_foods where id = $1',
        [banana],
      );

      const food = jsonOf<Food>(await alice.get(`/api/nutrition/foods/${id}`));
      expect(food.catalogFoodId).toBeNull();
      const day = await alice.get(`/api/nutrition/days/${TODAY}`);
      expect(
        jsonOf<{ entries: Entry[] }>(day).entries.find((e) => e.id === entry),
      ).toMatchObject({ catalogFoodId: null, name: 'Банан' });
      await seedCatalog(harness);
    });
  });

  describe('my foods', () => {
    async function create(caller: Caller, name: string): Promise<string> {
      const id = uuidV7();
      await caller
        .put(`/api/nutrition/foods/${id}`, {
          name,
          unit: 'g',
          caloriesKcal: 100,
        })
        .expect(201);
      return id;
    }

    it('lists only the foods of the caller, by name, with the total', async () => {
      await create(alice, 'Сирники');
      await create(alice, 'Борщ');
      await create(bob, 'Чужа страва');

      const response = await alice.get('/api/nutrition/my-foods');

      expect(response.status).toBe(200);
      const body = jsonOf<{ items: Food[]; total: number }>(response);
      expect(body.items.map((item) => item.name)).toEqual(['Борщ', 'Сирники']);
      expect(body.total).toBe(2);
    });

    it('pages and filters by name', async () => {
      for (const name of ['Борщ', 'Бульйон', 'Сирники']) {
        await create(alice, name);
      }

      const page = jsonOf<{ items: Food[]; total: number }>(
        await alice.get('/api/nutrition/my-foods?offset=1&limit=1'),
      );
      const filtered = jsonOf<{ items: Food[]; total: number }>(
        await alice.get(
          `/api/nutrition/my-foods?q=${encodeURIComponent('бо')}`,
        ),
      );

      expect(page.items.map((item) => item.name)).toEqual(['Бульйон']);
      expect(page.total).toBe(3);
      expect(filtered.items.map((item) => item.name)).toEqual(['Борщ']);
      expect(filtered.total).toBe(1);
    });
  });
});
