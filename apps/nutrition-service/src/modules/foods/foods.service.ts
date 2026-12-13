import { Injectable } from '@nestjs/common';
import { appError } from '../../common';
import type { AmountUnit, CatalogLocale } from '../../db/schema';
import {
  type Executor,
  type Transaction,
  lockXact,
  PG_UNIQUE_VIOLATION,
  pgErrorOf,
  UnitOfWork,
} from '../../db';
import { CatalogService } from './catalog.service';
import { FoodSearchService } from './food-search.service';
import type { FoodInput } from './food-input.schema';
import type {
  FoodListResponse,
  FoodResponse,
  MyFoodListResponse,
} from './food.response';
import { FoodsMapper } from './foods.mapper';
import { FoodsRepository, type FoodRow } from './foods.repository';
import { toNameKey } from './name-key';
import { usualAmountOf } from './usual-amount';

@Injectable()
export class FoodsService {
  constructor(
    private readonly foods: FoodsRepository,
    private readonly mapper: FoodsMapper,
    private readonly catalog: CatalogService,
    private readonly foodSearch: FoodSearchService,
    private readonly unitOfWork: UnitOfWork,
  ) {}

  search(
    userId: string,
    query: string,
    limit: number,
    locale: CatalogLocale,
  ): Promise<FoodListResponse> {
    return this.foodSearch.search(userId, query, limit, locale);
  }

  async listMine(
    userId: string,
    query: string,
    offset: number,
    limit: number,
  ): Promise<MyFoodListResponse> {
    const exec = this.unitOfWork.reader;
    const nameKey = toNameKey(query);
    const [rows, total] = await Promise.all([
      this.foods.listMine(exec, userId, nameKey, offset, limit),
      this.foods.countMine(exec, userId, nameKey),
    ]);
    return { items: rows.map((row) => this.mapper.toResponse(row)), total };
  }

  async get(userId: string, id: string): Promise<FoodResponse> {
    const row = await this.foods.findById(this.unitOfWork.reader, id);
    if (row?.userId !== userId) {
      throw appError('FOOD_NOT_FOUND');
    }
    return this.mapper.toResponse(row);
  }

  async save(
    userId: string,
    id: string,
    input: FoodInput,
  ): Promise<{ created: boolean; food: FoodResponse }> {
    try {
      return await this.unitOfWork.run(async (tx) => {
        await lockXact(tx, `food:${userId}`);
        const existing = await this.foods.findById(tx, id);
        if (existing && existing.userId !== userId) {
          throw appError('FOOD_NOT_FOUND');
        }
        const origin = existing ? null : input.basedOnCatalogFoodId;
        if (origin !== null) {
          await this.catalog.requireExisting(tx, origin);
        }
        const unitChanged = existing !== null && existing.unit !== input.unit;
        const row = await this.foods.upsert(
          tx,
          userId,
          id,
          {
            name: input.name,
            nameKey: toNameKey(input.name),
            unit: input.unit,
            baseCaloriesKcal: input.base.caloriesKcal,
            baseProteinG: input.base.proteinG,
            baseFatG: input.base.fatG,
            baseCarbsG: input.base.carbsG,
            note: input.note,
          },
          origin,
        );
        if (origin !== null) {
          await this.inheritUsual(tx, userId, id, origin, input.unit);
        }
        if (unitChanged) {
          await this.recount(tx, id);
        }
        const current = unitChanged
          ? await this.requireOwned(tx, userId, id)
          : row;
        return {
          created: existing === null,
          food: this.mapper.toResponse(current),
        };
      });
    } catch (error) {
      if (pgErrorOf(error)?.code === PG_UNIQUE_VIOLATION) {
        throw appError('FOOD_NAME_TAKEN');
      }
      throw error;
    }
  }

  private async inheritUsual(
    tx: Transaction,
    userId: string,
    id: string,
    catalogFoodId: string,
    unit: AmountUnit,
  ): Promise<void> {
    const usage = await this.catalog.usageOf(tx, userId, catalogFoodId);
    const source = await this.catalog.unitOf(tx, catalogFoodId);
    if (usage && source === unit) {
      await this.foods.saveUsual(
        tx,
        id,
        usage.recentAmounts,
        usage.usualAmount,
      );
    }
  }

  async remove(userId: string, id: string): Promise<void> {
    if (!(await this.foods.remove(this.unitOfWork.reader, userId, id))) {
      throw appError('FOOD_NOT_FOUND');
    }
  }

  async requireOwned(
    exec: Executor,
    userId: string,
    id: string,
  ): Promise<FoodRow> {
    const row = await this.foods.findById(exec, id);
    if (row?.userId !== userId) {
      throw appError('FOOD_NOT_FOUND');
    }
    return row;
  }

  recordUse(exec: Executor, id: string): Promise<void> {
    return this.foods.recordUse(exec, id);
  }

  async recount(exec: Executor, id: string): Promise<void> {
    const amounts = await this.foods.recentAmounts(exec, id);
    await this.foods.saveUsual(exec, id, amounts, usualAmountOf(amounts));
  }
}
