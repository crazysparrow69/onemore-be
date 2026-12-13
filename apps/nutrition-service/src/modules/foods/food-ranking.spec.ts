import { describe, expect, it } from 'vitest';
import { rankMatches, rankRecent } from './food-ranking';
import type { FoodResponse } from './food.response';

function food(over: Partial<FoodResponse> & { id: string }): FoodResponse {
  return {
    kind: 'user',
    catalogFoodId: null,
    name: 'Банан',
    unit: 'pcs',
    base: { caloriesKcal: 100, proteinG: 1, fatG: 0, carbsG: 20 },
    note: null,
    usualAmount: null,
    recentAmounts: [],
    useCount: 0,
    lastUsedAt: null,
    ...over,
  };
}

describe('rankMatches', () => {
  it('puts names that start with the query first', () => {
    const items = rankMatches(
      [
        { food: food({ id: 'a', name: 'Зелений банан' }), prefix: false },
        {
          food: food({ id: 'b', name: 'Банан', kind: 'catalog' }),
          prefix: true,
        },
      ],
      10,
    );
    expect(items.map((item) => item.id)).toEqual(['b', 'a']);
  });

  it('prefers the most used food, then the most recent', () => {
    const items = rankMatches(
      [
        {
          food: food({
            id: 'a',
            useCount: 1,
            lastUsedAt: '2026-01-02T00:00:00Z',
          }),
          prefix: true,
        },
        {
          food: food({
            id: 'b',
            useCount: 3,
            lastUsedAt: '2026-01-01T00:00:00Z',
          }),
          prefix: true,
        },
        {
          food: food({
            id: 'c',
            useCount: 1,
            lastUsedAt: '2026-01-03T00:00:00Z',
          }),
          prefix: true,
        },
      ],
      10,
    );
    expect(items.map((item) => item.id)).toEqual(['b', 'c', 'a']);
  });

  it('shows the own food before a catalog food with the same name', () => {
    const items = rankMatches(
      [
        { food: food({ id: 'c', kind: 'catalog' }), prefix: true },
        { food: food({ id: 'u' }), prefix: true },
      ],
      10,
    );
    expect(items.map((item) => item.id)).toEqual(['u', 'c']);
  });

  it('cuts the list to the limit', () => {
    const candidates = ['a', 'b', 'c'].map((id) => ({
      food: food({ id, name: id }),
      prefix: true,
    }));
    expect(rankMatches(candidates, 2)).toHaveLength(2);
  });
});

describe('rankRecent', () => {
  it('lists the recent foods first and fills the rest with featured ones', () => {
    const items = rankRecent(
      [
        food({ id: 'old', lastUsedAt: '2026-01-01T00:00:00Z' }),
        food({
          id: 'new',
          kind: 'catalog',
          lastUsedAt: '2026-02-01T00:00:00Z',
        }),
      ],
      [
        food({ id: 'new', kind: 'catalog' }),
        food({ id: 'f1', kind: 'catalog' }),
        food({ id: 'f2', kind: 'catalog' }),
      ],
      4,
    );
    expect(items.map((item) => item.id)).toEqual(['new', 'old', 'f1', 'f2']);
  });

  it('does not exceed the limit', () => {
    const items = rankRecent(
      [food({ id: 'a', lastUsedAt: '2026-01-01T00:00:00Z' })],
      [food({ id: 'f1' }), food({ id: 'f2' })],
      2,
    );
    expect(items).toHaveLength(2);
  });
});
