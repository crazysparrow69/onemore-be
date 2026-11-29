import { Injectable } from '@nestjs/common';
import type { Locale } from '../../db/schema/locales';
import {
  PRIMARY_ONLY_GROUPS,
  type ExerciseType,
} from '../../db/schema/exercises';
import { DICTIONARIES, MUSCLE_GROUPS } from './dictionaries';
import type { ExerciseDictionaries } from './exercise-dictionaries.response';
import type { ExerciseDetails, ExerciseListItem } from './exercise.response';
import type {
  ExerciseDetailsRow,
  ExerciseListRow,
} from './exercises.repository';
import { SET_RULES } from './set-rules';

@Injectable()
export class ExercisesMapper {
  toListItem(row: ExerciseListRow | ExerciseDetailsRow): ExerciseListItem {
    return {
      id: row.id,
      name: row.name,
      type: row.type,
      primaryMuscles: row.primaryMuscles,
      secondaryMuscles: row.secondaryMuscles,
      equipment: row.equipment,
      image: row.imageKeys[0] ?? null,
      custom: row.custom,
    };
  }

  toDetails(row: ExerciseDetailsRow): ExerciseDetails {
    return {
      ...this.toListItem(row),
      imageKeys: row.imageKeys,
      category: row.category,
      force: row.force,
      mechanic: row.mechanic,
      level: row.level,
      instructions: row.instructions,
      photoId: row.photoId,
      typeLocked: row.typeLocked,
    };
  }

  toDictionaries(locale: Locale): ExerciseDictionaries {
    const dictionary = DICTIONARIES[locale];
    return {
      locale,
      muscleGroups: MUSCLE_GROUPS.map((group) => ({
        id: group.id,
        label: dictionary.muscleGroups[group.id],
        muscles: group.muscles.map((id) => ({
          id,
          label: dictionary.muscles[id],
          primaryOnly: (PRIMARY_ONLY_GROUPS as readonly string[]).includes(id),
        })),
      })),
      equipment: this.options(dictionary.equipment),
      types: this.options(dictionary.types).map((type) => ({
        ...type,
        example: dictionary.typeExamples[type.id as ExerciseType],
        fields: SET_RULES[type.id as ExerciseType].map((rule) => ({ ...rule })),
      })),
      categories: this.options(dictionary.categories),
      levels: this.options(dictionary.levels),
      forces: this.options(dictionary.forces),
      mechanics: this.options(dictionary.mechanics),
    };
  }

  private options(
    labels: Readonly<Record<string, string>>,
  ): { id: string; label: string }[] {
    return Object.entries(labels).map(([id, label]) => ({ id, label }));
  }
}
