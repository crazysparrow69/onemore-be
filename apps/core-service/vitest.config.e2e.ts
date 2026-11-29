import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/**/*.e2e-spec.ts'],
    root: '.',
    env: {
      NODE_ENV: 'test',
      PORT: '8080',
      LOG_LEVEL: 'error',
      APP_VERSION: 'e2e-version',
      // The pool connects lazily: /health never reaches this address.
      DATABASE_URL: 'postgresql://e2e:e2e@127.0.0.1:1/e2e',
      NEON_AUTH_URL: 'https://auth.example.test/neondb/auth',
      CLOUDINARY_CLOUD_NAME: 'e2e',
      CLOUDINARY_API_KEY: '1',
      CLOUDINARY_API_SECRET: 'e2e',
      CLOUDINARY_FOLDER: 'e2e',
      RESEND_API_KEY: 'e2e',
      MAIL_DOMAIN: 'e2e.example.com',
      MAIL_FROM_NAME: 'e2e',
      NUTRITION_SERVICE_URL: 'https://nutrition.example.test',
      SERVICE_AUTH: 'none',
      NEON_API_KEY: 'e2e',
      NEON_PROJECT_ID: 'e2e-project',
      NEON_AUTH_BRANCH_ID: 'br-e2e',
    },
  },
  plugins: [
    swc.vite({
      module: { type: 'es6' },
      jsc: {
        target: 'es2023',
        parser: {
          syntax: 'typescript',
          decorators: true,
        },
        transform: {
          legacyDecorator: true,
          decoratorMetadata: true,
        },
      },
    }),
  ],
});
