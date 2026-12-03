import { join } from 'node:path';
import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from '@testcontainers/postgresql';
import { Pool } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { runMigrations } from '../../src/db/migrator';
import { firstRow } from '../support/rows';

const repoRoot = join(process.cwd(), '..', '..');
const migrationsFolder = join(process.cwd(), 'src', 'db', 'migrations');

describe('core schema, role and migrations (real Postgres)', () => {
  let container: StartedPostgreSqlContainer;
  let coreUrl: string;
  let admin: Pool;
  let core: Pool;

  beforeAll(async () => {
    // Same init as local docker compose and Neon: infra/db/core.sql creates
    // the role core_svc and the schema core.
    container = await new PostgreSqlContainer('postgres:18-alpine')
      .withUsername('onemore')
      .withPassword('onemore')
      .withDatabase('onemore')
      .withCopyFilesToContainer([
        {
          source: join(repoRoot, 'infra/db/core.sql'),
          target: '/infra/db/core.sql',
        },
        {
          source: join(repoRoot, 'infra/local/postgres-init/01-core.sh'),
          target: '/docker-entrypoint-initdb.d/01-core.sh',
          mode: 0o755,
        },
      ])
      .start();

    const host = container.getHost();
    const port = container.getPort();
    coreUrl = `postgresql://core_svc:core_svc_local@${host}:${port}/onemore`;
    admin = new Pool({ connectionString: container.getConnectionUri() });
    core = new Pool({ connectionString: coreUrl });
  });

  async function appliedMigrations(): Promise<number> {
    const journal = await core.query<{ n: number }>(
      'select count(*)::int as n from core.__drizzle_migrations',
    );
    return firstRow(journal).n;
  }

  afterAll(async () => {
    await core?.end();
    await admin?.end();
    await container?.stop();
  });

  it('applies migrations as core_svc; two deploys at once are safe', async () => {
    await Promise.all([
      runMigrations(coreUrl, migrationsFolder),
      runMigrations(coreUrl, migrationsFolder),
    ]);

    expect(await appliedMigrations()).toBe(15);
  });

  it('is idempotent: running again changes nothing', async () => {
    await runMigrations(coreUrl, migrationsFolder);

    expect(await appliedMigrations()).toBe(15);
  });

  it('drops the unused core.accounts table', async () => {
    const result = await core.query(
      `select count(*)::int as n from information_schema.tables
       where table_schema = 'core' and table_name = 'accounts'`,
    );
    expect(result.rows).toEqual([{ n: 0 }]);
  });

  it('creates core.mail_locales that accepts only supported languages', async () => {
    const columns = await core.query(
      `select column_name, is_nullable from information_schema.columns
       where table_schema = 'core' and table_name = 'mail_locales'
       order by column_name`,
    );
    expect(columns.rows).toEqual([
      { column_name: 'email', is_nullable: 'NO' },
      { column_name: 'language', is_nullable: 'NO' },
      { column_name: 'updated_at', is_nullable: 'NO' },
    ]);
    await core.query(
      `insert into core.mail_locales (email, language) values ('a@example.com', 'uk')`,
    );
    await expect(
      core.query(
        `insert into core.mail_locales (email, language) values ('b@example.com', 'ru')`,
      ),
    ).rejects.toThrow(/mail_locales_language_check/);
    await core.query(`delete from core.mail_locales`);
  });

  it('creates core.account_deletion_codes without a link to users and with sane limits', async () => {
    const columns = await core.query(
      `select column_name, is_nullable from information_schema.columns
       where table_schema = 'core' and table_name = 'account_deletion_codes'
       order by column_name`,
    );
    expect(columns.rows).toEqual([
      { column_name: 'attempts', is_nullable: 'NO' },
      { column_name: 'code_hash', is_nullable: 'NO' },
      { column_name: 'expires_at', is_nullable: 'NO' },
      { column_name: 'sent_at', is_nullable: 'NO' },
      { column_name: 'user_id', is_nullable: 'NO' },
    ]);
    await core.query(
      `insert into core.account_deletion_codes (user_id, code_hash, expires_at)
       values ('nobody', 'hash', now() + interval '15 minutes')`,
    );
    await expect(
      core.query(
        `insert into core.account_deletion_codes (user_id, code_hash, attempts, expires_at)
         values ('negative', 'hash', -1, now() + interval '15 minutes')`,
      ),
    ).rejects.toThrow(/account_deletion_codes_attempts_check/);
    await expect(
      core.query(
        `insert into core.account_deletion_codes (user_id, code_hash, expires_at)
         values ('backwards', 'hash', now() - interval '1 minute')`,
      ),
    ).rejects.toThrow(/account_deletion_codes_expiry_check/);
    await core.query(`delete from core.account_deletion_codes`);
  });

  it('creates core.users with the expected columns', async () => {
    const result = await core.query(
      `select column_name, is_nullable, column_default
       from information_schema.columns
       where table_schema = 'core' and table_name = 'users'
       order by column_name`,
    );
    expect(result.rows).toEqual([
      { column_name: 'avatar_id', is_nullable: 'YES', column_default: null },
      { column_name: 'bio', is_nullable: 'YES', column_default: null },
      {
        column_name: 'block_reason',
        is_nullable: 'YES',
        column_default: null,
      },
      { column_name: 'blocked_at', is_nullable: 'YES', column_default: null },
      { column_name: 'blocked_by', is_nullable: 'YES', column_default: null },
      { column_name: 'created_at', is_nullable: 'NO', column_default: 'now()' },
      { column_name: 'email', is_nullable: 'NO', column_default: null },
      { column_name: 'id', is_nullable: 'NO', column_default: null },
      { column_name: 'language', is_nullable: 'NO', column_default: null },
      { column_name: 'name', is_nullable: 'YES', column_default: null },
      { column_name: 'nickname', is_nullable: 'YES', column_default: null },
      { column_name: 'onboarded_at', is_nullable: 'YES', column_default: null },
      {
        column_name: 'profile_visibility',
        is_nullable: 'NO',
        column_default: "'public'::text",
      },
      {
        column_name: 'role',
        is_nullable: 'NO',
        column_default: "'user'::text",
      },
      { column_name: 'time_zone', is_nullable: 'NO', column_default: null },
      {
        column_name: 'units',
        is_nullable: 'NO',
        column_default: "'kg'::text",
      },
      { column_name: 'updated_at', is_nullable: 'NO', column_default: 'now()' },
      {
        column_name: 'workouts_visibility',
        is_nullable: 'NO',
        column_default: "'followers'::text",
      },
    ]);
  });

  it('users defaults role to user, rejects other roles, and keeps email unique', async () => {
    await core.query(
      `insert into core.users (id, email, language, time_zone)
       values ('user-a', 'a@example.com', 'en', 'Europe/Kyiv')`,
    );
    const inserted = await core.query<{ role: string }>(
      `select role from core.users where id = 'user-a'`,
    );
    expect(firstRow(inserted)?.role).toBe('user');

    await expect(
      core.query(
        `insert into core.users (id, email, role, language, time_zone)
         values ('user-b', 'b@example.com', 'owner', 'en', 'Europe/Kyiv')`,
      ),
    ).rejects.toThrow(/users_role_check/);

    await expect(
      core.query(
        `insert into core.users (id, email, language, time_zone)
         values ('user-c', 'a@example.com', 'en', 'Europe/Kyiv')`,
      ),
    ).rejects.toThrow(/users_email_unique/);
  });

  it('users defaults units to kg and rejects other units', async () => {
    await core.query(
      `insert into core.users (id, email, language, time_zone)
       values ('user-u1', 'u1@example.com', 'en', 'Europe/Kyiv')`,
    );
    const inserted = await core.query<{ units: string }>(
      `select units from core.users where id = 'user-u1'`,
    );
    expect(firstRow(inserted)?.units).toBe('kg');

    await expect(
      core.query(
        `insert into core.users (id, email, units, language, time_zone)
         values ('user-u2', 'u2@example.com', 'stone', 'en', 'Europe/Kyiv')`,
      ),
    ).rejects.toThrow(/users_units_check/);
  });

  it('users keep nicknames unique and allow many without one', async () => {
    await core.query(
      `insert into core.users (id, email, nickname, language, time_zone)
       values ('user-n1', 'n1@example.com', 'ada', 'en', 'Europe/Kyiv')`,
    );
    await expect(
      core.query(
        `insert into core.users (id, email, nickname, language, time_zone)
         values ('user-n2', 'n2@example.com', 'ada', 'en', 'Europe/Kyiv')`,
      ),
    ).rejects.toThrow(/users_nickname_unique/);

    await core.query(
      `insert into core.users (id, email, language, time_zone)
       values ('user-n3', 'n3@example.com', 'en', 'Europe/Kyiv'),
              ('user-n4', 'n4@example.com', 'en', 'Europe/Kyiv')`,
    );
  });

  it('exercises enforce source, owner, muscles and slugs', async () => {
    const insert = (columns: string, values: string) =>
      core.query(
        `insert into core.exercises (id, ${columns}) values (gen_random_uuid(), ${values})`,
      );
    const system = `source, source_id, visibility, type, primary_muscles, secondary_muscles, equipment`;

    await insert(
      system,
      `'free-exercise-db', 'Ok', 'public', 'weight_reps', array['chest'], array['triceps'], 'barbell'`,
    );

    await expect(
      insert(
        system,
        `'free-exercise-db', 'Ok', 'public', 'weight_reps', array['chest'], array[]::text[], 'barbell'`,
      ),
    ).rejects.toThrow(/exercises_source_source_id_unique/);
    await expect(
      insert(
        system,
        `'free-exercise-db', 'Wing', 'public', 'weight_reps', array['wings'], array[]::text[], 'none'`,
      ),
    ).rejects.toThrow(/exercises_primary_muscles_check/);
    await expect(
      insert(
        system,
        `'free-exercise-db', 'Empty', 'public', 'weight_reps', array[]::text[], array[]::text[], 'none'`,
      ),
    ).rejects.toThrow(/exercises_primary_muscles_check/);
    await expect(
      insert(
        system,
        `'free-exercise-db', 'Overlap', 'public', 'weight_reps', array['chest'], array['chest'], 'none'`,
      ),
    ).rejects.toThrow(/exercises_secondary_muscles_check/);
    await expect(
      insert(
        system,
        `'free-exercise-db', 'CardioSecondary', 'public', 'duration', array['chest'], array['cardio'], 'none'`,
      ),
    ).rejects.toThrow(/exercises_secondary_muscles_check/);
    await expect(
      insert(
        system,
        `'free-exercise-db', 'Rocket', 'public', 'weight_reps', array['chest'], array[]::text[], 'rocket'`,
      ),
    ).rejects.toThrow(/exercises_equipment_check/);
    await expect(
      insert(
        system,
        `'free-exercise-db', 'Swim', 'public', 'swimming', array['chest'], array[]::text[], 'none'`,
      ),
    ).rejects.toThrow(/exercises_type_check/);
    await expect(
      insert(
        system,
        `'free-exercise-db', 'Hidden', 'private', 'weight_reps', array['chest'], array[]::text[], 'none'`,
      ),
    ).rejects.toThrow(/exercises_owner_check/);

    await core.query(
      `insert into core.users (id, email, language, time_zone)
       values ('user-e1', 'e1@example.com', 'en', 'Europe/Kyiv')`,
    );
    await insert(
      `owner_id, ${system}`,
      `'user-e1', 'user', null, 'private', 'duration', array['other'], array[]::text[], 'none'`,
    );
    await expect(
      insert(
        `owner_id, ${system}`,
        `'user-e1', 'free-exercise-db', 'Mine', 'private', 'duration', array['other'], array[]::text[], 'none'`,
      ),
    ).rejects.toThrow(/exercises_owner_check/);
  });

  it('exercise translations accept only known locales and go with the exercise', async () => {
    const created = await core.query<{ id: string }>(
      `insert into core.exercises (id, source, source_id, visibility, type, primary_muscles)
       values (gen_random_uuid(), 'onemore', 'Burpee', 'public', 'bodyweight_reps', array['full_body'])
       returning id`,
    );
    const id = firstRow(created).id;

    await core.query(
      `insert into core.exercise_translations (exercise_id, locale, name)
       values ($1, 'en', 'Burpee'), ($1, 'uk', 'Берпі')`,
      [id],
    );
    await expect(
      core.query(
        `insert into core.exercise_translations (exercise_id, locale, name)
         values ($1, 'de', 'Burpee')`,
        [id],
      ),
    ).rejects.toThrow(/exercise_translations_locale_check/);

    await core.query('delete from core.exercises where id = $1', [id]);
    const left = await core.query<{ n: number }>(
      'select count(*)::int as n from core.exercise_translations where exercise_id = $1',
      [id],
    );
    expect(firstRow(left).n).toBe(0);
  });

  describe('programs (templates)', () => {
    const OWNER = 'user-tpl';
    const TEMPLATE = '0198b2c0-0000-7000-8000-0000000000a1';
    const TEMPLATE_EXERCISE = '0198b2c0-0000-7000-8000-0000000000a2';
    let weightExercise: string;
    let plankExercise: string;

    async function exercise(type: string, sourceId: string): Promise<string> {
      const created = await core.query<{ id: string }>(
        `insert into core.exercises (id, source, source_id, visibility, type, primary_muscles)
         values (gen_random_uuid(), 'onemore', $1, 'public', $2, array['chest'])
         returning id`,
        [sourceId, type],
      );
      return firstRow(created).id;
    }

    async function exerciseRow(
      id: string,
      exerciseId: string,
      type: string,
      position = 0,
    ): Promise<void> {
      await core.query(
        `insert into core.template_exercises (id, template_id, exercise_id, exercise_type, position)
         values ($1, $2, $3, $4, $5)`,
        [id, TEMPLATE, exerciseId, type, position],
      );
    }

    beforeAll(async () => {
      await core.query(
        `insert into core.users (id, email, language, time_zone)
         values ($1, 'tpl@example.com', 'en', 'Europe/Kyiv')`,
        [OWNER],
      );
      weightExercise = await exercise('weight_reps', 'tpl-bench');
      plankExercise = await exercise('duration', 'tpl-plank');
    });

    beforeEach(async () => {
      await core.query('delete from core.templates');
      await core.query(
        `insert into core.templates (id, owner_id, name) values ($1, $2, 'Push')`,
        [TEMPLATE, OWNER],
      );
    });

    it('defaults visibility to private and rejects unknown values', async () => {
      const row = await core.query<{ visibility: string }>(
        'select visibility from core.templates where id = $1',
        [TEMPLATE],
      );
      expect(firstRow(row)?.visibility).toBe('private');

      await expect(
        core.query(
          `insert into core.templates (id, owner_id, name, visibility)
           values (gen_random_uuid(), $1, 'x', 'secret')`,
          [OWNER],
        ),
      ).rejects.toThrow(/templates_visibility_check/);
    });

    it('keeps positions unique inside a program', async () => {
      await exerciseRow(TEMPLATE_EXERCISE, weightExercise, 'weight_reps', 0);

      await expect(
        core.query(
          `insert into core.template_exercises (id, template_id, exercise_id, exercise_type, position)
           values (gen_random_uuid(), $1, $2, 'weight_reps', 0)`,
          [TEMPLATE, weightExercise],
        ),
      ).rejects.toThrow(/template_exercises_template_position_unique/);
    });

    it('does not accept an exercise type that differs from the exercise', async () => {
      await expect(
        exerciseRow(TEMPLATE_EXERCISE, weightExercise, 'duration'),
      ).rejects.toThrow(/template_exercises_exercise_fk/);
    });

    it('stops the type of an exercise from changing once a program uses it', async () => {
      await exerciseRow(TEMPLATE_EXERCISE, weightExercise, 'weight_reps');

      await expect(
        core.query(
          `update core.exercises set type = 'duration' where id = $1`,
          [weightExercise],
        ),
      ).rejects.toThrow(/template_exercises_exercise_fk/);
    });

    it('allows target sets without values but not values the type does not use', async () => {
      await exerciseRow(TEMPLATE_EXERCISE, weightExercise, 'weight_reps');
      await core.query(
        `insert into core.template_sets (id, template_exercise_id, exercise_type, position)
         values (gen_random_uuid(), $1, 'weight_reps', 0)`,
        [TEMPLATE_EXERCISE],
      );
      await core.query(
        `insert into core.template_sets (id, template_exercise_id, exercise_type, position, weight_kg, reps)
         values (gen_random_uuid(), $1, 'weight_reps', 1, 80, 12)`,
        [TEMPLATE_EXERCISE],
      );

      await expect(
        core.query(
          `insert into core.template_sets (id, template_exercise_id, exercise_type, position, duration_s)
           values (gen_random_uuid(), $1, 'weight_reps', 2, 60)`,
          [TEMPLATE_EXERCISE],
        ),
      ).rejects.toThrow(/template_sets_shape_check/);
    });

    it('checks the set shape of a duration exercise', async () => {
      const id = '0198b2c0-0000-7000-8000-0000000000a3';
      await exerciseRow(id, plankExercise, 'duration');

      await core.query(
        `insert into core.template_sets (id, template_exercise_id, exercise_type, position, duration_s)
         values (gen_random_uuid(), $1, 'duration', 0, 60)`,
        [id],
      );
      await expect(
        core.query(
          `insert into core.template_sets (id, template_exercise_id, exercise_type, position, reps)
           values (gen_random_uuid(), $1, 'duration', 1, 5)`,
          [id],
        ),
      ).rejects.toThrow(/template_sets_shape_check/);
    });

    it('rejects a set whose type differs from its exercise row', async () => {
      await exerciseRow(TEMPLATE_EXERCISE, weightExercise, 'weight_reps');

      await expect(
        core.query(
          `insert into core.template_sets (id, template_exercise_id, exercise_type, position)
           values (gen_random_uuid(), $1, 'duration', 0)`,
          [TEMPLATE_EXERCISE],
        ),
      ).rejects.toThrow(/template_sets_template_exercise_fk/);
    });

    it('deletes exercises and sets together with the program', async () => {
      await exerciseRow(TEMPLATE_EXERCISE, weightExercise, 'weight_reps');
      await core.query(
        `insert into core.template_sets (id, template_exercise_id, exercise_type, position)
         values (gen_random_uuid(), $1, 'weight_reps', 0)`,
        [TEMPLATE_EXERCISE],
      );

      await core.query('delete from core.templates where id = $1', [TEMPLATE]);

      const left = await core.query<{ exercises: number; sets: number }>(
        `select (select count(*) from core.template_exercises)::int as exercises,
                (select count(*) from core.template_sets)::int as sets`,
      );
      expect(firstRow(left)).toEqual({ exercises: 0, sets: 0 });
    });

    it('keeps the workout when its program is deleted and clears the link', async () => {
      const workout = '0198b2c0-0000-7000-8000-0000000000a4';
      await core.query(
        `insert into core.workout_sessions
           (id, owner_id, template_id, name, started_at, ended_at, local_date, time_zone)
         values ($1, $2, $3, 'Push', now(), now(), current_date, 'Europe/Kyiv')`,
        [workout, OWNER, TEMPLATE],
      );

      await core.query('delete from core.templates where id = $1', [TEMPLATE]);

      const row = await core.query<{ template_id: string | null }>(
        'select template_id from core.workout_sessions where id = $1',
        [workout],
      );
      expect(row.rows).toEqual([{ template_id: null }]);
      await core.query('delete from core.workout_sessions where id = $1', [
        workout,
      ]);
    });

    it('deletes the programs together with the user', async () => {
      await core.query('delete from core.users where id = $1', [OWNER]);

      const left = await core.query<{ n: number }>(
        'select count(*)::int as n from core.templates',
      );
      expect(firstRow(left).n).toBe(0);
      await core.query(
        `insert into core.users (id, email, language, time_zone)
         values ($1, 'tpl@example.com', 'en', 'Europe/Kyiv')`,
        [OWNER],
      );
    });
  });

  it('core_svc cannot create anything outside its own schema', async () => {
    await expect(
      core.query('create table public.intruder (id int)'),
    ).rejects.toThrow(/permission denied/);

    await admin.query('create schema nutrition');
    await admin.query('create table nutrition.weight (id int)');
    await admin.query('insert into nutrition.weight values (1)');

    await expect(
      core.query('create table nutrition.intruder (id int)'),
    ).rejects.toThrow(/permission denied/);
  });

  it("core_svc cannot read another service's tables", async () => {
    await expect(core.query('select * from nutrition.weight')).rejects.toThrow(
      /permission denied/,
    );
  });

  it('core_svc is not a superuser and cannot create roles or databases', async () => {
    const result = await core.query(
      `select rolsuper, rolcreaterole, rolcreatedb from pg_roles
       where rolname = current_user`,
    );
    expect(firstRow(result)).toEqual({
      rolsuper: false,
      rolcreaterole: false,
      rolcreatedb: false,
    });
  });
  describe('media', () => {
    const OWNER = 'user-media';
    const FIRST = '0198b2c0-0000-7000-8000-0000000000b1';
    const SECOND = '0198b2c0-0000-7000-8000-0000000000b2';

    async function media(id: string, status = 'ready', version = 1) {
      await core.query(
        `insert into core.media_assets (id, owner_id, purpose, storage_key, status, version)
         values ($1, $2, 'avatar', $3, $4, $5)`,
        [id, OWNER, `f/u/${OWNER}/avatar/${id}`, status, version],
      );
    }

    beforeAll(async () => {
      await core.query(
        `insert into core.users (id, email, language, time_zone)
         values ($1, 'media@example.com', 'en', 'Europe/Kyiv')`,
        [OWNER],
      );
    });

    beforeEach(async () => {
      await core.query('update core.users set avatar_id = null');
      await core.query('delete from core.media_assets');
    });

    it('rejects an unknown purpose and an unknown status', async () => {
      await expect(
        core.query(
          `insert into core.media_assets (id, owner_id, purpose, storage_key, status, version)
           values (gen_random_uuid(), $1, 'banner', 'k1', 'ready', 1)`,
          [OWNER],
        ),
      ).rejects.toThrow(/media_assets_purpose_check/);
      await expect(
        core.query(
          `insert into core.media_assets (id, owner_id, purpose, storage_key, status, version)
           values (gen_random_uuid(), $1, 'avatar', 'k2', 'lost', 1)`,
          [OWNER],
        ),
      ).rejects.toThrow(/media_assets_status_check/);
    });

    it('requires a version once the upload is no longer pending', async () => {
      await expect(
        core.query(
          `insert into core.media_assets (id, owner_id, purpose, storage_key, status)
           values (gen_random_uuid(), $1, 'avatar', 'k3', 'ready')`,
          [OWNER],
        ),
      ).rejects.toThrow(/media_assets_version_check/);
      await core.query(
        `insert into core.media_assets (id, owner_id, purpose, storage_key, status)
         values (gen_random_uuid(), $1, 'avatar', 'k4', 'pending')`,
        [OWNER],
      );
    });

    it('keeps storage keys unique', async () => {
      await media(FIRST);
      await expect(
        core.query(
          `insert into core.media_assets (id, owner_id, purpose, storage_key, status, version)
           values ($1, $2, 'avatar', $3, 'ready', 1)`,
          [SECOND, OWNER, `f/u/${OWNER}/avatar/${FIRST}`],
        ),
      ).rejects.toThrow(/media_assets_storage_key_unique/);
    });

    it('lets one file be the avatar of one user only', async () => {
      await media(FIRST);
      await core.query('update core.users set avatar_id = $1 where id = $2', [
        FIRST,
        OWNER,
      ]);
      await core.query(
        `insert into core.users (id, email, language, time_zone)
         values ('user-media-2', 'media2@example.com', 'en', 'Europe/Kyiv')`,
      );
      await expect(
        core.query(
          `update core.users set avatar_id = $1 where id = 'user-media-2'`,
          [FIRST],
        ),
      ).rejects.toThrow(/users_avatar_id_unique/);
      await core.query(`delete from core.users where id = 'user-media-2'`);
    });

    it('clears the avatar when the file row goes away, and drops files with their owner', async () => {
      await media(FIRST);
      await core.query('update core.users set avatar_id = $1 where id = $2', [
        FIRST,
        OWNER,
      ]);
      await core.query('delete from core.media_assets where id = $1', [FIRST]);
      const user = await core.query<{ avatar_id: string | null }>(
        'select avatar_id from core.users where id = $1',
        [OWNER],
      );
      expect(firstRow(user).avatar_id).toBeNull();

      await core.query(
        `insert into core.users (id, email, language, time_zone)
         values ('user-media-3', 'media3@example.com', 'en', 'Europe/Kyiv')`,
      );
      await core.query(
        `insert into core.media_assets (id, owner_id, purpose, storage_key, status, version)
         values ($1, 'user-media-3', 'avatar', 'k5', 'ready', 1)`,
        [SECOND],
      );
      await core.query(`delete from core.users where id = 'user-media-3'`);
      const left = await core.query<{ n: number }>(
        'select count(*)::int as n from core.media_assets where id = $1',
        [SECOND],
      );
      expect(firstRow(left).n).toBe(0);
    });

    it('clears the photo of an exercise when the file row goes away', async () => {
      await media(FIRST);
      const created = await core.query<{ id: string }>(
        `insert into core.exercises (id, owner_id, source, visibility, type, primary_muscles, photo_id)
         values (gen_random_uuid(), $1, 'user', 'private', 'weight_reps', array['chest'], $2)
         returning id`,
        [OWNER, FIRST],
      );
      await core.query('delete from core.media_assets where id = $1', [FIRST]);
      const exercise = await core.query<{ photo_id: string | null }>(
        'select photo_id from core.exercises where id = $1',
        [firstRow(created).id],
      );
      expect(firstRow(exercise).photo_id).toBeNull();
    });
  });
  describe('exercise popularity', () => {
    const EXERCISE = '0198b2c0-0000-7000-8000-0000000000e1';

    beforeAll(async () => {
      await core.query(
        `insert into core.exercises (id, source, source_id, visibility, type, primary_muscles)
         values ($1, 'onemore', 'popularity', 'public', 'weight_reps', array['chest'])`,
        [EXERCISE],
      );
    });

    it('starts at zero and rejects a negative count', async () => {
      await core.query(
        'insert into core.exercise_stats (exercise_id) values ($1)',
        [EXERCISE],
      );
      const row = await core.query<{ users_count: number }>(
        'select users_count from core.exercise_stats where exercise_id = $1',
        [EXERCISE],
      );
      expect(firstRow(row).users_count).toBe(0);
      await expect(
        core.query(
          'update core.exercise_stats set users_count = -1 where exercise_id = $1',
          [EXERCISE],
        ),
      ).rejects.toThrow(/exercise_stats_users_count_check/);
    });

    it('goes away together with its exercise', async () => {
      await core.query('delete from core.exercises where id = $1', [EXERCISE]);

      const left = await core.query<{ n: number }>(
        'select count(*)::int as n from core.exercise_stats',
      );
      expect(firstRow(left).n).toBe(0);
    });
  });
});
