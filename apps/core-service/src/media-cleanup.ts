import { NestFactory } from '@nestjs/core';
import {
  describeError,
  ABANDONED_UPLOAD_HOURS,
  MediaService,
  HOUR_MS,
} from './modules/media';
import { AppModule } from './app.module';

function log(
  severity: 'INFO' | 'ERROR',
  message: string,
  extra: Record<string, unknown> = {},
): void {
  console.log(
    JSON.stringify({ severity, service: 'core-service', message, ...extra }),
  );
}

async function main(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['warn', 'error'],
  });
  try {
    const abandonedBefore = new Date(
      Date.now() - ABANDONED_UPLOAD_HOURS * HOUR_MS,
    );
    const summary = await app.get(MediaService).collectGarbage(abandonedBefore);
    log('INFO', 'Media cleanup finished', summary);
  } finally {
    await app.close();
  }
}

main().catch((error: unknown) => {
  log('ERROR', describeError(error, 'Cleanup failed'));
  process.exit(1);
});
