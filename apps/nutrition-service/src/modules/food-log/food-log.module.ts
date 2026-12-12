import { Module } from '@nestjs/common';
import { FoodsModule } from '../foods';
import { TargetsModule } from '../targets';
import { FoodLogController } from './food-log.controller';
import { FoodLogRepository } from './food-log.repository';
import { FoodLogService } from './food-log.service';

@Module({
  imports: [TargetsModule, FoodsModule],
  controllers: [FoodLogController],
  providers: [FoodLogService, FoodLogRepository],
})
export class FoodLogModule {}
