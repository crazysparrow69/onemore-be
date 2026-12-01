import { Injectable } from '@nestjs/common';
import { groupBy } from '../../common';
import { pickSetColumns } from '../exercises';
import type { Photo } from '../media';
import { bestSetOf, totalsOf } from './workout-rules';
import type {
  PreviousSetsResponse,
  WorkoutCard,
  WorkoutDetails,
  WorkoutListItem,
} from './workout.response';
import type {
  PreviousExerciseRow,
  SessionExerciseRow,
  SessionRow,
  SessionSetRow,
} from './workouts.repository';

export type ExerciseWithSets = SessionExerciseRow & { sets: SessionSetRow[] };

export type Workout = { session: SessionRow; exercises: ExerciseWithSets[] };

@Injectable()
export class WorkoutMapper {
  assemble(
    sessions: readonly SessionRow[],
    exercises: readonly SessionExerciseRow[],
    sets: readonly SessionSetRow[],
  ): Workout[] {
    const setsByExercise = groupBy(sets, (set) => set.sessionExerciseId);
    const exercisesBySession = groupBy(exercises, (item) => item.sessionId);
    return sessions.map((session) => ({
      session,
      exercises: (exercisesBySession.get(session.id) ?? []).map((item) => ({
        ...item,
        sets: setsByExercise.get(item.id) ?? [],
      })),
    }));
  }

  private base({ session, exercises }: Workout) {
    return {
      id: session.id,
      templateId: session.templateId,
      name: session.name,
      notes: session.notes,
      startedAt: session.startedAt.toISOString(),
      endedAt: session.endedAt.toISOString(),
      localDate: session.localDate,
      timeZone: session.timeZone,
      summary: totalsOf(session.startedAt, session.endedAt, exercises),
    };
  }

  toDetails(workout: Workout, media: readonly Photo[]): WorkoutDetails {
    return {
      ...this.base(workout),
      media: [...media],
      exercises: workout.exercises.map((item) => ({
        id: item.id,
        exerciseId: item.exerciseId,
        name: item.name,
        image: item.imageKeys[0] ?? null,
        type: item.type,
        custom: item.custom,
        notes: item.notes,
        restSeconds: item.restSeconds,
        sets: item.sets.map((set) => ({
          ...pickSetColumns(set),
          completedAt: set.completedAt?.toISOString() ?? null,
        })),
      })),
    };
  }

  toListItem(workout: Workout): WorkoutListItem {
    return {
      ...this.base(workout),
      exercises: workout.exercises.map((item) => ({
        exerciseId: item.exerciseId,
        name: item.name,
        image: item.imageKeys[0] ?? null,
        setCount: item.sets.length,
      })),
    };
  }

  withoutPrivateData({ session, exercises }: Workout): Workout {
    return {
      session: { ...session, templateId: null, notes: null },
      exercises: exercises.map((item) => ({
        ...item,
        imageKeys: item.custom ? [] : item.imageKeys,
        notes: null,
        restSeconds: null,
      })),
    };
  }

  toCard(workout: Workout): WorkoutCard {
    const { id, name, startedAt, localDate, summary } = this.base(workout);
    return {
      id,
      name,
      startedAt,
      localDate,
      summary,
      exercises: workout.exercises.map((item) => {
        const best = bestSetOf(item.type, item.sets);
        return {
          exerciseId: item.exerciseId,
          name: item.name,
          type: item.type,
          setCount: item.sets.length,
          bestSet: best === null ? null : pickSetColumns(best),
        };
      }),
    };
  }

  toPreviousSets(
    latest: readonly PreviousExerciseRow[],
    sets: readonly SessionSetRow[],
  ): PreviousSetsResponse {
    const setsByExercise = groupBy(sets, (set) => set.sessionExerciseId);
    return {
      items: latest.map((item) => ({
        exerciseId: item.exerciseId,
        workoutId: item.workoutId,
        startedAt: item.startedAt.toISOString(),
        localDate: item.localDate,
        restSeconds: item.restSeconds,
        sets: (setsByExercise.get(item.sessionExerciseId) ?? []).map(
          pickSetColumns,
        ),
      })),
    };
  }
}
