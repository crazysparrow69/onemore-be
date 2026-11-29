import { describe, expect, it } from 'vitest';
import { baseEnvSchema, ENV_KEYS, validateEnv } from './env';

const valid = {
  NODE_ENV: 'production',
  PORT: '5001',
  LOG_LEVEL: 'debug',
  APP_VERSION: 'abc123',
  DATABASE_URL: 'postgresql://core_svc:secret@localhost:5432/onemore',
  NEON_AUTH_URL: 'https://auth.example.test/neondb/auth',
  CLOUDINARY_CLOUD_NAME: 'demo-cloud',
  CLOUDINARY_API_KEY: '123456789012345',
  CLOUDINARY_API_SECRET: 'secret-value',
  CLOUDINARY_FOLDER: 'onemore-test',
  RESEND_API_KEY: 're_test_key',
  MAIL_DOMAIN: 'mail.example.test',
  MAIL_FROM_NAME: 'onemore',
  NUTRITION_SERVICE_URL: 'https://nutrition.example.test',
  SERVICE_AUTH: 'google',
  NEON_API_KEY: 'napi_test_key',
  NEON_PROJECT_ID: 'proud-sun-123456',
  NEON_AUTH_BRANCH_ID: 'br-cool-water-123456',
};

describe('validateEnv', () => {
  it('accepts valid values and converts PORT to a number', () => {
    expect(validateEnv(valid)).toEqual({
      NODE_ENV: 'production',
      PORT: 5001,
      LOG_LEVEL: 'debug',
      APP_VERSION: 'abc123',
      DATABASE_URL: 'postgresql://core_svc:secret@localhost:5432/onemore',
      NEON_AUTH_URL: 'https://auth.example.test/neondb/auth',
      CLOUDINARY_CLOUD_NAME: 'demo-cloud',
      CLOUDINARY_API_KEY: '123456789012345',
      CLOUDINARY_API_SECRET: 'secret-value',
      CLOUDINARY_FOLDER: 'onemore-test',
      RESEND_API_KEY: 're_test_key',
      MAIL_DOMAIN: 'mail.example.test',
      MAIL_FROM_NAME: 'onemore',
      NUTRITION_SERVICE_URL: 'https://nutrition.example.test',
      SERVICE_AUTH: 'google',
      NEON_API_KEY: 'napi_test_key',
      NEON_PROJECT_ID: 'proud-sun-123456',
      NEON_AUTH_BRANCH_ID: 'br-cool-water-123456',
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
        DATABASE_URL: `mysql://core_svc:${secret}@localhost/onemore`,
      }),
    ).toThrow(/DATABASE_URL:/);
    try {
      validateEnv({
        ...valid,
        DATABASE_URL: `mysql://core_svc:${secret}@localhost/onemore`,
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
  it.each([
    ['CLOUDINARY_CLOUD_NAME', 'bad name'],
    ['CLOUDINARY_API_KEY', 'abc'],
    ['CLOUDINARY_API_SECRET', ''],
    ['CLOUDINARY_FOLDER', 'Bad/Folder'],
    ['RESEND_API_KEY', ''],
    ['MAIL_DOMAIN', 'not a domain'],
    ['MAIL_FROM_NAME', 'a <b>'],
  ])('throws on an invalid %s (%j)', (key, value) => {
    expect(() => validateEnv({ ...valid, [key]: value })).toThrow(
      new RegExp(`${key}:`),
    );
  });

  it('does not put the Cloudinary secret into the error message', () => {
    try {
      validateEnv({ ...valid, CLOUDINARY_API_KEY: 'secret-looking-value' });
    } catch (error) {
      expect((error as Error).message).not.toContain('secret-value');
    }
  });

  it.each([
    '',
    'not a url',
    'ftp://nutrition.example.test',
    'https://nutrition.example.test/',
  ])('throws on an invalid NUTRITION_SERVICE_URL (%j)', (value) => {
    expect(() =>
      validateEnv({ ...valid, NUTRITION_SERVICE_URL: value }),
    ).toThrow(/NUTRITION_SERVICE_URL:/);
  });

  it('accepts a local http NUTRITION_SERVICE_URL', () => {
    expect(
      validateEnv({
        ...valid,
        NODE_ENV: 'development',
        NUTRITION_SERVICE_URL: 'http://localhost:5003',
      }).NUTRITION_SERVICE_URL,
    ).toBe('http://localhost:5003');
  });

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

  it.each(['NEON_PROJECT_ID', 'NEON_AUTH_BRANCH_ID'])(
    'throws on an invalid %s',
    (key) => {
      expect(() => validateEnv({ ...valid, [key]: 'a/b' })).toThrow(
        new RegExp(`${key}:`),
      );
    },
  );

  it('throws on an empty NEON_API_KEY', () => {
    expect(() => validateEnv({ ...valid, NEON_API_KEY: '' })).toThrow(
      /NEON_API_KEY: must not be empty/,
    );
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
