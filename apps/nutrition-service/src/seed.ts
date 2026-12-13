import { baseEnvSchema } from './config';
import { runCatalogSeed } from './seeds/catalog-foods/import-catalog-foods';
import { loadSeed } from './seeds/catalog-foods/load-seed';

const seedEnvSchema = baseEnvSchema.pick({ DATABASE_URL: true });

function log(
  severity: 'INFO' | 'ERROR',
  message: string,
  extra: Record<string, unknown> = {},
): void {
  console.log(
    JSON.stringify({
      severity,
      service: 'nutrition-service',
      message,
      ...extra,
    }),
  );
}

async function main(): Promise<void> {
  const parsed = seedEnvSchema.safeParse(process.env);
  if (!parsed.success) {
    throw new Error(
      `Invalid environment: ${parsed.error.issues
        .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
        .join('; ')}`,
    );
  }
  const seed = loadSeed();
  log('INFO', 'Importing catalog foods', { total: seed.length });
  const summary = await runCatalogSeed(parsed.data.DATABASE_URL, seed);
  log('INFO', 'Catalog foods imported', summary);
}

main().catch((error: unknown) => {
  log('ERROR', error instanceof Error ? error.message : 'Seed failed');
  process.exit(1);
});
