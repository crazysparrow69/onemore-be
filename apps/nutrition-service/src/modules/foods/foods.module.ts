import { Module } from '@nestjs/common';
import { CatalogFoodsController } from './catalog.controller';
import { CatalogMapper } from './catalog.mapper';
import { CatalogRepository } from './catalog.repository';
import { CatalogService } from './catalog.service';
import { FoodSearchService } from './food-search.service';
import { FoodsController, MyFoodsController } from './foods.controller';
import { FoodsMapper } from './foods.mapper';
import { FoodsRepository } from './foods.repository';
import { FoodsService } from './foods.service';

@Module({
  controllers: [FoodsController, MyFoodsController, CatalogFoodsController],
  providers: [
    FoodsService,
    FoodsRepository,
    FoodsMapper,
    FoodSearchService,
    CatalogService,
    CatalogRepository,
    CatalogMapper,
  ],
  exports: [FoodsService, CatalogService],
})
export class FoodsModule {}
