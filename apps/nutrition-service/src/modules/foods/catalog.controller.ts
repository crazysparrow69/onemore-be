import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';
import { ApiErrorResponses, createIdParamsDto } from '../../common';
import { CurrentUser, type AuthUser } from '../auth';
import { CatalogService } from './catalog.service';
import { CatalogFoodQueryDto } from './food-input.schema';
import { FoodResponseDto, type FoodResponse } from './food.response';

class CatalogFoodIdParamsDto extends createIdParamsDto('CatalogFoodIdParams') {}

@ApiTags('nutrition')
@ApiBearerAuth()
@Controller('nutrition/catalog-foods')
export class CatalogFoodsController {
  constructor(private readonly catalog: CatalogService) {}

  @Get(':id')
  @ZodResponse({
    status: 200,
    description:
      'One standard food of the catalog. Read-only: a changed copy is a food of the caller',
    type: FoodResponseDto,
  })
  @ApiErrorResponses(400, 401, 404)
  get(
    @CurrentUser() user: AuthUser,
    @Param() params: CatalogFoodIdParamsDto,
    @Query() query: CatalogFoodQueryDto,
  ): Promise<FoodResponse> {
    return this.catalog.get(user.id, params.id, query.locale);
  }
}
