import type { AmountUnit } from '../../db/schema';

export const FOOD_KINDS = ['user', 'catalog'] as const;
export type FoodKind = (typeof FOOD_KINDS)[number];

export const FOOD_NAME_MAX = 200;
export const FOOD_NOTE_MAX = 2000;
export const MAX_KCAL = 10000;
export const MAX_MACRO_G = 1000;
export const MAX_AMOUNT = 99999;
export const MIN_AMOUNT = 0.1;

export const SEARCH_QUERY_MAX = 100;
export const SEARCH_LIMIT_DEFAULT = 10;
export const SEARCH_LIMIT_MAX = 20;

export const RECENT_AMOUNTS_LIMIT = 5;
export const MEDIAN_MIN_AMOUNTS = 3;

export const BASE_AMOUNTS: Record<AmountUnit, number> = {
  g: 100,
  ml: 100,
  pcs: 1,
  serving: 1,
};

export const MY_FOODS_LIMIT_DEFAULT = 30;
export const MY_FOODS_LIMIT_MAX = 100;
export const DEFAULT_LOCALE = 'en';
