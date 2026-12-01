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
import { AccountErasureRepository } from '../../src/modules/account-deletion/account-erasure.repository';
import { JWKS } from '../../src/modules/auth/auth.constants';
import { MEDIA_STORAGE } from '../../src/modules/media/storage/media-storage';
import { FakeMediaStorage } from '../support/fake-media-storage';
import {
  createTestJwt,
  type TestJwt,
  TEST_AUTH_URL,
} from '../support/jwt-fixture';

const repoRoot = join(process.cwd(), '..', '..');

const BENCH = '00000000-0000-4000-8000-0000000000b1';
const OWN_A = '00000000-0000-4000-8000-0000000000c1';

const uid = (prefix: string, index: number) =>
  `0198b2c0-${prefix}-7000-8000-${String(index).padStart(12, '0')}`;
const W1 = uid('aaaa', 1);
const P1 = uid('bbbb', 1);
const P2 = uid('bbbb', 2);
const P3 = uid('bbbb', 3);
const C1 = uid('cccc', 1);
const C2 = uid('cccc', 2);

type Json = Record<string, unknown>;
type Method = 'get' | 'put' | 'post' | 'patch' | 'delete';
type Item = Json & { id: string };

describe('social (real Postgres)', () => {
  let container: StartedPostgreSqlContainer;
  let admin: Pool;
  let app: NestExpressApplication;
  let jwt: TestJwt;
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

    const coreUrl = `postgresql://core_svc:core_svc_local@${container.getHost()}:${container.getPort()}/onemore`;
    admin = new Pool({ connectionString: container.getConnectionUri() });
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

    jwt = await createTestJwt();
    storage = new FakeMediaStorage();
    const { AppModule } = await import('../../src/app.module.js');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(JWKS)
      .useValue(jwt.jwks)
      .overrideProvider(MEDIA_STORAGE)
      .useValue(storage)
      .compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();

    for (const name of ['a', 'b', 'c']) {
      tokens[name] = await jwt.sign({
        sub: `user-${name}`,
        email: `${name}@example.com`,
      });
    }

    await admin.query(
      `insert into core.exercises
         (id, source, source_id, visibility, type, primary_muscles, image_keys)
       values ($1, 'onemore', 'bench', 'public', 'weight_reps', array['chest'], array['exercises/bench/0.webp'])`,
      [BENCH],
    );
    await admin.query(
      `insert into core.exercise_translations (exercise_id, locale, name)
       values ($1, 'en', 'Bench press')`,
      [BENCH],
    );
  });

  afterAll(async () => {
    await app?.close();
    await admin?.end();
    await container?.stop();
  });

  beforeEach(async () => {
    await admin.query('delete from core.workout_sessions');
    await admin.query('delete from core.users');
    await admin.query('delete from core.exercises where owner_id is not null');
    await admin.query(
      `insert into core.users (id, email, name, nickname, language, time_zone, role) values
         ('user-a', 'a@example.com', 'Anna', 'anna', 'en', 'Europe/Kyiv', 'user'),
         ('user-b', 'b@example.com', 'Bohdan', 'bohdan', 'en', 'Europe/Kyiv', 'user'),
         ('user-c', 'c@example.com', 'Admin', 'admin_c', 'en', 'Europe/Kyiv', 'admin')`,
    );
    storage.removed.length = 0;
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

  async function photo(who: string): Promise<string> {
    const created = await call(who, 'post', '/media/uploads', {
      purpose: 'post_photo',
    });
    expect(created.status).toBe(201);
    const id = created.body.id as string;
    const key = (created.body.upload as { fields: { public_id: string } })
      .fields.public_id;
    const done = await call(who, 'post', `/media/uploads/${id}/complete`, {
      version: 1,
      signature: storage.signatureOf(key, 1),
      width: 800,
      height: 600,
    });
    expect(done.status).toBe(200);
    return id;
  }

  async function saveWorkout(who: string, id = W1, exerciseId = BENCH) {
    const response = await call(who, 'put', `/workouts/${id}`, {
      name: 'Chest',
      notes: 'my shoulder hurts',
      startedAt: '2026-11-20T07:00:00Z',
      endedAt: '2026-11-20T08:00:00Z',
      timeZone: 'Europe/Kyiv',
      exercises: [
        {
          exerciseId,
          notes: 'private note',
          sets: [
            {
              kind: 'warmup',
              weightKg: 100,
              reps: 1,
              completedAt: '2026-11-20T07:05:00Z',
            },
            {
              kind: 'working',
              weightKg: 80,
              reps: 8,
              completedAt: '2026-11-20T07:10:00Z',
            },
            {
              kind: 'working',
              weightKg: 85,
              reps: 5,
              completedAt: '2026-11-20T07:15:00Z',
            },
          ],
        },
      ],
    });
    expect(response.status).toBe(201);
  }

  const savePost = (who: string, id: string, body: Json) =>
    call(who, 'put', `/posts/${id}`, body);

  const keysOf = (media: unknown) => (media as Item[]).map((item) => item.id);

  async function mediaRows(): Promise<string[]> {
    const result = await admin.query<{ id: string }>(
      'select id from core.media_assets order by id',
    );
    return result.rows.map((row) => row.id);
  }

  describe('people and follows', () => {
    it('finds people by nickname or name prefix without the caller', async () => {
      const byNickname = await call('a', 'get', '/users?query=@boh');
      expect(ids(byNickname.body)).toEqual(['user-b']);
      const byName = await call('a', 'get', '/users?query=an');
      expect(ids(byName.body)).toEqual([]);
      const wildcard = await call('a', 'get', '/users?query=%25');
      expect(ids(wildcard.body)).toEqual([]);
    });

    it('pages the search by nickname', async () => {
      await admin.query(
        `update core.users set name = 'Zed' where id <> 'user-a'`,
      );
      const first = await call('a', 'get', '/users?query=zed&limit=1');
      expect(ids(first.body)).toEqual(['user-c']);
      const second = await call(
        'a',
        'get',
        `/users?query=zed&limit=1&cursor=${String(first.body.nextCursor)}`,
      );
      expect(ids(second.body)).toEqual(['user-b']);
      expect(second.body.nextCursor).toBeNull();
    });

    it('follows and unfollows idempotently and counts both sides', async () => {
      expect((await call('a', 'put', '/users/user-b/follow')).body).toEqual({
        follow: 'following',
      });
      await call('a', 'put', '/users/user-b/follow');
      const profile = await call('a', 'get', '/users/bohdan');
      expect(profile.body).toMatchObject({
        follow: 'following',
        followersCount: 1,
        followingCount: 0,
      });
      expect(
        ids((await call('b', 'get', '/users/user-b/followers')).body),
      ).toEqual(['user-a']);
      expect((await call('a', 'delete', '/users/user-b/follow')).status).toBe(
        204,
      );
      expect(
        (await call('a', 'get', '/users/bohdan')).body.followersCount,
      ).toBe(0);
    });

    it('requires a nickname to take part and never removes it', async () => {
      await admin.query(
        `update core.users set nickname = null where id = 'user-a'`,
      );
      const follow = await call('a', 'put', '/users/user-b/follow');
      expect(follow.body.code).toBe('NICKNAME_REQUIRED');
      const post = await savePost('a', P1, { text: 'hi' });
      expect(post.body.code).toBe('NICKNAME_REQUIRED');
      const removal = await call('b', 'patch', '/me', { nickname: null });
      expect(removal.body.code).toBe('NICKNAME_PERMANENT');
    });

    it('rejects following yourself', async () => {
      expect((await call('a', 'put', '/users/user-a/follow')).body.code).toBe(
        'FOLLOW_SELF',
      );
    });

    it('keeps a private profile closed until the request is accepted', async () => {
      await call('b', 'patch', '/me', { profileVisibility: 'private' });
      await savePost('b', P1, { text: 'secret' });
      expect((await call('a', 'put', '/users/user-b/follow')).body).toEqual({
        follow: 'requested',
      });
      expect((await call('a', 'get', '/users/user-b/posts')).status).toBe(403);
      expect((await call('a', 'get', '/users/user-b/followers')).status).toBe(
        403,
      );
      expect((await call('a', 'get', `/posts/${P1}`)).status).toBe(404);
      expect(ids((await call('a', 'get', '/feed')).body)).toEqual([]);
      expect(
        (await call('b', 'get', '/users/bohdan')).body.followRequestsCount,
      ).toBe(1);
      expect(ids((await call('b', 'get', '/me/follow-requests')).body)).toEqual(
        ['user-a'],
      );

      expect(
        (await call('b', 'post', '/me/follow-requests/user-a/accept')).status,
      ).toBe(204);
      expect(ids((await call('a', 'get', '/users/user-b/posts')).body)).toEqual(
        [P1],
      );
      expect(ids((await call('a', 'get', '/feed')).body)).toEqual([P1]);
    });

    it('accepts the waiting requests when the profile becomes public', async () => {
      await call('b', 'patch', '/me', { profileVisibility: 'private' });
      await call('a', 'put', '/users/user-b/follow');
      await call('b', 'patch', '/me', { profileVisibility: 'public' });
      expect((await call('a', 'get', '/users/bohdan')).body.follow).toBe(
        'following',
      );
    });

    it('a block cuts both directions and hides everything', async () => {
      await call('a', 'put', '/users/user-b/follow');
      await call('b', 'put', '/users/user-a/follow');
      await savePost('b', P1, { text: 'from b' });
      await savePost('c', P2, { text: 'from c' });
      await call('a', 'put', `/posts/${P2}/comments/${C1}`, { text: 'from a' });
      await call('a', 'put', `/posts/${P2}/like`);

      expect((await call('b', 'put', '/users/user-a/block')).status).toBe(204);

      expect((await call('a', 'get', '/users/bohdan')).status).toBe(404);
      expect((await call('a', 'get', `/posts/${P1}`)).status).toBe(404);
      expect((await call('a', 'put', '/users/user-b/follow')).status).toBe(404);
      expect(ids((await call('a', 'get', '/users?query=boh')).body)).toEqual(
        [],
      );
      expect(ids((await call('a', 'get', '/feed')).body)).toEqual([]);
      expect(
        ids((await call('b', 'get', `/posts/${P2}/comments`)).body),
      ).toEqual([]);
      expect((await call('b', 'get', `/posts/${P2}`)).body).toMatchObject({
        likeCount: 0,
        commentCount: 0,
      });
      const own = await call('b', 'get', '/users/anna');
      expect(own.body).toMatchObject({
        blockedByMe: true,
        canViewPosts: false,
        followersCount: 0,
        followingCount: 0,
      });
      expect(
        (await call('b', 'put', `/posts/${P2}/comments/${C1}/like`)).status,
      ).toBe(404);
      expect(ids((await call('b', 'get', '/me/blocks')).body)).toEqual([
        'user-a',
      ]);
      expect((await call('b', 'put', '/users/user-a/follow')).body.code).toBe(
        'USER_BLOCKED',
      );
    });
  });

  describe('posts and photos', () => {
    it('publishes once and an identical retry does not mark it edited', async () => {
      const created = await savePost('a', P1, { text: 'hello' });
      expect(created.status).toBe(201);
      const again = await savePost('a', P1, { text: 'hello' });
      expect(again.status).toBe(200);
      expect(again.body.editedAt).toBeNull();
      const edited = await savePost('a', P1, { text: 'changed' });
      expect(edited.body.editedAt).not.toBeNull();
    });

    it('refuses an empty post, a foreign post id, workout or photo', async () => {
      expect((await savePost('a', P1, {})).body.code).toBe('POST_EMPTY');
      await savePost('a', P1, { text: 'mine' });
      expect((await savePost('b', P1, { text: 'x' })).body.code).toBe(
        'POST_NOT_FOUND',
      );
      expect((await call('b', 'delete', `/posts/${P1}`)).status).toBe(404);
      await saveWorkout('a');
      expect((await savePost('b', P2, { workoutId: W1 })).body.code).toBe(
        'POST_WORKOUT_NOT_FOUND',
      );
      const foreign = await photo('a');
      expect((await savePost('b', P2, { mediaIds: [foreign] })).body.code).toBe(
        'MEDIA_NOT_FOUND',
      );
    });

    it('keeps the photos of a workout and of its post independent', async () => {
      await saveWorkout('a');
      const shared = await photo('a');
      const workoutOnly = await photo('a');
      const postOnly = await photo('a');
      const attached = await call('a', 'put', `/workouts/${W1}/media`, {
        mediaIds: [shared, workoutOnly],
      });
      expect(keysOf(attached.body.media)).toEqual([shared, workoutOnly]);

      const post = await savePost('a', P1, {
        workoutId: W1,
        mediaIds: [postOnly, shared],
      });
      expect(keysOf(post.body.media)).toEqual([postOnly, shared]);
      expect((post.body.media as Item[])[0]).toMatchObject({
        width: 800,
        height: 600,
      });

      await savePost('a', P1, { workoutId: W1, mediaIds: [postOnly] });
      const workout = await call('a', 'get', `/workouts/${W1}`);
      expect(keysOf(workout.body.media)).toEqual([shared, workoutOnly]);
      expect(storage.removed).toEqual([]);

      await call('a', 'put', `/workouts/${W1}/media`, {
        mediaIds: [workoutOnly],
      });
      expect(await mediaRows()).toEqual([workoutOnly, postOnly].sort());
      expect(storage.removed).toHaveLength(1);

      expect((await call('a', 'delete', `/workouts/${W1}`)).status).toBe(204);
      expect(await mediaRows()).toEqual([postOnly]);
      const left = await call('a', 'get', `/posts/${P1}`);
      expect(left.body.workout).toBeNull();
      expect(keysOf(left.body.media)).toEqual([postOnly]);

      expect((await call('a', 'delete', `/posts/${P1}`)).status).toBe(204);
      expect(await mediaRows()).toEqual([]);
    });

    it('pages the feed by cursor without repeats when new posts arrive', async () => {
      await call('a', 'put', '/users/user-b/follow');
      await savePost('b', P1, { text: '1' });
      await savePost('a', P2, { text: '2' });
      const first = await call('a', 'get', '/feed?limit=1');
      expect(ids(first.body)).toEqual([P2]);
      await savePost('b', P3, { text: '3' });
      const second = await call(
        'a',
        'get',
        `/feed?limit=1&cursor=${String(first.body.nextCursor)}`,
      );
      expect(ids(second.body)).toEqual([P1]);
      expect(second.body.nextCursor).toBeNull();
      expect((await call('a', 'get', '/feed?cursor=broken')).status).toBe(400);
    });
  });

  describe('workouts of other people', () => {
    beforeEach(async () => {
      await admin.query(
        `insert into core.exercises (id, owner_id, source, visibility, type, primary_muscles)
         values ($1, 'user-a', 'user', 'private', 'weight_reps', array['chest'])`,
        [OWN_A],
      );
      await admin.query(
        `insert into core.exercise_translations (exercise_id, locale, name)
         values ($1, 'en', 'My press')`,
        [OWN_A],
      );
      await saveWorkout('a', W1, OWN_A);
      const workoutPhoto = await photo('a');
      await call('a', 'put', `/workouts/${W1}/media`, {
        mediaIds: [workoutPhoto],
      });
    });

    it('shows the card and the sets in a post without notes or workout photos', async () => {
      await savePost('a', P1, { workoutId: W1 });
      const post = await call('b', 'get', `/posts/${P1}`);
      expect(post.body.media).toEqual([]);
      expect(post.body.workout).toMatchObject({
        id: W1,
        exercises: [
          { name: 'My press', setCount: 3, bestSet: { weightKg: 85, reps: 5 } },
        ],
      });
      const details = await call('b', 'get', `/posts/${P1}/workout`);
      expect(details.status).toBe(200);
      expect(details.body).toMatchObject({
        notes: null,
        templateId: null,
        media: [],
        exercises: [{ notes: null, image: null, name: 'My press' }],
      });
    });

    it('follows the workouts visibility of the profile', async () => {
      const path = `/users/user-a/workouts/${W1}`;
      expect((await call('b', 'get', path)).status).toBe(403);
      await call('b', 'put', '/users/user-a/follow');
      const details = await call('b', 'get', path);
      expect(details.body).toMatchObject({ notes: null, media: [] });
      const list = await call('b', 'get', '/users/user-a/workouts');
      expect(items(list.body)).toMatchObject([{ id: W1, notes: null }]);
      await call('a', 'patch', '/me', { workoutsVisibility: 'nobody' });
      expect((await call('b', 'get', path)).status).toBe(403);
      expect((await call('a', 'get', path)).body.notes).toBe(
        'my shoulder hurts',
      );
    });

    it('does not read a workout through the id of another user', async () => {
      await call('b', 'patch', '/me', { workoutsVisibility: 'everyone' });
      expect(
        (await call('c', 'get', `/users/user-b/workouts/${W1}`)).status,
      ).toBe(404);
      expect((await call('b', 'get', `/workouts/${W1}`)).status).toBe(404);
    });
  });

  describe('likes, comments and reports', () => {
    beforeEach(async () => {
      await savePost('a', P1, { text: 'post' });
    });

    it('likes once and returns the state', async () => {
      await call('b', 'put', `/posts/${P1}/like`);
      const again = await call('b', 'put', `/posts/${P1}/like`);
      expect(again.body).toEqual({ likeCount: 1, likedByMe: true });
      expect(ids((await call('a', 'get', `/posts/${P1}/likes`)).body)).toEqual([
        'user-b',
      ]);
      expect((await call('b', 'delete', `/posts/${P1}/like`)).body).toEqual({
        likeCount: 0,
        likedByMe: false,
      });
    });

    it('adds a comment once, lists oldest first and guards deletion', async () => {
      const path = `/posts/${P1}/comments`;
      expect(
        (await call('b', 'put', `${path}/${C1}`, { text: 'first' })).status,
      ).toBe(201);
      expect(
        (await call('b', 'put', `${path}/${C1}`, { text: 'first' })).status,
      ).toBe(200);
      await call('a', 'put', `${path}/${C2}`, { text: 'second' });
      expect(
        (await call('a', 'put', `${path}/${C1}`, { text: 'steal' })).status,
      ).toBe(404);
      expect(
        (await call('a', 'put', `${path}/${uid('cccc', 3)}`, { text: '  ' }))
          .status,
      ).toBe(400);

      const first = await call('b', 'get', `${path}?limit=1`);
      expect(items(first.body)).toMatchObject([{ id: C1, canDelete: true }]);
      const rest = await call(
        'b',
        'get',
        `${path}?limit=1&cursor=${String(first.body.nextCursor)}`,
      );
      expect(items(rest.body)).toMatchObject([{ id: C2, canDelete: false }]);

      expect((await call('b', 'delete', `${path}/${C2}`)).status).toBe(404);
      expect((await call('a', 'delete', `${path}/${C1}`)).status).toBe(204);
    });

    it('likes a comment once and only through its own post', async () => {
      const path = `/posts/${P1}/comments`;
      await call('b', 'put', `${path}/${C1}`, { text: 'one' });
      await call('a', 'put', `${path}/${C1}/like`);
      const again = await call('a', 'put', `${path}/${C1}/like`);
      expect(again.body).toEqual({ likeCount: 1, likedByMe: true });
      expect(items((await call('b', 'get', path)).body)).toMatchObject([
        { id: C1, likeCount: 1, likedByMe: false },
      ]);
      await savePost('a', P2, { text: 'other' });
      expect(
        (await call('a', 'put', `/posts/${P2}/comments/${C1}/like`)).status,
      ).toBe(404);
      expect((await call('a', 'delete', `${path}/${C1}/like`)).body).toEqual({
        likeCount: 0,
        likedByMe: false,
      });
    });

    it('previews two comments, most liked first and then newest', async () => {
      const path = `/posts/${P1}/comments`;
      const third = uid('cccc', 3);
      for (const [id, text] of [
        [C1, 'oldest'],
        [C2, 'middle'],
        [third, 'newest'],
      ] as const) {
        await call('b', 'put', `${path}/${id}`, { text });
      }
      const topOf = async () => {
        const feed = await call('a', 'get', '/feed');
        return (items(feed.body)[0]?.topComments as Item[]).map(
          (comment) => comment.id,
        );
      };
      expect(await topOf()).toEqual([third, C2]);
      await call('a', 'put', `${path}/${C1}/like`);
      expect(await topOf()).toEqual([C1, third]);
      const preview = await call('a', 'get', `/posts/${P1}`);
      expect((preview.body.topComments as Item[])[0]).toMatchObject({
        likeCount: 1,
        likedByMe: true,
        canDelete: true,
        author: { nickname: 'bohdan' },
      });
    });

    it('names up to three latest likers and drops blocked ones', async () => {
      await call('b', 'put', `/posts/${P1}/like`);
      await call('c', 'put', `/posts/${P1}/like`);
      const nicknames = async () =>
        (
          (await call('a', 'get', `/posts/${P1}`)).body.likers as {
            nickname: string;
          }[]
        ).map((liker) => liker.nickname);
      expect(await nicknames()).toEqual(['admin_c', 'bohdan']);
      await call('a', 'put', '/users/user-c/block');
      expect(await nicknames()).toEqual(['bohdan']);
    });

    it('lets only an admin see reports and hide the content', async () => {
      await call('b', 'put', `/posts/${P1}/comments/${C1}`, { text: 'rude' });
      const report = { targetType: 'post', targetId: P1, reason: 'spam' };
      expect((await call('a', 'post', '/reports', report)).body.code).toBe(
        'REPORT_SELF',
      );
      expect((await call('b', 'post', '/reports', report)).status).toBe(204);
      expect((await call('b', 'post', '/reports', report)).status).toBe(204);
      await call('a', 'post', '/reports', {
        targetType: 'comment',
        targetId: C1,
        reason: 'abuse',
      });
      expect((await call('b', 'get', '/admin/reports')).status).toBe(403);
      expect((await call('b', 'post', `/admin/posts/${P1}/hide`)).status).toBe(
        403,
      );
      const open = await call('c', 'get', '/admin/reports');
      expect(items(open.body)).toMatchObject([
        { targetType: 'post', targetNickname: 'anna', targetText: 'post' },
        { targetType: 'comment', targetNickname: 'bohdan', targetText: 'rude' },
      ]);

      expect(
        (await call('c', 'post', `/admin/comments/${C1}/hide`)).status,
      ).toBe(204);
      expect(
        ids((await call('a', 'get', `/posts/${P1}/comments`)).body),
      ).toEqual([]);
      expect((await call('c', 'post', `/admin/posts/${P1}/hide`)).status).toBe(
        204,
      );
      expect((await call('b', 'get', `/posts/${P1}`)).status).toBe(404);
      expect((await call('a', 'get', `/posts/${P1}`)).body.hidden).toBe(true);
      expect(items((await call('c', 'get', '/admin/reports')).body)).toEqual(
        [],
      );
    });
  });

  it('walks every other cursor list page by page without repeats', async () => {
    await savePost('a', P1, { text: 'post' });
    await call('b', 'put', '/users/user-a/follow');
    await call('c', 'put', '/users/user-a/follow');
    await call('a', 'put', '/users/user-b/follow');
    await call('a', 'put', '/users/user-c/follow');
    await call('b', 'put', `/posts/${P1}/like`);
    await call('c', 'put', `/posts/${P1}/like`);
    await call('b', 'post', '/reports', {
      targetType: 'post',
      targetId: P1,
      reason: 'spam',
    });
    await call('b', 'post', '/reports', {
      targetType: 'user',
      targetId: 'user-a',
      reason: 'spam',
    });

    async function walk(who: string, path: string): Promise<string[]> {
      const seen: string[] = [];
      let cursor: string | null = null;
      do {
        const page: { status: number; body: Json } = await call(
          who,
          'get',
          `${path}?limit=1${cursor === null ? '' : `&cursor=${cursor}`}`,
        );
        expect(page.status).toBe(200);
        seen.push(...ids(page.body));
        cursor = page.body.nextCursor as string | null;
      } while (cursor !== null);
      return seen;
    }

    for (const path of [
      '/users/user-a/followers',
      '/users/user-a/following',
      `/posts/${P1}/likes`,
    ]) {
      expect((await walk('a', path)).sort()).toEqual(['user-b', 'user-c']);
    }
    expect(await walk('c', '/admin/reports')).toHaveLength(2);
    await call('a', 'put', '/users/user-b/block');
    await call('a', 'put', '/users/user-c/block');
    expect((await walk('a', '/me/blocks')).sort()).toEqual([
      'user-b',
      'user-c',
    ]);
  });

  it('lets a user with social data and shared photos be erased', async () => {
    await saveWorkout('a');
    const shared = await photo('a');
    await call('a', 'put', `/workouts/${W1}/media`, { mediaIds: [shared] });
    await savePost('a', P1, { workoutId: W1, mediaIds: [shared] });
    await call('b', 'put', '/users/user-a/follow');
    await call('b', 'put', `/posts/${P1}/like`);
    await call('b', 'put', `/posts/${P1}/comments/${C1}`, { text: 'hi' });

    await app
      .get(AccountErasureRepository, { strict: false })
      .erase({ userId: 'user-a', email: 'a@example.com' });

    expect(await mediaRows()).toEqual([]);
    expect(ids((await call('b', 'get', '/feed')).body)).toEqual([]);
  });
});
