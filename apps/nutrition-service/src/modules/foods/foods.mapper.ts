import { Injectable } from '@nestjs/common';
import type { FoodResponse } from './food.response';
import type { FoodRow } from './foods.repository';

@Injectable()
export class FoodsMapper {
  toResponse(row: FoodRow): FoodResponse {
    return {
      id: row.id,
      kind: 'user',
      catalogFoodId: row.catalogFoodId,
      name: row.name,
      unit: row.unit,
      base: {
        caloriesKcal: row.baseCaloriesKcal,
        proteinG: row.baseProteinG,
        fatG: row.baseFatG,
        carbsG: row.baseCarbsG,
      },
      note: row.note,
      usualAmount: row.usualAmount,
      recentAmounts: row.recentAmounts,
      useCount: row.useCount,
      lastUsedAt: row.lastUsedAt.toISOString(),
    };
  }
}
