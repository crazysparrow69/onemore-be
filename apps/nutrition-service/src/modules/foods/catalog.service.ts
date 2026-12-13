import { Injectable } from '@nestjs/common';
import { appError } from '../../common';
import { type Executor, UnitOfWork } from '../../db';
import type { AmountUnit, CatalogLocale } from '../../db/schema';
import {
  CatalogRepository,
  type CatalogHit,
  type UsageRow,
} from './catalog.repository';
import { CatalogMapper } from './catalog.mapper';
import type { RankedFood } from './food-ranking';
import type { FoodResponse } from './food.response';
import { usualAmountOf } from './usual-amount';

@Injectable()
export class CatalogService {
  constructor(
    private readonly catalog: CatalogRepository,
    private readonly mapper: CatalogMapper,
    private readonly unitOfWork: UnitOfWork,
  ) {}

  async get(
    userId: string,
    id: string,
    locale: CatalogLocale,
  ): Promise<FoodResponse> {
    const hit = await this.require(this.unitOfWork.reader, userId, id, locale);
    return this.mapper.toResponse(hit);
  }

  async require(
    exec: Executor,
    userId: string,
    id: string,
    locale: CatalogLocale,
  ): Promise<CatalogHit> {
    const hit = await this.catalog.findById(exec, userId, locale, id);
    if (!hit) {
      throw appError('CATALOG_FOOD_NOT_FOUND');
    }
    return hit;
  }

  async requireExisting(exec: Executor, id: string): Promise<void> {
    if (!(await this.catalog.exists(exec, id))) {
      throw appError('CATALOG_FOOD_NOT_FOUND');
    }
  }

  async unitOf(exec: Executor, id: string): Promise<AmountUnit | null> {
    return this.catalog.unitOf(exec, id);
  }

  usageOf(
    exec: Executor,
    userId: string,
    id: string,
  ): Promise<UsageRow | null> {
    return this.catalog.usageOf(exec, userId, id);
  }

  async search(
    userId: string,
    locale: CatalogLocale,
    nameKey: string,
    limit: number,
  ): Promise<RankedFood[]> {
    const exec = this.unitOfWork.reader;
    const hits =
      nameKey === ''
        ? await this.catalog.recent(exec, userId, locale, limit)
        : await this.catalog.search(exec, userId, locale, nameKey, limit);
    return hits.map((hit) => ({
      food: this.mapper.toResponse(hit),
      prefix: hit.prefix,
    }));
  }

  async featured(
    userId: string,
    locale: CatalogLocale,
    limit: number,
  ): Promise<FoodResponse[]> {
    const hits = await this.catalog.featured(
      this.unitOfWork.reader,
      userId,
      locale,
      limit,
    );
    return hits.map((hit) => this.mapper.toResponse(hit));
  }

  recordUse(exec: Executor, userId: string, id: string): Promise<void> {
    return this.catalog.recordUse(exec, userId, id);
  }

  async recount(exec: Executor, userId: string, id: string): Promise<void> {
    const amounts = await this.catalog.recentAmounts(exec, userId, id);
    await this.catalog.saveUsual(
      exec,
      userId,
      id,
      amounts,
      usualAmountOf(amounts),
    );
  }
}
