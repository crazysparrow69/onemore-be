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
  SearchFoodsQueryDto,
} from './food-input.schema';
import {
  FoodListResponseDto,
  FoodResponseDto,
  type FoodListResponse,
  type FoodResponse,
} from './food.response';
import { FoodsService } from './foods.service';

@ApiTags('nutrition')
@ApiBearerAuth()
@Controller('nutrition/foods')
export class FoodsController {
  constructor(private readonly foods: FoodsService) {}

  @Get()
  @ZodResponse({
    status: 200,
    description:
      'Foods of the caller whose name contains the query, names that start with it first. Empty query returns the most recently used foods',
    type: FoodListResponseDto,
  })
  @ApiErrorResponses(400, 401)
  search(
    @CurrentUser() user: AuthUser,
    @Query() query: SearchFoodsQueryDto,
  ): Promise<FoodListResponse> {
    return this.foods.search(user.id, query.q, query.limit);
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
