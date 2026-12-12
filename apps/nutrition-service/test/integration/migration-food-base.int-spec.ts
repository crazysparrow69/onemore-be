import {
  cpSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runMigrations } from '../../src/db/migrator';
import { NUTRITION_URL, startPostgres } from '../support/nutrition-app';

const migrationsFolder = join(process.cwd(), 'src', 'db', 'migrations');
const USER = 'user-a';

type FoodRow = {
  name: string;
  unit: string;
  base_calories_kcal: number;
  base_protein_g: number | null;
  recent_amounts: number[];
  usual_amount: number | null;
  use_count: number;
};

function copyOfFirstMigrations(count: number): string {
  const folder = mkdtempSync(join(tmpdir(), 'migrations-'));
  mkdirSync(join(folder, 'meta'));
  const journal = JSON.parse(
    readFileSync(join(migrationsFolder, 'meta', '_journal.json'), 'utf8'),
  ) as { entries: { tag: string }[] };
  journal.entries = journal.entries.slice(0, count);
  writeFileSync(join(folder, 'meta', '_journal.json'), JSON.stringify(journal));
  for (const entry of journal.entries) {
    cpSync(
      join(migrationsFolder, `${entry.tag}.sql`),
      join(folder, `${entry.tag}.sql`),
    );
  }
  return folder;
}

describe('migration 0002: foods per base unit (real Postgres)', () => {
  let container: StartedPostgreSqlContainer;
  let url: string;
  let service: Pool;

  beforeAll(async () => {
    container = await startPostgres({ withCore: false });
    url = NUTRITION_URL(container);
    service = new Pool({ connectionString: url });
    await runMigrations(url, copyOfFirstMigrations(2));

    await service.query(
      `insert into nutrition.user_foods
         (id, user_id, name, name_key, amount, unit, calories_kcal, protein_g, use_count, last_used_at)
       values
         ('00000000-0000-4000-8000-000000000001', $1, 'Курка', 'курка', 180, 'g', 300, 30, 3, now()),
         ('00000000-0000-4000-8000-000000000002', $1, 'Яйця', 'яйця', 4, 'pcs', 280, 24, 2, now()),
         ('00000000-0000-4000-8000-000000000003', $1, 'Кава', 'кава', null, null, 60, null, 1, now()),
         ('00000000-0000-4000-8000-000000000004', $1, 'Сік', 'сік', 250, 'ml', 110, 1, 1, now()),
         ('00000000-0000-4000-8000-000000000005', $1, 'Олія', 'олія', 0.5, 'g', 9000, 10, 1, now())`,
      [USER],
    );
    const entries = [
      ['1', 'g', 180, 300, 'курка', 1],
      ['1', 'g', 140, 233, 'курка', 2],
      ['1', 'g', 250, 417, 'курка', 3],
      ['2', 'pcs', 4, 280, 'яйця', 4],
      ['3', null, null, 60, 'кава', 5],
    ] as const;
    for (const [food, unit, amount, kcal, name, minutes] of entries) {
      await service.query(
        `insert into nutrition.food_entries
           (id, user_id, local_date, meal, name, amount, unit, calories_kcal, source, user_food_id, created_at)
         values (gen_random_uuid(), $1, '2026-11-01', 'lunch', $2, $3, $4, $5, 'manual',
           ('00000000-0000-4000-8000-00000000000' || $6::text)::uuid, now() - make_interval(mins => 10 - $7::int))`,
        [USER, name, amount, unit, kcal, food, minutes],
      );
    }
    await runMigrations(url, migrationsFolder);
  }, 180_000);

  afterAll(async () => {
    await service?.end();
    await container?.stop();
  });

  async function foodOf(name: string): Promise<FoodRow> {
    const result = await service.query<FoodRow>(
      `select name, unit, base_calories_kcal::float8, base_protein_g::float8,
              recent_amounts, usual_amount::float8, use_count
       from nutrition.user_foods where name = $1`,
      [name],
    );
    const [row] = result.rows;
    if (!row) {
      throw new Error(`No food ${name}`);
    }
    return row;
  }

  it('converts a food given for 180 g to 100 g', async () => {
    expect(await foodOf('Курка')).toMatchObject({
      unit: 'g',
      base_calories_kcal: 166.67,
      base_protein_g: 16.67,
      use_count: 3,
    });
  });

  it('converts a food given for 4 pieces to one piece', async () => {
    expect(await foodOf('Яйця')).toMatchObject({
      unit: 'pcs',
      base_calories_kcal: 70,
      base_protein_g: 6,
    });
  });

  it('turns a food without an amount into one serving as it was', async () => {
    expect(await foodOf('Кава')).toMatchObject({
      unit: 'serving',
      base_calories_kcal: 60,
      base_protein_g: null,
    });
  });

  it('keeps the numbers inside the limits for tiny amounts', async () => {
    expect(await foodOf('Олія')).toMatchObject({
      base_calories_kcal: 10000,
      base_protein_g: 1000,
    });
  });

  it('gives an entry without an amount one serving and keeps its totals', async () => {
    const result = await service.query<{
      amount: number;
      unit: string;
      calories_kcal: number;
    }>(
      `select amount::float8, unit, calories_kcal from nutrition.food_entries where name = 'кава'`,
    );
    expect(result.rows).toEqual([
      { amount: 1, unit: 'serving', calories_kcal: 60 },
    ]);
  });

  it('fills the recent amounts and the usual portion from the old entries', async () => {
    expect(await foodOf('Курка')).toMatchObject({
      recent_amounts: [250, 140, 180],
      usual_amount: 180,
    });
    expect(await foodOf('Яйця')).toMatchObject({
      recent_amounts: [4],
      usual_amount: 4,
    });
    expect(await foodOf('Кава')).toMatchObject({
      recent_amounts: [1],
      usual_amount: 1,
    });
    expect(await foodOf('Сік')).toMatchObject({
      recent_amounts: [],
      usual_amount: null,
    });
  });
});
