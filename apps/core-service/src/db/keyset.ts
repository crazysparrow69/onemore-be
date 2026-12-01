import { asc, desc, sql, type Column, type SQL } from 'drizzle-orm';
import type { Cursor } from '../common';

export function keyset(
  columns: { at: Column; id: Column },
  direction: 'newest-first' | 'oldest-first',
  cursor: Cursor | undefined,
): { after: SQL | undefined; orderBy: [SQL, SQL] } {
  const newest = direction === 'newest-first';
  const order = newest ? desc : asc;
  return {
    after:
      cursor &&
      sql`(${columns.at}, ${columns.id}) ${sql.raw(newest ? '<' : '>')} (${cursor.at.toISOString()}::timestamptz, ${cursor.id})`,
    orderBy: [order(columns.at), order(columns.id)],
  };
}
