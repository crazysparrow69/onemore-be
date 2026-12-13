import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Put,
  Query,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { ZodResponse } from 'nestjs-zod';
import {
  ApiErrorResponses,
  ApiUpsertResponse,
  setUpsertStatus,
} from '../../common';
import { CurrentUser, type AuthUser } from '../auth';
import {
  FoodIdParamsDto,
  FoodInputDto,
  MyFoodsQueryDto,
  SearchFoodsQueryDto,
} from './food-input.schema';
import {
  FoodListResponseDto,
  FoodResponseDto,
  MyFoodListResponseDto,
  type FoodListResponse,
  type FoodResponse,
  type MyFoodListResponse,
} from './food.response';
import { FoodsService } from './foods.service';

@ApiTags('nutrition')
@ApiBearerAuth()
@Controller('nutrition/my-foods')
export class MyFoodsController {
  constructor(private readonly foods: FoodsService) {}

  @Get()
  @ZodResponse({
    status: 200,
    description: 'Foods of the caller only, by name, with the total for paging',
    type: MyFoodListResponseDto,
  })
  @ApiErrorResponses(400, 401)
  list(
    @CurrentUser() user: AuthUser,
    @Query() query: MyFoodsQueryDto,
  ): Promise<MyFoodListResponse> {
    return this.foods.listMine(user.id, query.q, query.offset, query.limit);
  }
}

@ApiTags('nutrition')
@ApiBearerAuth()
@Controller('nutrition/foods')
export class FoodsController {
  constructor(private readonly foods: FoodsService) {}

  @Get()
  @ZodResponse({
    status: 200,
    description:
      'Foods of the caller and standard foods of the catalog whose name contains the query, names that start with it first. Empty query returns the most recently used foods, then the featured standard foods',
    type: FoodListResponseDto,
  })
  @ApiErrorResponses(400, 401)
  search(
    @CurrentUser() user: AuthUser,
    @Query() query: SearchFoodsQueryDto,
  ): Promise<FoodListResponse> {
    return this.foods.search(user.id, query.q, query.limit, query.locale);
  }

  @Get(':id')
  @ZodResponse({
    status: 200,
    description: 'One food',
    type: FoodResponseDto,
  })
  @ApiErrorResponses(400, 401, 404)
  get(
    @CurrentUser() user: AuthUser,
    @Param() params: FoodIdParamsDto,
  ): Promise<FoodResponse> {
    return this.foods.get(user.id, params.id);
  }

  @Put(':id')
  @ApiUpsertResponse(FoodResponseDto, {
    replaced: 'The food was replaced with the same id',
    created: 'The food was created',
  })
  @ApiErrorResponses(400, 401, 404, 409)
  async save(
    @CurrentUser() user: AuthUser,
    @Param() params: FoodIdParamsDto,
    @Body() body: FoodInputDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<FoodResponse> {
    const { created, food } = await this.foods.save(user.id, params.id, body);
    setUpsertStatus(response, created);
    return food;
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiResponse({
    status: 204,
    description: 'The food is deleted. Entries in the diary stay as they are',
  })
  @ApiErrorResponses(400, 401, 404)
  remove(
    @CurrentUser() user: AuthUser,
    @Param() params: FoodIdParamsDto,
  ): Promise<void> {
    return this.foods.remove(user.id, params.id);
  }
}
