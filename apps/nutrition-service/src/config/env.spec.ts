import { describe, expect, it } from 'vitest';
import { baseEnvSchema, ENV_KEYS, validateEnv } from './env';

const valid = {
  NODE_ENV: 'production',
  PORT: '5001',
  LOG_LEVEL: 'debug',
  APP_VERSION: 'abc123',
  DATABASE_URL: 'postgresql://nutrition_svc:secret@localhost:5432/onemore',
  NEON_AUTH_URL: 'https://auth.example.test/neondb/auth',
  SERVICE_AUTH: 'google',
  SERVICE_AUTH_AUDIENCE: 'https://nutrition.example.test',
  SERVICE_AUTH_CALLERS: 'sa-core@project.iam.gserviceaccount.com',
};

describe('validateEnv', () => {
  it('accepts valid values and converts PORT to a number', () => {
    expect(validateEnv(valid)).toEqual({
      NODE_ENV: 'production',
      PORT: 5001,
      LOG_LEVEL: 'debug',
      APP_VERSION: 'abc123',
      DATABASE_URL: 'postgresql://nutrition_svc:secret@localhost:5432/onemore',
      NEON_AUTH_URL: 'https://auth.example.test/neondb/auth',
      SERVICE_AUTH: 'google',
      SERVICE_AUTH_AUDIENCE: 'https://nutrition.example.test',
      SERVICE_AUTH_CALLERS: ['sa-core@project.iam.gserviceaccount.com'],
    });
  });

  it('has no defaults: an empty environment reports every variable', () => {
    expect(() => validateEnv({})).toThrow(/^Invalid environment: /);
    for (const key of ENV_KEYS) {
      expect(() => validateEnv({})).toThrow(new RegExp(`${key}: is required`));
    }
  });

  it.each(ENV_KEYS)('throws when %s is missing', (key) => {
    const withoutKey = Object.fromEntries(
      Object.entries(valid).filter(([name]) => name !== key),
    );
    expect(() => validateEnv(withoutKey)).toThrow(
      new RegExp(`Invalid environment: ${key}: is required`),
    );
  });

  it('throws on an invalid PORT', () => {
    expect(() => validateEnv({ ...valid, PORT: 'nope' })).toThrow(
      /PORT: must be an integer between 1 and 65535/,
    );
    expect(() => validateEnv({ ...valid, PORT: '70000' })).toThrow(/PORT:/);
  });

  it('throws on an invalid NODE_ENV', () => {
    expect(() => validateEnv({ ...valid, NODE_ENV: 'staging' })).toThrow(
      /NODE_ENV:/,
    );
  });

  it('throws on an empty APP_VERSION', () => {
    expect(() => validateEnv({ ...valid, APP_VERSION: '' })).toThrow(
      /APP_VERSION: must not be empty/,
    );
  });

  it.each(['', 'not a url', 'http://localhost:5432/onemore'])(
    'throws on an invalid DATABASE_URL (%j)',
    (value) => {
      expect(() => validateEnv({ ...valid, DATABASE_URL: value })).toThrow(
        /DATABASE_URL:/,
      );
    },
  );

  it('does not put the connection string into the error message', () => {
    const secret = 'super-secret-password';
    expect(() =>
      validateEnv({
        ...valid,
        DATABASE_URL: `mysql://nutrition_svc:${secret}@localhost/onemore`,
      }),
    ).toThrow(/DATABASE_URL:/);
    try {
      validateEnv({
        ...valid,
        DATABASE_URL: `mysql://nutrition_svc:${secret}@localhost/onemore`,
      });
    } catch (error) {
      expect((error as Error).message).not.toContain(secret);
    }
  });

  it.each(['', 'not a url', 'http://auth.example.test/neondb/auth'])(
    'throws on an invalid NEON_AUTH_URL (%j)',
    (value) => {
      expect(() => validateEnv({ ...valid, NEON_AUTH_URL: value })).toThrow(
        /NEON_AUTH_URL:/,
      );
    },
  );

  it('accepts several callers and trims them', () => {
    const env = validateEnv({
      ...valid,
      SERVICE_AUTH_CALLERS: ' a@x.test , b@y.test ',
    });
    expect(env.SERVICE_AUTH_CALLERS).toEqual(['a@x.test', 'b@y.test']);
  });

  it.each(['', ' , ', 'not-an-email', 'a@x.test;b@y.test'])(
    'throws on invalid SERVICE_AUTH_CALLERS (%j)',
    (value) => {
      expect(() =>
        validateEnv({ ...valid, SERVICE_AUTH_CALLERS: value }),
      ).toThrow(/SERVICE_AUTH_CALLERS:/);
    },
  );

  it.each(['', 'not a url', 'https://nutrition.example.test/'])(
    'throws on an invalid SERVICE_AUTH_AUDIENCE (%j)',
    (value) => {
      expect(() =>
        validateEnv({ ...valid, SERVICE_AUTH_AUDIENCE: value }),
      ).toThrow(/SERVICE_AUTH_AUDIENCE:/);
    },
  );

  it('throws on an unknown SERVICE_AUTH mode', () => {
    expect(() => validateEnv({ ...valid, SERVICE_AUTH: 'basic' })).toThrow(
      /SERVICE_AUTH:/,
    );
  });

  it('refuses SERVICE_AUTH=none in production', () => {
    expect(() => validateEnv({ ...valid, SERVICE_AUTH: 'none' })).toThrow(
      /SERVICE_AUTH: must be google in production/,
    );
  });

  it('allows SERVICE_AUTH=none outside production', () => {
    expect(
      validateEnv({ ...valid, NODE_ENV: 'development', SERVICE_AUTH: 'none' })
        .SERVICE_AUTH,
    ).toBe('none');
  });
});

describe('baseEnvSchema', () => {
  it('can be narrowed for the one-shot scripts that read only DATABASE_URL', () => {
    const narrowed = baseEnvSchema.pick({ DATABASE_URL: true });

    expect(
      narrowed.safeParse({ DATABASE_URL: 'postgresql://u:p@localhost:5432/db' })
        .success,
    ).toBe(true);
  });
});
