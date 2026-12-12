import { describe, expect, it } from 'vitest';
import { scaleEntry, totalsFor, withinLimits } from './portion-totals';

const chicken = {
  caloriesKcal: 166.67,
  proteinG: 16.67,
  fatG: null,
  carbsG: 6.94,
};

describe('totalsFor', () => {
  it('computes whole calories and macros to a tenth for the amount', () => {
    expect(totalsFor(chicken, 180, 'g')).toEqual({
      caloriesKcal: 300,
      proteinG: 30,
      fatG: null,
      carbsG: 12.5,
    });
  });

  it('works per piece and per serving', () => {
    const egg = { caloriesKcal: 70, proteinG: 6, fatG: 5, carbsG: 0.5 };

    expect(totalsFor(egg, 3, 'pcs')).toEqual({
      caloriesKcal: 210,
      proteinG: 18,
      fatG: 15,
      carbsG: 1.5,
    });
    expect(totalsFor(egg, 0.5, 'serving').caloriesKcal).toBe(35);
  });

  it('keeps a missing macro missing', () => {
    expect(totalsFor(chicken, 50, 'g').fatG).toBeNull();
  });
});

describe('scaleEntry', () => {
  const entry = {
    amount: 180,
    caloriesKcal: 300,
    proteinG: 30,
    fatG: null,
    carbsG: 12.5,
  };

  it('scales from the values of the entry itself', () => {
    expect(scaleEntry(entry, 200)).toEqual({
      caloriesKcal: 333,
      proteinG: 33.3,
      fatG: null,
      carbsG: 13.9,
    });
  });

  it('gives the same values for the same amount', () => {
    expect(scaleEntry(entry, 180)).toEqual({
      caloriesKcal: 300,
      proteinG: 30,
      fatG: null,
      carbsG: 12.5,
    });
  });
});

describe('withinLimits', () => {
  it('accepts up to 10000 kcal and 1000 g of a nutrient', () => {
    expect(
      withinLimits({
        caloriesKcal: 10000,
        proteinG: 1000,
        fatG: null,
        carbsG: 0,
      }),
    ).toBe(true);
  });

  it('rejects more', () => {
    expect(
      withinLimits({
        caloriesKcal: 10001,
        proteinG: null,
        fatG: null,
        carbsG: null,
      }),
    ).toBe(false);
    expect(
      withinLimits({
        caloriesKcal: 100,
        proteinG: null,
        fatG: 1000.1,
        carbsG: null,
      }),
    ).toBe(false);
  });
});
