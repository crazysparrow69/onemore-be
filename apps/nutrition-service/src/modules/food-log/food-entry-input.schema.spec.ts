import { describe, expect, it } from 'vitest';
import {
  daysQuerySchema,
  foodEntryInputSchema,
} from './food-entry-input.schema';

const valid = {
  localDate: '2026-11-27',
  meal: 'breakfast',
  foodId: '0197a3a0-0000-7000-8000-000000000001',
  amount: 150,
};

describe('foodEntryInputSchema', () => {
  it('needs the date, the meal, the food and the amount', () => {
    expect(foodEntryInputSchema.parse(valid)).toEqual({
      ...valid,
      locale: 'en',
    });
  });

  it('takes a catalog food instead of a food of the caller', () => {
    const rest = {
      localDate: valid.localDate,
      meal: valid.meal,
      amount: valid.amount,
    };
    const catalogFoodId = '0197a3a0-0000-7000-8000-000000000002';
    const parsed = foodEntryInputSchema.parse({
      ...rest,
      catalogFoodId,
      locale: 'uk',
    });
    expect(parsed.catalogFoodId).toBe(catalogFoodId);
    expect(parsed.locale).toBe('uk');
  });

  it('rejects both a food of the caller and a catalog food', () => {
    expect(
      foodEntryInputSchema.safeParse({
        ...valid,
        catalogFoodId: '0197a3a0-0000-7000-8000-000000000002',
      }).success,
    ).toBe(false);
  });

  it('rounds the amount to a tenth', () => {
    expect(foodEntryInputSchema.parse({ ...valid, amount: 12.34 }).amount).toBe(
      12.3,
    );
  });

  it('rejects a zero or too small amount and one above the limit', () => {
    for (const amount of [0, -5, 0.04, 100000]) {
      expect(foodEntryInputSchema.safeParse({ ...valid, amount }).success).toBe(
        false,
      );
    }
  });

  it('takes no food for an edit, but not a food that is not an id', () => {
    const withoutFood = { ...valid, foodId: undefined };
    expect(foodEntryInputSchema.safeParse(withoutFood).success).toBe(true);
    expect(
      foodEntryInputSchema.safeParse({ ...valid, foodId: 'x' }).success,
    ).toBe(false);
  });

  it('rejects an unknown meal and unknown fields', () => {
    expect(
      foodEntryInputSchema.safeParse({ ...valid, meal: 'brunch' }).success,
    ).toBe(false);
    expect(
      foodEntryInputSchema.safeParse({ ...valid, caloriesKcal: 100 }).success,
    ).toBe(false);
  });
});

describe('daysQuerySchema', () => {
  it('accepts a range of up to 62 days', () => {
    expect(
      daysQuerySchema.safeParse({ from: '2026-11-01', to: '2027-01-01' })
        .success,
    ).toBe(true);
    expect(
      daysQuerySchema.safeParse({ from: '2026-11-01', to: '2027-01-02' })
        .success,
    ).toBe(false);
  });

  it('rejects a reversed range', () => {
    expect(
      daysQuerySchema.safeParse({ from: '2026-11-10', to: '2026-11-01' })
        .success,
    ).toBe(false);
  });
});
