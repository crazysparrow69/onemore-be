import { Injectable } from '@nestjs/common';
import { appError, toPage } from '../../common';
import type { AuthUser } from '../auth';
import { ExercisesService, prepareExercises, violationsOf } from '../exercises';
import { toLocale } from '../../db/schema';
import { MediaService, PhotoMapper } from '../media';
import { UsersService } from '../users';
import type { WorkoutInput } from './workout-input.schema';
import { WorkoutMapper, type Workout } from './workout.mapper';
import { defaultNameOf, localDateOf, periodViolation } from './workout-rules';
import type {
  PreviousSetsResponse,
  WorkoutCard,
  WorkoutDetails,
  WorkoutListResponse,
} from './workout.response';
import { WorkoutsRepository, type SessionRow } from './workouts.repository';

@Injectable()
export class WorkoutsService {
  constructor(
    private readonly workouts: WorkoutsRepository,
    private readonly users: UsersService,
    private readonly exercises: ExercisesService,
    private readonly mapper: WorkoutMapper,
    private readonly media: MediaService,
    private readonly photos: PhotoMapper,
  ) {}

  async save(
    auth: AuthUser,
    id: string,
    input: WorkoutInput,
  ): Promise<{ created: boolean; workout: WorkoutDetails }> {
    const user = await this.users.requireProfile(auth.id);

    const startedAt = new Date(input.startedAt);
    const endedAt = new Date(input.endedAt);
    const problem = periodViolation(startedAt, endedAt, new Date());
    if (problem !== null) {
      throw appError('WORKOUT_TIME_INVALID', { message: problem });
    }

    const planned = prepareExercises({
      exercises: input.exercises,
      types: await this.exercises.typesOf(
        auth.id,
        input.exercises.map((item) => item.exerciseId),
      ),
      missing: 'WORKOUT_EXERCISE_NOT_FOUND',
      check: violationsOf,
      select: (set) =>
        set.completedAt === null
          ? null
          : { completedAt: new Date(set.completedAt) },
    }).filter((item) => item.sets.length > 0);
    if (planned.length === 0) {
      throw appError('WORKOUT_EMPTY');
    }

    const result = await this.workouts.save({
      id,
      ownerId: auth.id,
      templateId: input.templateId,
      name:
        input.name.length > 0
          ? input.name
          : defaultNameOf(toLocale(user.language), startedAt, input.timeZone),
      notes: input.notes,
      startedAt,
      endedAt,
      localDate: localDateOf(startedAt, input.timeZone),
      timeZone: input.timeZone,
      exercises: planned,
    });
    if (result === 'foreign') {
      throw appError('WORKOUT_NOT_FOUND');
    }
    if (result === 'stale') {
      throw appError('EXERCISE_CHANGED');
    }
    return { created: result === 'created', workout: await this.get(auth, id) };
  }

  async get(auth: AuthUser, id: string): Promise<WorkoutDetails> {
    const session = await this.workouts.findSession(auth.id, id);
    if (!session) {
      throw appError('WORKOUT_NOT_FOUND');
    }
    const [workout] = await this.assemble(auth.id, [session]);
    if (!workout) {
      throw appError('WORKOUT_NOT_FOUND');
    }
    const media = this.photos.byParent(await this.workouts.mediaOf([id]));
    return this.mapper.toDetails(workout, media.get(id) ?? []);
  }

  async setMedia(
    auth: AuthUser,
    id: string,
    mediaIds: readonly string[],
  ): Promise<WorkoutDetails> {
    const result = await this.workouts.setMedia(auth.id, id, mediaIds);
    if (result === 'missing') {
      throw appError('WORKOUT_NOT_FOUND');
    }
    if (result === 'unknown-media') {
      throw appError('MEDIA_NOT_FOUND');
    }
    await this.media.releaseUnused(auth.id, result.removed);
    return this.get(auth, id);
  }

  async isOwned(ownerId: string, id: string): Promise<boolean> {
    return (await this.workouts.findSession(ownerId, id)) !== null;
  }

  async sharedList(
    viewerId: string,
    ownerId: string,
    offset: number,
    limit: number,
  ): Promise<WorkoutListResponse> {
    const { rows, total } = await this.workouts.listSessions(
      ownerId,
      offset,
      limit,
    );
    const workouts = await this.assemble(viewerId, rows);
    return toPage(
      workouts.map((workout) =>
        this.mapper.toListItem(this.visibleTo(viewerId, workout)),
      ),
      total,
      offset,
    );
  }

  async sharedDetails(
    viewerId: string,
    ownerId: string,
    id: string,
  ): Promise<WorkoutDetails> {
    const session = await this.workouts.findSession(ownerId, id);
    const [workout] = session ? await this.assemble(viewerId, [session]) : [];
    if (!workout) {
      throw appError('WORKOUT_NOT_FOUND');
    }
    return this.mapper.toDetails(this.visibleTo(viewerId, workout), []);
  }

  async cardsOf(
    viewerId: string,
    ids: readonly string[],
  ): Promise<Map<string, WorkoutCard>> {
    const sessions = await this.workouts.sessionsByIds(ids);
    const workouts = await this.assemble(viewerId, sessions);
    return new Map(
      workouts.map((workout) => [
        workout.session.id,
        this.mapper.toCard(workout),
      ]),
    );
  }

  async list(
    auth: AuthUser,
    offset: number,
    limit: number,
  ): Promise<WorkoutListResponse> {
    const { rows, total } = await this.workouts.listSessions(
      auth.id,
      offset,
      limit,
    );
    const workouts = await this.assemble(auth.id, rows);
    return toPage(
      workouts.map((workout) => this.mapper.toListItem(workout)),
      total,
      offset,
    );
  }

  async previousSets(
    auth: AuthUser,
    exerciseIds: readonly string[],
  ): Promise<PreviousSetsResponse> {
    const latest = await this.workouts.latestExercises(auth.id, exerciseIds);
    const sets = await this.workouts.setsOf(
      latest.map((item) => item.sessionExerciseId),
    );
    return this.mapper.toPreviousSets(latest, sets);
  }

  async remove(auth: AuthUser, id: string): Promise<void> {
    const removed = await this.workouts.remove(auth.id, id);
    if (!removed) {
      throw appError('WORKOUT_NOT_FOUND');
    }
    await this.media.releaseUnused(auth.id, removed.mediaIds);
  }

  private visibleTo(viewerId: string, workout: Workout): Workout {
    return workout.session.ownerId === viewerId
      ? workout
      : this.mapper.withoutPrivateData(workout);
  }

  private async assemble(userId: string, sessions: readonly SessionRow[]) {
    if (sessions.length === 0) {
      return [];
    }
    const locale = await this.users.localeOf(userId);
    const exercises = await this.workouts.exercisesOf(
      sessions.map((session) => session.id),
      locale,
    );
    const sets = await this.workouts.setsOf(exercises.map((item) => item.id));
    return this.mapper.assemble(sessions, exercises, sets);
  }
}
