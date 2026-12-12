import { describe, expect, it } from 'vitest';
import { foodInputSchema, searchFoodsQuerySchema } from './food-input.schema';

const valid = { name: 'Курка', unit: 'g', caloriesKcal: 165 };

describe('foodInputSchema', () => {
  it('needs only the name, the unit and the calories', () => {
    expect(foodInputSchema.parse(valid)).toEqual({
      name: 'Курка',
      unit: 'g',
      base: { caloriesKcal: 165, proteinG: null, fatG: null, carbsG: null },
      note: null,
    });
  });

  it('converts values given for another amount to the base', () => {
    const parsed = foodInputSchema.parse({
      ...valid,
      caloriesKcal: 300,
      proteinG: 30,
      perAmount: 180,
    });

    expect(parsed.base).toEqual({
      caloriesKcal: 166.67,
      proteinG: 16.67,
      fatG: null,
      carbsG: null,
    });
  });

  it('keeps line breaks in the note and drops an empty one', () => {
    expect(
      foodInputSchema.parse({ ...valid, note: ' Рецепт\r\n1. Посолити ' }).note,
    ).toBe('Рецепт\n1. Посолити');
    expect(foodInputSchema.parse({ ...valid, note: '  ' }).note).toBeNull();
  });

  it('rejects a note over 2000 characters', () => {
    expect(
      foodInputSchema.safeParse({ ...valid, note: 'я'.repeat(2001) }).success,
    ).toBe(false);
  });

  it('rejects values that are too big per base amount', () => {
    expect(
      foodInputSchema.safeParse({
        ...valid,
        caloriesKcal: 9000,
        perAmount: 1,
      }).success,
    ).toBe(false);
  });

  it('rejects an empty name, an unknown unit and unknown fields', () => {
    expect(foodInputSchema.safeParse({ ...valid, name: ' ' }).success).toBe(
      false,
    );
    expect(foodInputSchema.safeParse({ ...valid, unit: 'oz' }).success).toBe(
      false,
    );
    expect(foodInputSchema.safeParse({ ...valid, meal: 'lunch' }).success).toBe(
      false,
    );
  });
});

describe('searchFoodsQuerySchema', () => {
  it('defaults to an empty query and ten items', () => {
    expect(searchFoodsQuerySchema.parse({})).toEqual({ q: '', limit: 10 });
  });
});
