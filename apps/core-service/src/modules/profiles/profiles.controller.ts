import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';
import { ApiErrorResponses } from '../../common';
import { CurrentUser, type AuthUser, Social } from '../auth';
import { UserIdParamsDto } from '../follows';
import { UserCardPageDto, type UserCardPage } from '../user-cards';
import {
  ListWorkoutsQueryDto,
  WorkoutDetailsDto,
  WorkoutListResponseDto,
  type WorkoutDetails,
  type WorkoutListResponse,
} from '../workouts';
import { ProfileDto, type Profile } from './profile.response';
import {
  NicknameParamsDto,
  SearchUsersQueryDto,
  UserWorkoutParamsDto,
} from './profiles.schema';
import { ProfilesService } from './profiles.service';

@ApiTags('profiles')
@ApiBearerAuth()
@Social()
@Controller('users')
export class ProfilesController {
  constructor(private readonly profiles: ProfilesService) {}

  @Get()
  @ZodResponse({
    status: 200,
    description: 'Users whose nickname or name starts with the query',
    type: UserCardPageDto,
  })
  @ApiErrorResponses(400, 401)
  search(
    @CurrentUser() user: AuthUser,
    @Query() query: SearchUsersQueryDto,
  ): Promise<UserCardPage> {
    return this.profiles.search(user.id, query);
  }

  @Get(':nickname')
  @ZodResponse({
    status: 200,
    description: 'The profile header with counters',
    type: ProfileDto,
  })
  @ApiErrorResponses(400, 401, 404)
  get(
    @CurrentUser() user: AuthUser,
    @Param() params: NicknameParamsDto,
  ): Promise<Profile> {
    return this.profiles.get(user.id, params.nickname);
  }

  @Get(':userId/workouts')
  @ZodResponse({
    status: 200,
    description: 'A page of the workouts of a user, newest first',
    type: WorkoutListResponseDto,
  })
  @ApiErrorResponses(400, 401, 403, 404)
  workouts(
    @CurrentUser() user: AuthUser,
    @Param() params: UserIdParamsDto,
    @Query() query: ListWorkoutsQueryDto,
  ): Promise<WorkoutListResponse> {
    return this.profiles.workoutsOf(
      user.id,
      params.userId,
      query.offset,
      query.limit,
    );
  }

  @Get(':userId/workouts/:workoutId')
  @ZodResponse({
    status: 200,
    description:
      'A workout of a user. Notes and photos are never shown to others',
    type: WorkoutDetailsDto,
  })
  @ApiErrorResponses(400, 401, 403, 404)
  workout(
    @CurrentUser() user: AuthUser,
    @Param() params: UserWorkoutParamsDto,
  ): Promise<WorkoutDetails> {
    return this.profiles.workoutOf(user.id, params.userId, params.workoutId);
  }
}
