import type { ExerciseType, Locale } from '../../db/schema';

export const MAX_DURATION_MS = 24 * 60 * 60 * 1000;

export const FUTURE_TOLERANCE_MS = 5 * 60 * 1000;

export type DayPart = 'morning' | 'afternoon' | 'evening' | 'night';

export const DEFAULT_NAMES: Readonly<
  Record<Locale, Readonly<Record<DayPart, string>>>
> = {
  en: {
    morning: 'Morning workout',
    afternoon: 'Afternoon workout',
    evening: 'Evening workout',
    night: 'Night workout',
  },
  uk: {
    morning: 'Ранкове тренування',
    afternoon: 'Денне тренування',
    evening: 'Вечірнє тренування',
    night: 'Нічне тренування',
  },
};

export const BEST_SET_KEYS: Readonly<
  Record<
    ExerciseType,
    readonly ('weightKg' | 'reps' | 'durationS' | 'distanceM')[]
  >
> = {
  weight_reps: ['weightKg', 'reps'],
  bodyweight_reps: ['reps', 'weightKg'],
  duration: ['durationS'],
  distance_duration: ['distanceM', 'durationS'],
  weight_distance: ['weightKg', 'distanceM'],
};
