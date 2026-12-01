import {
  LOCALES,
  type Locale,
  type ExerciseType,
  type SetKind,
} from '../../db/schema';
import type { SetColumns } from '../exercises';
import type { WorkoutTotals } from './workout.response';
import {
  MAX_DURATION_MS,
  FUTURE_TOLERANCE_MS,
  DEFAULT_NAMES,
  BEST_SET_KEYS,
  type DayPart,
} from './workouts.constants';

export function periodViolation(
  startedAt: Date,
  endedAt: Date,
  now: Date,
): string | null {
  if (endedAt.getTime() < startedAt.getTime()) {
    return 'endedAt must not be earlier than startedAt';
  }
  if (endedAt.getTime() - startedAt.getTime() > MAX_DURATION_MS) {
    return 'A workout cannot last longer than 24 hours';
  }
  if (endedAt.getTime() > now.getTime() + FUTURE_TOLERANCE_MS) {
    return 'A workout cannot end in the future';
  }
  return null;
}

export function localDateOf(instant: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(instant);
  const part = (type: string): string =>
    parts.find((item) => item.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

export function localHourOf(instant: Date, timeZone: string): number {
  const hour = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    hourCycle: 'h23',
  })
    .formatToParts(instant)
    .find((item) => item.type === 'hour')?.value;
  return Number(hour ?? 0);
}

function dayPartOf(hour: number): DayPart {
  if (hour >= 5 && hour < 12) {
    return 'morning';
  }
  if (hour >= 12 && hour < 17) {
    return 'afternoon';
  }
  if (hour >= 17 && hour < 22) {
    return 'evening';
  }
  return 'night';
}

export function defaultNameOf(
  locale: Locale,
  startedAt: Date,
  timeZone: string,
): string {
  const known = LOCALES.includes(locale) ? locale : 'en';
  return DEFAULT_NAMES[known][dayPartOf(localHourOf(startedAt, timeZone))];
}

export type TotalsSet = {
  kind: SetKind;
  weightKg: number | null;
  reps: number | null;
};

export type TotalsExercise = { type: ExerciseType; sets: readonly TotalsSet[] };

export function bestSetOf<S extends SetColumns>(
  type: ExerciseType,
  sets: readonly S[],
): S | null {
  const working = sets.filter((set) => set.kind !== 'warmup');
  const candidates = working.length > 0 ? working : sets;
  const keys = BEST_SET_KEYS[type];
  return candidates.reduce<S | null>((best, set) => {
    if (best === null) {
      return set;
    }
    for (const key of keys) {
      const difference = (set[key] ?? 0) - (best[key] ?? 0);
      if (difference !== 0) {
        return difference > 0 ? set : best;
      }
    }
    return best;
  }, null);
}

export function totalsOf(
  startedAt: Date,
  endedAt: Date,
  exercises: readonly TotalsExercise[],
): WorkoutTotals {
  let volume = 0;
  let setCount = 0;
  for (const exercise of exercises) {
    setCount += exercise.sets.length;
    if (exercise.type !== 'weight_reps') {
      continue;
    }
    for (const set of exercise.sets) {
      if (set.kind !== 'warmup') {
        volume += (set.weightKg ?? 0) * (set.reps ?? 0);
      }
    }
  }
  return {
    durationS: Math.round((endedAt.getTime() - startedAt.getTime()) / 1000),
    volumeKg: Math.round(volume * 1000) / 1000,
    setCount,
    exerciseCount: exercises.length,
  };
}
