import { baseEnvSchema } from './config';
import { setUserRole } from './admin-role/set-user-role';
import { USER_ROLES, type UserRole } from './db/schema';

const roleEnvSchema = baseEnvSchema.pick({ DATABASE_URL: true });

function log(
  severity: 'INFO' | 'ERROR',
  message: string,
  extra: Record<string, unknown> = {},
): void {
  console.log(
    JSON.stringify({ severity, service: 'core-service', message, ...extra }),
  );
}

function isRole(value: string | undefined): value is UserRole {
  return USER_ROLES.some((role) => role === value);
}

async function main(): Promise<void> {
  const parsed = roleEnvSchema.safeParse(process.env);
  if (!parsed.success) {
    throw new Error(
      `Invalid environment: ${parsed.error.issues
        .map((i) => `${i.path.join('.')}: ${i.message}`)
        .join('; ')}`,
    );
  }
  const [email, role] = process.argv.slice(2);
  if (!email || !isRole(role)) {
    throw new Error(`Usage: pnpm admin:role <email> <${USER_ROLES.join('|')}>`);
  }
  const change = await setUserRole(parsed.data.DATABASE_URL, email, role);
  log('INFO', 'Role set', change);
}

main().catch((error: unknown) => {
  log('ERROR', error instanceof Error ? error.message : 'Role change failed');
  process.exit(1);
});
