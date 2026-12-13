import { Injectable } from '@nestjs/common';
import { UnitOfWork } from '../../db';
import type { CatalogLocale } from '../../db/schema';
import { CatalogService } from './catalog.service';
import { rankMatches, rankRecent } from './food-ranking';
import type { FoodListResponse } from './food.response';
import { FoodsMapper } from './foods.mapper';
import { FoodsRepository } from './foods.repository';
import { toNameKey } from './name-key';

@Injectable()
export class FoodSearchService {
  constructor(
    private readonly foods: FoodsRepository,
    private readonly catalog: CatalogService,
    private readonly mapper: FoodsMapper,
    private readonly unitOfWork: UnitOfWork,
  ) {}

  async search(
    userId: string,
    query: string,
    limit: number,
    locale: CatalogLocale,
  ): Promise<FoodListResponse> {
    const nameKey = toNameKey(query);
    const own = await this.foods.search(
      this.unitOfWork.reader,
      userId,
      nameKey,
      limit,
    );
    const shared = await this.catalog.search(userId, locale, nameKey, limit);
    if (nameKey === '') {
      const featured = await this.catalog.featured(userId, locale, limit);
      const recent = [
        ...own.map((row) => this.mapper.toResponse(row)),
        ...shared.map(({ food }) => food),
      ];
      return { items: rankRecent(recent, featured, limit) };
    }
    const candidates = [
      ...own.map((row) => ({
        food: this.mapper.toResponse(row),
        prefix: row.nameKey.startsWith(nameKey),
      })),
      ...shared,
    ];
    return { items: rankMatches(candidates, limit) };
  }
}
