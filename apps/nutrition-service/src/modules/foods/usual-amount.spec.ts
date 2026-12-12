import { describe, expect, it } from 'vitest';
import { usualAmountOf } from './usual-amount';

describe('usualAmountOf', () => {
  it('is empty without entries', () => {
    expect(usualAmountOf([])).toBeNull();
  });

  it('takes the latest amount while there are fewer than three', () => {
    expect(usualAmountOf([140])).toBe(140);
    expect(usualAmountOf([140, 180])).toBe(140);
  });

  it('takes the median of three', () => {
    expect(usualAmountOf([250, 180, 180])).toBe(180);
    expect(usualAmountOf([140, 180, 250])).toBe(180);
  });

  it('is not moved by one rare big portion among five', () => {
    expect(usualAmountOf([250, 180, 180, 180, 180])).toBe(180);
  });

  it('takes the fresher of the two middle amounts for an even count', () => {
    expect(usualAmountOf([200, 100, 300, 400])).toBe(200);
    expect(usualAmountOf([300, 100, 400, 200])).toBe(300);
  });
});
