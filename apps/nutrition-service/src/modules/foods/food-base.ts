import type { AmountUnit } from '../../db/schema';
import { BASE_AMOUNTS } from './foods.constants';

export type Nutrients = {
  caloriesKcal: number;
  proteinG: number | null;
  fatG: number | null;
  carbsG: number | null;
};

export function baseAmountOf(unit: AmountUnit): number {
  return BASE_AMOUNTS[unit];
}

const hundredth = (value: number): number => Math.round(value * 100) / 100;

export function normalizeToBase(
  values: Nutrients,
  perAmount: number,
  unit: AmountUnit,
): Nutrients {
  const factor = baseAmountOf(unit) / perAmount;
  const scale = (value: number | null) =>
    value === null ? null : hundredth(value * factor);
  return {
    caloriesKcal: hundredth(values.caloriesKcal * factor),
    proteinG: scale(values.proteinG),
    fatG: scale(values.fatG),
    carbsG: scale(values.carbsG),
  };
}
