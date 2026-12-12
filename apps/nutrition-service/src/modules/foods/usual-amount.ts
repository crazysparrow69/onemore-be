import { MEDIAN_MIN_AMOUNTS } from './foods.constants';

export function usualAmountOf(amounts: readonly number[]): number | null {
  const [latest] = amounts;
  if (latest === undefined) {
    return null;
  }
  if (amounts.length < MEDIAN_MIN_AMOUNTS) {
    return latest;
  }
  const byValue = amounts
    .map((amount, age) => ({ amount, age }))
    .toSorted((a, b) => a.amount - b.amount || a.age - b.age);
  const upper = byValue[Math.floor(byValue.length / 2)];
  const lower = byValue[Math.ceil(byValue.length / 2) - 1];
  if (upper === undefined || lower === undefined) {
    return latest;
  }
  return lower.age <= upper.age ? lower.amount : upper.amount;
}
