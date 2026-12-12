import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { shiftDate, utcDateOf } from '../../src/common/dates';
import { uuidV7 } from '../../src/common/uuid-v7';
import { bodyOf, jsonOf } from '../support/body';
import {
  callerOf,
  startApp,
  type Caller,
  type TestApp,
} from '../support/nutrition-app';
import { firstRow } from '../support/rows';

const TODAY = utcDateOf(new Date());
const YESTERDAY = shiftDate(TODAY, -1);
const YEAR = Number(TODAY.slice(0, 4));

type Entry = {
  id: string;
  localDate: string;
  meal: string;
  name: string;
  foodId: string | null;
  amount: number;
  unit: string;
  caloriesKcal: number;
  proteinG: number | null;
  fatG: number | null;
  carbsG: number | null;
};

type Totals = {
  caloriesKcal: number;
  proteinG: number;
  fatG: number;
  carbsG: number;
};

type Day = {
  date: string;
  entries: Entry[];
  totals: Totals;
  target: Totals | null;
  remaining: Totals | null;
};

type Food = {
  id: string;
  name: string;
  unit: string;
  base: {
    caloriesKcal: number;
    proteinG: number | null;
    fatG: number | null;
    carbsG: number | null;
  };
  note: string | null;
  usualAmount: number | null;
  recentAmounts: number[];
  useCount: number;
};

function oatmealInput(extra: object = {}): object {
  return {
    name: 'Овсянка',
    unit: 'g',
    caloriesKcal: 350,
    proteinG: 12,
    fatG: 7,
    carbsG: 60,
    ...extra,
  };
}

function eatInput(foodId: string, amount: number, extra: object = {}): object {
  return { localDate: TODAY, meal: 'breakfast', foodId, amount, ...extra };
}

