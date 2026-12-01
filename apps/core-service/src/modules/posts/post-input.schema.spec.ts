import { describe, expect, it } from 'vitest';
import { postInputSchema } from './post-input.schema';

const PHOTO = '0198b2c0-0000-7000-8000-000000000001';

describe('postInputSchema', () => {
  it('trims the text, keeps its lines and turns blank text into null', () => {
    expect(postInputSchema.parse({ text: '  a\n\nb  ' }).text).toBe('a\n\nb');
    expect(postInputSchema.parse({ text: '   ' })).toEqual({
      text: null,
      workoutId: null,
      mediaIds: [],
    });
  });

  it.each([
    { text: 'x'.repeat(2201) },
    { mediaIds: [PHOTO, PHOTO] },
    { mediaIds: Array.from({ length: 11 }, () => crypto.randomUUID()) },
    { authorId: 'someone' },
  ])('rejects %o', (input) => {
    expect(postInputSchema.safeParse(input).success).toBe(false);
  });
});
