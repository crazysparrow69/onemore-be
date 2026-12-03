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
import { setUserRole } from '../../src/admin-role/set-user-role';
import { AUTH_ADMIN } from '../../src/modules/account-deletion/gateways/auth-admin';
import { NUTRITION_DATA } from '../../src/modules/account-deletion/gateways/nutrition-data';
import { JWKS } from '../../src/modules/auth/auth.constants';
import { MAILER } from '../../src/modules/mail/mailer';
import { MEDIA_STORAGE } from '../../src/modules/media/storage/media-storage';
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

const uid = (prefix: string, index: number) =>
  `0198b2c0-${prefix}-7000-8000-${String(index).padStart(12, '0')}`;
const P1 = uid('bbbb', 1);
const P2 = uid('bbbb', 2);
const C1 = uid('cccc', 1);
const C2 = uid('cccc', 2);
const EX1 = uid('eeee', 1);
const EX2 = uid('eeee', 2);
const SEEDED = uid('eeee', 3);
const OWN = uid('eeee', 4);
const W1 = uid('aaaa', 1);

type Json = Record<string, unknown>;
type Method = 'get' | 'put' | 'post' | 'patch' | 'delete';
type Item = Json & { id: string };

describe('admin (real Postgres, fake gateways)', () => {
  let container: StartedPostgreSqlContainer;
  let pool: Pool;
  let coreUrl: string;
  let app: NestExpressApplication;
  let jwt: TestJwt;
  let nutrition: FakeNutritionData;
  let authAdmin: FakeAuthAdmin;
  let storage: FakeMediaStorage;
  const tokens: Record<string, string> = {};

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

    coreUrl = `postgresql://core_svc:core_svc_local@${container.getHost()}:${container.getPort()}/onemore`;
    pool = new Pool({ connectionString: container.getConnectionUri() });
    await runMigrations(
      coreUrl,
      join(process.cwd(), 'src', 'db', 'migrations'),
    );

    Object.assign(process.env, {
      NODE_ENV: 'test',
      PORT: '5001',
      LOG_LEVEL: 'error',
      APP_VERSION: 'test',
      DATABASE_URL: coreUrl,
      NEON_AUTH_URL: TEST_AUTH_URL,
      RESEND_API_KEY: 'int',
      MAIL_DOMAIN: 'int.example.com',
      MAIL_FROM_NAME: 'int',
      CLOUDINARY_CLOUD_NAME: 'test-cloud',
      CLOUDINARY_API_KEY: '123456789012345',
      CLOUDINARY_API_SECRET: 'test-secret',
      CLOUDINARY_FOLDER: 'onemore-test',
      NUTRITION_SERVICE_URL: 'https://nutrition.example.test',
      SERVICE_AUTH: 'none',
      NEON_API_KEY: 'int',
      NEON_PROJECT_ID: 'int-project',
      NEON_AUTH_BRANCH_ID: 'br-int',
    });

    nutrition = new FakeNutritionData();
    authAdmin = new FakeAuthAdmin();
    storage = new FakeMediaStorage();
    jwt = await createTestJwt();
    const { AppModule } = await import('../../src/app.module.js');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(JWKS)
      .useValue(jwt.jwks)
      .overrideProvider(MAILER)
      .useValue(new FakeMailer())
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

    for (const name of ['a', 'b', 'c', 'd']) {
      tokens[name] = await jwt.sign({
        sub: `user-${name}`,
        email: `${name}@example.com`,
      });
    }
  });

  afterAll(async () => {
    await app?.close();
    await pool?.end();
    await container?.stop();
  });

  beforeEach(async () => {
    await pool.query('delete from core.admin_actions');
    await pool.query('delete from core.reports');
    await pool.query('delete from core.workout_sessions');
    await pool.query('delete from core.exercises');
    await pool.query('delete from core.users');
    await pool.query(
      `insert into core.users (id, email, name, nickname, language, time_zone, role) values
         ('user-a', 'a@example.com', 'Anna', 'anna', 'en', 'Europe/Kyiv', 'user'),
         ('user-b', 'b@example.com', 'Bohdan', 'bohdan', 'en', 'Europe/Kyiv', 'user'),
         ('user-c', 'c@example.com', 'Chief', 'chief', 'en', 'Europe/Kyiv', 'admin'),
         ('user-d', 'd@example.com', 'Deputy', 'deputy', 'en', 'Europe/Kyiv', 'admin')`,
    );
    nutrition.removed.length = 0;
    nutrition.failing = false;
    authAdmin.deleted.length = 0;
    authAdmin.failing = false;
  });

  async function call(
    who: string,
    method: Method,
    path: string,
    body?: Json,
  ): Promise<{ status: number; body: Json }> {
    const pending = request(app.getHttpServer())
      [method](`/api${path}`)
      .set('Authorization', `Bearer ${tokens[who] ?? ''}`);
    const response = await (body === undefined ? pending : pending.send(body));
    return { status: response.status, body: response.body as Json };
  }

  const items = (body: Json) => body.items as Item[];
  const ids = (body: Json) => items(body).map((item) => item.id);
  const savePost = (who: string, id: string, text: string) =>
    call(who, 'put', `/posts/${id}`, { text });
  const rowCount = async (sql: string, params: unknown[] = []) =>
    Number(
      (await pool.query<{ n: string }>(sql, params)).rows[0]?.n ?? Number.NaN,
    );

  describe('access', () => {
    it('keeps every admin route away from a regular user', async () => {
      const routes: [Method, string][] = [
        ['get', '/admin/users'],
        ['get', '/admin/users/user-b'],
        ['put', '/admin/users/user-b/block'],
        ['delete', '/admin/users/user-b/block'],
        ['delete', '/admin/users/user-b'],
        ['get', '/admin/stats'],
        ['get', '/admin/actions'],
        ['get', '/admin/reports'],
        ['post', `/admin/reports/${P1}/resolve`],
        ['get', `/admin/posts/${P1}`],
        ['get', `/admin/posts/${P1}/comments`],
        ['get', '/admin/users/user-b/posts'],
        ['post', `/admin/posts/${P1}/hide`],
        ['post', `/admin/posts/${P1}/unhide`],
        ['post', `/admin/comments/${C1}/hide`],
        ['post', `/admin/comments/${C1}/unhide`],
        ['get', '/admin/exercises'],
        ['get', `/admin/exercises/${EX1}`],
        ['put', `/admin/exercises/${EX1}`],
        ['delete', `/admin/exercises/${EX1}`],
        ['post', `/admin/exercises/${EX1}/restore`],
      ];
      for (const [method, path] of routes) {
        const response = await call('a', method, path, {});
        expect([method, path, response.status]).toEqual([method, path, 403]);
      }
      expect((await call('c', 'get', '/admin/stats')).status).toBe(200);
    });
  });

  describe('users', () => {
    it('lists, filters and searches users with the total', async () => {
      const all = await call('c', 'get', '/admin/users?limit=2');
      expect(all.body.total).toBe(4);
      expect(all.body.nextOffset).toBe(2);
      expect(items(all.body)).toHaveLength(2);

      const admins = await call('c', 'get', '/admin/users?filter=admins');
      expect(ids(admins.body).sort()).toEqual(['user-c', 'user-d']);

      const byEmail = await call('c', 'get', '/admin/users?query=B@exam');
      expect(ids(byEmail.body)).toEqual(['user-b']);
      const byNickname = await call('c', 'get', '/admin/users?query=anna');
      expect(ids(byNickname.body)).toEqual(['user-a']);
      const wildcard = await call('c', 'get', '/admin/users?query=%25');
      expect(ids(wildcard.body)).toEqual([]);
    });

    it('shows the details with counters', async () => {
      await savePost('b', P1, 'hello');
      await call('a', 'put', '/users/user-b/follow');
      const details = await call('c', 'get', '/admin/users/user-b');
      expect(details.status).toBe(200);
      expect(details.body.counts).toMatchObject({
        posts: 1,
        followers: 1,
        comments: 0,
        reportsAgainst: 0,
      });
      expect((await call('c', 'get', '/admin/users/unknown')).status).toBe(404);
    });

    it('counts users in the overview', async () => {
      const stats = await call('c', 'get', '/admin/stats');
      expect(stats.status).toBe(200);
      expect(stats.body).toMatchObject({
        users: 4,
        blockedUsers: 0,
        openReports: 0,
        workouts7d: 0,
      });
    });
  });

  describe('blocking', () => {
    it('closes only the social part for the blocked user and tells why', async () => {
      const blocked = await call('c', 'put', '/admin/users/user-b/block', {
        reason: 'spam',
      });
      expect(blocked.status).toBe(204);

      const me = await call('b', 'get', '/me');
      expect(me.status).toBe(200);
      expect(me.body.blockReason).toBe('spam');
      expect(me.body.blockedAt).not.toBeNull();

      for (const path of ['/feed', '/users?query=an', '/users/anna']) {
        const response = await call('b', 'get', path);
        expect([path, response.status, response.body.code]).toEqual([
          path,
          403,
          'ACCOUNT_BLOCKED',
        ]);
      }
      expect((await savePost('b', P1, 'hi')).body.code).toBe('ACCOUNT_BLOCKED');
      expect((await call('b', 'get', '/workouts')).status).toBe(200);
    });

    it('accepts a block without a reason', async () => {
      await call('c', 'put', '/admin/users/user-b/block', { reason: '  ' });
      const me = await call('b', 'get', '/me');
      expect(me.body.blockReason).toBeNull();
      expect(me.body.blockedAt).not.toBeNull();
    });

    it('hides the blocked user from everyone and brings them back on unblock', async () => {
      await savePost('b', P1, 'from bohdan');
      await call('a', 'put', '/users/user-b/follow');
      expect(ids((await call('a', 'get', '/feed')).body)).toEqual([P1]);

      await call('c', 'put', '/admin/users/user-b/block', {});

      expect(ids((await call('a', 'get', '/feed')).body)).toEqual([]);
      expect((await call('a', 'get', '/users/bohdan')).status).toBe(404);
      expect(ids((await call('a', 'get', '/users?query=boh')).body)).toEqual(
        [],
      );
      expect((await call('a', 'get', `/posts/${P1}`)).status).toBe(404);
      expect(
        (await call('c', 'get', '/admin/users?filter=blocked')).body.total,
      ).toBe(1);

      expect(
        (await call('c', 'delete', '/admin/users/user-b/block')).status,
      ).toBe(204);
      expect(ids((await call('a', 'get', '/feed')).body)).toEqual([P1]);
      const me = await call('b', 'get', '/me');
      expect(me.body.blockedAt).toBeNull();
      expect((await call('b', 'get', '/feed')).status).toBe(200);
    });

    it('protects admins and the caller', async () => {
      const self = await call('c', 'put', '/admin/users/user-c/block', {});
      expect([self.status, self.body.code]).toEqual([409, 'ADMIN_SELF_ACTION']);
      const other = await call('c', 'put', '/admin/users/user-d/block', {});
      expect([other.status, other.body.code]).toEqual([
        409,
        'ADMIN_TARGET_IS_ADMIN',
      ]);
      const removal = await call('c', 'delete', '/admin/users/user-d');
      expect(removal.body.code).toBe('ADMIN_TARGET_IS_ADMIN');
      expect(
        (await call('c', 'put', '/admin/users/nobody/block', {})).status,
      ).toBe(404);
      expect(authAdmin.deleted).toEqual([]);
    });

    it('writes block, unblock and role changes to the log', async () => {
      await call('c', 'put', '/admin/users/user-b/block', { reason: 'spam' });
      await call('c', 'delete', '/admin/users/user-b/block');
      await call('c', 'delete', '/admin/users/user-b/block');
      await setUserRole(coreUrl, 'A@Example.com', 'admin');
      const log = await call('c', 'get', '/admin/actions');
      expect(items(log.body).map((row) => row.action)).toEqual([
        'role_change',
        'user_unblock',
        'user_block',
      ]);
      expect(items(log.body)[2]).toMatchObject({
        adminNickname: 'chief',
        targetLabel: 'bohdan',
        note: 'spam',
      });
      expect(items(log.body)[0]?.adminNickname).toBeNull();
    });
  });

  describe('role script', () => {
    it('sets and drops the role and says when nothing changed', async () => {
      expect(
        await setUserRole(coreUrl, 'a@example.com', 'admin'),
      ).toMatchObject({ id: 'user-a', role: 'admin', changed: true });
      expect(
        await setUserRole(coreUrl, 'a@example.com', 'admin'),
      ).toMatchObject({ changed: false });
      expect((await call('a', 'get', '/admin/stats')).status).toBe(200);
      await setUserRole(coreUrl, 'a@example.com', 'user');
      expect((await call('a', 'get', '/admin/stats')).status).toBe(403);
      await expect(
        setUserRole(coreUrl, 'nobody@example.com', 'admin'),
      ).rejects.toThrow('sign in');
    });
  });

  describe('account deletion by an admin', () => {
    it('removes the account with its data and closes the reports about it', async () => {
      await savePost('b', P1, 'from bohdan');
      await call('a', 'post', '/reports', {
        targetType: 'post',
        targetId: P1,
        reason: 'spam',
      });
      await call('a', 'post', '/reports', {
        targetType: 'user',
        targetId: 'user-b',
        reason: 'abuse',
      });

      const removed = await call('c', 'delete', '/admin/users/user-b');
      expect(removed.status).toBe(204);

      expect(authAdmin.deleted).toEqual(['user-b']);
      expect(nutrition.removed).toEqual(['user-b']);
      expect(
        await rowCount(`select count(*) n from core.users where id = 'user-b'`),
      ).toBe(0);
      expect(await rowCount('select count(*) n from core.posts')).toBe(0);
      expect(
        await rowCount(
          'select count(*) n from core.reports where resolution is null',
        ),
      ).toBe(0);
      expect(
        await rowCount(
          `select count(*) n from core.reports where resolution = 'user_deleted'`,
        ),
      ).toBe(2);
      const log = await call('c', 'get', '/admin/actions');
      expect(items(log.body)[0]).toMatchObject({
        action: 'user_delete',
        targetLabel: 'bohdan',
      });
    });

    it('finishes the sign-in deletion when it is repeated after a failure', async () => {
      authAdmin.failing = true;
      const failed = await call('c', 'delete', '/admin/users/user-b');
      expect([failed.status, failed.body.code]).toEqual([
        502,
        'ACCOUNT_DELETION_FAILED',
      ]);
      expect(
        await rowCount(`select count(*) n from core.users where id = 'user-b'`),
      ).toBe(0);

      authAdmin.failing = false;
      const again = await call('c', 'delete', '/admin/users/user-b');
      expect(again.status).toBe(204);
      expect(authAdmin.deleted).toEqual(['user-b']);
    });

    it('does not let an admin delete themselves', async () => {
      const response = await call('c', 'delete', '/admin/users/user-c');
      expect(response.body.code).toBe('ADMIN_SELF_ACTION');
    });
  });

  describe('reports and moderation', () => {
    async function seedReports(): Promise<void> {
      await savePost('b', P1, 'bad post');
      await call('d', 'put', `/posts/${P1}/comments/${C1}`, {
        text: 'a comment',
      });
      await call('c', 'post', '/reports', {
        targetType: 'post',
        targetId: P1,
        reason: 'spam',
      });
      await call('a', 'post', '/reports', {
        targetType: 'post',
        targetId: P1,
        reason: 'abuse',
      });
      await call('a', 'post', '/reports', {
        targetType: 'comment',
        targetId: C1,
        reason: 'other',
      });
    }

    it('lists open reports with the other reports on the same item', async () => {
      await seedReports();
      const open = await call('c', 'get', '/admin/reports');
      expect(items(open.body)).toHaveLength(3);
      const onPost = items(open.body).find((row) => row.targetType === 'post');
      expect(onPost).toMatchObject({
        targetText: 'bad post',
        targetNickname: 'bohdan',
        targetAuthorId: 'user-b',
        targetExists: true,
        targetHidden: false,
        sameTargetOpenCount: 2,
        resolution: null,
      });
      const onComment = items(open.body).find(
        (row) => row.targetType === 'comment',
      );
      expect(onComment).toMatchObject({ targetPostId: P1 });
    });

    it('dismisses all open reports on the same item at once', async () => {
      await seedReports();
      const open = await call('c', 'get', '/admin/reports');
      const onPost = items(open.body).find((row) => row.targetType === 'post');
      expect(
        (await call('c', 'post', `/admin/reports/${onPost?.id}/resolve`))
          .status,
      ).toBe(204);
      const left = await call('c', 'get', '/admin/reports');
      expect(items(left.body)).toHaveLength(1);
      const done = await call('c', 'get', '/admin/reports?status=resolved');
      expect(items(done.body)).toHaveLength(2);
      expect(items(done.body)[0]).toMatchObject({
        resolution: 'dismissed',
        resolvedByNickname: 'chief',
      });
      expect(
        (await call('c', 'post', `/admin/reports/${P2}/resolve`)).status,
      ).toBe(404);
    });

    it('hides and shows a post and a comment, and keeps a record', async () => {
      await seedReports();
      await call('a', 'put', '/users/user-b/follow');
      expect(ids((await call('a', 'get', '/feed')).body)).toEqual([P1]);

      expect((await call('c', 'post', `/admin/posts/${P1}/hide`)).status).toBe(
        204,
      );
      expect(ids((await call('a', 'get', '/feed')).body)).toEqual([]);
      const own = await call('b', 'get', `/posts/${P1}`);
      expect(own.body.hidden).toBe(true);
      const resolved = await call('c', 'get', '/admin/reports?status=resolved');
      expect(items(resolved.body).map((row) => row.resolution)).toEqual([
        'content_hidden',
        'content_hidden',
      ]);

      const seen = await call('c', 'get', `/admin/posts/${P1}`);
      expect(seen.body).toMatchObject({
        hidden: true,
        authorNickname: 'bohdan',
        commentCount: 1,
      });

      await call('c', 'post', `/admin/comments/${C1}/hide`);
      const comments = await call('c', 'get', `/admin/posts/${P1}/comments`);
      expect(items(comments.body)[0]).toMatchObject({
        id: C1,
        hidden: true,
        authorNickname: 'deputy',
      });
      await call('c', 'post', `/admin/comments/${C1}/unhide`);
      await call('c', 'post', `/admin/posts/${P1}/unhide`);
      expect(ids((await call('a', 'get', '/feed')).body)).toEqual([P1]);

      const log = await call('c', 'get', '/admin/actions');
      expect(items(log.body).map((row) => row.action)).toEqual([
        'post_unhide',
        'comment_unhide',
        'comment_hide',
        'post_hide',
      ]);
      expect((await call('c', 'post', `/admin/posts/${P2}/hide`)).status).toBe(
        404,
      );
    });

    it('closes the reports on a user and on their content when blocking', async () => {
      await seedReports();
      await call('c', 'put', '/admin/users/user-b/block', {});
      const open = await call('c', 'get', '/admin/reports');
      expect(ids(open.body)).toHaveLength(1);
      const done = await call('c', 'get', '/admin/reports?status=resolved');
      expect(items(done.body).map((row) => row.resolution)).toEqual([
        'user_blocked',
        'user_blocked',
      ]);
    });

    it('lists the posts of a user for an admin, hidden ones included', async () => {
      await savePost('b', P1, 'one');
      await savePost('b', P2, 'two');
      await call('c', 'post', `/admin/posts/${P1}/hide`);
      const page = await call('c', 'get', '/admin/users/user-b/posts?limit=1');
      expect(ids(page.body)).toEqual([P2]);
      const next = await call(
        'c',
        'get',
        `/admin/users/user-b/posts?limit=1&cursor=${String(page.body.nextCursor)}`,
      );
      expect(items(next.body)[0]).toMatchObject({ id: P1, hidden: true });
    });
  });

  describe('shared exercises', () => {
    const translations = {
      en: { name: 'Zottman curl', instructions: ['Curl up'], aliases: ['zot'] },
      uk: {
        name: 'Згинання Зоттмана',
        instructions: ['Підніми'],
        aliases: [],
      },
    };
    const exercise = {
      type: 'weight_reps',
      primaryMuscles: ['biceps'],
      secondaryMuscles: ['forearms'],
      equipment: 'dumbbell',
      category: 'strength',
      translations,
    };

    beforeEach(async () => {
      await pool.query(
        `insert into core.exercises
           (id, source, source_id, visibility, type, primary_muscles, image_keys)
         values ($1, 'free-exercise-db', 'Seeded', 'public', 'weight_reps', array['chest'], array['exercises/seeded/0.webp'])`,
        [SEEDED],
      );
      await pool.query(
        `insert into core.exercise_translations (exercise_id, locale, name, aliases) values
           ($1, 'en', 'Seeded press', array['seeded alias']),
           ($1, 'uk', 'Сідед жим', array[]::text[])`,
        [SEEDED],
      );
      await pool.query(
        `insert into core.exercises
           (id, owner_id, source, visibility, type, primary_muscles)
         values ($1, 'user-a', 'user', 'private', 'weight_reps', array['chest'])`,
        [OWN],
      );
      await pool.query(
        `insert into core.exercise_translations (exercise_id, locale, name)
         values ($1, 'en', 'Secret own')`,
        [OWN],
      );
    });

    const upload = async (who: string): Promise<string> => {
      const created = await call(who, 'post', '/media/uploads', {
        purpose: 'exercise_photo',
      });
      const id = created.body.id as string;
      const key = (created.body.upload as { fields: { public_id: string } })
        .fields.public_id;
      await call(who, 'post', `/media/uploads/${id}/complete`, {
        version: 1,
        signature: storage.signatureOf(key, 1),
        width: 800,
        height: 600,
      });
      return id;
    };

    it('lists only shared exercises and searches names and aliases', async () => {
      const all = await call('c', 'get', '/admin/exercises');
      expect(ids(all.body)).toEqual([SEEDED]);
      expect(items(all.body)[0]).toMatchObject({
        name: 'Seeded press',
        curated: false,
        archived: false,
        usersCount: 0,
      });
      expect(
        ids((await call('c', 'get', '/admin/exercises?q=SEEDED%20AL')).body),
      ).toEqual([SEEDED]);
      expect(
        ids((await call('c', 'get', '/admin/exercises?q=%25')).body),
      ).toEqual([]);
      expect((await call('c', 'get', `/admin/exercises/${OWN}`)).status).toBe(
        404,
      );
    });

    it('creates an exercise that everyone sees in both languages', async () => {
      const created = await call(
        'c',
        'put',
        `/admin/exercises/${EX1}`,
        exercise,
      );
      expect(created.status).toBe(201);
      expect(created.body).toMatchObject({
        id: EX1,
        source: 'onemore',
        curated: true,
        typeLocked: false,
      });
      expect((created.body.translations as Json).uk).toMatchObject({
        name: 'Згинання Зоттмана',
      });

      const again = await call('c', 'put', `/admin/exercises/${EX1}`, exercise);
      expect(again.status).toBe(200);

      const seen = await call('a', 'get', `/exercises/${EX1}`);
      expect(seen.status).toBe(200);
      expect(seen.body).toMatchObject({ name: 'Zottman curl', custom: false });
      await pool.query(
        `update core.users set language = 'uk' where id = 'user-a'`,
      );
      const ukrainian = await call(
        'a',
        'get',
        `/exercises?q=${encodeURIComponent('Зоттман')}`,
      );
      expect(ids(ukrainian.body)).toEqual([EX1]);
    });

    it('edits a seeded exercise and marks it as edited', async () => {
      const edited = await call('c', 'put', `/admin/exercises/${SEEDED}`, {
        ...exercise,
        primaryMuscles: ['chest'],
        secondaryMuscles: [],
      });
      expect(edited.status).toBe(200);
      expect(edited.body).toMatchObject({
        curated: true,
        source: 'free-exercise-db',
      });
      const list = await call('c', 'get', '/admin/exercises');
      expect(items(list.body).find((row) => row.id === SEEDED)).toMatchObject({
        name: 'Zottman curl',
        curated: true,
      });
    });

    it('rejects a body without both languages or with broken muscles', async () => {
      const onlyEnglish = { en: translations.en };
      expect(
        (
          await call('c', 'put', `/admin/exercises/${EX1}`, {
            ...exercise,
            translations: onlyEnglish,
          })
        ).status,
      ).toBe(400);
      expect(
        (
          await call('c', 'put', `/admin/exercises/${EX1}`, {
            ...exercise,
            primaryMuscles: ['cardio', 'chest'],
          })
        ).status,
      ).toBe(400);
    });

    it('does not touch the private exercise of a user', async () => {
      const response = await call(
        'c',
        'put',
        `/admin/exercises/${OWN}`,
        exercise,
      );
      expect(response.status).toBe(404);
      expect(
        (await call('c', 'delete', `/admin/exercises/${OWN}`)).status,
      ).toBe(404);
      const check = await call('a', 'get', `/exercises/${OWN}`);
      expect(check.body).toMatchObject({ name: 'Secret own' });
    });

    it('archives and restores, hiding it from the catalog only while archived', async () => {
      await call('c', 'put', `/admin/exercises/${EX1}`, exercise);
      expect(
        (await call('c', 'delete', `/admin/exercises/${EX1}`)).status,
      ).toBe(204);
      expect((await call('a', 'get', `/exercises/${EX1}`)).status).toBe(404);
      const archived = await call(
        'c',
        'get',
        '/admin/exercises?status=archived',
      );
      expect(ids(archived.body)).toEqual([EX1]);
      expect(ids((await call('c', 'get', '/admin/exercises')).body)).toEqual([
        SEEDED,
      ]);

      expect(
        (await call('c', 'post', `/admin/exercises/${EX1}/restore`)).status,
      ).toBe(204);
      expect((await call('a', 'get', `/exercises/${EX1}`)).status).toBe(200);
      const log = await call('c', 'get', '/admin/actions');
      expect(items(log.body).map((row) => row.action)).toEqual([
        'exercise_restore',
        'exercise_archive',
        'exercise_create',
      ]);
      expect(items(log.body)[0]?.targetLabel).toBe('Zottman curl');
      expect(
        (await call('c', 'delete', `/admin/exercises/${EX2}`)).status,
      ).toBe(404);
    });

    it('locks the type once the exercise is used in a workout', async () => {
      await call('c', 'put', `/admin/exercises/${EX1}`, exercise);
      const saved = await call('a', 'put', `/workouts/${W1}`, {
        name: 'Arms',
        startedAt: '2026-11-20T07:00:00Z',
        endedAt: '2026-11-20T08:00:00Z',
        timeZone: 'Europe/Kyiv',
        exercises: [
          {
            exerciseId: EX1,
            sets: [
              {
                kind: 'working',
                weightKg: 10,
                reps: 10,
                completedAt: '2026-11-20T07:10:00Z',
              },
            ],
          },
        ],
      });
      expect(saved.status).toBe(201);

      const details = await call('c', 'get', `/admin/exercises/${EX1}`);
      expect(details.body.typeLocked).toBe(true);
      const changed = await call('c', 'put', `/admin/exercises/${EX1}`, {
        ...exercise,
        type: 'duration',
      });
      expect([changed.status, changed.body.code]).toEqual([
        409,
        'EXERCISE_TYPE_LOCKED',
      ]);
      const sameType = await call('c', 'put', `/admin/exercises/${EX1}`, {
        ...exercise,
        equipment: 'barbell',
      });
      expect(sameType.status).toBe(200);
    });

    it('shows a photo to everyone and removes a replaced one from storage', async () => {
      const first = await upload('c');
      const created = await call('c', 'put', `/admin/exercises/${EX1}`, {
        ...exercise,
        photoId: first,
      });
      expect(created.status).toBe(201);
      const key = (created.body.imageKeys as string[])[0] ?? '';
      expect(key).toContain('exercise_photo');
      const seen = await call('a', 'get', `/exercises/${EX1}`);
      expect((seen.body.imageKeys as string[])[0]).toBe(key);

      const second = await upload('c');
      await call('c', 'put', `/admin/exercises/${EX1}`, {
        ...exercise,
        photoId: second,
      });
      expect(storage.removed).toContain(key);
      const reused = await call('c', 'put', `/admin/exercises/${EX1}`, {
        ...exercise,
        photoId: first,
      });
      expect([reused.status, reused.body.code]).toEqual([
        404,
        'MEDIA_NOT_FOUND',
      ]);
    });
  });

  it('keeps comment ids unique per test run', () => {
    expect(C1).not.toBe(C2);
  });
});
