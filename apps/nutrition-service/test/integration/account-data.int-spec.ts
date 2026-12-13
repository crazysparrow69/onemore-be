import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { utcDateOf } from '../../src/common/dates';
import { uuidV7 } from '../../src/common/uuid-v7';
import { fakeIdToken } from '../support/fake-id-token-verifier';
import {
  callerOf,
  SERVICE_AUDIENCE,
  SERVICE_CALLER,
  startApp,
  type Caller,
  type TestApp,
} from '../support/nutrition-app';
import { catalogIdOf, seedCatalog } from '../support/catalog';
import { firstRow } from '../support/rows';

const TODAY = utcDateOf(new Date());
const YEAR = Number(TODAY.slice(0, 4));

const TABLES = [
  'body_profiles',
  'goals',
  'weight_entries',
  'target_snapshots',
  'food_entries',
  'user_foods',
  'user_catalog_food_usage',
] as const;

describe('removing the data of a user (real Postgres)', () => {
  let harness: TestApp;
  let alice: Caller;
  let bob: Caller;

  beforeAll(async () => {
    harness = await startApp();
    await seedCatalog(harness);
    alice = callerOf(harness.app, await harness.tokenOf('alice'));
    bob = callerOf(harness.app, await harness.tokenOf('bob'));
  });

  afterAll(async () => {
    await harness?.stop();
  });

  beforeEach(async () => {
    await harness.admin.query(
      `truncate nutrition.food_entries, nutrition.user_foods,
         nutrition.user_catalog_food_usage,
         nutrition.target_snapshots, nutrition.goals,
         nutrition.weight_entries, nutrition.body_profiles cascade`,
    );
  });

  async function fill(caller: Caller): Promise<void> {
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
    const foodId = uuidV7();
    await caller
      .put(`/api/nutrition/foods/${foodId}`, {
        name: 'Oatmeal',
        unit: 'g',
        caloriesKcal: 350,
        proteinG: 12,
        fatG: 7,
        carbsG: 60,
      })
      .expect(201);
    await caller
      .put(`/api/nutrition/entries/${uuidV7()}`, {
        localDate: TODAY,
        meal: 'breakfast',
        foodId,
        amount: 150,
      })
      .expect(201);
    await caller
      .put(`/api/nutrition/entries/${uuidV7()}`, {
        localDate: TODAY,
        meal: 'lunch',
        catalogFoodId: await catalogIdOf(harness, '173944'),
        amount: 1,
      })
      .expect(201);
  }

  async function countsOf(userId: string): Promise<Record<string, number>> {
    const counts: Record<string, number> = {};
    for (const table of TABLES) {
      const result = await harness.admin.query<{ total: number }>(
        `select count(*)::int as total from nutrition.${table} where user_id = $1`,
        [userId],
      );
      counts[table] = firstRow(result).total;
    }
    return counts;
  }

  function removeAs(userId: string, token?: string): request.Test {
    const call = request(harness.app.getHttpServer()).delete(
      `/internal/users/${userId}`,
    );
    return token === undefined
      ? call
      : call.set('Authorization', `Bearer ${token}`);
  }

  const serviceToken = (): string =>
    fakeIdToken({ email: SERVICE_CALLER, audience: SERVICE_AUDIENCE });

  it('has data in every table to remove', async () => {
    await fill(alice);

    const counts = await countsOf('alice');

    for (const table of TABLES) {
      expect(counts[table], table).toBeGreaterThan(0);
    }
  });

  it('removes every row of the user and keeps the rows of others', async () => {
    await fill(alice);
    await fill(bob);
    const bobBefore = await countsOf('bob');

    await removeAs('alice', serviceToken()).expect(204);

    const aliceAfter = await countsOf('alice');
    for (const table of TABLES) {
      expect(aliceAfter[table], table).toBe(0);
    }
    expect(await countsOf('bob')).toEqual(bobBefore);
  });

  it('answers 204 again when there is nothing left', async () => {
    await fill(alice);
    await removeAs('alice', serviceToken()).expect(204);

    await removeAs('alice', serviceToken()).expect(204);
    await removeAs('nobody', serviceToken()).expect(204);
  });

  it('lets the removed user start from scratch', async () => {
    await fill(alice);
    await removeAs('alice', serviceToken()).expect(204);

    await fill(alice);

    expect((await countsOf('alice')).food_entries).toBe(2);
  });

  it('rejects a call without an ID token', async () => {
    await fill(alice);

    await removeAs('alice').expect(401);

    expect((await countsOf('alice')).food_entries).toBe(2);
  });

  it('rejects the user token of the owner', async () => {
    await fill(alice);
    const userToken = await harness.tokenOf('alice');

    await removeAs('alice', userToken).expect(403);

    expect((await countsOf('alice')).food_entries).toBe(2);
  });

  it('rejects a service outside the allow-list', async () => {
    await fill(alice);
    const stranger = fakeIdToken({
      email: 'stranger@example.test',
      audience: SERVICE_AUDIENCE,
    });

    await removeAs('alice', stranger).expect(403);

    expect((await countsOf('alice')).food_entries).toBe(2);
  });

  it('is not served under the public /api prefix', async () => {
    await request(harness.app.getHttpServer())
      .delete('/api/internal/users/alice')
      .set('Authorization', `Bearer ${serviceToken()}`)
      .expect(404);
  });
});