describe('food diary and foods (real Postgres)', () => {
  let harness: TestApp;
  let alice: Caller;
  let bob: Caller;

  beforeAll(async () => {
    harness = await startApp();
    alice = callerOf(harness.app, await harness.tokenOf('alice'));
    bob = callerOf(harness.app, await harness.tokenOf('bob'));
  });

  afterAll(async () => {
    await harness?.stop();
  });

  beforeEach(async () => {
    await harness.admin.query(
      `truncate nutrition.food_entries, nutrition.user_foods,
         nutrition.target_snapshots, nutrition.goals,
         nutrition.weight_entries, nutrition.body_profiles cascade`,
    );
  });

  async function dayOf(caller: Caller, date = TODAY): Promise<Day> {
    const response = await caller.get(`/api/nutrition/days/${date}`);
    expect(response.status).toBe(200);
    return jsonOf<Day>(response);
  }

  async function foods(caller: Caller, query = ''): Promise<Food[]> {
    const response = await caller.get(
      `/api/nutrition/foods?q=${encodeURIComponent(query)}`,
    );
    expect(response.status).toBe(200);
    return jsonOf<{ items: Food[] }>(response).items;
  }

  async function createFood(
    caller: Caller,
    extra: object = {},
  ): Promise<string> {
    const id = uuidV7();
    await caller
      .put(`/api/nutrition/foods/${id}`, oatmealInput(extra))
      .expect(201);
    return id;
  }

  async function eat(
    caller: Caller,
    foodId: string,
    amount: number,
    extra: object = {},
  ): Promise<string> {
    const id = uuidV7();
    await caller
      .put(`/api/nutrition/entries/${id}`, eatInput(foodId, amount, extra))
      .expect(201);
    return id;
  }

  async function onboard(caller: Caller): Promise<void> {
    await caller
      .put('/api/body', {
        sex: 'male',
        birthDate: `${YEAR - 30}-01-01`,
        heightCm: 180,
        activityLevel: 'moderate',
        today: TODAY,
      })
      .expect(200);
    await caller
      .put('/api/goals/current', {
        type: 'lose',
        rateKgPerWeek: 0.5,
        today: TODAY,
      })
      .expect(200);
    await caller
      .put(`/api/weight/${TODAY}`, { weightKg: 80, today: TODAY })
      .expect(201);
  }

  describe('entries', () => {
    it('creates with 201, answers 200 to the same request again and computes the totals', async () => {
      const foodId = await createFood(alice);
      const id = uuidV7();

      const first = await alice.put(
        `/api/nutrition/entries/${id}`,
        eatInput(foodId, 150),
      );
      const retry = await alice.put(
        `/api/nutrition/entries/${id}`,
        eatInput(foodId, 150),
      );

      expect(first.status).toBe(201);
      expect(retry.status).toBe(200);
      expect(jsonOf<Entry>(first)).toMatchObject({
        id,
        localDate: TODAY,
        meal: 'breakfast',
        name: 'Овсянка',
        foodId,
        amount: 150,
        unit: 'g',
        caloriesKcal: 525,
        proteinG: 18,
        fatG: 10.5,
        carbsG: 90,
      });
      expect((await dayOf(alice)).entries).toHaveLength(1);
      expect((await foods(alice))[0]?.useCount).toBe(1);
    });

    it('computes per piece and keeps a macro that is not known empty', async () => {
      const foodId = await createFood(alice, {
        name: 'Яйце',
        unit: 'pcs',
        caloriesKcal: 70,
        proteinG: 6,
        fatG: null,
        carbsG: null,
      });

      const response = await alice.put(
        `/api/nutrition/entries/${uuidV7()}`,
        eatInput(foodId, 3),
      );

      expect(jsonOf<Entry>(response)).toMatchObject({
        amount: 3,
        unit: 'pcs',
        caloriesKcal: 210,
        proteinG: 18,
        fatG: null,
        carbsG: null,
      });
    });

    it('scales an edited entry from its own values, not from the changed food', async () => {
      const foodId = await createFood(alice);
      const id = await eat(alice, foodId, 180);
      await alice
        .put(
          `/api/nutrition/foods/${foodId}`,
          oatmealInput({ caloriesKcal: 100, proteinG: 1 }),
        )
        .expect(200);

      const changed = await alice.put(
        `/api/nutrition/entries/${id}`,
        eatInput(foodId, 90, { localDate: YESTERDAY, meal: 'lunch' }),
      );

      expect(changed.status).toBe(200);
      expect(jsonOf<Entry>(changed)).toMatchObject({
        amount: 90,
        caloriesKcal: 315,
        proteinG: 10.8,
        meal: 'lunch',
        localDate: YESTERDAY,
      });
      expect((await dayOf(alice)).entries).toHaveLength(0);
      expect((await dayOf(alice, YESTERDAY)).entries[0]?.id).toBe(id);
    });

    it('keeps an entry editable after its food is deleted', async () => {
      const foodId = await createFood(alice);
      const id = await eat(alice, foodId, 100);
      await alice.delete(`/api/nutrition/foods/${foodId}`).expect(204);

      const changed = await alice.put(
        `/api/nutrition/entries/${id}`,
        eatInput(foodId, 200),
      );

      expect(changed.status).toBe(200);
      expect(jsonOf<Entry>(changed)).toMatchObject({
        foodId: null,
        caloriesKcal: 700,
      });
    });

    it('answers 404 when the id belongs to another user, and changes nothing', async () => {
      const foodId = await createFood(alice);
      const id = await eat(alice, foodId, 100);
      const bobFood = await createFood(bob);

      const response = await bob.put(
        `/api/nutrition/entries/${id}`,
        eatInput(bobFood, 1),
      );

      expect(response.status).toBe(404);
      expect(bodyOf(response).code).toBe('FOOD_ENTRY_NOT_FOUND');
      expect((await dayOf(alice)).entries[0]?.caloriesKcal).toBe(350);
      expect((await dayOf(bob)).entries).toHaveLength(0);
    });

    it('answers 404 for a new entry without a food, and for a food that is missing or belongs to another user', async () => {
      const foodId = await createFood(alice);
      const noFood = await alice.put(`/api/nutrition/entries/${uuidV7()}`, {
        localDate: TODAY,
        meal: 'lunch',
        amount: 100,
      });

      const foreign = await bob.put(
        `/api/nutrition/entries/${uuidV7()}`,
        eatInput(foodId, 100),
      );
      const missing = await alice.put(
        `/api/nutrition/entries/${uuidV7()}`,
        eatInput(uuidV7(), 100),
      );

      expect(noFood.status).toBe(404);
      expect(foreign.status).toBe(404);
      expect(bodyOf(foreign).code).toBe('FOOD_NOT_FOUND');
      expect(missing.status).toBe(404);
    });

    it('deletes an own entry and answers 404 for a missing or foreign one', async () => {
      const id = await eat(alice, await createFood(alice), 100);

      const foreign = await bob.delete(`/api/nutrition/entries/${id}`);
      const first = await alice.delete(`/api/nutrition/entries/${id}`);
      const second = await alice.delete(`/api/nutrition/entries/${id}`);

      expect(foreign.status).toBe(404);
      expect(first.status).toBe(204);
      expect(second.status).toBe(404);
    });

    it('rejects a zero amount, an unknown meal and a bad id', async () => {
      const foodId = await createFood(alice);
      const put = (id: string, body: object) =>
        alice.put(`/api/nutrition/entries/${id}`, body);

      const zero = await put(uuidV7(), eatInput(foodId, 0));
      const meal = await put(
        uuidV7(),
        eatInput(foodId, 100, { meal: 'brunch' }),
      );
      const id = await put('not-a-uuid', eatInput(foodId, 100));

      expect(zero.status).toBe(400);
      expect(meal.status).toBe(400);
      expect(id.status).toBe(400);
      expect(bodyOf(id).code).toBe('VALIDATION_FAILED');
    });

    it('rejects a portion over 10000 kcal', async () => {
      const foodId = await createFood(alice, { caloriesKcal: 5000 });

      const response = await alice.put(
        `/api/nutrition/entries/${uuidV7()}`,
        eatInput(foodId, 300),
      );

      expect(response.status).toBe(400);
      expect(bodyOf(response).code).toBe('FOOD_PORTION_TOO_LARGE');
    });

    it('rejects a day in the far future and a day before 2000', async () => {
      const foodId = await createFood(alice);

      const future = await alice.put(
        `/api/nutrition/entries/${uuidV7()}`,
        eatInput(foodId, 100, { localDate: shiftDate(TODAY, 5) }),
      );
      const old = await alice.put(
        `/api/nutrition/entries/${uuidV7()}`,
        eatInput(foodId, 100, { localDate: '1999-12-31' }),
      );

      expect(future.status).toBe(400);
      expect(bodyOf(future).code).toBe('DATE_OUT_OF_RANGE');
      expect(old.status).toBe(400);
    });

    it('allows 100 entries a day and refuses the 101st, but not an edit of one of them', async () => {
      const foodId = await createFood(alice);
      const ids = Array.from({ length: 100 }, () => uuidV7());
      for (const id of ids) {
        await alice
          .put(`/api/nutrition/entries/${id}`, eatInput(foodId, 100))
          .expect(201);
      }

      const extra = await alice.put(
        `/api/nutrition/entries/${uuidV7()}`,
        eatInput(foodId, 100),
      );
      const edit = await alice.put(
        `/api/nutrition/entries/${ids[0]}`,
        eatInput(foodId, 120),
      );
      const otherDay = await alice.put(
        `/api/nutrition/entries/${uuidV7()}`,
        eatInput(foodId, 100, { localDate: YESTERDAY }),
      );

      expect(extra.status).toBe(409);
      expect(bodyOf(extra).code).toBe('FOOD_ENTRY_LIMIT_REACHED');
      expect(edit.status).toBe(200);
      expect(otherDay.status).toBe(201);
    }, 60_000);
  });

  describe('day and calendar', () => {
    it('adds up the day and counts a missing macro as zero', async () => {
      const oatmeal = await createFood(alice);
      const coffee = await createFood(alice, {
        name: 'Кава з молоком',
        unit: 'serving',
        caloriesKcal: 60,
        proteinG: null,
        fatG: null,
        carbsG: null,
      });
      const chicken = await createFood(alice, {
        name: 'Курка',
        caloriesKcal: 300,
        proteinG: 40.5,
        fatG: null,
        carbsG: null,
      });
      await eat(alice, oatmeal, 100);
      await eat(alice, coffee, 1, { meal: 'snack' });
      await eat(alice, chicken, 100, { meal: 'lunch' });

      const day = await dayOf(alice);

      expect(day.totals).toEqual({
        caloriesKcal: 710,
        proteinG: 52.5,
        fatG: 7,
        carbsG: 60,
      });
      expect(day.entries.map((entry) => entry.name)).toEqual([
        'Овсянка',
        'Кава з молоком',
        'Курка',
      ]);
    });

    it('has no target and no remainder before the target exists', async () => {
      await eat(alice, await createFood(alice), 100);

      const day = await dayOf(alice);

      expect(day.target).toBeNull();
      expect(day.remaining).toBeNull();
    });

    it('shows the target of the day and what is left, negative when overeaten', async () => {
      await onboard(alice);
      await eat(alice, await createFood(alice), 100);

      const day = await dayOf(alice);

      expect(day.target).toEqual({
        caloriesKcal: 2210,
        proteinG: 136,
        fatG: 61,
        carbsG: 279,
      });
      expect(day.remaining).toEqual({
        caloriesKcal: 1860,
        proteinG: 124,
        fatG: 54,
        carbsG: 219,
      });

      const cake = await createFood(alice, {
        name: 'Торт',
        caloriesKcal: 2000,
      });
      await eat(alice, cake, 100, { meal: 'snack' });
      expect((await dayOf(alice)).remaining?.caloriesKcal).toBe(-140);
    });

    it('has no target for days before the first one', async () => {
      await onboard(alice);
      await eat(alice, await createFood(alice), 100, { localDate: YESTERDAY });

      const day = await dayOf(alice, YESTERDAY);

      expect(day.entries).toHaveLength(1);
      expect(day.target).toBeNull();
    });

    it('returns an empty day for a day without entries', async () => {
      const day = await dayOf(alice, shiftDate(TODAY, -10));

      expect(day).toEqual({
        date: shiftDate(TODAY, -10),
        entries: [],
        totals: { caloriesKcal: 0, proteinG: 0, fatG: 0, carbsG: 0 },
        target: null,
        remaining: null,
      });
    });

    it('lists only the days with entries and gives each its own target', async () => {
      const oatmeal = await createFood(alice);
      await eat(alice, oatmeal, 100, { localDate: YESTERDAY });
      await onboard(alice);
      await eat(alice, oatmeal, 100);
      const lunch = await createFood(alice, {
        name: 'Обід',
        caloriesKcal: 650,
      });
      await eat(alice, lunch, 100, { meal: 'lunch' });

      const response = await alice.get(
        `/api/nutrition/days?from=${shiftDate(TODAY, -5)}&to=${TODAY}`,
      );

      expect(response.status).toBe(200);
      expect(jsonOf<{ items: unknown[] }>(response).items).toEqual([
        {
          date: YESTERDAY,
          entryCount: 1,
          totals: { caloriesKcal: 350, proteinG: 12, fatG: 7, carbsG: 60 },
          target: null,
        },
        {
          date: TODAY,
          entryCount: 2,
          totals: { caloriesKcal: 1000, proteinG: 24, fatG: 14, carbsG: 120 },
          target: {
            caloriesKcal: 2210,
            proteinG: 136,
            fatG: 61,
            carbsG: 279,
          },
        },
      ]);
    });

    it('rejects a reversed range and a range longer than 62 days', async () => {
      const reversed = await alice.get(
        `/api/nutrition/days?from=${TODAY}&to=${YESTERDAY}`,
      );
      const long = await alice.get(
        `/api/nutrition/days?from=${shiftDate(TODAY, -62)}&to=${TODAY}`,
      );

      expect(reversed.status).toBe(400);
      expect(long.status).toBe(400);
    });

    it('does not show the entries of another user', async () => {
      await eat(alice, await createFood(alice), 100);

      expect((await dayOf(bob)).entries).toEqual([]);
      const range = await bob.get(
        `/api/nutrition/days?from=${YESTERDAY}&to=${TODAY}`,
      );
      expect(jsonOf<{ items: unknown[] }>(range).items).toEqual([]);
    });
  });

  describe('foods', () => {
    it('stores values given for another amount per 100 g', async () => {
      const id = uuidV7();
      const body = {
        name: 'Курка',
        unit: 'g',
        perAmount: 180,
        caloriesKcal: 300,
        proteinG: 30,
        note: 'Запекти 40 хв\nпри 200 °C',
      };

      const created = await alice.put(`/api/nutrition/foods/${id}`, body);
      const again = await alice.put(`/api/nutrition/foods/${id}`, body);

      expect(created.status).toBe(201);
      expect(again.status).toBe(200);
      expect(jsonOf<Food>(created)).toMatchObject({
        id,
        name: 'Курка',
        unit: 'g',
        base: {
          caloriesKcal: 166.67,
          proteinG: 16.67,
          fatG: null,
          carbsG: null,
        },
        note: 'Запекти 40 хв\nпри 200 °C',
        usualAmount: null,
        recentAmounts: [],
        useCount: 0,
      });
      const entry = await alice.put(
        `/api/nutrition/entries/${uuidV7()}`,
        eatInput(id, 180),
      );
      expect(jsonOf<Entry>(entry)).toMatchObject({
        caloriesKcal: 300,
        proteinG: 30,
      });
    });

    it('takes the base amount of the unit when no amount is given', async () => {
      const pcs = await alice.put(
        `/api/nutrition/foods/${uuidV7()}`,
        oatmealInput({ name: 'Яйце', unit: 'pcs', caloriesKcal: 70 }),
      );

      expect(jsonOf<Food>(pcs).base.caloriesKcal).toBe(70);
    });

    it('rejects values that are out of range per base amount, a long note and unknown fields', async () => {
      const big = await alice.put(
        `/api/nutrition/foods/${uuidV7()}`,
        oatmealInput({ perAmount: 1, caloriesKcal: 9000 }),
      );
      const note = await alice.put(
        `/api/nutrition/foods/${uuidV7()}`,
        oatmealInput({ note: 'я'.repeat(2001) }),
      );
      const extra = await alice.put(
        `/api/nutrition/foods/${uuidV7()}`,
        oatmealInput({ meal: 'lunch' }),
      );

      expect(big.status).toBe(400);
      expect(note.status).toBe(400);
      expect(extra.status).toBe(400);
    });

    it('answers 409 for a name that is taken in any spelling, but lets a food keep its own name', async () => {
      const id = await createFood(alice);

      const clash = await alice.put(
        `/api/nutrition/foods/${uuidV7()}`,
        oatmealInput({ name: '  овсянка ' }),
      );
      const rename = await alice.put(
        `/api/nutrition/foods/${id}`,
        oatmealInput({ name: 'ОВСЯНКА' }),
      );
      const bobs = await bob.put(
        `/api/nutrition/foods/${uuidV7()}`,
        oatmealInput(),
      );

      expect(clash.status).toBe(409);
      expect(bodyOf(clash).code).toBe('FOOD_NAME_TAKEN');
      expect(rename.status).toBe(200);
      expect(bobs.status).toBe(201);
    });

    it('does not change the entries that were made from a food when it is edited', async () => {
      const id = await createFood(alice);
      await eat(alice, id, 100);

      await alice
        .put(
          `/api/nutrition/foods/${id}`,
          oatmealInput({ name: 'Вівсянка', caloriesKcal: 100 }),
        )
        .expect(200);

      expect((await dayOf(alice)).entries[0]).toMatchObject({
        name: 'Овсянка',
        caloriesKcal: 350,
      });
    });

    it('returns one food and answers 404 for a foreign or missing one', async () => {
      const id = await createFood(alice, { note: 'Рецепт' });

      const own = await alice.get(`/api/nutrition/foods/${id}`);
      const foreign = await bob.get(`/api/nutrition/foods/${id}`);
      const foreignPut = await bob.put(
        `/api/nutrition/foods/${id}`,
        oatmealInput({ name: 'Чужа' }),
      );
      const missing = await alice.get(`/api/nutrition/foods/${uuidV7()}`);

      expect(jsonOf<Food>(own).note).toBe('Рецепт');
      expect(foreign.status).toBe(404);
      expect(foreignPut.status).toBe(404);
      expect(bodyOf(missing).code).toBe('FOOD_NOT_FOUND');
    });

    it('counts a new entry as a use, but not a repeat or an edit', async () => {
      const id = await createFood(alice);
      const entryId = await eat(alice, id, 100);
      await alice
        .put(`/api/nutrition/entries/${entryId}`, eatInput(id, 100))
        .expect(200);
      await alice
        .put(`/api/nutrition/entries/${entryId}`, eatInput(id, 120))
        .expect(200);
      expect((await foods(alice))[0]?.useCount).toBe(1);

      await eat(alice, id, 100);

      expect((await foods(alice))[0]?.useCount).toBe(2);
    });

    it('keeps the usual portion at the median of the last five amounts', async () => {
      const id = await createFood(alice);
      const first = await eat(alice, id, 180);
      expect((await foods(alice))[0]).toMatchObject({
        usualAmount: 180,
        recentAmounts: [180],
      });

      await eat(alice, id, 140);
      expect((await foods(alice))[0]?.usualAmount).toBe(140);

      await eat(alice, id, 250);
      expect((await foods(alice))[0]).toMatchObject({
        usualAmount: 180,
        recentAmounts: [250, 140, 180],
      });

      await eat(alice, id, 180);
      await eat(alice, id, 180);
      await eat(alice, id, 180);
      expect((await foods(alice))[0]).toMatchObject({
        usualAmount: 180,
        recentAmounts: [180, 180, 180, 250, 140],
      });
      await alice.delete(`/api/nutrition/entries/${first}`);
    });

    it('recomputes the usual portion when an entry is edited or deleted', async () => {
      const id = await createFood(alice);
      await eat(alice, id, 100);
      await eat(alice, id, 100);
      const third = await eat(alice, id, 100);
      expect((await foods(alice))[0]?.usualAmount).toBe(100);

      await alice
        .put(`/api/nutrition/entries/${third}`, eatInput(id, 300))
        .expect(200);
      expect((await foods(alice))[0]).toMatchObject({
        usualAmount: 100,
        recentAmounts: [300, 100, 100],
      });

      await alice.delete(`/api/nutrition/entries/${third}`).expect(204);
      expect((await foods(alice))[0]).toMatchObject({
        usualAmount: 100,
        recentAmounts: [100, 100],
      });
    });

    it('forgets the amounts in the old unit when the unit of the food changes', async () => {
      const id = await createFood(alice);
      await eat(alice, id, 180);

      const changed = await alice.put(
        `/api/nutrition/foods/${id}`,
        oatmealInput({ unit: 'ml' }),
      );

      expect(jsonOf<Food>(changed)).toMatchObject({
        unit: 'ml',
        usualAmount: null,
        recentAmounts: [],
      });
      await eat(alice, id, 250);
      expect((await foods(alice))[0]).toMatchObject({
        usualAmount: 250,
        recentAmounts: [250],
      });
    });

    it('puts names that start with the query first, then the most used', async () => {
      const names = ['Гречка з овсянкою', 'Овсянка', 'Овсяне печиво'];
      const ids: string[] = [];
      for (const name of names) {
        ids.push(await createFood(alice, { name }));
      }
      for (const id of ids) {
        await eat(alice, id, 100);
      }
      await eat(alice, ids[2] ?? '', 100);

      const found = await foods(alice, 'овс');

      expect(found.map((item) => item.name)).toEqual([
        'Овсяне печиво',
        'Овсянка',
        'Гречка з овсянкою',
      ]);
    });

    it('lists the most recently used first when the query is empty', async () => {
      const ids: string[] = [];
      for (const name of ['Перша', 'Друга', 'Третя']) {
        ids.push(await createFood(alice, { name }));
      }
      await eat(alice, ids[0] ?? '', 100);

      const found = await foods(alice);

      expect(found.map((item) => item.name)).toEqual([
        'Перша',
        'Третя',
        'Друга',
      ]);
    });

    it('treats % and _ in the query as plain characters', async () => {
      await createFood(alice);
      await createFood(alice, { name: 'Йогурт 2% жиру' });

      expect(await foods(alice, '%')).toHaveLength(1);
      expect(await foods(alice, '_')).toHaveLength(0);
    });

    it('respects the limit', async () => {
      for (let n = 1; n <= 5; n += 1) {
        await createFood(alice, { name: `Страва ${n}` });
      }

      const response = await alice.get('/api/nutrition/foods?q=страва&limit=2');

      expect(jsonOf<{ items: unknown[] }>(response).items).toHaveLength(2);
      expect((await alice.get('/api/nutrition/foods?limit=21')).status).toBe(
        400,
      );
    });

    it('keeps the foods of each user separate', async () => {
      await createFood(alice);
      await createFood(bob, { caloriesKcal: 100 });

      expect((await foods(alice, 'овс'))[0]?.base.caloriesKcal).toBe(350);
      expect((await foods(bob, 'овс'))[0]?.base.caloriesKcal).toBe(100);
    });

    it('deletes a food and leaves the diary alone', async () => {
      const id = await createFood(alice);
      const entryId = await eat(alice, id, 100);

      const foreign = await bob.delete(`/api/nutrition/foods/${id}`);
      const removed = await alice.delete(`/api/nutrition/foods/${id}`);
      const again = await alice.delete(`/api/nutrition/foods/${id}`);

      expect(foreign.status).toBe(404);
      expect(removed.status).toBe(204);
      expect(again.status).toBe(404);
      expect(await foods(alice)).toEqual([]);
      const [entry] = (await dayOf(alice)).entries;
      expect(entry).toMatchObject({
        id: entryId,
        foodId: null,
        name: 'Овсянка',
      });
      const links = await harness.admin.query<{ linked: number }>(
        `select count(*)::int as linked from nutrition.food_entries
         where user_food_id is not null`,
      );
      expect(firstRow(links).linked).toBe(0);
    });
  });
});
