import { baseAmountOf, MAX_KCAL, MAX_MACRO_G, type Nutrients } from '../foods';
import type { AmountUnit } from '../../db/schema';

const tenth = (value: number): number => Math.round(value * 10) / 10;

function scaleBy(values: Nutrients, ratio: number): Nutrients {
  const scale = (value: number | null) =>
    value === null ? null : tenth(value * ratio);
  return {
    caloriesKcal: Math.round(values.caloriesKcal * ratio),
    proteinG: scale(values.proteinG),
    fatG: scale(values.fatG),
    carbsG: scale(values.carbsG),
  };
}

export function totalsFor(
  base: Nutrients,
  amount: number,
  unit: AmountUnit,
): Nutrients {
  return scaleBy(base, amount / baseAmountOf(unit));
}

export function scaleEntry(
  entry: Nutrients & { amount: number },
  amount: number,
): Nutrients {
  return scaleBy(entry, amount / entry.amount);
}

export function withinLimits(totals: Nutrients): boolean {
  const macros = [totals.proteinG, totals.fatG, totals.carbsG];
  return (
    totals.caloriesKcal <= MAX_KCAL &&
    macros.every((value) => value === null || value <= MAX_MACRO_G)
  );
}
