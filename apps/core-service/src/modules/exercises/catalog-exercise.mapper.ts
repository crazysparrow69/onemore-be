import { Injectable } from '@nestjs/common';
import type { Locale } from '../../db/schema';
import type {
  CatalogExerciseDetails,
  CatalogList,
} from './catalog-exercise.schema';
import type {
  CatalogDetailsRow,
  CatalogListRow,
} from './catalog-exercises.repository';

@Injectable()
export class CatalogExerciseMapper {
  toListItem(row: CatalogListRow): CatalogList['items'][number] {
    return {
      id: row.id,
      name: row.name,
      type: row.type,
      primaryMuscles: row.primaryMuscles,
      equipment: row.equipment,
      image: row.imageKeys[0] ?? null,
      curated: row.curated,
      archived: row.archived,
      usersCount: row.usersCount,
    };
  }

  toDetails(row: CatalogDetailsRow): CatalogExerciseDetails {
    return {
      id: row.id,
      source: row.source,
      type: row.type,
      primaryMuscles: row.primaryMuscles,
      secondaryMuscles: row.secondaryMuscles,
      equipment: row.equipment,
      category: row.category,
      force: row.force,
      mechanic: row.mechanic,
      level: row.level,
      photoId: row.photoId,
      imageKeys: row.photoKey ? [row.photoKey] : row.imageKeys,
      translations: {
        en: this.translationOf(row, 'en'),
        uk: this.translationOf(row, 'uk'),
      },
      curated: row.curatedAt !== null,
      archivedAt: row.archivedAt?.toISOString() ?? null,
      usersCount: row.usersCount,
      typeLocked: row.typeLocked,
    };
  }

  private translationOf(
    row: CatalogDetailsRow,
    locale: Locale,
  ): CatalogExerciseDetails['translations']['en'] {
    const found = row.translations.find((item) => item.locale === locale);
    return found
      ? {
          name: found.name,
          instructions: found.instructions,
          aliases: found.aliases,
        }
      : null;
  }
}
