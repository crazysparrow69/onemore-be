import { join } from 'node:path';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from '@testcontainers/postgresql';
import { Pool } from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { configureApp } from '../../src/app.setup';
import { runMigrations } from '../../src/db/migrator';
import { AUTH_ADMIN } from '../../src/modules/account-deletion/gateways/auth-admin';
import { NUTRITION_DATA } from '../../src/modules/account-deletion/gateways/nutrition-data';
import { JWKS } from '../../src/modules/auth/auth.constants';
import { MAILER } from '../../src/modules/mail/mailer';
import { MEDIA_STORAGE } from '../../src/modules/media/storage/media-storage';
import { bodyOf } from '../support/body';
import {
  FakeAuthAdmin,
  FakeMailer,
  FakeNutritionData,
} from '../support/fake-account-gateways';
import { FakeMediaStorage } from '../support/fake-media-storage';
import {
  createTestJwt,
  TEST_AUTH_URL,
  type TestJwt,
} from '../support/jwt-fixture';

const repoRoot = join(process.cwd(), '..', '..');

const SYSTEM_EXERCISE = '00000000-0000-4000-8000-0000000000a1';

const OWNED_TABLES = {
  users: 'select count(*)::int as n from core.users where id = $1',
  sessions:
    'select count(*)::int as n from core.workout_sessions where owner_id = $1',
  sessionExercises: `select count(*)::int as n from core.session_exercises e
    join core.workout_sessions s on s.id = e.session_id where s.owner_id = $1`,
  sessionSets: `select count(*)::int as n from core.session_sets t
    join core.session_exercises e on e.id = t.session_exercise_id
    join core.workout_sessions s on s.id = e.session_id where s.owner_id = $1`,
  templates:
    'select count(*)::int as n from core.templates where owner_id = $1',
  templateExercises: `select count(*)::int as n from core.template_exercises e
    join core.templates t on t.id = e.template_id where t.owner_id = $1`,
  templateSets: `select count(*)::int as n from core.template_sets s
    join core.template_exercises e on e.id = s.template_exercise_id
    join core.templates t on t.id = e.template_id where t.owner_id = $1`,
  exercises:
    'select count(*)::int as n from core.exercises where owner_id = $1',
  translations: `select count(*)::int as n from core.exercise_translations x
    join core.exercises e on e.id = x.exercise_id where e.owner_id = $1`,
  stats: `select count(*)::int as n from core.exercise_stats x
    join core.exercises e on e.id = x.exercise_id where e.owner_id = $1`,
  media: 'select count(*)::int as n from core.media_assets where owner_id = $1',
} as const;

type Counts = Record<keyof typeof OWNED_TABLES, number>;

