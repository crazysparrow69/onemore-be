import { z } from 'zod';
import { SERVICE_AUTH_MODES } from '../modules/service-auth/service-auth.constants';

const required = { error: 'is required' } as const;

const port = z.string(required).transform((value, ctx) => {
  if (!/^[1-9]\d{0,4}$/.test(value) || Number(value) > 65535) {
    ctx.addIssue({
      code: 'custom',
      message: 'must be an integer between 1 and 65535',
    });
    return z.NEVER;
  }
  return Number(value);
});

const postgresUrl = z
  .string(required)
  .min(1, 'must not be empty')
  .refine(
    (value) => {
      try {
        const { protocol } = new URL(value);
        return protocol === 'postgresql:' || protocol === 'postgres:';
      } catch {
        return false;
      }
    },
    { message: 'must be a postgresql:// connection string' },
  );

const httpsUrl = z
  .string(required)
  .min(1, 'must not be empty')
  .refine(
    (value) => {
      try {
        const url = new URL(value);
        return url.protocol === 'https:' && url.hostname.length > 0;
      } catch {
        return false;
      }
    },
    { message: 'must be an https URL' },
  );

const serviceUrl = z
  .string(required)
  .min(1, 'must not be empty')
  .refine(
    (value) => {
      try {
        const url = new URL(value);
        return (
          (url.protocol === 'https:' || url.protocol === 'http:') &&
          url.hostname.length > 0
        );
      } catch {
        return false;
      }
    },
    { message: 'must be an http(s) URL' },
  )
  .refine((value) => !value.endsWith('/'), {
    message: 'must not end with /',
  });

const neonId = z
  .string(required)
  .regex(/^[a-z0-9-]+$/i, 'must contain only letters, digits and -');

const cloudName = z
  .string(required)
  .regex(/^[a-z0-9_-]+$/i, 'must contain only letters, digits, _ and -');

const apiKey = z.string(required).regex(/^\d+$/, 'must contain only digits');

const mediaFolder = z
  .string(required)
  .regex(/^[a-z0-9_-]+$/, 'must contain only a-z, 0-9, _ and -');

export const baseEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production'], required),
  PORT: port,
  LOG_LEVEL: z.enum(
    ['fatal', 'error', 'warn', 'info', 'debug', 'trace'],
    required,
  ),
  APP_VERSION: z.string(required).min(1, 'must not be empty'),
  DATABASE_URL: postgresUrl,
  NEON_AUTH_URL: httpsUrl,
  CLOUDINARY_CLOUD_NAME: cloudName,
  CLOUDINARY_API_KEY: apiKey,
  CLOUDINARY_API_SECRET: z.string(required).min(1, 'must not be empty'),
  CLOUDINARY_FOLDER: mediaFolder,
  RESEND_API_KEY: z.string(required).min(1, 'must not be empty'),
  MAIL_DOMAIN: z
    .string(required)
    .regex(
      /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/,
      'must be a domain name',
    ),
  MAIL_FROM_NAME: z
    .string(required)
    .regex(/^[^<>\r\n",]{1,60}$/, 'must be a plain sender name'),
  NUTRITION_SERVICE_URL: serviceUrl,
  SERVICE_AUTH: z.enum(SERVICE_AUTH_MODES, required),
  NEON_API_KEY: z.string(required).min(1, 'must not be empty'),
  NEON_PROJECT_ID: neonId,
  NEON_AUTH_BRANCH_ID: neonId,
});

export const envSchema = baseEnvSchema.refine(
  (env) => env.NODE_ENV !== 'production' || env.SERVICE_AUTH !== 'none',
  {
    path: ['SERVICE_AUTH'],
    message: 'must be google in production',
  },
);

export const ENV_KEYS = Object.keys(baseEnvSchema.shape);

export type Env = z.infer<typeof envSchema>;

export function validateEnv(config: Record<string, unknown>): Env {
  const parsed = envSchema.safeParse(config);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment: ${details}`);
  }
  return parsed.data;
}
