import { Injectable } from '@nestjs/common';
import { appError, toPage } from '../../common';
import { AdminAuditService } from '../admin-audit';
import type { AuthUser } from '../auth';
import { MediaService } from '../media';
import { UsersService } from '../users';
import { CatalogExerciseMapper } from './catalog-exercise.mapper';
import type {
  CatalogExerciseDetails,
  CatalogExerciseInput,
  CatalogList,
  CatalogListQuery,
} from './catalog-exercise.schema';
import { CatalogExercisesRepository } from './catalog-exercises.repository';

@Injectable()
export class CatalogExercisesService {
  constructor(
    private readonly catalog: CatalogExercisesRepository,
    private readonly users: UsersService,
    private readonly media: MediaService,
    private readonly audit: AdminAuditService,
    private readonly mapper: CatalogExerciseMapper,
  ) {}

  async list(admin: AuthUser, query: CatalogListQuery): Promise<CatalogList> {
    const rows = await this.catalog.list(
      await this.users.localeOf(admin.id),
      query,
    );
    return toPage(
      rows.map((row) => this.mapper.toListItem(row)),
      rows[0]?.total ?? 0,
      query.offset,
    );
  }

  async get(id: string): Promise<CatalogExerciseDetails> {
    const row = await this.catalog.findDetails(id);
    if (!row) {
      throw appError('EXERCISE_NOT_FOUND');
    }
    return this.mapper.toDetails(row);
  }

  async save(
    admin: AuthUser,
    id: string,
    input: CatalogExerciseInput,
  ): Promise<{ created: boolean; exercise: CatalogExerciseDetails }> {
    const current = await this.catalog.findDetails(id);
    const claimed =
      input.photoId !== null && input.photoId !== current?.photoId
        ? input.photoId
        : null;
    if (claimed) {
      await this.media.claim(admin.id, claimed, 'exercise_photo');
    }
    let outcome: Awaited<ReturnType<CatalogExercisesRepository['save']>>;
    try {
      outcome = await this.catalog.save(id, input);
    } catch (error) {
      await this.unclaim(admin.id, claimed);
      throw error;
    }
    if (outcome.result === 'not_found' || outcome.result === 'type_locked') {
      await this.unclaim(admin.id, claimed);
      throw appError(
        outcome.result === 'not_found'
          ? 'EXERCISE_NOT_FOUND'
          : 'EXERCISE_TYPE_LOCKED',
      );
    }
    if (outcome.replacedPhoto) {
      await this.media.release(
        outcome.replacedPhoto.ownerId,
        outcome.replacedPhoto.id,
      );
    }
    const created = outcome.result === 'created';
    await this.audit.record({
      adminId: admin.id,
      action: created ? 'exercise_create' : 'exercise_update',
      targetType: 'exercise',
      targetId: id,
      targetLabel: input.translations.en.name,
    });
    return { created, exercise: await this.get(id) };
  }

  async archive(admin: AuthUser, id: string): Promise<void> {
    await this.setArchived(admin, id, true);
  }

  async restore(admin: AuthUser, id: string): Promise<void> {
    await this.setArchived(admin, id, false);
  }

  private async setArchived(
    admin: AuthUser,
    id: string,
    archived: boolean,
  ): Promise<void> {
    const current = await this.catalog.findDetails(id);
    if (!current || !(await this.catalog.setArchived(id, archived))) {
      throw appError('EXERCISE_NOT_FOUND');
    }
    await this.audit.record({
      adminId: admin.id,
      action: archived ? 'exercise_archive' : 'exercise_restore',
      targetType: 'exercise',
      targetId: id,
      targetLabel:
        current.translations.find((item) => item.locale === 'en')?.name ?? null,
    });
  }

  private async unclaim(userId: string, photoId: string | null): Promise<void> {
    if (photoId) {
      await this.media.unclaim(userId, photoId);
    }
  }
}
