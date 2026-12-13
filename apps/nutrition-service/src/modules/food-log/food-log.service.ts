import { Injectable } from '@nestjs/common';
import { requireRecordableDate, appError } from '../../common';
import { lockXact, UnitOfWork, type Transaction } from '../../db';
import { CatalogService, FoodsService, type Nutrients } from '../foods';
import { TargetsService } from '../targets';
import { remainingOf, sumTotals } from './day-totals';
import {
  MAX_ENTRIES_PER_DAY,
  type FoodEntryInput,
} from './food-entry-input.schema';
import {
  toFoodEntryResponse,
  type DayResponse,
  type DaysResponse,
  type FoodEntryResponse,
} from './food-entry.response';
import { FoodLogRepository, type EntryRow } from './food-log.repository';
import { scaleEntry, totalsFor, withinLimits } from './portion-totals';

@Injectable()
export class FoodLogService {
  constructor(
    private readonly foodLog: FoodLogRepository,
    private readonly foods: FoodsService,
    private readonly catalog: CatalogService,
    private readonly targets: TargetsService,
    private readonly unitOfWork: UnitOfWork,
  ) {}

  async save(
    userId: string,
    id: string,
    input: FoodEntryInput,
  ): Promise<{ created: boolean; entry: FoodEntryResponse }> {
    requireRecordableDate(input.localDate);
    return this.unitOfWork.run(async (tx) => {
      await lockXact(tx, `food:${userId}`);
      const existing = await this.foodLog.findById(tx, id);
      if (existing && existing.userId !== userId) {
        throw appError('FOOD_ENTRY_NOT_FOUND');
      }
      const others = await this.foodLog.countOnDate(
        tx,
        userId,
        input.localDate,
        id,
      );
      if (others >= MAX_ENTRIES_PER_DAY) {
        throw appError('FOOD_ENTRY_LIMIT_REACHED');
      }
      const values = existing
        ? this.valuesOfExisting(existing, input)
        : await this.valuesOfNew(tx, userId, input);
      const row = await this.foodLog.upsert(tx, userId, id, values);
      if (existing === null && row.userFoodId !== null) {
        await this.foods.recordUse(tx, row.userFoodId);
      }
      if (row.userFoodId !== null) {
        await this.foods.recount(tx, row.userFoodId);
      }
      if (existing === null && row.catalogFoodId !== null) {
        await this.catalog.recordUse(tx, userId, row.catalogFoodId);
      }
      if (row.catalogFoodId !== null) {
        await this.catalog.recount(tx, userId, row.catalogFoodId);
      }
      return { created: existing === null, entry: toFoodEntryResponse(row) };
    });
  }

  async remove(userId: string, id: string): Promise<void> {
    await this.unitOfWork.run(async (tx) => {
      await lockXact(tx, `food:${userId}`);
      const removed = await this.foodLog.remove(tx, userId, id);
      if (!removed) {
        throw appError('FOOD_ENTRY_NOT_FOUND');
      }
      if (removed.userFoodId !== null) {
        await this.foods.recount(tx, removed.userFoodId);
      }
      if (removed.catalogFoodId !== null) {
        await this.catalog.recount(tx, userId, removed.catalogFoodId);
      }
    });
  }

  private valuesOfExisting(existing: EntryRow, input: FoodEntryInput) {
    const totals = scaleEntry(existing, input.amount);
    this.requireWithinLimits(totals);
    return {
      localDate: input.localDate,
      meal: input.meal,
      name: existing.name,
      unit: existing.unit,
      userFoodId: existing.userFoodId,
      catalogFoodId: existing.catalogFoodId,
      amount: input.amount,
      ...totals,
    };
  }

  private async valuesOfNew(
    tx: Transaction,
    userId: string,
    input: FoodEntryInput,
  ) {
    if (input.catalogFoodId !== undefined) {
      return this.valuesOfCatalogFood(tx, userId, input, input.catalogFoodId);
    }
    if (input.foodId === undefined) {
      throw appError('FOOD_NOT_FOUND');
    }
    const food = await this.foods.requireOwned(tx, userId, input.foodId);
    const totals = totalsFor(
      {
        caloriesKcal: food.baseCaloriesKcal,
        proteinG: food.baseProteinG,
        fatG: food.baseFatG,
        carbsG: food.baseCarbsG,
      },
      input.amount,
      food.unit,
    );
    this.requireWithinLimits(totals);
    return {
      localDate: input.localDate,
      meal: input.meal,
      name: food.name,
      unit: food.unit,
      userFoodId: food.id,
      catalogFoodId: null,
      amount: input.amount,
      ...totals,
    };
  }

  private async valuesOfCatalogFood(
    tx: Transaction,
    userId: string,
    input: FoodEntryInput,
    catalogFoodId: string,
  ) {
    const { food, name } = await this.catalog.require(
      tx,
      userId,
      catalogFoodId,
      input.locale,
    );
    const totals = totalsFor(
      {
        caloriesKcal: food.baseCaloriesKcal,
        proteinG: food.baseProteinG,
        fatG: food.baseFatG,
        carbsG: food.baseCarbsG,
      },
      input.amount,
      food.unit,
    );
    this.requireWithinLimits(totals);
    return {
      localDate: input.localDate,
      meal: input.meal,
      name,
      unit: food.unit,
      userFoodId: null,
      catalogFoodId: food.id,
      amount: input.amount,
      ...totals,
    };
  }

  private requireWithinLimits(totals: Nutrients): void {
    if (!withinLimits(totals)) {
      throw appError('FOOD_PORTION_TOO_LARGE');
    }
  }

  async day(userId: string, date: string): Promise<DayResponse> {
    const rows = await this.foodLog.listOnDate(
      this.unitOfWork.reader,
      userId,
      date,
    );
    const target = await this.targets.activeOn(userId, date);
    const totals = sumTotals(rows);
    return {
      date,
      entries: rows.map(toFoodEntryResponse),
      totals,
      target,
      remaining: target ? remainingOf(target, totals) : null,
    };
  }

  async days(userId: string, from: string, to: string): Promise<DaysResponse> {
    const aggregates = await this.foodLog.aggregate(
      this.unitOfWork.reader,
      userId,
      from,
      to,
    );
    const targetOn = await this.targets.lookupFor(userId, from, to);
    return {
      items: aggregates.map((day) => ({
        date: day.localDate,
        entryCount: day.entryCount,
        totals: {
          caloriesKcal: day.caloriesKcal,
          proteinG: Math.round(day.proteinG * 10) / 10,
          fatG: Math.round(day.fatG * 10) / 10,
          carbsG: Math.round(day.carbsG * 10) / 10,
        },
        target: targetOn(day.localDate),
      })),
    };
  }
}
