import { Module } from '@nestjs/common';
import { FoodsController } from './foods.controller';
import { FoodsMapper } from './foods.mapper';
import { FoodsRepository } from './foods.repository';
import { FoodsService } from './foods.service';

@Module({
  controllers: [FoodsController],
  providers: [FoodsService, FoodsRepository, FoodsMapper],
  exports: [FoodsService],
})
export class FoodsModule {}
