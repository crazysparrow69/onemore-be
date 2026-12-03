import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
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
import { CurrentUser, Roles, type AuthUser } from '../auth';
import {
  CatalogExerciseDetailsDto,
  CatalogExerciseIdParamsDto,
  CatalogExerciseInputDto,
  CatalogExerciseListDto,
  CatalogListQueryDto,
  type CatalogExerciseDetails,
  type CatalogList,
} from './catalog-exercise.schema';
import { CatalogExercisesService } from './catalog-exercises.service';

@ApiTags('admin')
@ApiBearerAuth()
@Roles('admin')
@Controller('admin/exercises')
export class CatalogExercisesController {
  constructor(private readonly catalog: CatalogExercisesService) {}

  @Get()
  @ZodResponse({
    status: 200,
    description: 'Shared exercises, active or archived, by name',
    type: CatalogExerciseListDto,
  })
  @ApiErrorResponses(400, 401, 403)
  list(
    @CurrentUser() admin: AuthUser,
    @Query() query: CatalogListQueryDto,
  ): Promise<CatalogList> {
    return this.catalog.list(admin, query);
  }

  @Get(':id')
  @ZodResponse({
    status: 200,
    description: 'A shared exercise with both translations',
    type: CatalogExerciseDetailsDto,
  })
  @ApiErrorResponses(400, 401, 403, 404)
  get(
    @Param() params: CatalogExerciseIdParamsDto,
  ): Promise<CatalogExerciseDetails> {
    return this.catalog.get(params.id);
  }

  @Put(':id')
  @ApiUpsertResponse(CatalogExerciseDetailsDto, {
    replaced:
      'The shared exercise was replaced; repeating the same body changes nothing',
    created: 'The shared exercise was created',
  })
  @ApiErrorResponses(400, 401, 403, 404, 409)
  async save(
    @CurrentUser() admin: AuthUser,
    @Param() params: CatalogExerciseIdParamsDto,
    @Body() body: CatalogExerciseInputDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<CatalogExerciseDetails> {
    const { created, exercise } = await this.catalog.save(
      admin,
      params.id,
      body,
    );
    setUpsertStatus(response, created);
    return exercise;
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiResponse({ status: 204, description: 'The exercise is archived' })
  @ApiErrorResponses(400, 401, 403, 404)
  archive(
    @CurrentUser() admin: AuthUser,
    @Param() params: CatalogExerciseIdParamsDto,
  ): Promise<void> {
    return this.catalog.archive(admin, params.id);
  }

  @Post(':id/restore')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiResponse({ status: 204, description: 'The exercise is active again' })
  @ApiErrorResponses(400, 401, 403, 404)
  restore(
    @CurrentUser() admin: AuthUser,
    @Param() params: CatalogExerciseIdParamsDto,
  ): Promise<void> {
    return this.catalog.restore(admin, params.id);
  }
}
