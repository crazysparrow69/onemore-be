import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { cursorParam, encodeCursor, sliceCursorPage } from './cursor';

const ID = '0198b2c0-0000-7000-8000-000000000001';

describe('cursor', () => {
  const schema = cursorParam(z.uuid());

  it('round-trips the time with milliseconds and the id', () => {
    const at = new Date('2026-11-30T10:11:12.345Z');
    expect(schema.parse(encodeCursor({ at, id: ID }))).toEqual({ at, id: ID });
  });

  it.each([
    'garbage',
    Buffer.from('{}').toString('base64url'),
    encodeCursor({ at: new Date(0), id: 'not-a-uuid' }),
  ])('rejects %s', (value) => {
    expect(schema.safeParse(value).success).toBe(false);
  });

  it('keeps a next cursor only when there is one more row', () => {
    const next = (row: number) => String(row);
    expect(sliceCursorPage([1, 2, 3], 2, next)).toEqual({
      items: [1, 2],
      nextCursor: '2',
    });
    expect(sliceCursorPage([1, 2], 2, next)).toEqual({
      items: [1, 2],
      nextCursor: null,
    });
  });
});
