import { z } from 'zod';
import { MAX_CURSOR_LENGTH } from './common.constants';

export type Cursor = { at: Date; id: string };

export type CursorPage<T> = { items: T[]; nextCursor: string | null };

export function encodeCursor(cursor: Cursor): string {
  return Buffer.from(
    JSON.stringify([cursor.at.toISOString(), cursor.id]),
  ).toString('base64url');
}

function decodeCursor(value: string): unknown {
  try {
    return JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
}

export function cursorParam(id: z.ZodType<string, string>) {
  const parts = z.tuple([z.iso.datetime(), id]);
  return z
    .string()
    .max(MAX_CURSOR_LENGTH)
    .transform((value, context): Cursor => {
      const parsed = parts.safeParse(decodeCursor(value));
      if (!parsed.success) {
        context.addIssue({ code: 'custom', message: 'is not a valid cursor' });
        return z.NEVER;
      }
      const [at, last] = parsed.data;
      return { at: new Date(at), id: last };
    });
}

export function limitParam(options: {
  defaultLimit: number;
  maxLimit: number;
}) {
  return z.coerce
    .number()
    .int()
    .min(1)
    .max(options.maxLimit)
    .default(options.defaultLimit);
}

export function sliceCursorPage<T>(
  rows: readonly T[],
  limit: number,
  nextOf: (row: T) => string,
): CursorPage<T> {
  const items = rows.slice(0, limit);
  const last = items.at(-1);
  return {
    items,
    nextCursor: rows.length > limit && last !== undefined ? nextOf(last) : null,
  };
}
