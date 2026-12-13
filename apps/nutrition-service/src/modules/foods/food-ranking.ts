import type { FoodResponse } from './food.response';

export type RankedFood = {
  food: FoodResponse;
  prefix: boolean;
};

function timeOf(food: FoodResponse): number {
  return food.lastUsedAt === null ? 0 : Date.parse(food.lastUsedAt);
}

function byKindThenName(a: FoodResponse, b: FoodResponse): number {
  if (a.kind !== b.kind) {
    return a.kind === 'user' ? -1 : 1;
  }
  return a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
}

export function rankMatches(
  candidates: RankedFood[],
  limit: number,
): FoodResponse[] {
  return candidates
    .toSorted(
      (a, b) =>
        Number(b.prefix) - Number(a.prefix) ||
        b.food.useCount - a.food.useCount ||
        timeOf(b.food) - timeOf(a.food) ||
        byKindThenName(a.food, b.food),
    )
    .slice(0, limit)
    .map(({ food }) => food);
}

export function rankRecent(
  recent: FoodResponse[],
  featured: FoodResponse[],
  limit: number,
): FoodResponse[] {
  const used = recent
    .toSorted((a, b) => timeOf(b) - timeOf(a) || byKindThenName(a, b))
    .slice(0, limit);
  const taken = new Set(used.map((food) => food.id));
  const rest = featured.filter((food) => !taken.has(food.id));
  return [...used, ...rest].slice(0, limit);
}
