import { Inject, Injectable } from '@nestjs/common';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { camelizeKeys } from '../../common';
import {
  DB,
  PG_FOREIGN_KEY_VIOLATION,
  type Database,
  lockXact,
  pgErrorOf,
} from '../../db';
import {
  EQUIPMENT,
  EXERCISE_TYPES,
  exerciseStats,
  exerciseTranslations,
  exercises,
  mediaAssets,
  PRIMARY_MUSCLES,
  type Locale,
} from '../../db/schema';
import type {
  CatalogExerciseInput,
  CatalogListQuery,
} from './catalog-exercise.schema';
import { bestTranslation, imageKeysOf, typeLockedOf } from './exercise-sql';
import { LIKE_WILDCARD } from './exercises.constants';

const listRowSchema = z
  .object({
    id: z.uuid(),
    name: z.string(),
    type: z.enum(EXERCISE_TYPES),
    primary_muscles: z.array(z.enum(PRIMARY_MUSCLES)),
    equipment: z.enum(EQUIPMENT),
    image_keys: z.array(z.string()),
    curated: z.boolean(),
    archived: z.boolean(),
    users_count: z.coerce.number().int(),
    total: z.coerce.number().int(),
  })
  .transform(camelizeKeys);

export type CatalogListRow = z.infer<typeof listRowSchema>;

export type CatalogDetailsRow = typeof exercises.$inferSelect & {
  usersCount: number;
  typeLocked: boolean;
  photoKey: string | null;
  translations: (typeof exerciseTranslations.$inferSelect)[];
};

export type CatalogSaveResult =
  | {
      result: 'created' | 'updated';
      replacedPhoto: { id: string; ownerId: string } | null;
    }
  | { result: 'not_found' | 'type_locked'; replacedPhoto: null };

@Injectable()
export class CatalogExercisesRepository {
  constructor(@Inject(DB) private readonly db: Database) {}

  async list(
    locale: Locale,
    query: CatalogListQuery,
  ): Promise<CatalogListRow[]> {
    const archived = query.status === 'archived';
    const search = query.q
      ? sql`and exists (
          select 1 from core.exercise_translations t
          where t.exercise_id = e.id
            and (lower(t.name) like ${likeOf(query.q)}
              or exists (select 1 from unnest(t.aliases) a where lower(a) like ${likeOf(query.q)})))`
      : sql``;
    const result = await this.db.execute(sql`
      select e.id, n.name, e.type, e.primary_muscles, e.equipment,
             ${imageKeysOf()} as image_keys,
             (e.curated_at is not null) as curated,
             (e.archived_at is not null) as archived,
             coalesce(s.users_count, 0) as users_count,
             count(*) over () as total
      from core.exercises e
      join lateral ${bestTranslation(locale, sql`t.name`)} as n(name) on true
      left join core.exercise_stats s on s.exercise_id = e.id
      where e.owner_id is null
        and ${archived ? sql`e.archived_at is not null` : sql`e.archived_at is null`}
        ${search}
      order by n.name, e.id
      limit ${query.limit} offset ${query.offset}`);
    return result.rows.map((row) => listRowSchema.parse(row));
  }

  async findDetails(id: string): Promise<CatalogDetailsRow | null> {
    const [row] = await this.db
      .select({
        exercise: exercises,
        usersCount: sql<number>`coalesce(${exerciseStats.usersCount}, 0)`,
        typeLocked: sql<boolean>`${typeLockedOf(sql`${exercises.id}`)}`,
        photoKey: sql<string | null>`${mediaAssets.storageKey}`,
      })
      .from(exercises)
      .leftJoin(exerciseStats, eq(exerciseStats.exerciseId, exercises.id))
      .leftJoin(mediaAssets, eq(mediaAssets.id, exercises.photoId))
      .where(and(eq(exercises.id, id), isNull(exercises.ownerId)))
      .limit(1);
    if (!row) {
      return null;
    }
    const translations = await this.db
      .select()
      .from(exerciseTranslations)
      .where(eq(exerciseTranslations.exerciseId, id));
    return {
      ...row.exercise,
      usersCount: row.usersCount,
      typeLocked: row.typeLocked,
      photoKey: row.photoKey,
      translations,
    };
  }

  async save(
    id: string,
    input: CatalogExerciseInput,
  ): Promise<CatalogSaveResult> {
    try {
      return await this.db.transaction(async (tx) => {
        await lockXact(tx, `catalog-exercise:${id}`);
        const [current] = await tx
          .select({
            ownerId: exercises.ownerId,
            type: exercises.type,
            photoId: exercises.photoId,
          })
          .from(exercises)
          .where(eq(exercises.id, id))
          .for('update');
        if (current && current.ownerId !== null) {
          return { result: 'not_found', replacedPhoto: null };
        }
        if (current && current.type !== input.type) {
          const locked = await tx.execute(
            sql`select ${typeLockedOf(sql`${id}::uuid`)} as locked`,
          );
          if (locked.rows[0]?.locked === true) {
            return { result: 'type_locked', replacedPhoto: null };
          }
        }
        const values = {
          type: input.type,
          primaryMuscles: input.primaryMuscles,
          secondaryMuscles: input.secondaryMuscles,
          equipment: input.equipment,
          category: input.category,
          force: input.force,
          mechanic: input.mechanic,
          level: input.level,
          photoId: input.photoId,
          curatedAt: sql`now()`,
        };
        if (current) {
          await tx.update(exercises).set(values).where(eq(exercises.id, id));
        } else {
          await tx.insert(exercises).values({
            id,
            ownerId: null,
            source: 'onemore',
            sourceId: id,
            visibility: 'public',
            ...values,
          });
        }
        for (const locale of ['en', 'uk'] as const) {
          const translation = input.translations[locale];
          await tx
            .insert(exerciseTranslations)
            .values({ exerciseId: id, locale, ...translation })
            .onConflictDoUpdate({
              target: [
                exerciseTranslations.exerciseId,
                exerciseTranslations.locale,
              ],
              set: {
                name: translation.name,
                instructions: translation.instructions,
                aliases: translation.aliases,
              },
            });
        }
        let replacedPhoto: { id: string; ownerId: string } | null = null;
        if (current?.photoId && current.photoId !== input.photoId) {
          const [photo] = await tx
            .select({ ownerId: mediaAssets.ownerId })
            .from(mediaAssets)
            .where(eq(mediaAssets.id, current.photoId));
          replacedPhoto = photo
            ? { id: current.photoId, ownerId: photo.ownerId }
            : null;
        }
        return { result: current ? 'updated' : 'created', replacedPhoto };
      });
    } catch (error) {
      if (pgErrorOf(error)?.code === PG_FOREIGN_KEY_VIOLATION) {
        return { result: 'type_locked', replacedPhoto: null };
      }
      throw error;
    }
  }

  async setArchived(id: string, archived: boolean): Promise<boolean> {
    const changed = await this.db
      .update(exercises)
      .set({
        archivedAt: archived
          ? sql`coalesce(${exercises.archivedAt}, now())`
          : null,
        curatedAt: sql`coalesce(${exercises.curatedAt}, now())`,
      })
      .where(and(eq(exercises.id, id), isNull(exercises.ownerId)))
      .returning({ id: exercises.id });
    return changed.length > 0;
  }
}

function likeOf(query: string): string {
  return `%${query.toLowerCase().replace(LIKE_WILDCARD, '\\$&')}%`;
}
