import { Injectable } from '@nestjs/common';
import { appError, sliceCursorPage } from '../../common';
import { AccessService, canViewWorkouts } from '../access';
import { UserCardsService, type UserCardPage } from '../user-cards';
import {
  WorkoutsService,
  type WorkoutDetails,
  type WorkoutListResponse,
} from '../workouts';
import type { Profile } from './profile.response';
import { ProfileMapper } from './profile.mapper';
import { ProfilesRepository } from './profiles.repository';
import type { SearchUsersQuery } from './profiles.schema';

@Injectable()
export class ProfilesService {
  constructor(
    private readonly profiles: ProfilesRepository,
    private readonly access: AccessService,
    private readonly cards: UserCardsService,
    private readonly workouts: WorkoutsService,
    private readonly mapper: ProfileMapper,
  ) {}

  async search(
    viewerId: string,
    query: SearchUsersQuery,
  ): Promise<UserCardPage> {
    const rows = await this.profiles.search(
      viewerId,
      query.query,
      query.cursor,
      query.limit + 1,
    );
    const page = sliceCursorPage(
      rows,
      query.limit,
      (row) => row.nickname ?? '',
    );
    return {
      items: await this.cards.cardsOf(
        viewerId,
        page.items.map((row) => row.id),
      ),
      nextCursor: page.nextCursor,
    };
  }

  async get(viewerId: string, nickname: string): Promise<Profile> {
    const row = await this.profiles.findByNickname(nickname);
    if (!row) {
      throw appError('USER_NOT_FOUND');
    }
    const relation = await this.access.requireUser(viewerId, row.id);
    return this.mapper.toProfile(row, relation);
  }

  async workoutsOf(
    viewerId: string,
    userId: string,
    offset: number,
    limit: number,
  ): Promise<WorkoutListResponse> {
    await this.requireWorkoutsAccess(viewerId, userId);
    return this.workouts.sharedList(viewerId, userId, offset, limit);
  }

  async workoutOf(
    viewerId: string,
    userId: string,
    workoutId: string,
  ): Promise<WorkoutDetails> {
    await this.requireWorkoutsAccess(viewerId, userId);
    return this.workouts.sharedDetails(viewerId, userId, workoutId);
  }

  private async requireWorkoutsAccess(
    viewerId: string,
    userId: string,
  ): Promise<void> {
    const relation = await this.access.requireUser(viewerId, userId);
    if (!canViewWorkouts(relation)) {
      throw appError('PROFILE_PRIVATE');
    }
  }
}
