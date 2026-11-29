import { SQLSTATE } from './database.constants';

export type PgError = { code: string; constraint: string | undefined };

export function pgErrorOf(error: unknown): PgError | undefined {
  let current = error;
  while (typeof current === 'object' && current !== null) {
    if (
      'code' in current &&
      typeof current.code === 'string' &&
      SQLSTATE.test(current.code)
    ) {
      return {
        code: current.code,
        constraint:
          'constraint' in current && typeof current.constraint === 'string'
            ? current.constraint
            : undefined,
      };
    }
    current = 'cause' in current ? current.cause : undefined;
  }
  return undefined;
}
