import { describe, expect, it } from 'vitest';
import { baseAmountOf, normalizeToBase } from './food-base';

describe('baseAmountOf', () => {
  it('is 100 for g and ml and 1 for pcs and serving', () => {
    expect(baseAmountOf('g')).toBe(100);
    expect(baseAmountOf('ml')).toBe(100);
    expect(baseAmountOf('pcs')).toBe(1);
    expect(baseAmountOf('serving')).toBe(1);
  });
});

describe('normalizeToBase', () => {
  const values = {
    caloriesKcal: 300,
    proteinG: 30,
    fatG: null,
    carbsG: 12.5,
  };

  it('converts values given for 180 g to 100 g with two decimals', () => {
    expect(normalizeToBase(values, 180, 'g')).toEqual({
      caloriesKcal: 166.67,
      proteinG: 16.67,
      fatG: null,
      carbsG: 6.94,
    });
  });

  it('keeps values given for the base amount as they are', () => {
    expect(normalizeToBase(values, 100, 'ml')).toEqual(values);
    expect(normalizeToBase(values, 1, 'pcs')).toEqual(values);
  });

  it('converts a pack of 4 pieces to one piece', () => {
    expect(normalizeToBase(values, 4, 'pcs').caloriesKcal).toBe(75);
  });
});