describe('account deletion (real Postgres, fake gateways)', () => {
  let container: StartedPostgreSqlContainer;
  let admin: Pool;
  let app: NestExpressApplication;
  let jwt: TestJwt;
  let mailer: FakeMailer;
  let nutrition: FakeNutritionData;
  let authAdmin: FakeAuthAdmin;
  let storage: FakeMediaStorage;
  let tokenA: string;
  let tokenB: string;
  let tokenNoProfile: string;

  beforeAll(async () => {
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

    const coreUrl = `postgresql://core_svc:core_svc_local@${container.getHost()}:${container.getPort()}/onemore`;
    admin = new Pool({ connectionString: container.getConnectionUri() });
    await runMigrations(
      coreUrl,
      join(process.cwd(), 'src', 'db', 'migrations'),
    );

    process.env.NODE_ENV = 'test';
    process.env.PORT = '5001';
    process.env.LOG_LEVEL = 'error';
    process.env.APP_VERSION = 'test';
    process.env.DATABASE_URL = coreUrl;
    process.env.NEON_AUTH_URL = TEST_AUTH_URL;
    process.env.RESEND_API_KEY = 'int';
    process.env.MAIL_DOMAIN = 'int.example.com';
    process.env.MAIL_FROM_NAME = 'int';
    process.env.CLOUDINARY_CLOUD_NAME = 'test-cloud';
    process.env.CLOUDINARY_API_KEY = '123456789012345';
    process.env.CLOUDINARY_API_SECRET = 'test-secret';
    process.env.CLOUDINARY_FOLDER = 'onemore-test';
    process.env.NUTRITION_SERVICE_URL = 'https://nutrition.example.test';
    process.env.SERVICE_AUTH = 'none';
    process.env.NEON_API_KEY = 'int';
    process.env.NEON_PROJECT_ID = 'int-project';
    process.env.NEON_AUTH_BRANCH_ID = 'br-int';

    mailer = new FakeMailer();
    nutrition = new FakeNutritionData();
    authAdmin = new FakeAuthAdmin();
    storage = new FakeMediaStorage();
    jwt = await createTestJwt();
    const { AppModule } = await import('../../src/app.module.js');
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(JWKS)
      .useValue(jwt.jwks)
      .overrideProvider(MAILER)
      .useValue(mailer)
      .overrideProvider(NUTRITION_DATA)
      .useValue(nutrition)
      .overrideProvider(AUTH_ADMIN)
      .useValue(authAdmin)
      .overrideProvider(MEDIA_STORAGE)
      .useValue(storage)
      .compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();

    tokenA = await jwt.sign({ sub: 'user-a', email: 'A@Example.com' });
    tokenB = await jwt.sign({ sub: 'user-b', email: 'b@example.com' });
    tokenNoProfile = await jwt.sign({
      sub: 'user-none',
      email: 'None@Example.com',
    });
  });

  afterAll(async () => {
    await app?.close();
    await admin?.end();
    await container?.stop();
  });

  beforeEach(async () => {
    mailer.sent.length = 0;
    mailer.failing = false;
    nutrition.removed.length = 0;
    nutrition.failing = false;
    authAdmin.deleted.length = 0;
    authAdmin.failing = false;
    storage.removedPrefixes.length = 0;
    storage.failRemoval = false;
    await admin.query(
      `truncate core.workout_sessions, core.templates, core.exercises, core.users,
         core.media_assets, core.mail_locales, core.account_deletion_codes cascade`,
    );
    await admin.query(
      `insert into core.exercises
         (id, source, source_id, visibility, type, primary_muscles)
       values ($1, 'onemore', 'system-bench', 'public', 'weight_reps', array['chest'])`,
      [SYSTEM_EXERCISE],
    );
    await seed('user-a', 'A@Example.com', 'uk');
    await seed('user-b', 'b@example.com', 'en');
  });

  async function seed(id: string, email: string, language: string) {
    await admin.query(
      `insert into core.users (id, email, language, time_zone)
       values ($1, $2, $3, 'Europe/Kyiv')`,
      [id, email.toLowerCase(), language],
    );
    await admin.query(
      `insert into core.mail_locales (email, language) values ($1, $2)`,
      [email.toLowerCase(), language],
    );
    const own = await admin.query<{ id: string }>(
      `insert into core.exercises (id, owner_id, source, visibility, type, primary_muscles)
       values (gen_random_uuid(), $1, 'user', 'private', 'weight_reps', array['chest'])
       returning id`,
      [id],
    );
    const ownId = own.rows[0]?.id ?? '';
    await admin.query(
      `insert into core.exercise_translations (exercise_id, locale, name)
       values ($1, 'en', 'Own press')`,
      [ownId],
    );
    await admin.query(
      `insert into core.exercise_stats (exercise_id, users_count) values ($1, 1)`,
      [ownId],
    );
    const media = await admin.query<{ id: string }>(
      `insert into core.media_assets (id, owner_id, purpose, storage_key, status, version)
       values (gen_random_uuid(), $1, 'avatar', $2, 'attached', 1) returning id`,
      [id, `onemore-test/u/${id}/avatar/a1`],
    );
    await admin.query('update core.users set avatar_id = $2 where id = $1', [
      id,
      media.rows[0]?.id,
    ]);
    const session = await admin.query<{ id: string }>(
      `insert into core.workout_sessions
         (id, owner_id, name, started_at, ended_at, local_date, time_zone)
       values (gen_random_uuid(), $1, 'Push', now() - interval '1 hour', now(), current_date, 'Europe/Kyiv')
       returning id`,
      [id],
    );
    for (const [position, exerciseId] of [
      [0, SYSTEM_EXERCISE],
      [1, ownId],
    ] as const) {
      const entry = await admin.query<{ id: string }>(
        `insert into core.session_exercises (id, session_id, exercise_id, exercise_type, position)
         values (gen_random_uuid(), $1, $2, 'weight_reps', $3) returning id`,
        [session.rows[0]?.id, exerciseId, position],
      );
      await admin.query(
        `insert into core.session_sets
           (id, session_exercise_id, exercise_type, position, weight_kg, reps, completed_at)
         values (gen_random_uuid(), $1, 'weight_reps', 0, 80, 8, now())`,
        [entry.rows[0]?.id],
      );
    }
    const template = await admin.query<{ id: string }>(
      `insert into core.templates (id, owner_id, name)
       values (gen_random_uuid(), $1, 'Push day') returning id`,
      [id],
    );
    const templateEntry = await admin.query<{ id: string }>(
      `insert into core.template_exercises (id, template_id, exercise_id, exercise_type, position)
       values (gen_random_uuid(), $1, $2, 'weight_reps', 0) returning id`,
      [template.rows[0]?.id, ownId],
    );
    await admin.query(
      `insert into core.template_sets (id, template_exercise_id, exercise_type, position, weight_kg, reps)
       values (gen_random_uuid(), $1, 'weight_reps', 0, 60, 10)`,
      [templateEntry.rows[0]?.id],
    );
  }

  async function countsOf(userId: string): Promise<Counts> {
    const entries = await Promise.all(
      Object.entries(OWNED_TABLES).map(async ([name, sql]) => {
        const result = await admin.query<{ n: number }>(sql, [userId]);
        return [name, result.rows[0]?.n ?? 0] as const;
      }),
    );
    return Object.fromEntries(entries) as Counts;
  }

  async function codeRows(userId: string): Promise<number> {
    const result = await admin.query<{ n: number }>(
      'select count(*)::int as n from core.account_deletion_codes where user_id = $1',
      [userId],
    );
    return result.rows[0]?.n ?? 0;
  }

  async function hintRows(email: string): Promise<number> {
    const result = await admin.query<{ n: number }>(
      'select count(*)::int as n from core.mail_locales where email = $1',
      [email],
    );
    return result.rows[0]?.n ?? 0;
  }

  async function letPauseAndExpiryPass(userId: string): Promise<void> {
    await admin.query(
      `update core.account_deletion_codes
         set sent_at = now() - interval '2 minutes'
       where user_id = $1`,
      [userId],
    );
  }

  function call(method: 'post', path: string, token?: string) {
    const pending = request(app.getHttpServer())[method](path);
    return token === undefined
      ? pending
      : pending.set('Authorization', `Bearer ${token}`);
  }

  const requestCode = (token = tokenA) =>
    call('post', '/api/me/deletion/code', token);

  const confirm = (code: string, token = tokenA) =>
    call('post', '/api/me/deletion', token).send({ code });

  it('seeds every table that has to be cleaned', async () => {
    const counts = await countsOf('user-a');

    for (const [table, count] of Object.entries(counts)) {
      expect(count, table).toBeGreaterThan(0);
    }
  });

  describe('POST /api/me/deletion/code', () => {
    it('emails a six-digit code in the language of the user and stores only its hash', async () => {
      await requestCode().expect(204);

      expect(mailer.sent).toHaveLength(1);
      const message = mailer.sent[0];
      expect(message?.to).toBe('a@example.com');
      expect(message?.subject).toContain('видалення акаунту');
      expect(mailer.lastCode()).toMatch(/^\d{6}$/);
      const stored = await admin.query<{ code_hash: string }>(
        `select code_hash from core.account_deletion_codes where user_id = 'user-a'`,
      );
      expect(stored.rows[0]?.code_hash).toMatch(/^[0-9a-f]{64}$/);
      expect(stored.rows[0]?.code_hash).not.toContain(mailer.lastCode());
    });

    it('asks to wait when a code was sent less than a minute ago', async () => {
      await requestCode().expect(204);

      const second = await requestCode();

      expect(second.status).toBe(429);
      expect(bodyOf(second).code).toBe('DELETION_CODE_TOO_SOON');
      expect(mailer.sent).toHaveLength(1);
    });

    it('sends a new code after the pause and the old one stops working', async () => {
      await requestCode().expect(204);
      const first = mailer.lastCode();
      await letPauseAndExpiryPass('user-a');

      await requestCode().expect(204);
      const second = mailer.lastCode();

      expect(mailer.sent).toHaveLength(2);
      if (first !== second) {
        expect((await confirm(first)).status).toBe(400);
      }
      await confirm(second).expect(204);
    });

    it('forgets the code when the email cannot be delivered, so the user can retry at once', async () => {
      mailer.failing = true;

      const failed = await requestCode();
      mailer.failing = false;

      expect(failed.status).toBe(502);
      expect(bodyOf(failed).code).toBe('MAIL_DELIVERY_FAILED');
      expect(await codeRows('user-a')).toBe(0);
      await requestCode().expect(204);
    });

    it('works for a user who has no profile yet, in the language of the hint', async () => {
      await admin.query(
        `insert into core.mail_locales (email, language) values ('none@example.com', 'uk')`,
      );

      await requestCode(tokenNoProfile).expect(204);

      expect(mailer.sent[0]?.to).toBe('none@example.com');
      expect(mailer.sent[0]?.subject).toContain('видалення акаунту');
    });

    it('needs a signed-in user', async () => {
      await call('post', '/api/me/deletion/code').expect(401);
    });
  });

  describe('POST /api/me/deletion', () => {
    it('deletes the user and every piece of data of the user, and nothing of others', async () => {
      const otherBefore = await countsOf('user-b');
      await requestCode().expect(204);

      await confirm(mailer.lastCode()).expect(204);

      const gone = await countsOf('user-a');
      for (const [table, count] of Object.entries(gone)) {
        expect(count, table).toBe(0);
      }
      expect(await countsOf('user-b')).toEqual(otherBefore);
      const system = await admin.query<{ n: number }>(
        'select count(*)::int as n from core.exercises where id = $1',
        [SYSTEM_EXERCISE],
      );
      expect(system.rows[0]?.n).toBe(1);
    });

    it('also removes the nutrition data, the files, the language hint and the sign-in account', async () => {
      await requestCode().expect(204);

      await confirm(mailer.lastCode()).expect(204);

      expect(nutrition.removed).toEqual(['user-a']);
      expect(storage.removedPrefixes).toEqual(['onemore-test/u/user-a/']);
      expect(authAdmin.deleted).toEqual(['user-a']);
      expect(await hintRows('a@example.com')).toBe(0);
      expect(await hintRows('b@example.com')).toBe(1);
      expect(await codeRows('user-a')).toBe(0);
    });

    it('deletes a user who never created a profile', async () => {
      await requestCode(tokenNoProfile).expect(204);

      await confirm(mailer.lastCode(), tokenNoProfile).expect(204);

      expect(authAdmin.deleted).toEqual(['user-none']);
      expect(nutrition.removed).toEqual(['user-none']);
    });

    it('rejects a wrong code and deletes nothing', async () => {
      await requestCode().expect(204);
      const right = mailer.lastCode();
      const wrong = right === '000000' ? '000001' : '000000';

      const response = await confirm(wrong);

      expect(response.status).toBe(400);
      expect(bodyOf(response).code).toBe('DELETION_CODE_INVALID');
      expect((await countsOf('user-a')).users).toBe(1);
      expect(authAdmin.deleted).toHaveLength(0);
      expect(nutrition.removed).toHaveLength(0);
    });

    it('rejects a code that was never requested', async () => {
      const response = await confirm('123456');

      expect(response.status).toBe(400);
      expect(bodyOf(response).code).toBe('DELETION_CODE_INVALID');
    });

    it('does not accept the code of another user', async () => {
      await requestCode(tokenA).expect(204);

      const response = await confirm(mailer.lastCode(), tokenB);

      expect(response.status).toBe(400);
      expect((await countsOf('user-a')).users).toBe(1);
      expect((await countsOf('user-b')).users).toBe(1);
    });

    it('locks the code after five wrong attempts, even for the right code', async () => {
      await requestCode().expect(204);
      const right = mailer.lastCode();
      const wrong = right === '000000' ? '000001' : '000000';
      for (let attempt = 0; attempt < 5; attempt += 1) {
        expect((await confirm(wrong)).status).toBe(400);
      }

      const locked = await confirm(right);

      expect(locked.status).toBe(429);
      expect(bodyOf(locked).code).toBe('DELETION_CODE_ATTEMPTS_EXCEEDED');
      expect((await countsOf('user-a')).users).toBe(1);

      await letPauseAndExpiryPass('user-a');
      await requestCode().expect(204);
      await confirm(mailer.lastCode()).expect(204);
    });

    it('rejects an expired code', async () => {
      await requestCode().expect(204);
      await admin.query(
        `update core.account_deletion_codes
           set sent_at = now() - interval '20 minutes',
               expires_at = now() - interval '5 minutes'
         where user_id = 'user-a'`,
      );

      const response = await confirm(mailer.lastCode());

      expect(response.status).toBe(400);
      expect(bodyOf(response).code).toBe('DELETION_CODE_EXPIRED');
      expect((await countsOf('user-a')).users).toBe(1);
    });

    it('rejects a body that is not six digits', async () => {
      for (const code of ['12345', '1234567', 'abcdef', '']) {
        expect((await confirm(code)).status, code).toBe(400);
      }
      expect(
        (await call('post', '/api/me/deletion', tokenA).send({})).status,
      ).toBe(400);
    });

    it('needs a signed-in user', async () => {
      await call('post', '/api/me/deletion')
        .send({ code: '123456' })
        .expect(401);
    });

    it.each([
      ['nutrition', (): void => void (nutrition.failing = true)],
      ['files', (): void => void (storage.failRemoval = true)],
      ['sign-in account', (): void => void (authAdmin.failing = true)],
    ])(
      'answers 502 when %s fails, and the same code finishes the deletion on a retry',
      async (_name, breakIt) => {
        await requestCode().expect(204);
        const code = mailer.lastCode();
        breakIt();

        const failed = await confirm(code);

        expect(failed.status).toBe(502);
        expect(bodyOf(failed).code).toBe('ACCOUNT_DELETION_FAILED');
        expect(await codeRows('user-a')).toBe(1);
        expect(authAdmin.deleted).toHaveLength(0);

        nutrition.failing = false;
        storage.failRemoval = false;
        authAdmin.failing = false;
        await confirm(code).expect(204);

        expect(authAdmin.deleted).toEqual(['user-a']);
        expect(await codeRows('user-a')).toBe(0);
        const gone = await countsOf('user-a');
        for (const [table, count] of Object.entries(gone)) {
          expect(count, table).toBe(0);
        }
      },
    );

    it('can be repeated safely once the account is gone', async () => {
      await requestCode().expect(204);
      const code = mailer.lastCode();
      await confirm(code).expect(204);

      const again = await confirm(code);

      expect(again.status).toBe(400);
      expect(bodyOf(again).code).toBe('DELETION_CODE_INVALID');
    });
  });
});
