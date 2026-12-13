import { Injectable } from '@nestjs/common';
import type { FoodResponse } from './food.response';
import type { CatalogHit } from './catalog.repository';

@Injectable()
export class CatalogMapper {
  toResponse({ food, name, usage }: CatalogHit): FoodResponse {
    return {
      id: food.id,
      kind: 'catalog',
      catalogFoodId: null,
      name,
      unit: food.unit,
      base: {
        caloriesKcal: food.baseCaloriesKcal,
        proteinG: food.baseProteinG,
        fatG: food.baseFatG,
        carbsG: food.baseCarbsG,
      },
      note: null,
      usualAmount: usage?.usualAmount ?? food.defaultAmount,
      recentAmounts: usage?.recentAmounts ?? [],
      useCount: usage?.useCount ?? 0,
      lastUsedAt: usage?.lastUsedAt.toISOString() ?? null,
    };
  }
}
